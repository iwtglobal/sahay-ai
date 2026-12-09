"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { ArrowUp, CircleNotch, Microphone, PhoneDisconnect, Stop } from "@phosphor-icons/react";
import Image from "next/image";
import { ChatMessage, ChatResponse, SchemeCard, SchemeDocument, UserProfile } from "@/types";
import { sendMessage as sendChatMessage, trackActivity } from "@/lib/api";
import { useLanguage } from "./LanguageProvider";
import { chatCopy } from "@/lib/chatCopy";
import { synthesizeSpeech, useVoiceInput } from "./VoiceInput";
import { LanguageSelector, LANGUAGES } from "./LanguageSelector";

interface Message extends ChatMessage {
  schemes?: SchemeCard[];
  suggestedQuestions?: string[];
}

const DIALECTS = [
  { id: "hi", label: "Hindi" },
  { id: "marwari", label: "Marwari" },
  { id: "mewari", label: "Mewari" },
  { id: "dhundhari", label: "Dhundhari" },
  { id: "harauti", label: "Harauti" },
  { id: "shekhawati", label: "Shekhawati" },
  { id: "bagri", label: "Bagri" },
  { id: "wagdi", label: "Wagdi" },
  { id: "mewati", label: "Mewati" },
] as const;

const WORK_HI: Record<string, string> = {
  farmer: "किसान",
  student: "छात्र",
  "self-employed": "दुकानदार",
  unemployed: "बेरोजगार",
  employee: "नौकरी",
};

function profileBits(profile: UserProfile, hindi: boolean) {
  const work = profile.occupation
    ? hindi
      ? WORK_HI[profile.occupation] || profile.occupation
      : profile.occupation
    : "";
  const mobile = profile.mobile
    ? `••••${String(profile.mobile).slice(-4)}`
    : "";
  return [
    profile.full_name || "",
    mobile,
    profile.age ? (hindi ? `उम्र ${profile.age}` : `Age ${profile.age}`) : "",
    profile.income ? (hindi ? `आय ₹${profile.income}` : `Income ₹${profile.income}`) : "",
    work,
    profile.has_land ? (hindi ? "जमीन" : "land") : "",
    profile.district || profile.state || "",
  ].filter(Boolean);
}

function dedupeSchemes(schemes: SchemeCard[]) {
  const seen = new Set<string>();
  return schemes.filter((scheme) => {
    const key = scheme.id || scheme.name;
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

const LINK_PATTERN =
  /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s]+)/gi;

function speakableText(content: string) {
  const spoken = content
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, "$1")
    .replace(/https?:\/\/\S+/g, "")
    .replace(/[•·]+/g, "")
    .replace(/₹\s*/g, "")
    .replace(/[#*_`]/g, "")
    .replace(/\n+/g, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!/[\p{L}\p{N}]/u.test(spoken)) return "";
  return spoken;
}

function ttsChunks(content: string, max = 1400) {
  const spoken = speakableText(content);
  if (spoken.length <= max) return spoken ? [spoken] : [];
  const parts = spoken.split(/(?<=[।.!?])\s+/);
  const chunks: string[] = [];
  let buffer = "";
  for (const part of parts) {
    const next = buffer ? `${buffer} ${part}` : part;
    if (next.length > max && buffer) {
      chunks.push(buffer);
      buffer = part;
    } else {
      buffer = next;
    }
  }
  if (buffer) chunks.push(buffer);
  return chunks.filter(Boolean);
}

function renderMessageContent(content: string) {
  const lines = content.split("\n");
  return lines.map((line, lineIndex) => {
    const parts = [];
    let lastIndex = 0;
    for (const match of line.matchAll(LINK_PATTERN)) {
      const matchIndex = match.index ?? 0;
      const label = match[1];
      const url = match[2] || match[3];
      if (matchIndex > lastIndex) parts.push(line.slice(lastIndex, matchIndex));
      if (url) {
        parts.push(
          <a
            key={`${lineIndex}-${matchIndex}`}
            href={url}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-4 decoration-[var(--accent)]"
          >
            {label || url}
          </a>,
        );
      }
      lastIndex = matchIndex + match[0].length;
    }
    if (lastIndex < line.length) parts.push(line.slice(lastIndex));
    return (
      <Fragment key={lineIndex}>
        {parts}
        {lineIndex < lines.length - 1 && <br />}
      </Fragment>
    );
  });
}

export function ChatInterface() {
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const { language, setLanguage } = useLanguage();
  const [langAnnounce, setLangAnnounce] = useState("");
  const [voiceState, setVoiceState] = useState<"idle" | "recording" | "transcribing">("idle");
  const [voiceError, setVoiceError] = useState("");
  const [profile, setProfile] = useState<UserProfile>({});
  const [dialect, setDialect] = useState<string>("hi");
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [voiceLive, setVoiceLive] = useState(false);
  const [showTypeBox, setShowTypeBox] = useState(false);
  const profileRef = useRef<UserProfile>({});
  const heardRef = useRef("");
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const voiceLiveRef = useRef(false);
  const loadingRef = useRef(false);
  const speakGenRef = useRef(0);
  const listenTimerRef = useRef<number | null>(null);
  const sessionIdRef = useRef<string | null>(null);
  const startRecordingRef = useRef<() => Promise<void>>(async () => {});
  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});

  const copy = chatCopy(language);
  const speechLanguage = language === "en" ? "en" : "hi";

  useEffect(() => {
    const native = LANGUAGES.find((item) => item.code === language)?.nativeName ?? language;
    setLangAnnounce(chatCopy(language).languageChanged.replace("{name}", native));
  }, [language]);

  const onLanguageChange = (code: string) => {
    setLanguage(code);
  };

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useEffect(() => {
    const field = inputRef.current;
    if (!field) return;
    field.style.height = "auto";
    field.style.height = `${Math.min(field.scrollHeight, 160)}px`;
  }, [input]);

  useEffect(() => {
    return () => {
      ttsAudioRef.current?.pause();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      if (listenTimerRef.current) window.clearTimeout(listenTimerRef.current);
    };
  }, []);

  const stopSpeaking = useCallback(() => {
    speakGenRef.current += 1;
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current.src = "";
      ttsAudioRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  }, []);

  const browserSpeak = (text: string, lang: string) =>
    new Promise<void>((resolve) => {
      if (!("speechSynthesis" in window)) {
        resolve();
        return;
      }
      const locale = lang === "en" ? "en-IN" : "hi-IN";
      const voices = window.speechSynthesis.getVoices();
      const female = /female|anushka|heera|kalpana|lekha|samantha|moira|zira|susan|karen|veena|nicky|google/i;
      const match =
        voices.find((voice) => voice.lang.toLowerCase().startsWith(locale.toLowerCase()) && female.test(voice.name)) ||
        voices.find((voice) => voice.lang.toLowerCase().startsWith(lang) && female.test(voice.name)) ||
        voices.find((voice) => voice.lang.toLowerCase().startsWith(locale.toLowerCase()));
      if (lang !== "en" && !match) {
        resolve();
        return;
      }
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = locale;
      utterance.pitch = 1.05;
      utterance.rate = 0.92;
      if (match) utterance.voice = match;
      utterance.onend = () => resolve();
      utterance.onerror = () => resolve();
      window.speechSynthesis.speak(utterance);
    });

  const playReply = useCallback(
    async (text: string, lang: string) => {
      const gen = ++speakGenRef.current;
      const chunks = ttsChunks(text);
      if (!chunks.length) return;
      setIsSpeaking(true);
      try {
        for (const chunk of chunks) {
          if (gen !== speakGenRef.current) return;
          try {
            const audioUrl = await synthesizeSpeech(chunk, lang);
            if (gen !== speakGenRef.current) {
              URL.revokeObjectURL(audioUrl);
              return;
            }
            await new Promise<void>((resolve, reject) => {
              const audio = new Audio(audioUrl);
              ttsAudioRef.current = audio;
              audio.onended = () => {
                URL.revokeObjectURL(audioUrl);
                resolve();
              };
              audio.onerror = () => reject(new Error("audio"));
              void audio.play().catch(reject);
            });
          } catch {
            if (gen !== speakGenRef.current) return;
            await browserSpeak(chunk, lang);
          }
        }
      } finally {
        if (gen === speakGenRef.current) setIsSpeaking(false);
      }
    },
    [],
  );

  const sendMessage = async (text: string) => {
    if (!text.trim() || loadingRef.current) return;
    const userMessage: Message = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setVoiceError("");
    loadingRef.current = true;
    setIsLoading(true);

    try {
      const data = (await sendChatMessage(text, sessionIdRef.current || undefined, speechLanguage, {
        ...profileRef.current,
        language: speechLanguage,
        dialect: speechLanguage === "hi" ? dialect : undefined,
      })) as ChatResponse;
      if (data.user_profile) {
        const next = { ...profileRef.current, ...data.user_profile };
        profileRef.current = next;
        setProfile(next);
      }
      if (!sessionIdRef.current) {
        sessionIdRef.current = data.session_id;
        setSessionId(data.session_id);
      }
      void trackActivity({
        kind: "chat",
        title: text.slice(0, 80),
        detail: (data.message || "").slice(0, 160),
        ref: data.session_id,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: data.message,
          timestamp: data.timestamp,
          language: data.response_language,
          schemes: data.schemes,
          suggestedQuestions: data.suggested_questions,
        },
      ]);

      if (voiceLiveRef.current) {
        const spoken = (data.spoken_text || data.message || "").trim();
        if (spoken) {
          const responseLang = data.response_language === "en" ? "en" : "hi";
          await playReply(spoken, responseLang);
        }
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: copy.connectionFailed,
          timestamp: new Date().toISOString(),
        },
      ]);
    } finally {
      loadingRef.current = false;
      setIsLoading(false);
    }
    if (voiceLiveRef.current) scheduleListen();
  };

  sendMessageRef.current = sendMessage;

  const scheduleListen = useCallback(() => {
    if (listenTimerRef.current) window.clearTimeout(listenTimerRef.current);
    listenTimerRef.current = window.setTimeout(() => {
      if (!voiceLiveRef.current || loadingRef.current) return;
      void startRecordingRef.current();
    }, 850);
  }, []);

  const onHeard = useCallback((text: string) => {
    if (!voiceLiveRef.current) return;
    const spoken = text.trim();
    if (!spoken || heardRef.current === spoken) return;
    heardRef.current = spoken;
    setVoiceError("");
    void sendMessageRef.current(spoken);
  }, []);

  const { isRecording, isProcessing, toggleRecording, startRecording, stopRecording } =
    useVoiceInput({
      language: speechLanguage,
      silenceMs: 1600,
      onTranscription: onHeard,
      onError: setVoiceError,
      onMissed: () => {
        if (voiceLiveRef.current && !loadingRef.current) scheduleListen();
      },
      onStateChange: (state) => {
        setVoiceState(state);
        if (state === "recording") heardRef.current = "";
        if (state !== "idle") setVoiceError("");
      },
    });

  startRecordingRef.current = startRecording;

  const endVoice = () => {
    voiceLiveRef.current = false;
    setVoiceLive(false);
    if (listenTimerRef.current) window.clearTimeout(listenTimerRef.current);
    stopSpeaking();
    if (isRecording) stopRecording();
  };

  const startVoice = async () => {
    stopSpeaking();
    voiceLiveRef.current = true;
    setVoiceLive(true);
    setShowTypeBox(false);
    setVoiceError("");
    const greeting = copy.voiceGreeting || "";
    if (greeting && messages.length === 0) {
      setMessages([
        {
          role: "assistant",
          content: greeting,
          timestamp: new Date().toISOString(),
        },
      ]);
      await playReply(greeting, speechLanguage);
    }
    if (voiceLiveRef.current) scheduleListen();
  };

  const onOrbClick = () => {
    if (!voiceLive) {
      void startVoice();
      return;
    }
    if (isSpeaking) {
      stopSpeaking();
      void startRecording();
      return;
    }
    toggleRecording();
  };

  return (
    <div className="flex min-h-[calc(100dvh-7.5rem)] flex-col" lang={language}>
      <p className="sr-only" aria-live="polite" aria-atomic="true">
        {langAnnounce}
      </p>
      <div className="flex items-center justify-between gap-3 pb-4">
        <div>
          <h1 className="page-title text-[1.875rem]">{copy.title}</h1>
          <p className="mt-1 text-sm text-[var(--ink-2)]">
            {sessionId ? `${copy.sessionPrefix} ${sessionId.slice(0, 8)}` : copy.newConversation}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-[var(--ink-2)]">
              <span className="sr-only">{copy.dialectLabel}</span>
              <select
                aria-label={copy.dialectLabel}
                value={dialect}
                onChange={(event) => {
                  setDialect(event.target.value);
                  if (language === "en") setLanguage("hi");
                }}
                className="rounded-full border border-[var(--line)] bg-transparent px-3 py-2 text-sm"
              >
                {DIALECTS.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                  </option>
                ))}
              </select>
            </label>
          <LanguageSelector value={language} onChange={onLanguageChange} compact />
        </div>
      </div>
      {profileBits(profile, language === "hi").length > 0 && (
        <p className="pb-3 text-xs text-[var(--ink-2)]">
          {profileBits(profile, language === "hi").join(" · ")}
        </p>
      )}

      <div className="flex-1 space-y-4 overflow-y-auto pb-32">
        {messages.length === 0 && (
          <div className="mx-auto max-w-xl py-6 text-center">
            <div className="relative mx-auto mb-6 h-40 w-40 overflow-hidden rounded-[1.5rem]">
              <Image
                src="/images/sahay-empty-chat.jpg"
                alt="A notebook and steel tumbler on a public-office desk"
                fill
                className="photo"
              />
            </div>
            <p className="text-lg font-semibold">{copy.emptyHeadline}</p>
            <p className="mt-2 text-sm text-[var(--ink-2)]">{copy.voiceHint}</p>
            <p className="mt-2 text-sm text-[var(--ink-2)]">{copy.profileEmpty}</p>
            <p className="mt-2 text-sm text-[var(--ink-2)]">{copy.emptyBody}</p>
            <div className="mt-6 flex w-full flex-col items-center gap-3">
              <div className="flex gap-2" role="group" aria-label={copy.selectorAria}>
                <button
                  type="button"
                  aria-pressed={speechLanguage === "hi"}
                  onClick={() => setLanguage("hi")}
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    speechLanguage === "hi"
                      ? "border-transparent bg-[var(--cta)] text-[var(--cta-fg)]"
                      : "border-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  हिन्दी
                </button>
                <button
                  type="button"
                  aria-pressed={speechLanguage === "en"}
                  onClick={() => setLanguage("en")}
                  className={`rounded-full border px-3 py-1.5 text-sm ${
                    speechLanguage === "en"
                      ? "border-transparent bg-[var(--cta)] text-[var(--cta-fg)]"
                      : "border-[var(--line)] text-[var(--ink-2)]"
                  }`}
                >
                  English
                </button>
              </div>
              <button
                type="button"
                className={`voice-orb !h-24 !w-24 !min-h-24 !min-w-24 !flex-none ${isProcessing ? "opacity-50" : ""}`}
                aria-pressed={voiceLive && (isRecording || isSpeaking)}
                aria-label={copy.voiceStart}
                onClick={onOrbClick}
                disabled={isProcessing}
              >
                {isProcessing ? (
                  <CircleNotch size={32} className="animate-spin" />
                ) : isRecording ? (
                  <Stop size={32} weight="fill" />
                ) : (
                  <Microphone size={32} />
                )}
              </button>
              <p className="text-sm font-semibold">{copy.voiceStart}</p>
            </div>
            <button
              type="button"
              className="text-xs text-[var(--ink-2)] underline"
              onClick={() => setShowTypeBox(true)}
            >
              {copy.typeInstead}
            </button>
            <div className="mt-6 grid gap-2 text-left">
              {copy.starters.map((text) => (
                <button
                  key={text}
                  type="button"
                  onClick={() => sendMessage(text)}
                  className="glass-thin rounded-2xl px-4 py-3 text-left text-sm"
                >
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}

        {messages.map((message, index) => (
          <div
            key={`${message.timestamp}-${index}`}
            className={`msg-enter flex ${message.role === "user" ? "justify-end" : "justify-start"}`}
            style={{ animationDelay: `${index * 40}ms` }}
          >
            <div
              className={`max-w-[min(42rem,92%)] px-4 py-3 ${
                message.role === "user" ? "bubble-user" : "glass bubble-assistant"
              }`}
            >
              <div className="text-sm leading-7">{renderMessageContent(message.content)}</div>
              {message.schemes && message.schemes.length > 0 && (
                <div className="mt-4 grid gap-2">
                  {dedupeSchemes(message.schemes).map((scheme) => (
                    <div key={scheme.id} className="rounded-2xl border border-[var(--line)] p-3">
                      <div className="flex items-start justify-between gap-3">
                        <p className="font-semibold">{scheme.name}</p>
                        <span className="scheme-chip">{scheme.category}</span>
                      </div>
                      {scheme.benefit_summary && (
                        <p className="mt-2 text-sm text-[var(--ink-2)]">{scheme.benefit_summary}</p>
                      )}
                      {scheme.documents_required && scheme.documents_required.length > 0 && (
                        <div className="mt-3">
                          <p className="text-xs font-semibold uppercase tracking-wide text-[var(--ink-2)]">
                            {copy.documentsHeading}
                          </p>
                          <ul className="mt-1 space-y-1">
                            {scheme.documents_required.slice(0, 8).map((doc: SchemeDocument) => (
                              <li key={doc.name} className="text-sm">
                                {doc.name}
                                {doc.is_mandatory === false ? " (optional)" : ""}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                      {scheme.application_process && (
                        <p className="mt-2 text-sm text-[var(--ink-2)]">{scheme.application_process}</p>
                      )}
                      {scheme.apply_url && (
                        <a
                          href={scheme.apply_url}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-3 inline-flex text-sm font-semibold text-[var(--accent-2)]"
                        >
                          {copy.officialPage}
                        </a>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        ))}

        {isLoading && (
          <div className="flex items-center gap-2 text-sm text-[var(--ink-2)]">
            <CircleNotch size={16} className="animate-spin" />
            {copy.loading}
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {messages.length > 0 && !isLoading && (
        <div className="mb-2 flex flex-wrap gap-2">
          {(messages.filter((message) => message.role === "assistant").at(-1)?.suggestedQuestions || []).map(
            (reply) => (
              <button
                key={reply}
                type="button"
                onClick={() => {
                  if (voiceLive) {
                    void sendMessage(reply);
                    return;
                  }
                  setInput((current) => (current.trim() ? current : reply));
                  inputRef.current?.focus();
                }}
                className="rounded-full border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-left text-xs"
              >
                {reply}
              </button>
            ),
          )}
        </div>
      )}

      {messages.length > 0 && (
        <div className="mt-2 flex w-full flex-col items-center gap-3 pb-4">
          <div className="flex gap-2" role="group" aria-label={copy.selectorAria}>
            <button
              type="button"
              aria-pressed={speechLanguage === "hi"}
              onClick={() => setLanguage("hi")}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                speechLanguage === "hi"
                  ? "border-transparent bg-[var(--cta)] text-[var(--cta-fg)]"
                  : "border-[var(--line)] text-[var(--ink-2)]"
              }`}
            >
              हिन्दी
            </button>
            <button
              type="button"
              aria-pressed={speechLanguage === "en"}
              onClick={() => setLanguage("en")}
              className={`rounded-full border px-3 py-1.5 text-sm ${
                speechLanguage === "en"
                  ? "border-transparent bg-[var(--cta)] text-[var(--cta-fg)]"
                  : "border-[var(--line)] text-[var(--ink-2)]"
              }`}
            >
              English
            </button>
          </div>
          <button
            type="button"
            className={`voice-orb !h-24 !w-24 !min-h-24 !min-w-24 !flex-none ${isProcessing ? "opacity-50" : ""}`}
            aria-pressed={voiceLive && (isRecording || isSpeaking)}
            aria-label={
              voiceLive
                ? isRecording
                  ? copy.stopVoice
                  : copy.voiceSpeakNow
                : copy.voiceStart
            }
            onClick={onOrbClick}
            disabled={isProcessing && !isSpeaking}
          >
            {isProcessing ? (
              <CircleNotch size={32} className="animate-spin" />
            ) : voiceLive && (isRecording || isSpeaking) ? (
              <Stop size={32} weight="fill" />
            ) : (
              <Microphone size={32} />
            )}
          </button>
          <p className="text-sm font-semibold">
            {voiceLive && isSpeaking
              ? copy.voiceReply
              : voiceLive && (isProcessing || voiceState === "transcribing")
                ? copy.transcribing
                : voiceLive && isRecording
                  ? copy.listening
                  : voiceLive && isLoading
                    ? copy.voiceThinking
                    : voiceLive
                      ? copy.voiceLive
                      : copy.voiceStart}
          </p>
          {voiceLive && (
            <button type="button" onClick={endVoice} className="inline-flex items-center gap-1 text-xs underline">
              <PhoneDisconnect size={14} />
              {copy.voiceEnd}
            </button>
          )}
        </div>
      )}

      {(showTypeBox || (!voiceLive && messages.length > 0)) && (
        <form
          onSubmit={(event) => {
            event.preventDefault();
            sendMessage(input);
          }}
          className="composer glass sticky bottom-3 z-20 mt-auto flex items-center gap-2 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
        >
          <textarea
            ref={inputRef}
            value={input}
            rows={1}
            onChange={(event) => setInput(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                sendMessage(input);
              }
            }}
            placeholder={copy.placeholder}
            disabled={isLoading}
            autoComplete="off"
            className="max-h-32 min-h-11 flex-1 resize-none border-0 bg-transparent py-2.5 shadow-none outline-none focus-visible:shadow-none"
          />
          <button
            type="submit"
            disabled={isLoading || !input.trim()}
            className="icon-btn bg-[var(--cta)] text-[var(--cta-fg)] disabled:opacity-40"
            aria-label={copy.send}
          >
            <ArrowUp size={18} />
          </button>
        </form>
      )}
      {voiceLive && !showTypeBox && (
        <button
          type="button"
          className="pb-3 text-center text-xs text-[var(--ink-2)] underline"
          onClick={() => setShowTypeBox(true)}
        >
          {copy.typeInstead}
        </button>
      )}
      {(voiceError || (messages.length === 0 && (isSpeaking || voiceState !== "idle"))) && (
        <div className="px-4 pb-3 text-center text-xs text-[var(--ink-2)]">
          {messages.length === 0 && isSpeaking && (
            <button type="button" onClick={stopSpeaking} className="underline">
              {copy.stopVoice}
            </button>
          )}
          {messages.length === 0 && voiceState !== "idle" && (
            <p>{voiceState === "recording" ? copy.listening : copy.transcribing}</p>
          )}
          {voiceError && <p style={{ color: "var(--err)" }}>{voiceError}</p>}
        </div>
      )}
    </div>
  );
}

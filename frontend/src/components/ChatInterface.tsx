"use client";

import { Fragment, useEffect, useRef, useState } from "react";
import { ArrowUp, CircleNotch } from "@phosphor-icons/react";
import Image from "next/image";
import { ChatMessage, ChatResponse, SchemeCard, SchemeDocument, UserProfile } from "@/types";
import { sendMessage as sendChatMessage, trackActivity } from "@/lib/api";
import { useLanguage } from "./LanguageProvider";
import { chatCopy } from "@/lib/chatCopy";
import { VoiceInputButton, synthesizeSpeech } from "./VoiceInput";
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
  const profileRef = useRef<UserProfile>({});
  const heardRef = useRef("");
  const ttsAudioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const copy = chatCopy(language);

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
    };
  }, []);

  const stopSpeaking = () => {
    if (ttsAudioRef.current) {
      ttsAudioRef.current.pause();
      ttsAudioRef.current = null;
    }
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    setIsSpeaking(false);
  };

  const sendMessage = async (text: string) => {
    if (!text.trim() || isLoading) return;
    const userMessage: Message = {
      role: "user",
      content: text,
      timestamp: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setVoiceError("");
    setIsLoading(true);

    try {
      const speechLanguage = language === "en" ? "en" : "hi";
      const data = (await sendChatMessage(text, sessionId || undefined, speechLanguage, {
        ...profileRef.current,
        language: speechLanguage,
        dialect: speechLanguage === "hi" ? dialect : undefined,
      })) as ChatResponse;
      if (data.user_profile) {
        const next = { ...profileRef.current, ...data.user_profile };
        profileRef.current = next;
        setProfile(next);
      }
      if (!sessionId) setSessionId(data.session_id);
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

      if (data.message) {
        const responseLang = data.response_language || language || "en";
        if (responseLang !== "en") {
          try {
            const audioUrl = await synthesizeSpeech(data.message, responseLang);
            stopSpeaking();
            const audio = new Audio(audioUrl);
            audio.onended = () => setIsSpeaking(false);
            ttsAudioRef.current = audio;
            setIsSpeaking(true);
            await audio.play();
          } catch {
            setIsSpeaking(false);
          }
        } else if ("speechSynthesis" in window) {
          stopSpeaking();
          const utterance = new SpeechSynthesisUtterance(data.message);
          utterance.lang = "en-IN";
          utterance.onstart = () => setIsSpeaking(true);
          utterance.onend = () => setIsSpeaking(false);
          window.speechSynthesis.speak(utterance);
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
      setIsLoading(false);
    }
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

      <div className="flex-1 space-y-4 overflow-y-auto pb-32" aria-live="polite">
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
            <p className="mt-2 text-sm text-[var(--ink-2)]">{copy.profileEmpty}</p>
            <p className="mt-2 text-sm text-[var(--ink-2)]">{copy.emptyBody}</p>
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

      <form
        onSubmit={(event) => {
          event.preventDefault();
          sendMessage(input);
        }}
        className="composer glass sticky bottom-3 z-20 mt-auto flex items-center gap-2 pb-[max(0.4rem,env(safe-area-inset-bottom))]"
      >
        <VoiceInputButton
          language={language === "en" ? "en" : "hi"}
          onTranscription={(text) => {
            const spoken = text.trim();
            if (!spoken || heardRef.current === spoken) return;
            heardRef.current = spoken;
            setInput((current) => (current.trim() ? `${current.trim()} ${spoken}` : spoken));
            setVoiceError("");
            inputRef.current?.focus();
          }}
          onError={setVoiceError}
          onStateChange={(state) => {
            setVoiceState(state);
            if (state === "recording") heardRef.current = "";
            if (state !== "idle") setVoiceError("");
          }}
          size="md"
          idleLabel={copy.speak || "Speak your question"}
          recordingLabel={copy.stopVoice}
        />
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
          placeholder={
            voiceState === "recording"
              ? copy.listening
              : voiceState === "transcribing"
                ? copy.transcribing
                : copy.placeholder
          }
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
      {(isSpeaking || voiceError || voiceState !== "idle") && (
        <div className="px-4 pb-3 text-center text-xs text-[var(--ink-2)]">
          {isSpeaking && (
              <button type="button" onClick={stopSpeaking} className="underline">
                {copy.stopVoice}
              </button>
            )}
            {voiceState !== "idle" && (
              <p>{voiceState === "recording" ? copy.listening : copy.transcribing}</p>
            )}
          {voiceError && <p style={{ color: "var(--err)" }}>{voiceError}</p>}
        </div>
      )}
    </div>
  );
}

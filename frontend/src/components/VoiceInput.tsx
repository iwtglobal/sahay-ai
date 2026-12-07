"use client";

import { CircleNotch, Microphone, Stop } from "@phosphor-icons/react";
import { useState, useRef, useCallback } from "react";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL ||
  (process.env.NEXT_PUBLIC_VERCEL_ENV || process.env.VERCEL
    ? "/api/v1"
    : "http://localhost:8000/api/v1");

type SpeechEngine = "browser" | "cloud";

interface SpeechResult {
  isFinal: boolean;
  [index: number]: { transcript: string };
}

interface BrowserSpeech {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onresult: ((event: { results: ArrayLike<SpeechResult> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
}

function speechCtor(): (new () => BrowserSpeech) | null {
  if (typeof window === "undefined") return null;
  const host = window as Window & {
    SpeechRecognition?: new () => BrowserSpeech;
    webkitSpeechRecognition?: new () => BrowserSpeech;
  };
  return host.SpeechRecognition || host.webkitSpeechRecognition || null;
}

function recorderMime(): { type: string; ext: string } {
  const candidates = [
    "audio/webm;codecs=opus",
    "audio/webm",
    "audio/mp4",
    "audio/ogg;codecs=opus",
  ];
  const type = candidates.find((item) => MediaRecorder.isTypeSupported(item)) || "";
  const ext = type.includes("mp4") ? "m4a" : type.includes("ogg") ? "ogg" : "webm";
  return { type, ext };
}

function detailFrom(error: { detail?: unknown }) {
  if (typeof error.detail === "string") return error.detail;
  return "Transcription failed";
}

function speechLocale(language: string) {
  const map: Record<string, string> = {
    hi: "hi-IN",
    en: "en-IN",
    te: "te-IN",
    ta: "ta-IN",
    bn: "bn-IN",
    mr: "mr-IN",
    gu: "gu-IN",
    kn: "kn-IN",
    ml: "ml-IN",
    pa: "pa-IN",
    or: "or-IN",
  };
  return map[language] || language || "hi-IN";
}

interface UseVoiceInputOptions {
  language: string;
  endpoint?: string;
  engine?: SpeechEngine;
  onTranscription: (text: string) => void;
  onError?: (error: string) => void;
  onStateChange?: (state: "idle" | "recording" | "transcribing") => void;
}

export function useVoiceInput({
  language,
  endpoint = "/voice/transcribe",
  engine = "cloud",
  onTranscription,
  onError,
  onStateChange,
}: UseVoiceInputOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<BrowserSpeech | null>(null);
  const transcriptRef = useRef("");
  const stopRequestedRef = useRef(false);

  const langMap: Record<string, string> = {
    te: "te",
    hi: "hi",
    ta: "ta",
    kn: "kn",
    ml: "ml",
    bn: "bn",
    mr: "mr",
    gu: "gu",
    or: "or",
    pa: "pa",
    en: "en",
  };

  const stopBrowserSpeech = useCallback(() => {
    const rec = speechRef.current;
    if (!rec) return;
    stopRequestedRef.current = true;
    try {
      rec.stop();
    } catch {
      const text = transcriptRef.current.trim();
      transcriptRef.current = "";
      speechRef.current = null;
      setIsRecording(false);
      onStateChange?.("idle");
      if (text) onTranscription(text);
    }
  }, [onStateChange, onTranscription]);

  const startBrowserSpeech = useCallback(() => {
    const Ctor = speechCtor();
    if (!Ctor) {
      onError?.(
        "This browser cannot dictate locally. Use Chrome or Edge, or switch to Sarvam with a valid API key.",
      );
      return false;
    }
    stopRequestedRef.current = false;
    transcriptRef.current = "";
    const rec = new Ctor();
    rec.lang = speechLocale(language);
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (event) => {
      const pieces: string[] = [];
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        if (result.isFinal) pieces.push(result[0].transcript);
      }
      transcriptRef.current = pieces.join(" ").trim();
    };
    rec.onerror = (event) => {
      if (event.error === "aborted" || event.error === "no-speech") return;
      stopRequestedRef.current = true;
      onError?.(
        event.error === "not-allowed"
          ? "Microphone permission was denied."
          : `Could not hear you (${event.error}). Try again.`,
      );
    };
    rec.onend = () => {
      if (!stopRequestedRef.current) {
        try {
          rec.start();
          return;
        } catch {
          /* the browser ended the session */
        }
      }
      const text = transcriptRef.current.trim();
      transcriptRef.current = "";
      speechRef.current = null;
      setIsRecording(false);
      onStateChange?.("idle");
      if (text) onTranscription(text);
    };
    speechRef.current = rec;
    rec.start();
    setIsRecording(true);
    onStateChange?.("recording");
    return true;
  }, [language, onError, onStateChange, onTranscription]);

  const startCloudRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const mime = recorderMime();
      const mediaRecorder = mime.type
        ? new MediaRecorder(stream, { mimeType: mime.type })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = mediaRecorder;
      audioChunksRef.current = [];

      mediaRecorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      mediaRecorder.onstop = async () => {
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        const audioBlob = new Blob(audioChunksRef.current, {
          type: mime.type || "audio/webm",
        });

        if (audioBlob.size < 256) {
          onError?.("Recording was empty. Hold the mic, speak, then tap stop.");
          onStateChange?.("idle");
          return;
        }

        setIsProcessing(true);
        onStateChange?.("transcribing");
        let handedToBrowser = false;

        try {
          const formData = new FormData();
          formData.append("file", audioBlob, `recording.${mime.ext}`);
          formData.append("language", langMap[language] || language);

          const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            method: "POST",
            body: formData,
          });

          if (!response.ok) {
            const error = await response
              .json()
              .catch(() => ({ detail: "Transcription failed" }));
            const detail = detailFrom(error);
            const cloudDown =
              response.status === 401 ||
              response.status === 403 ||
              response.status === 503 ||
              /api key|unavailable|invalid/i.test(detail);
            if (cloudDown && startBrowserSpeech()) {
              handedToBrowser = true;
              onError?.(
                "Cloud speech is unavailable. Speak now, then tap stop.",
              );
              return;
            }
            throw new Error(detail);
          }

          const data = await response.json();
          const text = data.text || data.translated_text;
          if (!text) {
            throw new Error("No speech was recognised. Try again.");
          }
          onTranscription(text);
        } catch (error) {
          console.error("Transcription error:", error);
          const message =
            error instanceof Error
              ? error.message
              : "Failed to transcribe audio. Please try again.";
          onError?.(message);
        } finally {
          setIsProcessing(false);
          if (!handedToBrowser) onStateChange?.("idle");
        }
      };

      mediaRecorder.start(200);
      setIsRecording(true);
      onStateChange?.("recording");
    } catch (error) {
      console.error("Failed to start recording:", error);
      onError?.("Failed to access microphone. Please check permissions.");
      onStateChange?.("idle");
    }
  }, [language, endpoint, onTranscription, onError, onStateChange, startBrowserSpeech]);

  const startRecording = useCallback(async () => {
    if (engine === "browser") {
      if (!startBrowserSpeech()) {
        await startCloudRecording();
      }
      return;
    }
    try {
      const response = await fetch(`${API_BASE_URL}/voice/status`);
      if (response.ok) {
        const data = await response.json();
        if (!data.cloud) {
          if (!startBrowserSpeech()) await startCloudRecording();
          return;
        }
      }
    } catch {
      if (startBrowserSpeech()) return;
    }
    await startCloudRecording();
  }, [engine, startBrowserSpeech, startCloudRecording]);

  const stopRecording = useCallback(() => {
    if (speechRef.current) {
      stopBrowserSpeech();
      return;
    }
    if (mediaRecorderRef.current && isRecording) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      onStateChange?.("transcribing");
    }
  }, [isRecording, onStateChange, stopBrowserSpeech]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      void startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  return {
    isRecording,
    isProcessing,
    toggleRecording,
    startRecording,
    stopRecording,
  };
}

interface VoiceInputButtonProps {
  language: string;
  endpoint?: string;
  engine?: SpeechEngine;
  onTranscription: (text: string) => void;
  onError?: (error: string) => void;
  onStateChange?: (state: "idle" | "recording" | "transcribing") => void;
  size?: "sm" | "md" | "lg";
  idleLabel?: string;
  recordingLabel?: string;
}

export function VoiceInputButton({
  language,
  endpoint,
  engine,
  onTranscription,
  onError,
  onStateChange,
  size = "md",
  idleLabel = "Speak to fill the selected field",
  recordingLabel = "Stop recording",
}: VoiceInputButtonProps) {
  const { isRecording, isProcessing, toggleRecording } = useVoiceInput({
    language,
    endpoint,
    engine,
    onTranscription,
    onError,
    onStateChange,
  });

  const iconSize = size === "lg" ? 22 : 18;

  return (
    <button
      type="button"
      onClick={toggleRecording}
      disabled={isProcessing}
      className={`voice-orb ${isProcessing ? "opacity-50" : ""}`}
      aria-pressed={isRecording}
      aria-label={isRecording ? recordingLabel : idleLabel}
    >
      {isProcessing ? (
        <CircleNotch size={iconSize} className="animate-spin" />
      ) : isRecording ? (
        <Stop size={iconSize} weight="fill" />
      ) : (
        <Microphone size={iconSize} />
      )}
    </button>
  );
}

interface AudioPlayerProps {
  src: string;
  language?: string;
  autoPlay?: boolean;
}

export function AudioPlayer({
  src,
  language = "en-IN",
  autoPlay = false,
}: AudioPlayerProps) {
  const audioRef = useRef<HTMLAudioElement>(null);

  const handlePlay = () => {
    audioRef.current?.play();
  };

  return (
    <div className="flex items-center gap-2">
      <audio ref={audioRef} src={src} lang={language} autoPlay={autoPlay} />
      <button
        onClick={handlePlay}
        className="p-2 bg-white border border-slate-200 text-slate-500 hover:text-slate-700 rounded-lg transition-colors"
        title="Play Audio"
      >
        <svg
          className="w-4 h-4"
          fill="none"
          stroke="currentColor"
          viewBox="0 0 24 24"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z"
          />
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
      </button>
    </div>
  );
}

export async function synthesizeSpeech(
  text: string,
  language: string,
): Promise<string> {
  const langMap: Record<string, string> = {
    te: "te",
    hi: "hi",
    ta: "ta",
    kn: "kn",
    ml: "ml",
    bn: "bn",
    mr: "mr",
    gu: "gu",
    pa: "pa",
    or: "or",
    en: "en",
  };

  const langCode = langMap[language] || "en";

  const formData = new FormData();
  formData.append("text", text);
  formData.append("language", langCode);

  const response = await fetch(`${API_BASE_URL}/voice/speak`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    throw new Error("TTS failed");
  }

  const blob = await response.blob();
  return URL.createObjectURL(blob);
}

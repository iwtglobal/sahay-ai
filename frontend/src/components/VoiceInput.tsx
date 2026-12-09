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

function hasArabicScript(text: string) {
  return /[\u0600-\u06FF]/.test(text);
}

async function toDevanagari(text: string, language: string) {
  if (!text || language === "en" || !hasArabicScript(text)) return text;
  try {
    const formData = new FormData();
    formData.append("text", text);
    formData.append("language", language || "hi");
    const response = await fetch(`${API_BASE_URL}/voice/normalize-script`, {
      method: "POST",
      body: formData,
    });
    if (!response.ok) return text;
    const data = await response.json();
    return data.text || text;
  } catch {
    return text;
  }
}

function pcmRms(samples: Uint8Array) {
  let sum = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const centered = (samples[i] - 128) / 128;
    sum += centered * centered;
  }
  return Math.sqrt(sum / samples.length);
}

function writeWav(pcm: Float32Array, sampleRate: number) {
  const bytes = new ArrayBuffer(44 + pcm.length * 2);
  const view = new DataView(bytes);
  const write = (offset: number, text: string) => {
    for (let i = 0; i < text.length; i += 1) view.setUint8(offset + i, text.charCodeAt(i));
  };
  write(0, "RIFF");
  view.setUint32(4, 36 + pcm.length * 2, true);
  write(8, "WAVE");
  write(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  write(36, "data");
  view.setUint32(40, pcm.length * 2, true);
  let offset = 44;
  for (let i = 0; i < pcm.length; i += 1) {
    const sample = Math.max(-1, Math.min(1, pcm[i]));
    view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
    offset += 2;
  }
  return new Blob([bytes], { type: "audio/wav" });
}

async function toMonoWav(blob: Blob) {
  const ctx = new AudioContext();
  try {
    const decoded = await ctx.decodeAudioData(await blob.arrayBuffer());
    const rate = 16000;
    const frames = Math.max(1, Math.floor(decoded.duration * rate));
    const offline = new OfflineAudioContext(1, frames, rate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return writeWav(rendered.getChannelData(0), rate);
  } finally {
    void ctx.close();
  }
}

interface UseVoiceInputOptions {
  language: string;
  endpoint?: string;
  engine?: SpeechEngine;
  onTranscription: (text: string) => void;
  onError?: (error: string) => void;
  onStateChange?: (state: "idle" | "recording" | "transcribing") => void;
  /** Called when a listen turn ended with no usable speech. */
  onMissed?: () => void;
  /** End the turn after this much silence (ms). 0 keeps tap-to-stop. */
  silenceMs?: number;
  maxMs?: number;
}

export function useVoiceInput({
  language,
  endpoint = "/voice/transcribe",
  engine = "cloud",
  onTranscription,
  onError,
  onStateChange,
  onMissed,
  silenceMs = 0,
  maxMs = 20000,
}: UseVoiceInputOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const speechRef = useRef<BrowserSpeech | null>(null);
  const transcriptRef = useRef("");
  const stopRequestedRef = useRef(false);
  const vadCleanupRef = useRef<(() => void) | null>(null);
  const silenceTimerRef = useRef<number | null>(null);
  const busyRef = useRef(false);

  const clearVad = () => {
    vadCleanupRef.current?.();
    vadCleanupRef.current = null;
    if (silenceTimerRef.current) {
      window.clearInterval(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
  };

  const langMap: Record<string, string> = {
    te: "te",
    hi: "hi",
    marwari: "hi",
    mewari: "hi",
    dhundhari: "hi",
    harauti: "hi",
    shekhawati: "hi",
    bagri: "hi",
    wagdi: "hi",
    mewati: "hi",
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
    clearVad();
    stopRequestedRef.current = true;
    try {
      rec.stop();
    } catch {
      const text = transcriptRef.current.trim();
      transcriptRef.current = "";
      speechRef.current = null;
      setIsRecording(false);
      busyRef.current = false;
      onStateChange?.("idle");
      if (text) {
        void toDevanagari(text, language).then(onTranscription);
      } else {
        onMissed?.();
      }
    }
  }, [language, onMissed, onStateChange, onTranscription]);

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
    clearVad();
    const rec = new Ctor();
    rec.lang = speechLocale(language);
    rec.continuous = true;
    rec.interimResults = true;
    const startedAt = Date.now();
    let lastHeard = Date.now();
    rec.onresult = (event) => {
      const finals: string[] = [];
      let interim = "";
      for (let i = 0; i < event.results.length; i += 1) {
        const result = event.results[i];
        const piece = result[0]?.transcript || "";
        if (result.isFinal) finals.push(piece);
        else interim = piece;
      }
      transcriptRef.current = [...finals, interim].filter(Boolean).join(" ").trim();
      if (transcriptRef.current) lastHeard = Date.now();
    };
    if (silenceMs > 0) {
      silenceTimerRef.current = window.setInterval(() => {
        if (Date.now() - lastHeard >= silenceMs && transcriptRef.current) {
          stopRequestedRef.current = true;
          try {
            rec.stop();
          } catch {
            /* already stopped */
          }
        }
        if (Date.now() - startedAt >= maxMs) {
          stopRequestedRef.current = true;
          try {
            rec.stop();
          } catch {
            /* already stopped */
          }
        }
      }, 200);
    }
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
      if (!stopRequestedRef.current && silenceMs <= 0) {
        try {
          rec.start();
          return;
        } catch {
          /* the browser ended the session */
        }
      }
      clearVad();
      const text = transcriptRef.current.trim();
      transcriptRef.current = "";
      speechRef.current = null;
      setIsRecording(false);
      busyRef.current = false;
      onStateChange?.("idle");
      if (text) {
        void toDevanagari(text, language).then(onTranscription);
      } else {
        onMissed?.();
      }
    };
    speechRef.current = rec;
    rec.start();
    setIsRecording(true);
    onStateChange?.("recording");
    return true;
  }, [language, maxMs, onError, onMissed, onStateChange, onTranscription, silenceMs]);

  const startCloudRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
          channelCount: 1,
        },
      });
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
        clearVad();
        mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;

        const audioBlob = new Blob(audioChunksRef.current, {
          type: mime.type || "audio/webm",
        });

        if (audioBlob.size < 256) {
          onError?.(
            silenceMs > 0
              ? "I did not catch that. Please speak again."
              : "Recording was empty. Hold the mic, speak, then tap stop.",
          );
          busyRef.current = false;
          onStateChange?.("idle");
          onMissed?.();
          return;
        }

        setIsProcessing(true);
        onStateChange?.("transcribing");
        let handedToBrowser = false;

        try {
          let upload = audioBlob;
          let filename = `recording.${mime.ext}`;
          try {
            upload = await toMonoWav(audioBlob);
            filename = "recording.wav";
          } catch {
            upload = audioBlob;
          }
          const formData = new FormData();
          formData.append("file", upload, filename);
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
          const text = (data.text || data.translated_text || "").trim();
          if (!text) {
            throw new Error("No speech was recognised. Try again.");
          }
          onTranscription(await toDevanagari(text, language));
        } catch (error) {
          console.error("Transcription error:", error);
          const message =
            error instanceof Error
              ? error.message
              : "Failed to transcribe audio. Please try again.";
          onError?.(message);
          onMissed?.();
        } finally {
          setIsProcessing(false);
          if (!handedToBrowser) {
            busyRef.current = false;
            onStateChange?.("idle");
          }
        }
      };

      mediaRecorder.start(250);
      setIsRecording(true);
      onStateChange?.("recording");

      if (silenceMs > 0) {
        const audioContext = new AudioContext();
        await audioContext.resume();
        const source = audioContext.createMediaStreamSource(stream);
        const analyser = audioContext.createAnalyser();
        analyser.fftSize = 1024;
        source.connect(analyser);
        const samples = new Uint8Array(analyser.fftSize);
        const startedAt = Date.now();
        const ignoreUntil = startedAt + 450;
        let noise = 0.018;
        let noiseFrames = 0;
        let speechMs = 0;
        let heard = false;
        let lastLoud = Date.now();
        let frame = 0;
        const poll = () => {
          analyser.getByteTimeDomainData(samples);
          const rms = pcmRms(samples);
          const now = Date.now();
          if (now < ignoreUntil) {
            noise = noise * 0.85 + rms * 0.15;
            frame = window.requestAnimationFrame(poll);
            return;
          }
          if (noiseFrames < 18) {
            noise = Math.max(0.01, (noise * noiseFrames + rms) / (noiseFrames + 1));
            noiseFrames += 1;
          }
          const gate = Math.max(0.02, noise * 2.6);
          if (rms > gate) {
            speechMs += 16;
            lastLoud = now;
            if (speechMs >= 240) heard = true;
          }
          if (heard && now - lastLoud >= silenceMs) {
            if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
            return;
          }
          if (now - startedAt >= maxMs) {
            if (mediaRecorder.state !== "inactive") mediaRecorder.stop();
            return;
          }
          frame = window.requestAnimationFrame(poll);
        };
        frame = window.requestAnimationFrame(poll);
        vadCleanupRef.current = () => {
          window.cancelAnimationFrame(frame);
          void audioContext.close();
        };
      }
    } catch (error) {
      console.error("Failed to start recording:", error);
      busyRef.current = false;
      onError?.("Failed to access microphone. Please check permissions.");
      onStateChange?.("idle");
    }
  }, [
    language,
    endpoint,
    onTranscription,
    onError,
    onMissed,
    onStateChange,
    startBrowserSpeech,
    silenceMs,
    maxMs,
  ]);

  const startRecording = useCallback(async () => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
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
    } catch {
      busyRef.current = false;
    }
  }, [engine, startBrowserSpeech, startCloudRecording]);

  const stopRecording = useCallback(() => {
    clearVad();
    if (speechRef.current) {
      stopBrowserSpeech();
      return;
    }
    if (mediaRecorderRef.current && isRecording) {
      if (mediaRecorderRef.current.state !== "inactive") {
        mediaRecorderRef.current.stop();
      }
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

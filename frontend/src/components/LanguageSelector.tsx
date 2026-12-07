"use client";

import { CaretDown, Check } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { chatCopy } from "@/lib/chatCopy";

const LANGUAGES = [
  { code: "en", name: "English", nativeName: "English" },
  { code: "hi", name: "Hindi", nativeName: "हिंदी" },
  { code: "te", name: "Telugu", nativeName: "తెలుగు" },
  { code: "ta", name: "Tamil", nativeName: "தமிழ்" },
  { code: "kn", name: "Kannada", nativeName: "ಕನ್ನಡ" },
  { code: "ml", name: "Malayalam", nativeName: "മലയാളം" },
  { code: "bn", name: "Bengali", nativeName: "বাংলা" },
  { code: "mr", name: "Marathi", nativeName: "मराठी" },
  { code: "gu", name: "Gujarati", nativeName: "ગુજરાતી" },
  { code: "or", name: "Odia", nativeName: "ଓଡ଼ିଆ" },
  { code: "pa", name: "Punjabi", nativeName: "ਪੰਜਾਬੀ" },
];

interface LanguageSelectorProps {
  value: string;
  onChange: (language: string) => void;
  showNativeNames?: boolean;
  compact?: boolean;
}

export function LanguageSelector({
  value,
  onChange,
  compact = false,
}: LanguageSelectorProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const current = LANGUAGES.find((lang) => lang.code === value) || LANGUAGES[0];

  useEffect(() => {
    const onPointer = (event: MouseEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onPointer);
    return () => document.removeEventListener("mousedown", onPointer);
  }, []);

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        className="icon-btn min-w-[4.5rem] gap-1 px-3"
        style={{ width: "auto" }}
        aria-label={chatCopy(value).selectorAria}
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((state) => !state)}
      >
        <span className="text-sm font-semibold">
          {compact ? current.code.toUpperCase() : current.nativeName}
        </span>
        <CaretDown size={12} />
      </button>
      {open && (
        <div className="lang-menu glass" role="listbox" aria-label="Languages">
          {LANGUAGES.map((lang) => (
            <button
              key={lang.code}
              type="button"
              role="option"
              className="lang-option"
              aria-selected={lang.code === value}
              onClick={() => {
                onChange(lang.code);
                document.documentElement.lang = lang.code;
                setOpen(false);
              }}
            >
              <span>
                <span className="block text-sm">{lang.nativeName}</span>
                <span className="block text-xs text-[var(--ink-2)]">{lang.name}</span>
              </span>
              {lang.code === value && <Check size={16} />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export { LANGUAGES };

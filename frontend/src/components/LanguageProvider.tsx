"use client";

import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { LANGUAGES } from "./LanguageSelector";

const LANG_KEY = "sahay-chat-lang";

type LocaleContextValue = {
  language: string;
  setLanguage: (code: string) => void;
};

const LocaleContext = createContext<LocaleContextValue>({
  language: "en",
  setLanguage: () => undefined,
});

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState("en");

  useEffect(() => {
    const stored = window.localStorage.getItem(LANG_KEY);
    if (stored && LANGUAGES.some((item) => item.code === stored)) {
      setLanguageState(stored);
      document.documentElement.lang = stored;
    }
  }, []);

  const setLanguage = (code: string) => {
    setLanguageState(code);
    window.localStorage.setItem(LANG_KEY, code);
    document.documentElement.lang = code;
  };

  const value = useMemo(() => ({ language, setLanguage }), [language]);

  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

export function useLanguage() {
  return useContext(LocaleContext);
}

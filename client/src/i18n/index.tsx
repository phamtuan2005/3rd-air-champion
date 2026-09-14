import { isLanguage, type Language } from "@tilearn/shared";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { MESSAGES, type Messages } from "./messages";

const STORAGE_KEY = "tilearn.language";

/**
 * The language a first visit starts in: the one the student chose before, or
 * German when the browser prefers German, or English.
 */
export function initialLanguage(): Language {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isLanguage(saved)) return saved;
  } catch {
    // Storage can be blocked (private windows, strict settings); fall through.
  }
  const preferred = navigator.languages?.length ? navigator.languages : [navigator.language];
  return preferred.some((l) => l?.toLowerCase().startsWith("de")) ? "de" : "en";
}

interface LanguageContextValue {
  language: Language;
  setLanguage: (language: Language) => void;
  t: Messages;
  /** Formats a stored ISO date the way the student's language writes dates. */
  date: (iso: string) => string;
  dateTime: (iso: string) => string;
  number: (n: number) => string;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

// Read by the API client. Kept here and set during render, not in an effect:
// React runs the pages' effects (which fetch) before this provider's effects,
// so a value set in an effect would reach the first requests too late.
let activeLanguage: Language = "en";

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>(initialLanguage);
  activeLanguage = language;

  useEffect(() => {
    // Screen readers pick their pronunciation from this, and the browser its
    // hyphenation and spell-checking.
    document.documentElement.lang = language;
    try {
      localStorage.setItem(STORAGE_KEY, language);
    } catch {
      // Not remembered, but the switch still works for this visit.
    }
  }, [language]);

  const value = useMemo<LanguageContextValue>(() => {
    const t = MESSAGES[language];
    return {
      language,
      setLanguage,
      t,
      date: (iso) => new Date(iso).toLocaleDateString(t.locale),
      dateTime: (iso) => new Date(iso).toLocaleString(t.locale),
      number: (n) => n.toLocaleString(t.locale),
    };
  }, [language]);

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage(): LanguageContextValue {
  const value = useContext(LanguageContext);
  if (!value) throw new Error("useLanguage must be used inside LanguageProvider");
  return value;
}

/** For code outside React, such as the API client, which sends it to the server. */
export function currentLanguage(): Language {
  return activeLanguage;
}

export { MESSAGES };

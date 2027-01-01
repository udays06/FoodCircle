import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { translate, LANGUAGES } from '../i18n/translations';

const LANG_KEY = 'foodcircle_lang';
const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLangState] = useState(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
    } catch {
      // ignore storage errors
    }
    return 'en';
  });

  useEffect(() => {
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
    try {
      localStorage.setItem(LANG_KEY, lang);
    } catch {
      // ignore storage errors
    }
  }, [lang]);

  const setLang = useCallback((next) => {
    if (LANGUAGES.some((l) => l.code === next)) {
      setLangState(next);
    }
  }, []);

  const t = useCallback((key) => translate(lang, key), [lang]);

  return (
    <I18nContext.Provider value={{ lang, setLang, t, languages: LANGUAGES }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    return { lang: 'en', setLang: () => {}, t: (k) => translate('en', k), languages: LANGUAGES };
  }
  return ctx;
}

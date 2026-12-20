import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { translations, Language } from '../i18n/translations';

export type TFunction = (key: string, variablesOrDefault?: Record<string, string | number> | string) => string;

interface LanguageContextType {
  language: Language;
  setLanguage: (lang: Language) => void;
  t: TFunction;
}

const LanguageContext = createContext<LanguageContextType | undefined>(undefined);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [language, setLanguageState] = useState<Language>(() => {
    const saved = localStorage.getItem('app_language');
    return (saved as Language) || 'es';
  });

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
    localStorage.setItem('app_language', lang);
  }, []);

  const t: TFunction = useCallback((key, variablesOrDefault) => {
    let text = (translations[language] as any)[key] || (translations['es'] as any)[key];

    if (!text && typeof variablesOrDefault === 'string') {
      text = variablesOrDefault;
    } else if (!text) {
      text = key;
    }

    if (typeof variablesOrDefault === 'object' && variablesOrDefault !== null) {
      Object.keys(variablesOrDefault).forEach(varKey => {
        if (typeof text === 'string') {
          text = text.replace(new RegExp(`{{${varKey}}}`, 'g'), String(variablesOrDefault[varKey]));
        }
      });
    }

    return text;
  }, [language]);

  useEffect(() => {
    document.documentElement.lang = language === 'en' ? 'en-GB' : (language === 'es' ? 'es-ES' : language);
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t]);

  return (
    <LanguageContext.Provider value={value}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (context === undefined) {
    throw new Error('useLanguage must be used within a LanguageProvider');
  }
  return context;
}

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';

export default function CookieNotice() {
  const { language } = useLanguage();
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    try {
      const consented = localStorage.getItem('alpine_cookie_consent');
      if (consented !== 'true') {
        const timer = setTimeout(() => setIsVisible(true), 1200);
        return () => clearTimeout(timer);
      }
    } catch {
      // LocalStorage unavailable
    }
  }, []);

  const handleAccept = () => {
    try {
      localStorage.setItem('alpine_cookie_consent', 'true');
    } catch {
      // Fallback
    }
    setIsVisible(false);
  };

  if (!isVisible) return null;

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 30 }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
          className="fixed bottom-24 sm:bottom-6 left-3 right-3 sm:left-auto sm:right-6 sm:max-w-md z-[120] bg-surface-container-high/95 backdrop-blur-md border border-outline-variant/30 rounded-2xl p-4 shadow-2xl text-on-surface text-xs space-y-2.5 shadow-black/20"
        >
          <div className="flex items-start gap-2.5">
            <span className="material-symbols-outlined text-primary text-xl shrink-0 mt-0.5">cookie</span>
            <div className="space-y-1">
              <p className="font-bold text-primary text-xs">
                {language === 'es' ? 'Almacenamiento Local y Privacidad' : 'Local Storage & Privacy'}
              </p>
              <p className="text-on-surface-variant leading-relaxed text-[11px]">
                {language === 'es'
                  ? 'Alpine Tracker utiliza exclusivamente almacenamiento técnico local (sesión, caché offline e idioma) estrictamente necesario para el funcionamiento del logbook deportivo. No usamos cookies publicitarias ni rastreadores de terceros.'
                  : 'Alpine Tracker solely uses strictly necessary local storage (session, offline cache & preferences) for the sports logbook functionality. We use zero advertising or tracking cookies.'}
              </p>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-outline-variant/15">
            <Link
              to="/cookies"
              onClick={() => setIsVisible(false)}
              className="text-primary font-bold underline hover:text-primary-dark text-[11px]"
            >
              {language === 'es' ? 'Más información' : 'Learn more'}
            </Link>
            <button
              type="button"
              onClick={handleAccept}
              className="px-4 py-1.5 rounded-xl bg-primary text-on-primary font-bold text-xs hover:brightness-110 active:scale-95 transition-all shadow-xs cursor-pointer"
            >
              {language === 'es' ? 'Entendido' : 'Got it'}
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

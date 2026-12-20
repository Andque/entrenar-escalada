import { useNavigate } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import { useEffect, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { useLanguage } from '../contexts/LanguageContext';

export default function Login() {
  const { user, signIn, enterOfflineMode } = useAuth();
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [showTroubleshooting, setShowTroubleshooting] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  const hasCachedSession = () => {
    try {
      return !!localStorage.getItem('alpine_cached_user');
    } catch {
      return false;
    }
  };

  useEffect(() => {
    if (user) {
      navigate('/', { replace: true });
    }
  }, [user, navigate]);

  const handleSignIn = async () => {
    setIsLoggingIn(true);
    setLoginError(null);
    try {
      await signIn();
      // If it reaches here, sign in initiated (popup opening or success)
      setTimeout(() => setIsLoggingIn(false), 3000);
    } catch (error: any) {
      console.error("Login failed", error);
      setIsLoggingIn(false);
      if (error.message === 'cancelled') {
        // User cancelled, just restore the button
        return;
      } else if (error.message === 'unauthorized-domain') {
        setLoginError(t('loginErrorNetwork'));
      } else if (error.message === 'popup-blocked') {
        setLoginError(t('loginErrorPopup'));
        setShowTroubleshooting(true);
      } else if (error.message?.startsWith('native-auth-error:')) {
        const rawDetail = error.message.replace('native-auth-error:', '');
        let detailedMessage = rawDetail;
        
        if (rawDetail.includes('Something went wrong') || rawDetail.includes('10')) {
            detailedMessage = "Error 10/Something went wrong: Tu SHA-1 no coincide en Firebase o falta el google-services.json. Revisa las credenciales de Android en la consola de Firebase. Detalle original: " + rawDetail;
        }

        setLoginError(`${t('loginErrorNative')} ${detailedMessage}`);
        setShowTroubleshooting(true);
      } else {
         // Generic fallback or AI studio specific error
        setLoginError(t('loginErrorGeneric'));
        setShowTroubleshooting(true);
      }
    }
  };

  const isNative = Capacitor.isNativePlatform();

  return (
    <div className="alpine-login bg-background flex flex-col items-center justify-center overflow-y-auto">
      <motion.div 
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="alpine-panel alpine-login-panel login-entry w-full max-w-md flex flex-col items-start text-left"
      >
        <div className="alpine-login-mark flex items-center justify-center mb-5" aria-hidden="true">
          <span className="material-symbols-outlined text-[30px]">landscape</span>
        </div>

        <h1 className="screen-title text-on-surface mb-2">
          {t('alpineTracker')}
        </h1>
        <p className="text-on-surface-variant mb-6 leading-relaxed">
          {t('alpineTrackerDesc')}
        </p>
        
        <div className="w-full space-y-4">
          <button 
            onClick={handleSignIn}
            disabled={isLoggingIn}
            className="w-full alpine-control bg-primary text-on-primary px-4 py-3 rounded-lg font-bold flex items-center justify-center gap-3 hover:brightness-110 active:scale-[0.99] disabled:opacity-70 transition-colors relative overflow-hidden"
          >
            {isLoggingIn ? (
              <div className="flex items-center gap-3">
                <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                <span>{t('connecting')}</span>
              </div>
            ) : (
              <>
                <img src="https://www.gstatic.com/firebasejs/ui/2.0.0/images/auth/google.svg" alt="" className="w-6 h-6 bg-surface-container-lowest rounded-full p-1" />
                <span>{t('signInWithGoogle')}</span>
              </>
            )}
          </button>

          {hasCachedSession() && (
            <button 
              type="button"
              onClick={enterOfflineMode}
              className="w-full bg-surface-container-high hover:bg-surface-container-highest text-on-surface py-3.5 px-5 rounded-2xl font-bold flex items-center justify-center gap-2 border border-outline-variant/40 active:scale-[0.98] transition-all text-sm shadow-sm"
            >
              <span className="material-symbols-outlined text-lg text-primary">cloud_off</span>
              <span>{language === 'es' ? 'Acceder en Modo Offline (Sesión guardada)' : 'Access in Offline Mode (Saved session)'}</span>
            </button>
          )}

          {loginError && (
            <div role="alert" className="bg-red-50 text-red-600 dark:bg-red-900/30 dark:text-red-400 p-4 rounded-xl text-sm font-medium border border-red-200 dark:border-red-900/50 mt-4">
              {loginError}
            </div>
          )}

          <button 
            type="button"
            onClick={() => setShowTroubleshooting(!showTroubleshooting)}
            aria-expanded={showTroubleshooting}
            aria-controls="login-troubleshooting"
            className="alpine-control text-primary text-sm font-semibold hover:underline flex items-center justify-center gap-1 mx-auto py-2"
          >
            <span className="material-symbols-outlined text-lg" aria-hidden="true">help</span>
            {t('loginTrouble')}
          </button>
        </div>

        <AnimatePresence>
          {showTroubleshooting && (
            <motion.div 
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              id="login-troubleshooting"
              className="login-help overflow-hidden w-full text-left mt-6"
            >
              <div className="bg-surface-container-high p-5 rounded-2xl border border-outline-variant/50 space-y-4 text-sm">
                <h3 className="font-bold text-primary flex items-center gap-2">
                  <span className="material-symbols-outlined text-lg">info</span>
                  {t('troubleshootingGuide')}
                </h3>
                <ul className="space-y-3 text-on-surface-variant">
                  <li className="flex gap-3">
                    <span className="font-bold text-primary">1.</span>
                    <span>{t('troubleshootingStep1')}</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-bold text-primary">2.</span>
                    <span>{t('troubleshootingStep2')}</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-bold text-primary">3.</span>
                    <span>{t('troubleshootingStep3')}</span>
                  </li>
                  <li className="flex gap-3">
                    <span className="font-bold text-primary">4.</span>
                    <span>{t('troubleshootingStep4')}</span>
                  </li>
                </ul>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

      </motion.div>

      {isNative && (
        <div className="mt-8 text-center max-w-xs">
          <p className="text-xs text-on-surface-variant/70 italic">
            {t('loginQuote')}
          </p>
        </div>
      )}
    </div>
  );
}

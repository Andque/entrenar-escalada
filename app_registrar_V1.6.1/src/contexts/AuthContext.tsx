import { createContext, useContext, useEffect, useState, useCallback, useMemo, ReactNode } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { motion, AnimatePresence } from 'motion/react';
import { auth, signInWithGoogle, logOut, getRedirectResult } from '../firebase';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { Capacitor } from '@capacitor/core';

interface CachedUserData {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
  emailVerified: boolean;
}

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isOfflineMode: boolean;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
  enterOfflineMode: () => void;
}

export const AuthContext = createContext<AuthContextType | undefined>(undefined);

const CACHED_USER_KEY = 'alpine_cached_user';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => {
    try {
      const cached = localStorage.getItem(CACHED_USER_KEY);
      return cached ? (JSON.parse(cached) as User) : (auth.currentUser || null);
    } catch {
      return auth.currentUser || null;
    }
  });
  const [loading, setLoading] = useState(true);
  const [showOfflineOption, setShowOfflineOption] = useState(false);
  const [isOfflineMode, setIsOfflineMode] = useState(false);

  const hasCachedSession = (): boolean => {
    try {
      return !!localStorage.getItem(CACHED_USER_KEY);
    } catch {
      return false;
    }
  };

  const saveUserToCache = (u: User) => {
    try {
      const userData: CachedUserData = {
        uid: u.uid,
        email: u.email,
        displayName: u.displayName,
        photoURL: u.photoURL,
        emailVerified: u.emailVerified
      };
      localStorage.setItem(CACHED_USER_KEY, JSON.stringify(userData));
    } catch (e) {
      console.warn("Could not cache user in localStorage:", e);
    }
  };

  const handleEnterOffline = useCallback(() => {
    try {
      const cached = localStorage.getItem(CACHED_USER_KEY);
      if (cached) {
        const parsed = JSON.parse(cached) as User;
        setUser(parsed);
      }
    } catch (e) {
      console.warn("Error reading cached user:", e);
    }
    setIsOfflineMode(true);
    setLoading(false);
  }, []);

  useEffect(() => {
    let isMounted = true;

    // Fast check: If device is completely offline and we have cached user, load immediately!
    if (!navigator.onLine && hasCachedSession()) {
      try {
        const cached = localStorage.getItem(CACHED_USER_KEY);
        if (cached && isMounted) {
          setUser(JSON.parse(cached) as User);
          setIsOfflineMode(true);
          setLoading(false);
        }
      } catch (e) {}
    }

    // Check for redirect result on mount (crucial for Capacitor)
    const checkRedirect = async () => {
      try {
        const result = await getRedirectResult(auth);
        if (result?.user && isMounted) {
          setUser(result.user);
          saveUserToCache(result.user);
          setLoading(false);
        }
      } catch (error: any) {
        console.error("Error handling redirect result", error);
        if (error.code === 'auth/missing-or-invalid-nonce') {
          console.warn("Missing initial state detected. Retrying...");
        }
      }
    };

    checkRedirect();

    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
      if (!isMounted) return;
      if (authUser) {
        setUser(authUser);
        saveUserToCache(authUser);
        setLoading(false);
      } else {
        // If explicitly no user and not forced offline
        const hadCache = hasCachedSession();
        if (!hadCache) {
          setUser(null);
          setLoading(false);
        } else {
          // If we had a cached user and auth reported null (e.g. offline token check failure),
          // keep cached user if network is flaky
          if (!navigator.onLine) {
            try {
              const cached = localStorage.getItem(CACHED_USER_KEY);
              if (cached) {
                setUser(JSON.parse(cached) as User);
              }
            } catch (e) {}
          } else {
            setUser(null);
          }
          setLoading(false);
        }
      }
    });

    // Show offline / retry option after 2.5 seconds if slow or few data
    const timer = setTimeout(() => {
      if (isMounted) {
        setShowOfflineOption(true);
      }
    }, 2500);

    return () => {
      isMounted = false;
      unsubscribe();
      clearTimeout(timer);
    };
  }, []);

  const handleRetry = () => {
    window.location.reload();
  };

  const handleSignIn = useCallback(async () => {
    await signInWithGoogle();
  }, []);

  const handleSignOut = useCallback(async () => {
    try {
      localStorage.removeItem(CACHED_USER_KEY);
    } catch (e) {}
    setUser(null);
    setIsOfflineMode(false);
    if (Capacitor.isNativePlatform()) {
      try {
        await GoogleAuth.signOut();
      } catch (e) {
        console.warn("Failed to sign out of GoogleAuth natively", e);
      }
    }
    await logOut();
  }, []);

  const contextValue = useMemo(() => ({
    user,
    loading,
    isOfflineMode,
    signIn: handleSignIn,
    signOut: handleSignOut,
    enterOfflineMode: handleEnterOffline,
  }), [user, loading, isOfflineMode, handleSignIn, handleSignOut, handleEnterOffline]);

  return (
    <AuthContext.Provider value={contextValue}>
      {loading ? (
        <div className="fixed inset-0 bg-background flex flex-col items-center justify-center p-6 text-center z-50 overflow-y-auto">
          <motion.div 
            animate={{ 
              scale: [1, 1.08, 1],
              rotate: [0, 4, -4, 0]
            }}
            transition={{ repeat: Infinity, duration: 3 }}
            className="w-20 h-20 alpine-gradient rounded-[1.75rem] flex items-center justify-center mb-6 shadow-2xl"
          >
            <span className="material-symbols-outlined text-on-primary text-4xl">landscape</span>
          </motion.div>
          
          <h2 className="text-2xl font-black text-primary font-headline tracking-tighter uppercase mb-2">
            Alpine Tracker
          </h2>
          
          <div className="mb-4 flex items-center justify-center" role="status" aria-label="Cargando sesión">
            <div aria-hidden="true" className="w-6 h-6 border-2 border-primary/25 border-t-primary rounded-full animate-spin" />
          </div>

          <p className="text-xs text-on-surface-variant max-w-xs leading-relaxed">
            Preparando tu próxima aventura...
          </p>

          <AnimatePresence>
            {showOfflineOption && (
              <motion.div
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
                className="mt-8 space-y-3 w-full max-w-xs"
              >
                <div className="flex items-center justify-center gap-2 bg-amber-500/10 text-amber-700 dark:text-amber-400 px-3.5 py-2 rounded-xl text-xs font-semibold border border-amber-500/20">
                  <span className="material-symbols-outlined text-sm">signal_cellular_alt_1_bar</span>
                  <span>Conexión débil o sin datos</span>
                </div>

                {hasCachedSession() ? (
                  <button 
                    onClick={handleEnterOffline}
                    className="w-full py-3.5 px-4 bg-primary text-on-primary rounded-2xl font-bold shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 text-sm"
                  >
                    <span className="material-symbols-outlined text-lg">cloud_off</span>
                    <span>Abrir en Modo Offline</span>
                  </button>
                ) : (
                  <p className="text-[11px] text-on-surface-variant/80 px-2 leading-relaxed">
                    No se detecta sesión previa guardada. Conéctate a internet para el primer inicio de sesión.
                  </p>
                )}

                <button 
                  onClick={handleRetry}
                  className="w-full py-2.5 px-4 bg-surface-container-high text-on-surface rounded-xl font-semibold active:scale-95 transition-all flex items-center justify-center gap-1.5 text-xs border border-outline-variant/30"
                >
                  <span className="material-symbols-outlined text-base">rotate_right</span>
                  <span>Reintentar Conexión</span>
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ) : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

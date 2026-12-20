import React, { Component, ReactNode, useEffect, useState, ErrorInfo, Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useNavigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ActivitiesProvider } from './contexts/ActivitiesContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { motion, AnimatePresence, MotionConfig } from 'motion/react';
import Layout from './components/Layout';
import ScrollToTop from './components/ScrollToTop';
import { App as CapApp } from '@capacitor/app';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { NavigationBar } from '@capgo/capacitor-navigation-bar';
import { checkFirestoreQuotaError } from './utils/firestoreError';
import { getAbsoluteApiUrl, OFFICIAL_WEB_URL, getSafePostMessageOrigin } from './utils/networkUtils';
import { fetchWithAuth } from './utils/apiAuth';
import { triggerImpact, initGlobalHaptics } from './utils/haptics';
import { useModalBackHandler } from './hooks/useModalBackHandler';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';

const lazyWithRetry = <T extends React.ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 3,
  interval = 400
) => {
  return lazy(async () => {
    for (let i = 0; i < retries; i++) {
      try {
        return await factory();
      } catch (error: any) {
        const isLastAttempt = i === retries - 1;
        const errorMsg = String(error?.message || error);
        const isChunkError =
          errorMsg.includes('Failed to fetch dynamically imported module') ||
          errorMsg.includes('Importing a module script failed') ||
          errorMsg.includes('error loading dynamically imported module');

        if (!isLastAttempt) {
          console.warn(`Retry ${i + 1}/${retries} for module import:`, errorMsg);
          await new Promise(resolve => setTimeout(resolve, interval * (i + 1)));
        } else {
          if (isChunkError) {
            const reloadKey = 'chunk_reload_count';
            const count = parseInt(sessionStorage.getItem(reloadKey) || '0', 10);
            if (count < 2) {
              sessionStorage.setItem(reloadKey, String(count + 1));
              window.location.reload();
              return new Promise<{ default: T }>(() => {});
            }
          }
          throw error;
        }
      }
    }
    return await factory();
  });
};

const Dashboard = lazyWithRetry(() => import('./pages/Dashboard'));
const Planned = lazyWithRetry(() => import('./pages/Planned'));
const Stats = lazyWithRetry(() => import('./pages/Stats'));
const MapPage = lazyWithRetry(() => import('./pages/MapPage'));
const LogActivity = lazyWithRetry(() => import('./pages/LogActivity'));
const ActivityDetail = lazyWithRetry(() => import('./pages/ActivityDetail'));
const Settings = lazyWithRetry(() => import('./pages/Settings'));
const Gear = lazyWithRetry(() => import('./pages/Gear'));
const Library = lazyWithRetry(() => import('./pages/Library'));
const Login = lazyWithRetry(() => import('./pages/Login'));
const StravaDebugPage = import.meta.env.DEV ? lazyWithRetry(() => import('./pages/StravaDebugPage')) : (() => null);
const PrivacyCenter = lazyWithRetry(() => import('./pages/PrivacyCenter'));
const LegalDocs = lazyWithRetry(() => import('./pages/LegalDocs'));
const DeleteAccountPublic = lazyWithRetry(() => import('./pages/DeleteAccountPublic'));

const LoadingFallback = () => (
  <div className="flex justify-center items-center h-screen bg-background z-50">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
  </div>
);


interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  declare readonly props: Readonly<ErrorBoundaryProps>;
  public state: ErrorBoundaryState = { hasError: false, error: null };

  constructor(props: ErrorBoundaryProps) {
    super(props);
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error("Uncaught error:", error, errorInfo);
  }

  render() {
    const { hasError, error } = this.state;
    const { children } = this.props;

    if (hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-surface-container-lowest p-6 text-center">
          <div className="max-w-md">
            <span className="material-symbols-outlined text-6xl text-error mb-4">error</span>
            <h1 className="text-2xl font-black text-primary mb-2">
              {error?.message.includes('dynamically imported module') 
                ? "Actualizando componentes..."
                : "Algo ha salido mal"}
            </h1>
            <p className="text-on-surface-variant mb-6">
              {error?.message.includes('{"error":') 
                ? "Error de permisos en la base de datos. Por favor, contacta con soporte."
                : error?.message.includes('dynamically imported module')
                ? "Se ha detectado una nueva versión de los componentes. Pulsa en recargar para continuar."
                : "Ha ocurrido un error inesperado en la aplicación."}
            </p>
            <button 
              onClick={() => window.location.reload()}
              className="bg-primary text-on-primary px-6 py-3 rounded-xl font-bold"
            >
              Recargar Aplicación
            </button>
          </div>
        </div>
      );
    }

    return children;
  }
}

function BackButtonHandler() {
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    let isMounted = true;
    let activeListener: any = null;

    const initListener = async () => {
      const listener = await CapApp.addListener('backButton', ({ canGoBack }) => {
        // Dispatch a custom event to allow components to intercept hardware back (e.g. close modals)
        const event = new CustomEvent('appBackButton', { cancelable: true });
        const defaultPrevented = !window.dispatchEvent(event);

        if (defaultPrevented) {
          // A component handled the back button (like closing a modal), do not navigate
          return;
        }

        // Trigger haptics feedback matching on-screen back clicks
        triggerImpact('light');

        const isMainTab = ['/', '/planned', '/stats', '/map'].includes(location.pathname);

        if ((isMainTab || location.pathname === '/login') && location.search === '') {
          if (location.pathname === '/' || location.pathname === '/login') {
            // If we are at root or login and no modals are open, minimize the app
            CapApp.exitApp();
          } else {
            // If we are on another main tab, go back to the dashboard
            navigate('/', { replace: true });
          }
        } else {
          if (location.pathname === '/stats' && new URLSearchParams(location.search).get('type')) {
            navigate('/stats', { replace: true });
            return;
          }
          const currentFullPath = location.pathname + location.search;
          const prevPath = sessionStorage.getItem('prevPath');
          if (prevPath && prevPath !== currentFullPath && !prevPath.includes('/login')) {
            navigate(prevPath, { replace: true });
          } else {
            // Fallbacks if directly loaded (no history)
            if (location.pathname.startsWith('/gear') || location.pathname.startsWith('/library') || location.pathname === '/privacy' || location.pathname === '/strava-debug') {
              navigate('/settings', { replace: true });
            } else if (
              location.pathname.startsWith('/privacy-policy') ||
              location.pathname.startsWith('/terms') ||
              location.pathname.startsWith('/cookies') ||
              location.pathname.startsWith('/legal')
            ) {
              navigate('/privacy', { replace: true });
            } else {
              navigate('/', { replace: true });
            }
          }
        }
      });

      if (!isMounted) {
        listener.remove();
      } else {
        activeListener = listener;
      }
    };

    initListener();

    return () => {
      isMounted = false;
      if (activeListener) {
        activeListener.remove();
      }
    };
  }, [navigate, location]);

  return null;
}

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-surface-container-lowest">
        <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"></div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

function ThemeManager() {
  useEffect(() => {
    // Initialize GoogleAuth to prevent native crash on signOut if signIn was never called
    if (Capacitor.isNativePlatform()) {
      try {
        GoogleAuth.initialize({
          clientId: '491308593467-3k8ogv1ntlkpio56j01l4196867tigns.apps.googleusercontent.com',
          scopes: ['profile', 'email'],
          grantOfflineAccess: true,
        });
      } catch (e) {
        console.warn('GoogleAuth init failed in ThemeManager', e);
      }
    }

    const applyTheme = async () => {
      const savedTheme = localStorage.getItem('darkMode');
      const isDark = savedTheme !== null 
        ? savedTheme === 'true' 
        : window.matchMedia('(prefers-color-scheme: dark)').matches;
        
      const root = document.documentElement;
      
      if (isDark) {
        root.classList.add('dark');
        root.style.colorScheme = 'dark';
      } else {
        root.classList.remove('dark');
        root.style.colorScheme = 'light';
      }

      // Update meta theme-color
      const metaThemeColor = document.querySelector('meta[name="theme-color"]');
      if (metaThemeColor) {
        metaThemeColor.setAttribute('content', isDark ? '#0d141f' : '#f2f5f8');
      }

      if (!Capacitor.isNativePlatform()) return;

      // Capacitor Status Bar
      try {
        await StatusBar.show();
        await StatusBar.setOverlaysWebView({ overlay: true });
        if (isDark) {
          await StatusBar.setStyle({ style: Style.Dark }); // Light text for dark bg
        } else {
          await StatusBar.setStyle({ style: Style.Light }); // Dark text for light bg
        }
      } catch (e) {
        // Ignore errors on web/non-capacitor
      }

      // Capacitor Navigation Bar
      try {
        if (isDark) {
          await NavigationBar.setNavigationBarColor({ color: '#0d141f', darkButtons: false });
        } else {
          await NavigationBar.setNavigationBarColor({ color: '#f2f5f8', darkButtons: true });
        }
      } catch (e) {
        // Ignore errors on web/non-capacitor
      }
    };
    
    applyTheme();
    
    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleSystemThemeChange = () => {
      if (localStorage.getItem('darkMode') === null) {
        applyTheme();
      }
    };

    // Initialize global haptics delegator for native-like tactile feel across mobile touches
    const cleanupHaptics = initGlobalHaptics();

    window.addEventListener('storage', applyTheme);
    window.addEventListener('theme-change', applyTheme);
    mediaQuery.addEventListener('change', handleSystemThemeChange);
    
    return () => {
      cleanupHaptics();
      window.removeEventListener('storage', applyTheme);
      window.removeEventListener('theme-change', applyTheme);
      mediaQuery.removeEventListener('change', handleSystemThemeChange);
    };
  }, []);
  return null;
}

function AppRoutes() {
  const navigate = useNavigate();
  const { language } = useLanguage();
  const { user } = useAuth();
  const [importedGpx, setImportedGpx] = useState<{ content: string, fileName: string } | null>(null);
  const [deepLinkError, setDeepLinkError] = useState<string | null>(null);
  const [gpxValidationError, setGpxValidationError] = useState<string | null>(null);

  // Ensure hardware/gesture back buttons always close open modals instead of navigating away
  useModalBackHandler(importedGpx !== null, () => setImportedGpx(null), { id: 'app-imported-gpx' });
  useModalBackHandler(gpxValidationError !== null, () => setGpxValidationError(null), { id: 'app-gpx-error' });

  useEffect(() => {
    if (deepLinkError) {
      const timer = setTimeout(() => {
        setDeepLinkError(null);
      }, 10000); // Auto-hide after 10s
      return () => clearTimeout(timer);
    }
  }, [deepLinkError]);

  useEffect(() => {
    const handleDeepLinkErrorEvent = (e: Event) => {
      const errDetail = (e as CustomEvent).detail;
      if (errDetail) {
        setDeepLinkError(errDetail);
      }
    };
    window.addEventListener('show-deep-link-error', handleDeepLinkErrorEvent);
    return () => window.removeEventListener('show-deep-link-error', handleDeepLinkErrorEvent);
  }, []);

  useEffect(() => {
    const syncPendingStravaOnAuth = async () => {
      if (user) {
        const pending = localStorage.getItem('pending_strava_tokens');
        if (pending) {
          try {
            const params = JSON.parse(pending);
            const { doc, setDoc } = await import('firebase/firestore');
            const { db } = await import('./firebase');
            const settingsRef = doc(db, 'settings', user.uid);
            await setDoc(settingsRef, {
              stravaConfig: {
                accessToken: params.accessToken,
                refreshToken: params.refreshToken,
                expiresAt: Number(params.expiresAt),
                athleteId: params.athleteId ? Number(params.athleteId) : null,
                athleteName: params.athleteName || null,
                customClientId: params.customClientId || null,
                customClientSecret: params.customClientSecret || null,
                connectedAt: new Date().toISOString()
              }
            }, { merge: true });
            console.log("Successfully synchronized pending Strava tokens from localStorage for user:", user.uid);
            localStorage.removeItem('pending_strava_tokens');
            window.dispatchEvent(new CustomEvent('strava-connected-natively'));
          } catch (err) {
            console.error("Error synchronizing pending Strava credentials on auth load:", err);
          }
        }
      }
    };
    syncPendingStravaOnAuth();
  }, [user]);

  useEffect(() => {
    const handleRejection = (event: PromiseRejectionEvent) => {
      checkFirestoreQuotaError(event.reason);
    };

    window.addEventListener('unhandledrejection', handleRejection);
    return () => {
      window.removeEventListener('unhandledrejection', handleRejection);
    };
  }, []);

  useEffect(() => {
    if (window.location.href && (window.location.href.includes('code=') || window.location.href.includes('strava/callback') || window.location.href.includes('accessToken='))) {
      localStorage.setItem('last_strava_returned_url', window.location.href);
      window.dispatchEvent(new CustomEvent('strava-url-received', { detail: window.location.href }));
    }

    const handleUrlOpen = async (event: any) => {
      const url = event.url;
      if (!url) return;

      if (url.includes('code=') || url.includes('strava') || url.includes('accessToken=')) {
        localStorage.setItem('last_strava_returned_url', url);
        window.dispatchEvent(new CustomEvent('strava-url-received', { detail: url }));
      }

      const decodedUrl = decodeURIComponent(url);
      const lowerUrl = decodedUrl.toLowerCase();

      try {
        // Universal Deep Link / App Interception Logger (specifically for mobile diagnostics)
        const rawLogs = localStorage.getItem('app_deep_link_logs');
        const logs = rawLogs ? JSON.parse(rawLogs) : [];
        
        // Parse search/query params if any
        let params: any = {};
        try {
          const urlObj = new URL(url);
          urlObj.searchParams.forEach((val, key) => {
            params[key] = val;
          });
        } catch (e) {
          // Fallback parser if custom schemes crash standard URL parser
          const queryPart = url.split('?')[1] || '';
          if (queryPart) {
            queryPart.split('&').forEach((pair: string) => {
              const eqIdx = pair.indexOf('=');
              if (eqIdx !== -1) {
                const k = pair.substring(0, eqIdx);
                const v = pair.substring(eqIdx + 1);
                params[decodeURIComponent(k)] = decodeURIComponent(v || '');
              } else if (pair) {
                params[decodeURIComponent(pair)] = '';
              }
            });
          }
        }

        const logEntry = {
          id: Date.now() + Math.random().toString(36).substr(2, 5),
          timestamp: new Date().toISOString(),
          originalUrl: url,
          decodedUrl,
          parsedParams: params,
          isGpx: lowerUrl.endsWith('.gpx') || lowerUrl.includes('.gpx') || url.startsWith('content://') || url.startsWith('file://'),
          status: 'intercepted',
          userAgent: navigator.userAgent
        };

        logs.unshift(logEntry);
        if (logs.length > 55) logs.pop();
        localStorage.setItem('app_deep_link_logs', JSON.stringify(logs));

        // Let's check if there's an error parameter in the deep link redirect
        if (params.error) {
          const rawErr = decodeURIComponent(params.error).replace(/\+/g, ' ');
          setDeepLinkError(rawErr);
        }

        const hasAuthParams = !!(params.accessToken || params.refreshToken || params.code || params.state);

        // Let's check if the intercepted deep link parameters contain Strava auth tokens
        let authSavePromise = Promise.resolve();
        
        if (params.accessToken && params.refreshToken && params.expiresAt) {
          // Never store sensitive tokens in plain text in localStorage
          localStorage.removeItem('pending_strava_tokens');
          
          let resolvedBackend = params.backendUrl || OFFICIAL_WEB_URL;
          if (resolvedBackend.includes('ais-dev-') && Capacitor.isNativePlatform()) {
            resolvedBackend = resolvedBackend.replace('ais-dev-', 'ais-pre-');
          }
          localStorage.setItem('strava_backend_url', resolvedBackend);
          console.log("Deep link auto-saved active backend URL:", resolvedBackend);
          
          let targetUid = user?.uid;
          if (!targetUid && params.state) {
            targetUid = params.state.split(':::')[0];
          }

          if (targetUid) {
            authSavePromise = (async () => {
              try {
                const { doc, setDoc } = await import('firebase/firestore');
                const { db } = await import('./firebase');
                const settingsRef = doc(db, 'settings', targetUid);
                await setDoc(settingsRef, {
                  lastDetectedBackendUrl: resolvedBackend,
                  stravaConfig: {
                    accessToken: params.accessToken,
                    refreshToken: params.refreshToken,
                    expiresAt: Number(params.expiresAt),
                    athleteId: params.athleteId ? Number(params.athleteId) : null,
                    athleteName: params.athleteName || null,
                    customClientId: params.customClientId || null,
                    customClientSecret: params.customClientSecret || null,
                    connectedAt: new Date().toISOString()
                  }
                }, { merge: true });
                console.log("Successfully auto-saved newly intercepted Strava credentials in App.tsx for user:", targetUid);
                localStorage.removeItem('pending_strava_tokens');
                window.dispatchEvent(new CustomEvent('strava-connected-natively'));
                if (window.opener && window.opener !== window) {
                  const safeOrigin = getSafePostMessageOrigin();
                  window.opener.postMessage({ type: 'STRAVA_AUTH_SUCCESS', tokens: params }, safeOrigin);
                  window.close();
                }
              } catch (fsErr) {
                console.error("Failed to automatically document Strava credentials inside App.tsx:", fsErr);
              }
            })();
          }
        } else if (params.code && params.state) {
          authSavePromise = (async () => {
            const codeKey = `strava_code_handled_${params.code}`;
            if (sessionStorage.getItem(codeKey) || localStorage.getItem(codeKey)) {
              console.log("Strava authorization code already handled previously, skipping duplicate code exchange:", params.code);
              return;
            }
            sessionStorage.setItem(codeKey, 'true');
            localStorage.setItem(codeKey, 'true');

            let targetUid = user?.uid;
            if (!targetUid && params.state) {
              targetUid = params.state.split(':::')[0];
            }

            try {
              const targetUrl = getAbsoluteApiUrl(`/api/auth/strava/callback?code=${params.code}&state=${encodeURIComponent(params.state)}&format=json`);
              console.log("Exchanging Strava authorization code via backend:", targetUrl);
              
              const res = await fetch(targetUrl, {
                headers: { 'Accept': 'application/json' }
              });
              
              let data: any = null;

              if (res.ok) {
                const responseData = await res.json();
                if (responseData.success) {
                  data = responseData.tokens || responseData;
                }
              }

              // Fallback: If code exchange failed or returned unparsed, query poll endpoint for cached tokens
              if (!data && targetUid) {
                try {
                  const pollRes = await fetchWithAuth(getAbsoluteApiUrl(`/api/auth/strava/poll/${targetUid}`));
                  if (pollRes.ok) {
                    const pollData = await pollRes.json();
                    if (pollData && pollData.success) {
                      data = pollData.tokens || pollData;
                      console.log("Retrieved cached Strava tokens from backend poll fallback:", data);
                    }
                  }
                } catch (_) {}
              }

              if (data && targetUid) {
                const { doc, setDoc } = await import('firebase/firestore');
                const { db } = await import('./firebase');
                const settingsRef = doc(db, 'settings', targetUid);
                const encAccess = data.encryptedAccessToken || null;
                const encRefresh = data.encryptedRefreshToken || null;
                const stravaConfigData: any = {
                  status: 'connected',
                  connected: true,
                  expiresAt: data.expiresAt || null,
                  athleteId: data.athleteId || null,
                  athleteName: data.athleteName || null,
                  customClientId: data.customClientId || null,
                  customClientSecret: data.customClientSecret || null,
                  connectedAt: new Date().toISOString()
                };
                if (encAccess) stravaConfigData.encryptedAccessToken = encAccess;
                if (encRefresh) stravaConfigData.encryptedRefreshToken = encRefresh;
                if (data.accessToken) stravaConfigData.accessToken = data.accessToken;
                if (data.refreshToken) stravaConfigData.refreshToken = data.refreshToken;

                await setDoc(settingsRef, {
                  stravaConfig: stravaConfigData
                }, { merge: true });
                console.log("Strava credentials successfully saved to settings for user:", targetUid);
                localStorage.setItem('last_received_strava_params', JSON.stringify({
                  ...data,
                  source: 'backend_exchange',
                  receivedAt: new Date().toISOString()
                }));

                window.dispatchEvent(new CustomEvent('strava-connected-natively'));
                if (window.opener && window.opener !== window) {
                  window.opener.postMessage({ type: 'STRAVA_AUTH_SUCCESS', tokens: data }, getSafePostMessageOrigin());
                  window.close();
                }
              }
            } catch (err: any) {
              console.warn("Direct Strava code exchange notice:", err.message);
              if (window.opener && window.opener !== window) {
                try { window.close(); } catch (e) {}
              }
            }
          })();
        }

        // Dispatch an event to reactively update Settings page UI if it is current active
        window.dispatchEvent(new CustomEvent('deep-link-log-updated'));

        // Identify target path from the deep link URL (e.g. com.alpinetracker.app://settings -> /settings)
        let targetPath = '';
        try {
          const urlObj = new URL(url);
          targetPath = urlObj.pathname || '';
          if (!targetPath && urlObj.host) {
            targetPath = '/' + urlObj.host;
          }
        } catch (e) {
          const withoutScheme = url.replace(/^[a-zA-Z0-9.-]+:\/\//, '');
          const pathPart = withoutScheme.split('?')[0];
          if (pathPart) {
            targetPath = '/' + pathPart;
          }
        }

        // Clean deep link target path
        if (targetPath) {
          if (targetPath.endsWith('/') && targetPath.length > 1) {
            targetPath = targetPath.slice(0, -1);
          }
          if (!targetPath.startsWith('/')) {
            targetPath = '/' + targetPath;
          }
        }

        // List of valid routes we support navigating to
        const validRoutes = ['/settings', '/planned', '/stats', '/map', '/log', '/gear', '/library'];
        const isValidRoute = validRoutes.includes(targetPath);

        if (isValidRoute) {
          if (hasAuthParams) {
            // We have auth parameters (e.g. accessToken/refreshToken/code or state).
            // To prevent 'fetch'/race-condition errors in targets like Settings while the handshake/Firestore save is still in flight,
            // we chain the navigation flow until AFTER the credentials save promise resolves completely,
            // and add a minor warm-up delay for the Firestore session/state to fully propagate/settle.
            console.log(`Deep link has auth codes. Delaying navigation to ${targetPath} until handshake completes to prevent fetch race conditions.`);
            authSavePromise.then(() => {
              setTimeout(() => {
                navigate(targetPath);
              }, 600); // 600ms grace period to let Firestore/auth cache settle
            });
          } else {
            // No auth parameters in URL: safe to trigger immediate navigation flow
            navigate(targetPath);
          }
        }
      } catch (logErr: any) {
        console.error("Failed to write to app_deep_link_logs or process deep link:", logErr);
        setDeepLinkError(logErr.message || String(logErr));
      }

      if (lowerUrl.endsWith('.gpx') || lowerUrl.includes('.gpx') || lowerUrl.startsWith('content://') || lowerUrl.startsWith('file://')) {
        try {
          const { Filesystem } = await import('@capacitor/filesystem');
          const fileResult = await Filesystem.readFile({
            path: url
          });

          let content = '';
          if (typeof fileResult.data === 'string') {
            content = fileResult.data;
            if (!content.trim().startsWith('<')) {
              try {
                const binString = atob(content);
                content = new TextDecoder().decode(Uint8Array.from(binString, m => m.charCodeAt(0)));
              } catch (b64err) {
                try {
                  content = atob(content);
                } catch (err2) {}
              }
            }
          }

          if (!content || !content.trim()) {
            setGpxValidationError(
              language === 'es' 
                ? 'El archivo GPX importado está vacío y no contiene datos legibles.' 
                : 'The imported GPX file is empty and contains no readable data.'
            );
            return;
          }

          // Let's check for basic GPX identifiers before trying to parse
          const hasGpxTag = content.includes('<gpx') || content.includes('<trk') || content.includes('<rte') || content.includes('<wpt');
          if (!hasGpxTag) {
            setGpxValidationError(
              language === 'es' 
                ? 'El archivo importado no contiene una estructura GPX válida (etiqueta <gpx> no encontrada).' 
                : 'The imported file does not contain a valid GPX structure (<gpx> tag not found).'
            );
            return;
          }

          // Parse XML to check if it represents valid XML and has actual point/coordinates data
          let isValidXml = true;
          let xmlDoc: Document | null = null;
          try {
            const parser = new DOMParser();
            xmlDoc = parser.parseFromString(content, "text/xml");
            const isParserError = xmlDoc.getElementsByTagName("parsererror").length > 0;
            if (isParserError) {
              isValidXml = false;
            }
          } catch (e) {
            isValidXml = false;
          }

          if (!isValidXml || !xmlDoc) {
            setGpxValidationError(
              language === 'es' 
                ? 'El archivo GPX está corrupto o tiene una estructura XML malformada.' 
                : 'The GPX file is corrupted or contains a malformed XML structure.'
            );
            return;
          }

          // Check if there are physical track points, waypoints or routes inside:
          const trkpts = xmlDoc.getElementsByTagName("trkpt");
          const wpts = xmlDoc.getElementsByTagName("wpt");
          const rtepts = xmlDoc.getElementsByTagName("rtept");

          if (trkpts.length === 0 && wpts.length === 0 && rtepts.length === 0) {
            setGpxValidationError(
              language === 'es' 
                ? 'El archivo GPX no contiene ningún punto de track, waypoint o coordenadas utilizables para registrar la ruta.' 
                : 'The GPX file does not contain any trackpoints, waypoints or usable coordinates to map the route.'
            );
            return;
          }

          let fileName = 'Ruta GPX';
          const parts = decodedUrl.split('/');
          const last = parts[parts.length - 1];
          if (last) {
            const cleaned = last.split('?')[0];
            if (cleaned.toLowerCase().includes('.gpx')) {
              fileName = cleaned;
            }
          }
          setImportedGpx({ content, fileName });
        } catch (err: any) {
          console.error("Error reading deep linked GPX file:", err);
          setGpxValidationError(
            language === 'es'
              ? `No se pudo leer el archivo de ruta GPX: ${err.message || err}`
              : `Unable to read the GPX route file: ${err.message || err}`
          );
        }
      }
    };

    const handler = CapApp.addListener('appUrlOpen', handleUrlOpen);

    // Deep Link Cold-Start Support: Check if the application was launched using a custom scheme URL or intent on startup
    CapApp.getLaunchUrl().then((launchUrl) => {
      if (launchUrl && launchUrl.url) {
        console.log("App cold-started with deep link URL:", launchUrl.url);
        handleUrlOpen(launchUrl);
      } else if (window.location.search.includes('code=') || window.location.search.includes('accessToken=') || window.location.search.includes('error=')) {
        handleUrlOpen({ url: window.location.href });
        if (window.history && window.history.replaceState) {
          const newUrl = window.location.pathname;
          window.history.replaceState(window.history.state, document.title, newUrl);
        }
      }
    });

    return () => {
      handler.then(h => h.remove());
    };
  }, []);

  return (
    <>
      <ThemeManager />
      <ScrollToTop />
      <BackButtonHandler />
      <Suspense fallback={<LoadingFallback />}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/delete-account" element={<DeleteAccountPublic />} />
          <Route element={<Layout />}>
            <Route path="/privacy-policy" element={<LegalDocs initialTab="privacy" />} />
            <Route path="/terms" element={<LegalDocs initialTab="terms" />} />
            <Route path="/cookies" element={<LegalDocs initialTab="cookies" />} />
            <Route path="/legal" element={<LegalDocs />} />
          </Route>
          <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
            <Route index element={<Dashboard />} />
            <Route path="planned" element={<Planned />} />
            <Route path="stats" element={<Stats />} />
            <Route path="map" element={<MapPage />} />
            <Route path="log" element={<LogActivity />} />
            <Route path="activity/:id" element={<ActivityDetail />} />
            <Route path="settings" element={<Settings />} />
            <Route path="privacy" element={<PrivacyCenter />} />
            <Route path="gear" element={<Gear />} />
            <Route path="library" element={<Library />} />
            {import.meta.env.DEV && <Route path="debug" element={<StravaDebugPage />} />}
            {import.meta.env.DEV && <Route path="debug/strava" element={<StravaDebugPage />} />}
          </Route>
        </Routes>
      </Suspense>

      <AnimatePresence>
        {importedGpx && (
          <div 
            className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setImportedGpx(null);
            }}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 50 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 50 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-container-lowest w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-outline-variant/10 text-center"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center">
                  <span className="material-symbols-outlined">explore</span>
                </div>
                <h3 className="text-lg font-black text-primary flex-1 mx-2 text-left truncate">
                  {importedGpx.fileName}
                </h3>
              </div>
              
              <p className="text-on-surface-variant text-xs text-left mb-6 leading-relaxed">
                {language === 'es' ? '¡Ruta GPX recibida! ¿Quieres iniciar y registrar una nueva actividad con este recorrido?' : 
                 language === 'fr' ? 'Parcours GPX reçu ! Voulez-vous démarrer et enregistrer une nouvelle activité avec cet itinéraire ?' :
                 'GPX Track Received! Would you like to start and log a new activity utilizing this route?'}
              </p>

              <div className="flex gap-3">
                <button 
                  onClick={() => setImportedGpx(null)}
                  className="flex-1 bg-surface-container border border-outline-variant/30 hover:bg-surface-container-high text-on-surface font-bold py-3 px-4 rounded-2xl active:scale-[0.98] transition-all text-xs"
                >
                  {language === 'es' ? 'Cancelar' : language === 'fr' ? 'Annuler' : 'Cancel'}
                </button>
                <button 
                  onClick={() => {
                    const gpx = importedGpx;
                    setImportedGpx(null);
                    // Pass it through react-router state to /log
                    navigate('/log', { state: { importedGpxContent: gpx.content, importedGpxFileName: gpx.fileName } });
                  }}
                  className="flex-1 bg-primary text-on-primary font-bold py-3 px-4 rounded-2xl active:scale-[0.98] transition-all hover:brightness-105 text-xs flex items-center justify-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-sm">add_circle</span>
                  {language === 'es' ? 'Importar' : language === 'fr' ? 'Importer' : 'Import'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {gpxValidationError && (
          <div 
            className="fixed inset-0 z-[300] flex items-end sm:items-center justify-center p-4 bg-black/60 backdrop-blur-sm pointer-events-auto"
            onClick={(e) => {
              if (e.target === e.currentTarget) setGpxValidationError(null);
            }}
          >
            <motion.div 
              initial={{ opacity: 0, scale: 0.9, y: 50 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.9, y: 50 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-surface-container-lowest w-full max-w-sm rounded-3xl p-5 shadow-2xl border border-outline-variant/10 text-center"
            >
              <div className="flex justify-between items-center mb-4">
                <div className="w-10 h-10 rounded-full bg-error/10 text-error flex items-center justify-center">
                  <span className="material-symbols-outlined text-red-500">warning</span>
                </div>
                <h3 className="text-lg font-black text-error flex-1 mx-2 text-left truncate">
                  {language === 'es' ? 'Archivo GPX Inválido' : 'Invalid GPX File'}
                </h3>
              </div>
              
              <p className="text-on-surface-variant text-xs text-left mb-6 leading-relaxed font-semibold">
                {gpxValidationError}
              </p>

              <div className="flex">
                <button 
                  onClick={() => setGpxValidationError(null)}
                  className="flex-1 bg-primary text-on-primary font-bold py-3 px-4 rounded-2xl active:scale-[0.98] transition-all hover:brightness-105 text-xs flex items-center justify-center gap-1.5"
                >
                  {language === 'es' ? 'Entendido' : language === 'fr' ? 'Compris' : 'Understood'}
                </button>
              </div>
            </motion.div>
          </div>
        )}
        {deepLinkError && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -20, scale: 0.95 }}
            className="fixed top-4 left-4 right-4 md:left-auto md:right-4 md:max-w-md z-[350] bg-error/95 text-error-container backdrop-blur-md p-4 rounded-2xl shadow-xl border border-error/20 flex gap-3 items-start"
          >
            <span className="material-symbols-outlined shrink-0 text-red-500 bg-red-500/10 p-2 rounded-xl">warning</span>
            <div className="flex-1 min-w-0">
              <h4 className="text-xs font-black uppercase tracking-wider text-red-700 dark:text-red-400">
                {language === 'es' ? 'Error de Conexión de Enlace' : 'Deep Link Connection Error'}
              </h4>
              <p className="text-xs font-semibold text-on-error mt-0.5 whitespace-pre-wrap break-all leading-normal text-left">
                {deepLinkError}
              </p>
              <p className="text-[9px] text-on-error/80 font-medium mt-1 text-left">
                {language === 'es' 
                  ? 'Revisa Diagnóstico en Ajustes para ver el registro completo.'
                  : 'Check Diagnostics in Settings for the detailed capture history.'}
              </p>
            </div>
            <button
              onClick={() => setDeepLinkError(null)}
              className="p-1 rounded-lg hover:bg-black/10 transition-colors text-on-error/80 shrink-0"
              aria-label="Close"
            >
              <span className="material-symbols-outlined text-sm leading-none font-bold">close</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AuthProvider>
          <ActivitiesProvider>
            <BrowserRouter>
              <MotionConfig reducedMotion="user">
                <AppRoutes />
              </MotionConfig>
            </BrowserRouter>
          </ActivitiesProvider>
        </AuthProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}

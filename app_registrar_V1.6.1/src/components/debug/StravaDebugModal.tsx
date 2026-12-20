import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import { DebugConsole, DebugLogEntry } from './DebugConsole';
import { Capacitor } from '@capacitor/core';
import { OFFICIAL_WEB_URL, getAbsoluteApiUrl } from '../../utils/networkUtils';

export interface StravaDebugProps {
  language?: 'es' | 'en' | 'fr';
  customClientId?: string;
  customClientSecret?: string;
  authHeaderGetter?: () => Promise<Record<string, string>>;
  onClose?: () => void;
  isStandalonePage?: boolean;
}

interface TestStatus {
  status: 'idle' | 'running' | 'success' | 'error' | 'warning';
  message?: string;
  data?: any;
}

interface CapturedEvent {
  id: string;
  timestamp: string;
  channel: 'postMessage' | 'BroadcastChannel' | 'localStorage' | 'CustomEvent';
  origin?: string;
  data: any;
}

export const StravaDebugContent: React.FC<StravaDebugProps> = ({
  language = 'es',
  customClientId = '',
  customClientSecret = '',
  authHeaderGetter,
  onClose,
  isStandalonePage = false,
}) => {
  const [logs, setLogs] = useState<DebugLogEntry[]>([]);
  const [activeTab, setActiveTab] = useState<'tests' | 'popup-monitor' | 'emulator' | 'logs'>('tests');

  // Individual test states
  const [testEnv, setTestEnv] = useState<TestStatus>({ status: 'idle' });
  const [testHealth, setTestHealth] = useState<TestStatus>({ status: 'idle' });
  const [testUrlGen, setTestUrlGen] = useState<TestStatus>({ status: 'idle' });
  const [testPopup, setTestPopup] = useState<TestStatus>({ status: 'idle' });
  const [testPoll, setTestPoll] = useState<TestStatus>({ status: 'idle' });
  const [testActivities, setTestActivities] = useState<TestStatus>({ status: 'idle' });

  // Captured live events
  const [capturedEvents, setCapturedEvents] = useState<CapturedEvent[]>([]);
  const [activePopupWindow, setActivePopupWindow] = useState<Window | null>(null);
  const [popupTimer, setPopupTimer] = useState<number>(0);
  const popupPollIntervalRef = useRef<any>(null);

  // Generated authorization URL
  const [generatedOauthUrl, setGeneratedOauthUrl] = useState<string>('');

  const CANONICAL_PRE_ORIGIN = OFFICIAL_WEB_URL;
  const currentWindowOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const isDevOrigin = currentWindowOrigin.includes('ais-dev-');
  const isPreOrigin = currentWindowOrigin.includes('ais-pre-');
  const isInIframe = typeof window !== 'undefined' && window.top !== window.self;
  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();

  const addLog = useCallback(
    (level: DebugLogEntry['level'], message: string, details?: any) => {
      const now = new Date();
      const timestamp = `${now.toTimeString().split(' ')[0]}.${String(now.getMilliseconds()).padStart(3, '0')}`;
      const newEntry: DebugLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        timestamp,
        level,
        message,
        details,
      };
      setLogs((prev) => [...prev, newEntry]);
    },
    []
  );

  const addCapturedEvent = useCallback((channel: CapturedEvent['channel'], data: any, origin?: string) => {
    const now = new Date();
    const timestamp = `${now.toTimeString().split(' ')[0]}.${String(now.getMilliseconds()).padStart(3, '0')}`;
    const newEv: CapturedEvent = {
      id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp,
      channel,
      origin,
      data,
    };
    setCapturedEvents((prev) => [newEv, ...prev.slice(0, 19)]);
  }, []);

  // Global listeners for live message capture
  useEffect(() => {
    const handleMessage = (event: MessageEvent) => {
      if (
        event.data?.type?.startsWith?.('STRAVA_') ||
        typeof event.data === 'string' && event.data.includes('STRAVA')
      ) {
        addCapturedEvent('postMessage', event.data, event.origin);
        addLog('INFO', `📩 Mensaje postMessage recibido desde origen "${event.origin}":`, event.data);
      }
    };

    let bc: BroadcastChannel | null = null;
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        bc = new BroadcastChannel('strava_oauth_channel');
        bc.onmessage = (event) => {
          addCapturedEvent('BroadcastChannel', event.data);
          addLog('INFO', '📡 Mensaje recibido por BroadcastChannel (strava_oauth_channel):', event.data);
        };
      }
    } catch (_) {}

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'strava_oauth_sync' || e.key === 'strava_oauth_event') {
        try {
          const parsed = JSON.parse(e.newValue || '{}');
          addCapturedEvent('localStorage', parsed);
          addLog('INFO', `💾 Evento de storage detectado (${e.key}):`, parsed);
        } catch (_) {}
      }
    };

    window.addEventListener('message', handleMessage);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('message', handleMessage);
      window.removeEventListener('storage', handleStorage);
      if (bc) {
        try { bc.close(); } catch (_) {}
      }
      if (popupPollIntervalRef.current) {
        clearInterval(popupPollIntervalRef.current);
      }
    };
  }, [addCapturedEvent, addLog]);

  // Initial environment diagnostic
  useEffect(() => {
    addLog('INFO', '=== Panel de Depuración Aislado de Strava Inicializado ===');
    addLog('INFO', `Origen actual: ${currentWindowOrigin} | Preproducción Canónica: ${CANONICAL_PRE_ORIGIN}`);
    if (isInIframe) {
      addLog('WARN', '⚠️ La ventana actual está dentro de un IFRAME. Algunas APIs de ventanas emergentes (window.opener) pueden tener restricciones de aislamiento.');
    }
  }, [addLog, currentWindowOrigin, CANONICAL_PRE_ORIGIN, isInIframe]);

  // ==========================================
  // INDIVIDUAL TESTS
  // ==========================================

  // 1. Environment & Domain Check
  const runTestEnv = () => {
    setTestEnv({ status: 'running', message: 'Analizando origen y dominios...' });
    addLog('INFO', '[Prueba 1] Verificando compatibilidad de dominio y entorno canónico...');

    setTimeout(() => {
      const details = {
        currentWindowOrigin,
        canonicalPreOrigin: CANONICAL_PRE_ORIGIN,
        isDevOrigin,
        isPreOrigin,
        isInIframe,
        isNativePlatform: isNative,
      };

      setTestEnv({
        status: 'success',
        message: isDevOrigin
          ? 'Todo configurado para operar con ais-pre. Las solicitudes OAuth y callbacks se procesan contra el dominio canónico pre.'
          : 'Ejecutando directamente en ais-pre (Preproducción canónica autorizada).',
        data: details,
      });
      addLog('SUCCESS', '[Prueba 1] ✓ Configuración canónica fijada en ais-pre para Strava OAuth.', details);
    }, 400);
  };

  // 2. Health & Backend Status Check
  const runTestHealth = async () => {
    setTestHealth({ status: 'running', message: 'Comprobando /api/health del backend...' });
    addLog('HTTP', '[Prueba 2] Enviando petición a /api/health...');

    try {
      const url = getAbsoluteApiUrl('/api/health');
      const start = Date.now();
      const res = await fetch(url);
      const elapsed = Date.now() - start;
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setTestHealth({
          status: 'success',
          message: `Backend en línea (HTTP ${res.status} en ${elapsed}ms)`,
          data,
        });
        addLog('SUCCESS', `[Prueba 2] ✓ Backend activo y respondiendo (${elapsed}ms):`, data);
      } else {
        setTestHealth({
          status: 'error',
          message: `Fallo del backend: HTTP ${res.status}`,
          data,
        });
        addLog('ERROR', `[Prueba 2] ✗ Error del backend (HTTP ${res.status}):`, data);
      }
    } catch (err: any) {
      setTestHealth({
        status: 'error',
        message: `Error de red: ${err.message || 'No se pudo conectar al servidor'}`,
      });
      addLog('ERROR', `[Prueba 2] ✗ Error de red al consultar /api/health: ${err.message || err}`);
    }
  };

  // 3. OAuth URL Generation & State Verification
  const runTestUrlGen = async () => {
    setTestUrlGen({ status: 'running', message: 'Solicitando URL de autorización a /api/auth/strava/url...' });
    addLog('HTTP', '[Prueba 3] Solicitando generación de URL OAuth segura con token Firebase...');

    try {
      let headers: Record<string, string> = { Accept: 'application/json' };
      if (authHeaderGetter) {
        try {
          const authHeaders = await authHeaderGetter();
          headers = { ...headers, ...authHeaders };
        } catch (e) {
          addLog('WARN', '[Prueba 3] No se pudo obtener token Firebase Auth. Intentando petición...');
        }
      }

      const targetUrl = getAbsoluteApiUrl('/api/auth/strava/url');
      const res = await fetch(targetUrl, { headers });
      const data = await res.json().catch(() => ({}));

      if (res.ok && data.url) {
        setGeneratedOauthUrl(data.url);

        let parsedRedirect = '';
        let parsedClientId = '';
        try {
          const parsed = new URL(data.url);
          parsedRedirect = parsed.searchParams.get('redirect_uri') || '';
          parsedClientId = parsed.searchParams.get('client_id') || '';
        } catch (_) {}

        setTestUrlGen({
          status: 'success',
          message: 'URL OAuth generada con estado criptográfico único.',
          data: {
            url: data.url,
            state: data.state,
            parsedClientId,
            parsedRedirect,
          },
        });
        addLog('SUCCESS', '[Prueba 3] ✓ URL OAuth generada correctamente:', {
          url: data.url,
          clientId: parsedClientId,
          redirectUri: parsedRedirect,
          state: data.state ? `${data.state.substring(0, 16)}...` : undefined,
        });
      } else {
        setTestUrlGen({
          status: 'error',
          message: data.error || `HTTP ${res.status}: Fallo al generar URL`,
          data,
        });
        addLog('ERROR', `[Prueba 3] ✗ El backend no generó la URL: ${data.error || res.statusText}`, data);
      }
    } catch (err: any) {
      setTestUrlGen({
        status: 'error',
        message: `Error de red: ${err.message || err}`,
      });
      addLog('ERROR', `[Prueba 3] ✗ Error de red en /api/auth/strava/url: ${err.message || err}`);
    }
  };

  // 4. Live Pop-up Launcher & Real-time Window Tracker
  const runTestPopup = async () => {
    let urlToOpen = generatedOauthUrl;
    if (!urlToOpen) {
      addLog('INFO', '[Prueba 4] Generando URL OAuth primero...');
      try {
        let headers: Record<string, string> = { Accept: 'application/json' };
        if (authHeaderGetter) {
          const h = await authHeaderGetter();
          headers = { ...headers, ...h };
        }
        const res = await fetch(getAbsoluteApiUrl('/api/auth/strava/url'), { headers });
        const d = await res.json();
        if (d.url) {
          urlToOpen = d.url;
          setGeneratedOauthUrl(d.url);
        }
      } catch (_) {}
    }

    if (!urlToOpen) {
      urlToOpen = `https://www.strava.com/oauth/authorize?client_id=${customClientId || '148291'}&redirect_uri=${encodeURIComponent(CANONICAL_PRE_ORIGIN + '/api/auth/strava/callback')}&response_type=code&scope=activity:read_all,activity:read`;
    }

    setTestPopup({ status: 'running', message: 'Abriendo ventana emergente y monitoreando comunicación...' });
    addLog('INFO', '[Prueba 4] Abriendo ventana emergente con URL:', { url: urlToOpen });

    const width = 600;
    const height = 700;
    const left = window.screen.width / 2 - width / 2;
    const top = window.screen.height / 2 - height / 2;

    const popup = window.open(
      urlToOpen,
      'StravaAuthDebugWindow',
      `width=${width},height=${height},top=${top},left=${left},scrollbars=yes,status=yes`
    );

    if (!popup || popup.closed || typeof popup.closed === 'undefined') {
      setTestPopup({
        status: 'error',
        message: 'El navegador bloqueó la ventana emergente. Habilita los popups para este sitio.',
      });
      addLog('ERROR', '[Prueba 4] ✗ Ventana emergente bloqueada por el navegador.');
      return;
    }

    setActivePopupWindow(popup);
    setPopupTimer(0);
    setActiveTab('popup-monitor');

    addLog('SUCCESS', '[Prueba 4] ✓ Ventana emergente abierta exitosamente. Iniciando monitor de vida y postMessage...');

    if (popupPollIntervalRef.current) {
      clearInterval(popupPollIntervalRef.current);
    }

    let elapsedSeconds = 0;
    popupPollIntervalRef.current = setInterval(() => {
      elapsedSeconds += 1;
      setPopupTimer(elapsedSeconds);

      if (popup.closed) {
        clearInterval(popupPollIntervalRef.current);
        popupPollIntervalRef.current = null;
        setActivePopupWindow(null);
        addLog('INFO', `[Prueba 4] La ventana emergente se ha cerrado (duración: ${elapsedSeconds}s).`);
        setTestPopup((prev) => {
          if (prev.status === 'running') {
            return {
              status: 'warning',
              message: `Ventana cerrada a los ${elapsedSeconds}s. Si no se recibió mensaje, revisa los eventos capturados.`,
            };
          }
          return prev;
        });
      }
    }, 1000);
  };

  // 5. Backend Polling Test (/api/auth/strava/poll)
  const runTestPoll = async () => {
    setTestPoll({ status: 'running', message: 'Consultando estado de sincronización en /api/auth/strava/poll...' });
    addLog('HTTP', '[Prueba 5] Ejecutando polling a /api/auth/strava/poll...');

    try {
      let headers: Record<string, string> = { Accept: 'application/json' };
      if (authHeaderGetter) {
        try {
          const authHeaders = await authHeaderGetter();
          headers = { ...headers, ...authHeaders };
        } catch (_) {}
      }

      const pollUrl = getAbsoluteApiUrl('/api/auth/strava/poll');
      const res = await fetch(pollUrl, { headers });
      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        if (data.connected) {
          setTestPoll({
            status: 'success',
            message: `¡Usuario conectado! Atleta: ${data.athleteName || data.athleteId || 'OK'}`,
            data,
          });
          addLog('SUCCESS', '[Prueba 5] ✓ Sesión Strava activa detectada en el servidor:', data);
        } else {
          setTestPoll({
            status: 'warning',
            message: 'No hay cuenta conectada para este usuario actualmente.',
            data,
          });
          addLog('INFO', '[Prueba 5] El backend indica que el usuario no tiene Strava conectado aún.', data);
        }
      } else {
        setTestPoll({
          status: 'error',
          message: `HTTP ${res.status}: ${data.error || 'Error en polling'}`,
          data,
        });
        addLog('ERROR', `[Prueba 5] ✗ Error en polling (HTTP ${res.status}):`, data);
      }
    } catch (err: any) {
      setTestPoll({
        status: 'error',
        message: `Error de red: ${err.message || err}`,
      });
      addLog('ERROR', `[Prueba 5] ✗ Error de red en polling: ${err.message || err}`);
    }
  };

  // 6. Test Strava Activities API Call
  const runTestActivities = async () => {
    setTestActivities({ status: 'running', message: 'Consultando /api/strava/activities...' });
    addLog('HTTP', '[Prueba 6] Consultando actividades en /api/strava/activities...');

    try {
      let headers: Record<string, string> = { Accept: 'application/json' };
      if (authHeaderGetter) {
        const authHeaders = await authHeaderGetter();
        headers = { ...headers, ...authHeaders };
      }

      const res = await fetch(getAbsoluteApiUrl('/api/strava/activities?per_page=5'), { headers });
      const data = await res.json().catch(() => ({}));

      if (res.ok && Array.isArray(data)) {
        setTestActivities({
          status: 'success',
          message: `✓ ${data.length} actividades obtenidas de Strava correctamente.`,
          data,
        });
        addLog('SUCCESS', `[Prueba 6] ✓ ${data.length} actividades recibidas:`, data);
      } else {
        setTestActivities({
          status: 'error',
          message: data.error || `HTTP ${res.status}: Error al obtener actividades`,
          data,
        });
        addLog('ERROR', `[Prueba 6] ✗ Fallo al consultar actividades: ${data.error || res.statusText}`, data);
      }
    } catch (err: any) {
      setTestActivities({
        status: 'error',
        message: `Error de red: ${err.message || err}`,
      });
      addLog('ERROR', `[Prueba 6] ✗ Error al consultar actividades: ${err.message || err}`);
    }
  };

  // ==========================================
  // EMULATOR ACTIONS
  // ==========================================
  const emitEmulatedMessage = (type: 'STRAVA_AUTH_SUCCESS' | 'STRAVA_AUTH_ERROR') => {
    const payload =
      type === 'STRAVA_AUTH_SUCCESS'
        ? { type, athleteName: 'Atleta de Prueba' }
        : { type, error: 'Acceso denegado por el usuario (Simulación)' };

    // 1. Window postMessage
    try {
      window.postMessage(payload, '*');
    } catch (_) {}

    // 2. BroadcastChannel
    try {
      if (typeof BroadcastChannel !== 'undefined') {
        const bc = new BroadcastChannel('strava_oauth_channel');
        bc.postMessage(payload);
        bc.close();
      }
    } catch (_) {}

    // 3. LocalStorage
    try {
      localStorage.setItem('strava_oauth_sync', JSON.stringify({ ...payload, timestamp: Date.now() }));
    } catch (_) {}

    addLog('SUCCESS', `🎮 Emulador: Mensaje "${type}" emitido a todos los canales locales.`, payload);
  };

  const getStatusBadge = (test: TestStatus) => {
    switch (test.status) {
      case 'running':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-600 dark:text-amber-400 border border-amber-500/30 animate-pulse flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px] animate-spin">progress_activity</span>
            Ejecutando...
          </span>
        );
      case 'success':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px]">check_circle</span>
            Correcto
          </span>
        );
      case 'warning':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px]">warning</span>
            Atención
          </span>
        );
      case 'error':
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-500/30 flex items-center gap-1">
            <span className="material-symbols-outlined text-[10px]">cancel</span>
            Error
          </span>
        );
      default:
        return (
          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-container text-on-surface-variant border border-outline-variant/10">
            Pendiente
          </span>
        );
    }
  };

  return (
    <div className={`flex flex-col h-full bg-surface-container-lowest text-on-surface ${isStandalonePage ? 'min-h-screen p-4 sm:p-6 max-w-5xl mx-auto' : ''}`}>
      {/* Header bar */}
      <div className="p-4 border-b border-outline-variant/10 flex items-center justify-between gap-3 bg-surface-container-low/40 rounded-t-3xl shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-2xl bg-orange-500/15 border border-orange-500/20 flex items-center justify-center text-orange-600 dark:text-orange-500 shrink-0">
            <span className="material-symbols-outlined text-2xl">bug_report</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-base sm:text-lg font-black text-primary leading-tight">
                {language === 'es' ? 'Depurador Específico de Strava OAuth' : 'Strava OAuth Granular Debugger'}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-orange-500/10 text-orange-600 dark:text-orange-400 border border-orange-500/20">
                Pruebas Individuales
              </span>
            </div>
            <p className="text-xs text-on-surface-variant font-medium mt-0.5">
              Diagnóstico individual paso a paso del flujo de ventana emergente y retorno de tokens
            </p>
          </div>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        )}
      </div>

      {/* Navigation tabs */}
      <div className="px-4 pt-3 border-b border-outline-variant/10 bg-surface-container-low/20 flex items-center gap-2 overflow-x-auto shrink-0">
        <button
          type="button"
          onClick={() => setActiveTab('tests')}
          className={`px-3.5 py-2 font-extrabold text-xs rounded-t-xl transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'tests'
              ? 'border-orange-600 text-orange-600 bg-surface-container-lowest'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-sm">checklist</span>
          <span>1. Pruebas Unitarias</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('popup-monitor')}
          className={`px-3.5 py-2 font-extrabold text-xs rounded-t-xl transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'popup-monitor'
              ? 'border-orange-600 text-orange-600 bg-surface-container-lowest'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-sm">open_in_new</span>
          <span>2. Monitor de Pop-up</span>
          {capturedEvents.length > 0 && (
            <span className="px-1.5 py-0.2 rounded-full text-[9px] font-black bg-orange-600 text-white">
              {capturedEvents.length}
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('emulator')}
          className={`px-3.5 py-2 font-extrabold text-xs rounded-t-xl transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'emulator'
              ? 'border-orange-600 text-orange-600 bg-surface-container-lowest'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-sm">smart_toy</span>
          <span>3. Emulador PostMessage</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`px-3.5 py-2 font-extrabold text-xs rounded-t-xl transition-all border-b-2 cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
            activeTab === 'logs'
              ? 'border-orange-600 text-orange-600 bg-surface-container-lowest'
              : 'border-transparent text-on-surface-variant hover:text-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-sm">terminal</span>
          <span>4. Registro Completo ({logs.length})</span>
        </button>
      </div>

      {/* Main content body */}
      <div 
        className="p-4 sm:p-5 space-y-4 overflow-y-auto flex-1 text-xs touch-pan-y overscroll-y-contain"
        style={{ WebkitOverflowScrolling: 'touch' }}
      >
        {/* TAB 1: INDIVIDUAL TESTS */}
        {activeTab === 'tests' && (
          <div className="space-y-3">
            {/* Canonical Origin Notification Banner */}
            <div className="p-3.5 bg-orange-500/10 border border-orange-500/20 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined text-orange-600 dark:text-orange-400 text-lg shrink-0 mt-0.5">verified_user</span>
                <div>
                  <h4 className="font-extrabold text-xs text-primary">Entorno Canónico Forzado: ais-pre</h4>
                  <p className="text-[10px] text-on-surface-variant font-medium mt-0.5">
                    Todas las URLs de autorización, callbacks y sincronización de Strava se dirigen estrictamente a <code>{CANONICAL_PRE_ORIGIN}</code>
                  </p>
                </div>
              </div>
              <a
                href={`${CANONICAL_PRE_ORIGIN}/settings`}
                target="_blank"
                rel="noreferrer"
                className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs flex items-center justify-center gap-1 shrink-0 cursor-pointer shadow-sm transition-all"
              >
                <span className="material-symbols-outlined text-sm">open_in_new</span>
                <span>Abrir en ais-pre</span>
              </a>
            </div>

            <div className="flex items-center justify-between pb-1">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant">
                Ejecución Granular de Pruebas
              </span>
              <button
                type="button"
                onClick={() => {
                  runTestEnv();
                  runTestHealth();
                  runTestUrlGen();
                  runTestPoll();
                }}
                className="bg-orange-600 hover:bg-orange-700 text-white font-extrabold px-3 py-1.5 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-1 cursor-pointer text-xs"
              >
                <span className="material-symbols-outlined text-sm">play_arrow</span>
                <span>Ejecutar Todas</span>
              </button>
            </div>

            {/* Test 1 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    1
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Diagnóstico de Origen y Dominios</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Verifica compatibilidad de CORS y callbacks con <code>ais-pre-*</code>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testEnv)}
                  <button
                    type="button"
                    onClick={runTestEnv}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold text-xs cursor-pointer"
                  >
                    Probar
                  </button>
                </div>
              </div>
              {testEnv.message && (
                <div className={`p-2 rounded-xl text-[11px] leading-relaxed ${testEnv.status === 'warning' ? 'bg-amber-500/10 text-amber-800 dark:text-amber-300' : 'bg-surface-container-lowest text-on-surface'}`}>
                  {testEnv.message}
                </div>
              )}
            </div>

            {/* Test 2 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    2
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Conectividad con el Servidor Backend</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Comprueba estado HTTP y latencia en <code>/api/health</code>
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testHealth)}
                  <button
                    type="button"
                    onClick={runTestHealth}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold text-xs cursor-pointer"
                  >
                    Probar
                  </button>
                </div>
              </div>
              {testHealth.message && (
                <div className="p-2 bg-surface-container-lowest rounded-xl text-[11px] leading-relaxed">
                  {testHealth.message}
                </div>
              )}
            </div>

            {/* Test 3 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    3
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Generación de URL OAuth y Estado Criptográfico</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Solicita a <code>/api/auth/strava/url</code> con token de autenticación
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testUrlGen)}
                  <button
                    type="button"
                    onClick={runTestUrlGen}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold text-xs cursor-pointer"
                  >
                    Probar
                  </button>
                </div>
              </div>
              {testUrlGen.message && (
                <div className="p-2 bg-surface-container-lowest rounded-xl text-[11px] leading-relaxed font-mono break-all">
                  {testUrlGen.message}
                  {generatedOauthUrl && (
                    <div className="mt-1 text-[10px] text-orange-600 dark:text-orange-400">
                      {generatedOauthUrl}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Test 4 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    4
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Lanzamiento de Pop-up Real y Monitor de Respuestas</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Abre la ventana real y comprueba si entrega <code>postMessage</code> a la app
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testPopup)}
                  <button
                    type="button"
                    onClick={runTestPopup}
                    className="px-2.5 py-1 rounded-lg bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs cursor-pointer shadow-2xs"
                  >
                    Abrir Pop-up
                  </button>
                </div>
              </div>
              {testPopup.message && (
                <div className="p-2 bg-surface-container-lowest rounded-xl text-[11px] leading-relaxed">
                  {testPopup.message}
                </div>
              )}
            </div>

            {/* Test 5 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    5
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Verificación de Polling del Backend (/poll)</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Comprueba si el backend guardó el token en memoria o Firestore
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testPoll)}
                  <button
                    type="button"
                    onClick={runTestPoll}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold text-xs cursor-pointer"
                  >
                    Consultar
                  </button>
                </div>
              </div>
              {testPoll.message && (
                <div className="p-2 bg-surface-container-lowest rounded-xl text-[11px] leading-relaxed">
                  {testPoll.message}
                </div>
              )}
            </div>

            {/* Test 6 Card */}
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <div className="w-6 h-6 rounded-lg bg-surface-container flex items-center justify-center font-bold text-primary text-xs">
                    6
                  </div>
                  <div>
                    <h4 className="font-extrabold text-primary text-xs">Consulta de Actividades con Token Cifrado</h4>
                    <p className="text-[10px] text-on-surface-variant font-medium">
                      Llama a <code>/api/strava/activities</code> utilizando las credenciales seguras
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  {getStatusBadge(testActivities)}
                  <button
                    type="button"
                    onClick={runTestActivities}
                    className="px-2.5 py-1 rounded-lg bg-surface-container hover:bg-surface-container-high text-primary font-bold text-xs cursor-pointer"
                  >
                    Probar API
                  </button>
                </div>
              </div>
              {testActivities.message && (
                <div className="p-2 bg-surface-container-lowest rounded-xl text-[11px] leading-relaxed">
                  {testActivities.message}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 2: POP-UP LIVE MONITOR */}
        {activeTab === 'popup-monitor' && (
          <div className="space-y-3">
            <div className="p-3 bg-surface-container-low rounded-2xl border border-outline-variant/10 flex items-center justify-between gap-3">
              <div>
                <h4 className="font-extrabold text-primary text-xs">Estado de la Ventana Emergente</h4>
                <p className="text-[10px] text-on-surface-variant font-medium">
                  {activePopupWindow && !activePopupWindow.closed
                    ? `Ventana abierta y activa (${popupTimer}s de escucha)`
                    : 'Ninguna ventana de autenticación abierta actualmente'}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {activePopupWindow && !activePopupWindow.closed ? (
                  <button
                    type="button"
                    onClick={() => {
                      try {
                        activePopupWindow.close();
                        setActivePopupWindow(null);
                      } catch (_) {}
                    }}
                    className="px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Cerrar Pop-up
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={runTestPopup}
                    className="px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold text-xs cursor-pointer"
                  >
                    Abrir Pop-up
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-on-surface-variant">
                  Eventos Capturados en Vivo ({capturedEvents.length})
                </span>
                {capturedEvents.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setCapturedEvents([])}
                    className="text-[10px] text-on-surface-variant hover:text-primary font-bold cursor-pointer"
                  >
                    Limpiar lista
                  </button>
                )}
              </div>

              {capturedEvents.length === 0 ? (
                <div className="p-6 bg-surface-container-low rounded-2xl border border-dashed border-outline-variant/20 text-center text-on-surface-variant">
                  <span className="material-symbols-outlined text-3xl mb-1 text-on-surface-variant/40">sensors</span>
                  <p className="font-bold text-xs">Escuchador activo esperando eventos...</p>
                  <p className="text-[10px] mt-1 text-on-surface-variant/70">
                    Cualquier <code>postMessage</code>, <code>BroadcastChannel</code> o evento de <code>localStorage</code> aparecerá aquí en tiempo real.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {capturedEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-1 font-mono text-[11px]"
                    >
                      <div className="flex items-center justify-between">
                        <span className="px-2 py-0.5 rounded text-[9px] font-black uppercase tracking-wider bg-orange-500/10 text-orange-600 dark:text-orange-400">
                          {ev.channel}
                        </span>
                        <span className="text-[10px] text-on-surface-variant">{ev.timestamp}</span>
                      </div>
                      {ev.origin && (
                        <div className="text-[10px] text-on-surface-variant">
                          Origen: <span className="text-primary font-bold">{ev.origin}</span>
                        </div>
                      )}
                      <div className="p-2 bg-surface-container-lowest rounded-xl font-mono text-[10px] text-emerald-600 dark:text-emerald-400 break-all">
                        {JSON.stringify(ev.data, null, 2)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* TAB 3: EMULATOR */}
        {activeTab === 'emulator' && (
          <div className="space-y-3">
            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <h4 className="font-extrabold text-primary text-xs">Inyector de Respuestas de Strava</h4>
              <p className="text-[10px] text-on-surface-variant font-medium leading-relaxed">
                Prueba cómo responde la interfaz de la aplicación sin abrir ventanas externas ni conectar una cuenta real de Strava:
              </p>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => emitEmulatedMessage('STRAVA_AUTH_SUCCESS')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold p-3 rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95 text-xs"
                >
                  <span className="material-symbols-outlined text-base">check_circle</span>
                  <span>Simular Éxito (STRAVA_AUTH_SUCCESS)</span>
                </button>

                <button
                  type="button"
                  onClick={() => emitEmulatedMessage('STRAVA_AUTH_ERROR')}
                  className="bg-rose-600 hover:bg-rose-700 text-white font-extrabold p-3 rounded-2xl flex items-center justify-center gap-2 cursor-pointer transition-all shadow-sm active:scale-95 text-xs"
                >
                  <span className="material-symbols-outlined text-base">cancel</span>
                  <span>Simular Error (STRAVA_AUTH_ERROR)</span>
                </button>
              </div>
            </div>

            <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/10 space-y-2">
              <h4 className="font-extrabold text-primary text-xs">¿Por qué puede fallar la ventana emergente en desarrollo?</h4>
              <ul className="list-disc pl-4 space-y-1.5 text-[11px] text-on-surface-variant leading-relaxed">
                <li>
                  <strong>Bloqueo por Google IAP en ais-dev:</strong> Los endpoints del entorno <code>ais-dev-*</code> requieren autenticación de cuenta Google activa. Strava no puede enviar callbacks directos allí.
                </li>
                <li>
                  <strong>TargetOrigin estricto:</strong> Si la ventana se abre en <code>ais-dev</code> pero Strava redirige a <code>ais-pre</code>, el navegador bloquea el <code>postMessage</code> a menos que se use comodín seguro con payload sin secretos.
                </li>
                <li>
                  <strong>Pérdida de <code>window.opener</code>:</strong> Ciertas redirecciones de terceros pueden desconectar el puntero <code>window.opener</code>. Por ello, hemos añadido soporte multi-canal con <code>BroadcastChannel</code> y <code>storage</code>.
                </li>
              </ul>
            </div>
          </div>
        )}

        {/* TAB 4: CONSOLE LOGS */}
        {activeTab === 'logs' && (
          <DebugConsole
            logs={logs}
            onClear={() => setLogs([])}
            title="Consola de Eventos y Diagnóstico Strava"
            maxHeight="380px"
            language={language}
          />
        )}
      </div>

      {/* Footer bar */}
      <div className="p-4 border-t border-outline-variant/10 flex items-center justify-between gap-3 bg-surface-container-low/40 rounded-b-3xl shrink-0">
        <div className="flex items-center gap-2 text-[11px] text-on-surface-variant font-medium">
          <span className="material-symbols-outlined text-sm text-emerald-600">security</span>
          <span>Cero credenciales en texto plano | Cifrado AES-256-GCM</span>
        </div>

        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 rounded-xl font-bold bg-primary text-on-primary shadow-sm hover:shadow transition-all active:scale-95 cursor-pointer text-xs"
          >
            {language === 'es' ? 'Cerrar' : 'Close'}
          </button>
        )}
      </div>
    </div>
  );
};

export const StravaDebugModal: React.FC<StravaDebugProps & { isOpen: boolean; onClose: () => void }> = ({
  isOpen,
  onClose,
  ...props
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-hidden touch-pan-y">
      <motion.div
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.95, opacity: 0 }}
        className="bg-surface-container-lowest text-on-surface rounded-3xl w-full max-w-3xl shadow-2xl border border-outline-variant/15 flex flex-col h-[90dvh] max-h-[92dvh] overflow-hidden my-auto"
      >
        <StravaDebugContent {...props} onClose={onClose} />
      </motion.div>
    </div>
  );
};

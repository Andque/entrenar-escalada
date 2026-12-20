import React, { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'motion/react';
import { DebugConsole, DebugLogEntry } from './DebugConsole';
import { Capacitor } from '@capacitor/core';
import { GarminConnectBadge } from '../GarminBrandBadge';
import {
  getAbsoluteApiUrl,
  getServerMode,
  setServerMode,
  getActiveGarminRemoteUrl,
  setCustomGarminRemoteUrl,
  getGarminRequestHeaders,
  RENDER_BACKEND_URL
} from '../../utils/networkUtils';

export interface GarminDebugModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: 'es' | 'en' | 'fr';
  currentServerMode?: 'local' | 'render';
  onServerModeChange?: (mode: 'local' | 'render') => void;
  authHeaderGetter?: () => Promise<Record<string, string>>;
  savedEmail?: string;
  onSessionSaved?: (email: string, activities?: any[]) => void;
}

type TabType = 'diagnostics' | 'login-tester' | 'activities-tester' | 'mfa-guide' | 'logs';

interface ErrorDiagnostic {
  type: 'RENDER_HIBERNATION' | 'MFA_REQUIRED' | 'INVALID_CREDENTIALS' | 'CLOUDFLARE_BLOCKED' | 'RATE_LIMITED' | 'MICROSERVICE_OFFLINE' | 'NETWORK_ERROR' | 'UNKNOWN';
  httpStatus?: number;
  title: string;
  message: string;
  suggestion: string;
  rawDetails?: any;
}

export const GarminDebugModal: React.FC<GarminDebugModalProps> = ({
  isOpen,
  onClose,
  language = 'es',
  currentServerMode = 'render',
  onServerModeChange,
  authHeaderGetter,
  savedEmail = '',
  onSessionSaved,
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('diagnostics');
  const [logs, setLogs] = useState<DebugLogEntry[]>([]);
  const [serverModeState, setServerModeState] = useState<'local' | 'render'>(currentServerMode);
  
  // Custom remote URL state
  const [customRemoteUrl, setCustomRemoteUrlState] = useState<string>(getActiveGarminRemoteUrl());
  const [isEditingCustomUrl, setIsEditingCustomUrl] = useState<boolean>(false);

  // Diagnostic Ping & Latency state
  const [isPinging, setIsPinging] = useState<boolean>(false);
  const [healthStatus, setHealthStatus] = useState<'unknown' | 'healthy' | 'unhealthy' | 'hibernating'>('unknown');
  const [latencyMs, setLatencyMs] = useState<number | null>(null);
  const [lastPingResponse, setLastPingResponse] = useState<any>(null);

  // Render Wake-up State
  const [isWakingRender, setIsWakingRender] = useState<boolean>(false);
  const [wakeMessage, setWakeMessage] = useState<string>('');
  const wakeIntervalRef = useRef<any>(null);

  // Live Login Test State
  const [loginEmail, setLoginEmail] = useState<string>(savedEmail || (typeof window !== 'undefined' ? localStorage.getItem('garmin_email') || '' : ''));
  const [loginPassword, setLoginPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [saveSessionOnSuccess, setSaveSessionOnSuccess] = useState<boolean>(true);
  const [isLoggingIn, setIsLoggingIn] = useState<boolean>(false);
  const [loginResult, setLoginResult] = useState<{ success: boolean; data?: any; error?: string } | null>(null);
  const [loginErrorDiagnostic, setLoginErrorDiagnostic] = useState<ErrorDiagnostic | null>(null);

  // Live Activities Fetcher State
  const [isFetchingActivities, setIsFetchingActivities] = useState<boolean>(false);
  const [activitiesLimit, setActivitiesLimit] = useState<number>(5);
  const [fetchedActivities, setFetchedActivities] = useState<any[]>([]);
  const [activitiesErrorDiagnostic, setActivitiesErrorDiagnostic] = useState<ErrorDiagnostic | null>(null);

  // Copied diagnostic report feedback
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  const isNative = typeof window !== 'undefined' && Capacitor.isNativePlatform();
  const isMobileDevice = typeof window !== 'undefined' && (Capacitor.isNativePlatform() || window.innerWidth < 768 || /Android|iPhone|iPad|iPod/i.test(navigator.userAgent));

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

  // Classify errors into actionable diagnostic profiles
  const analyzeError = useCallback((status: number | undefined, errorText: string, data?: any): ErrorDiagnostic => {
    const raw = (errorText || data?.error || data?.detail || '').toString().toLowerCase();

    // 1. Render Hibernation / Wake error
    if (
      status === 503 ||
      raw.includes('hibernate-wake-error') ||
      raw.includes('service unavailable') ||
      raw.includes('hibernat')
    ) {
      return {
        type: 'RENDER_HIBERNATION',
        httpStatus: status || 503,
        title: language === 'es' ? 'Servidor Render en Hibernación (Error 503)' : 'Render Server Hibernating (503)',
        message: language === 'es'
          ? 'El servidor remoto gratuito en Render entra en reposo tras 15 minutos sin tráfico. Requiere despertar (cold-start) o el servicio ha fallado al iniciar.'
          : 'The free Render cloud server goes to sleep after 15 minutes of inactivity. It needs a wake-up ping or has a deployment issue.',
        suggestion: language === 'es'
          ? 'Pulsa el botón "Despertar Render" abajo para enviar pings continuos durante 30-60 segundos hasta que despierte.'
          : 'Click "Wake up Render" below to send continuous pings for 30-60 seconds until online.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // 2. Garmin MFA / 2FA Challenge
    if (
      status === 401 && (
        raw.includes('mfa') ||
        raw.includes('two-factor') ||
        raw.includes('verificación en dos pasos') ||
        raw.includes('2fa') ||
        raw.includes('challenge') ||
        raw.includes('garminconnectmfaexception')
      )
    ) {
      return {
        type: 'MFA_REQUIRED',
        httpStatus: 401,
        title: language === 'es' ? 'Autenticación 2FA / MFA Requerida por Garmin' : 'Garmin 2FA / MFA Required',
        message: language === 'es'
          ? 'Tu cuenta de Garmin Connect tiene activada la verificación en dos pasos (2FA). La librería automatizada python-garminconnect no puede resolver el SMS/email interactivo sin handshake previo.'
          : 'Your Garmin Connect account has Two-Factor Authentication enabled. Automated garth sessions cannot complete interactive SMS/email prompts.',
        suggestion: language === 'es'
          ? 'Desactiva temporalmente el 2FA en connect.garmin.com (Ajustes de cuenta > Seguridad) o consulta la pestaña "Guía 2FA / Móvil".'
          : 'Temporarily disable 2FA in connect.garmin.com (Account Settings > Security) or check the "2FA / Mobile Guide" tab.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // 3. Invalid credentials
    if (
      status === 401 && (
        raw.includes('credenciales') ||
        raw.includes('unauthorized') ||
        raw.includes('incorrectas') ||
        raw.includes('password') ||
        raw.includes('login failed') ||
        raw.includes('invalid')
      )
    ) {
      return {
        type: 'INVALID_CREDENTIALS',
        httpStatus: 401,
        title: language === 'es' ? 'Credenciales de Garmin Incorrectas' : 'Invalid Garmin Credentials',
        message: language === 'es'
          ? 'Garmin Connect ha rechazado el correo o la contraseña proporcionados.'
          : 'Garmin Connect rejected the provided email or password.',
        suggestion: language === 'es'
          ? 'Verifica que puedes iniciar sesión con ese mismo correo y contraseña en https://connect.garmin.com en tu navegador.'
          : 'Ensure you can log in with the exact same credentials on https://connect.garmin.com in your web browser.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // 4. Cloudflare / Captcha Block
    if (
      status === 403 ||
      raw.includes('cloudflare') ||
      raw.includes('captcha') ||
      raw.includes('forbidden') ||
      raw.includes('cf-ray')
    ) {
      return {
        type: 'CLOUDFLARE_BLOCKED',
        httpStatus: status || 403,
        title: language === 'es' ? 'Bloqueo Antispam / Cloudflare de Garmin' : 'Garmin Cloudflare / Bot Protection',
        message: language === 'es'
          ? 'Garmin Connect o Cloudflare han detectado múltiples peticiones desde la IP del servidor y han activado una barrera de seguridad (Captcha/403).'
          : 'Garmin Connect or Cloudflare flagged the server IP for automated traffic and requested a captcha challenge.',
        suggestion: language === 'es'
          ? 'Espera 15 minutos sin hacer intentos para que la IP se libere, o utiliza el backend local en PC.'
          : 'Wait 15 minutes before re-trying to clear IP rate limits, or use the local PC server mode.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // 5. Rate Limit 429
    if (
      status === 429 ||
      raw.includes('429') ||
      raw.includes('rate limit') ||
      raw.includes('too many requests')
    ) {
      return {
        type: 'RATE_LIMITED',
        httpStatus: 429,
        title: language === 'es' ? 'Límite de Peticiones Alcanzado (HTTP 429)' : 'Rate Limit Exceeded (HTTP 429)',
        message: language === 'es'
          ? 'Garmin Connect ha impuesto una pausa temporal por exceso de peticiones continuas.'
          : 'Garmin Connect placed a temporary cool-down due to frequent queries.',
        suggestion: language === 'es'
          ? 'Espera 5 a 10 minutos antes de solicitar actividades de nuevo.'
          : 'Wait 5 to 10 minutes before requesting workouts again.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // 6. Microservice Offline / Local Python missing
    if (
      raw.includes('microservicio') ||
      raw.includes('not running') ||
      raw.includes('failed to fetch') ||
      raw.includes('networkerror') ||
      raw.includes('econnrefused')
    ) {
      return {
        type: 'MICROSERVICE_OFFLINE',
        httpStatus: status || 0,
        title: language === 'es' ? 'Microservicio Python Inaccesible' : 'Python Microservice Unreachable',
        message: language === 'es'
          ? 'No se pudo establecer conexión de red con el endpoint del microservicio Garmin.'
          : 'Could not connect to the Garmin microservice endpoint over the network.',
        suggestion: language === 'es'
          ? 'En móviles, verifica que estás en modo REMOTO (Render). En PC local, verifica que el proceso de Node/Python esté activo.'
          : 'On mobile, ensure you are in REMOTE (Render) mode. On PC, verify the Node/Python process is active.',
        rawDetails: data || { error: errorText, status }
      };
    }

    // Default Unknown
    return {
      type: 'UNKNOWN',
      httpStatus: status,
      title: language === 'es' ? `Error en Operación Garmin (HTTP ${status || 'Desconocido'})` : `Garmin Operation Error (HTTP ${status || 'Unknown'})`,
      message: errorText || data?.error || data?.detail || (language === 'es' ? 'Ocurrió un error inesperado al comunicar con Garmin.' : 'Unexpected error communicating with Garmin.'),
      suggestion: language === 'es'
        ? 'Revisa la consola de logs abajo para examinar el volcado JSON completo de la respuesta.'
        : 'Check the logs console below to view the full JSON response dump.',
      rawDetails: data || { error: errorText, status }
    };
  }, [language]);

  // Clean wake timer on unmount
  useEffect(() => {
    return () => {
      if (wakeIntervalRef.current) {
        clearInterval(wakeIntervalRef.current);
      }
    };
  }, []);

  // Initialize diagnostics on open
  useEffect(() => {
    if (isOpen) {
      const mode = getServerMode();
      setServerModeState(mode);
      const activeUrl = getActiveGarminRemoteUrl();
      setCustomRemoteUrlState(activeUrl);

      addLog('INFO', '=== Iniciando Diagnóstico de Integración Garmin Connect ===');
      addLog(
        'INFO',
        `Plataforma: ${isNative ? 'Móvil Android APK (Capacitor)' : 'Navegador Web'} | Modo Servidor: ${mode.toUpperCase()}`
      );
      addLog(
        'INFO',
        `Backend Remoto activo: ${activeUrl} | Backend Local: ${typeof window !== 'undefined' ? window.location.origin : 'localhost:3000'}`
      );
      addLog(
        'INFO',
        'Arquitectura: Microservicio Python (cyberjunky/python-garminconnect) con persistencia cifrada AES-256-GCM.'
      );

      // Auto-run health ping on open
      handlePingHealth();
    }
  }, [isOpen, isNative]);

  // Ping health endpoint
  const handlePingHealth = async () => {
    setIsPinging(true);
    setLoginErrorDiagnostic(null);
    setActivitiesErrorDiagnostic(null);

    const isRenderMode = serverModeState === 'render';
    const targetUrl = isRenderMode
      ? getAbsoluteApiUrl(`/api/garmin/ping-render?url=${encodeURIComponent(getActiveGarminRemoteUrl())}`)
      : getAbsoluteApiUrl('/api/garmin/health');

    addLog('HTTP', `Comprobando estado del microservicio (${serverModeState.toUpperCase()}): GET ${targetUrl}`);
    const startTime = performance.now();

    try {
      const response = await fetch(targetUrl, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          ...getGarminRequestHeaders(serverModeState)
        },
      });
      const duration = Math.round(performance.now() - startTime);
      setLatencyMs(duration);

      let data: any = null;
      try {
        const text = await response.text();
        data = text && text.trim() ? JSON.parse(text) : {};
      } catch (parseErr) {
        data = { rawText: 'Invalid JSON response from server' };
      }

      setLastPingResponse({
        status: response.status,
        statusText: response.statusText,
        headers: Object.fromEntries(Array.from(response.headers.entries())),
        data,
        latencyMs: duration
      });

      if (response.ok && (data?.status === 'ok' || data?.data?.status === 'ok' || data?.success === true)) {
        setHealthStatus('healthy');
        addLog('SUCCESS', `✓ Microservicio Garmin ONLINE (HTTP ${response.status} en ${duration}ms)`, data);
      } else if (response.status === 503 || data?.isHibernating || (data?.status === 503)) {
        setHealthStatus('hibernating');
        addLog('WARN', `Microservicio en reposo/hibernación (HTTP 503 en ${duration}ms). Render requiere activación.`, data);
      } else {
        setHealthStatus('unhealthy');
        addLog('WARN', `Microservicio devolvió HTTP ${response.status} en ${duration}ms`, data);
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - startTime);
      setLatencyMs(duration);
      setHealthStatus('unhealthy');
      setLastPingResponse({
        status: 0,
        error: err.message,
        latencyMs: duration
      });
      addLog('ERROR', `✗ Error de red al conectar con el microservicio (${duration}ms): ${err.message}`);
    } finally {
      setIsPinging(false);
    }
  };

  // Switch server mode
  const handleToggleServerMode = (mode: 'local' | 'render') => {
    setServerMode(mode);
    setServerModeState(mode);
    if (onServerModeChange) onServerModeChange(mode);
    addLog('INFO', `Modo de servidor Garmin cambiado a: ${mode.toUpperCase()}`);
    handlePingHealth();
  };

  // Save custom remote URL
  const handleSaveCustomRemoteUrl = () => {
    if (!customRemoteUrl || !customRemoteUrl.trim().startsWith('http')) {
      addLog('WARN', 'La URL del servidor remoto debe comenzar con http:// o https://');
      return;
    }
    setCustomGarminRemoteUrl(customRemoteUrl.trim());
    setIsEditingCustomUrl(false);
    addLog('SUCCESS', `URL de backend remoto actualizada a: ${customRemoteUrl.trim()}`);
    handlePingHealth();
  };

  // Reset custom remote URL to Render default
  const handleResetDefaultRemoteUrl = () => {
    setCustomGarminRemoteUrl(null);
    setCustomRemoteUrlState(RENDER_BACKEND_URL);
    setIsEditingCustomUrl(false);
    addLog('INFO', `URL de backend remoto restablecida a Render por defecto: ${RENDER_BACKEND_URL}`);
    handlePingHealth();
  };

  // Wake up Render (Polls up to 60s)
  const handleWakeUpRender = () => {
    if (isWakingRender) return;
    setIsWakingRender(true);
    setWakeMessage(language === 'es' ? 'Enviando pings de activación a Render...' : 'Sending wake-up pings to Render...');
    addLog('HTTP', `Iniciando secuencia de activación (Wake-up) en ${getActiveGarminRemoteUrl()}...`);

    const maxSeconds = 60;
    let elapsed = 0;

    if (wakeIntervalRef.current) clearInterval(wakeIntervalRef.current);

    const poll = async () => {
      elapsed += 3;

      try {
        const pingUrl = getAbsoluteApiUrl(`/api/garmin/ping-render?url=${encodeURIComponent(getActiveGarminRemoteUrl())}`);
        const res = await fetch(pingUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/json',
            ...getGarminRequestHeaders('render')
          }
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && (data?.success || data?.status === 200 || data?.data?.status === 'ok')) {
          clearInterval(wakeIntervalRef.current);
          setIsWakingRender(false);
          setHealthStatus('healthy');
          setWakeMessage(language === 'es' ? '¡Servidor Render DESPIERTO y listo!' : 'Render server is AWAKE and ready!');
          addLog('SUCCESS', `✓ ¡Servidor Render activado exitosamente tras ${elapsed} segundos!`, data);
          return;
        } else {
          setWakeMessage(language === 'es' ? `Arrancando contenedor en Render... (${elapsed}s / ${maxSeconds}s)` : `Spinning up container on Render... (${elapsed}s / ${maxSeconds}s)`);
        }
      } catch (err) {
        setWakeMessage(language === 'es' ? `Esperando respuesta del host... (${elapsed}s)` : `Waiting for host response... (${elapsed}s)`);
      }

      if (elapsed >= maxSeconds) {
        clearInterval(wakeIntervalRef.current);
        setIsWakingRender(false);
        setWakeMessage(language === 'es' ? 'Tiempo de espera agotado. Comprueba el estado en dashboard.render.com' : 'Timed out. Check service logs at dashboard.render.com');
        addLog('WARN', 'La secuencia de activación en Render superó los 60 segundos sin responder OK. Puede haber un fallo en el despliegue del servicio.');
      }
    };

    poll();
    wakeIntervalRef.current = setInterval(poll, 3000);
  };

  // Perform Live Login Test
  const handleLiveLoginTest = async () => {
    if (!loginEmail) {
      addLog('WARN', 'Introduce un correo de Garmin para la prueba.');
      return;
    }
    if (!loginPassword) {
      addLog('WARN', 'Introduce la contraseña de Garmin para realizar la prueba de autenticación.');
      return;
    }

    setIsLoggingIn(true);
    setLoginResult(null);
    setLoginErrorDiagnostic(null);

    addLog('HTTP', `Iniciando prueba de autenticación con Garmin Connect [${serverModeState.toUpperCase()}] para: ${loginEmail}`);
    const loginUrl = getAbsoluteApiUrl('/api/garmin/login');
    const startTime = performance.now();

    try {
      let authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...getGarminRequestHeaders(serverModeState)
      };
      if (authHeaderGetter) {
        const extra = await authHeaderGetter();
        authHeaders = { ...authHeaders, ...extra };
      }

      const response = await fetch(loginUrl, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword,
          garminSessionConsent: saveSessionOnSuccess,
          serverMode: serverModeState,
          remoteUrl: getActiveGarminRemoteUrl()
        }),
      });

      const duration = Math.round(performance.now() - startTime);
      let data: any = null;

      try {
        const text = await response.text();
        data = text && text.trim() ? JSON.parse(text) : {};
      } catch (e) {
        data = { success: false, error: `Error de formato en respuesta del servidor (HTTP ${response.status})` };
      }

      if (response.ok && data?.success) {
        setLoginResult({ success: true, data });
        addLog('SUCCESS', `✓ ¡Autenticación Garmin EXITOSA en ${duration}ms!`, {
          email: loginEmail,
          fullName: data.fullName || 'Usuario Garmin',
          hasSessionFiles: Boolean(data.sessionFiles),
        });

        if (saveSessionOnSuccess) {
          localStorage.setItem('garmin_email', loginEmail);
          if (onSessionSaved) {
            onSessionSaved(loginEmail);
          }
          addLog('INFO', '✓ Sesión persistida de forma segura en la aplicación.');
        }
      } else {
        const errorMsg = data?.error || data?.detail || response.statusText || 'Fallo de autenticación';
        const diag = analyzeError(response.status, errorMsg, data);
        setLoginErrorDiagnostic(diag);
        setLoginResult({ success: false, error: errorMsg, data });
        addLog('ERROR', `✗ Fallo al autenticar en Garmin Connect (HTTP ${response.status} en ${duration}ms): ${errorMsg}`, {
          diagnosticType: diag.type,
          responseData: data,
        });
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - startTime);
      const diag = analyzeError(0, err.message);
      setLoginErrorDiagnostic(diag);
      setLoginResult({ success: false, error: err.message });
      addLog('ERROR', `✗ Error de red al enviar login (${duration}ms): ${err.message}`);
    } finally {
      setIsLoggingIn(false);
    }
  };

  // Perform Live Activities Fetch
  const handleLiveFetchActivities = async () => {
    if (!loginEmail) {
      addLog('WARN', 'Indica el correo de Garmin para consultar actividades.');
      return;
    }

    setIsFetchingActivities(true);
    setActivitiesErrorDiagnostic(null);
    setFetchedActivities([]);

    addLog('HTTP', `Consultando últimas ${activitiesLimit} actividades [${serverModeState.toUpperCase()}] para: ${loginEmail}...`);
    const actUrl = getAbsoluteApiUrl('/api/garmin/activities');
    const startTime = performance.now();

    try {
      let authHeaders: Record<string, string> = {
        'Content-Type': 'application/json',
        ...getGarminRequestHeaders(serverModeState)
      };
      if (authHeaderGetter) {
        const extra = await authHeaderGetter();
        authHeaders = { ...authHeaders, ...extra };
      }

      const response = await fetch(actUrl, {
        method: 'POST',
        headers: authHeaders,
        body: JSON.stringify({
          email: loginEmail,
          password: loginPassword || undefined,
          limit: activitiesLimit,
          garminSessionConsent: true,
          serverMode: serverModeState,
          remoteUrl: getActiveGarminRemoteUrl()
        }),
      });

      const duration = Math.round(performance.now() - startTime);
      let data: any = null;

      try {
        const text = await response.text();
        data = text && text.trim() ? JSON.parse(text) : {};
      } catch (e) {
        data = { success: false, error: `Error de formato (HTTP ${response.status})` };
      }

      if (response.ok && data?.success) {
        const acts = data.activities || [];
        setFetchedActivities(acts);
        addLog('SUCCESS', `✓ ¡Se obtuvieron ${acts.length} actividades de Garmin en ${duration}ms!`, {
          count: acts.length,
          firstActivity: acts[0] ? { name: acts[0].name, type: acts[0].type, date: acts[0].startTime } : null,
        });

        if (onSessionSaved && acts.length > 0) {
          onSessionSaved(loginEmail, acts);
        }
      } else {
        const errorMsg = data?.error || data?.detail || response.statusText || 'Error al obtener actividades';
        const diag = analyzeError(response.status, errorMsg, data);
        setActivitiesErrorDiagnostic(diag);
        addLog('ERROR', `✗ No se pudieron recuperar actividades (HTTP ${response.status} en ${duration}ms): ${errorMsg}`, data);
      }
    } catch (err: any) {
      const duration = Math.round(performance.now() - startTime);
      const diag = analyzeError(0, err.message);
      setActivitiesErrorDiagnostic(diag);
      addLog('ERROR', `✗ Error de red al solicitar actividades (${duration}ms): ${err.message}`);
    } finally {
      setIsFetchingActivities(false);
    }
  };

  // Copy full diagnostic report
  const handleCopyDiagnosticReport = () => {
    const reportLines = [
      `# INFORME DE DIAGNÓSTICO GARMIN CONNECT - ALPINE TRACKER`,
      `Fecha: ${new Date().toISOString()}`,
      `Plataforma: ${isNative ? 'Android APK (Capacitor)' : 'Web Browser'}`,
      `Modo Servidor: ${serverModeState.toUpperCase()}`,
      `URL Backend Remoto: ${getActiveGarminRemoteUrl()}`,
      `Estado de Salud: ${healthStatus.toUpperCase()}`,
      `Latencia: ${latencyMs !== null ? `${latencyMs}ms` : 'N/A'}`,
      `Último Ping: ${JSON.stringify(lastPingResponse, null, 2)}`,
      ``,
      `--- REGISTRO DE EVENTOS (LOGS) ---`,
      ...logs.map((l) => `[${l.timestamp}] [${l.level}] ${l.message}${l.details ? ` | ${JSON.stringify(l.details)}` : ''}`),
    ];

    navigator.clipboard.writeText(reportLines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 2500);
    addLog('INFO', 'Informe de diagnóstico copiado al portapapeles.');
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm overflow-hidden touch-pan-y">
      <motion.div
        initial={{ scale: 0.96, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        exit={{ scale: 0.96, opacity: 0 }}
        transition={{ duration: 0.2 }}
        className="bg-surface-container-lowest text-on-surface rounded-3xl w-full max-w-4xl shadow-2xl border border-outline-variant/15 flex flex-col h-[90dvh] sm:h-[94dvh] max-h-[96dvh] overflow-hidden my-auto"
      >
        {/* Top Header */}
        <div className="px-5 py-4 border-b border-outline-variant/15 flex items-center justify-between gap-3 bg-surface-container-low/70 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl sm:rounded-2xl bg-sky-500/15 border border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
              <span className="material-symbols-outlined text-xl sm:text-2xl font-bold">bug_report</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
                <h3 className="text-sm sm:text-base font-black text-primary truncate leading-tight">
                  {language === 'es' ? 'Depuración y Diagnóstico Garmin' : 'Garmin Debugger & Diagnostics'}
                </h3>
                <span className={`px-2 py-0.2 rounded-full text-[9px] sm:text-[10px] font-black uppercase tracking-wider flex items-center gap-1 ${
                  healthStatus === 'healthy'
                    ? 'bg-emerald-500/15 text-emerald-600 border border-emerald-500/30'
                    : healthStatus === 'hibernating'
                    ? 'bg-amber-500/15 text-amber-600 border border-amber-500/30'
                    : healthStatus === 'unhealthy'
                    ? 'bg-rose-500/15 text-rose-600 border border-rose-500/30'
                    : 'bg-surface-container text-on-surface-variant'
                }`}>
                  <span className="w-1.5 h-1.5 rounded-full bg-current"></span>
                  <span>{healthStatus === 'healthy' ? 'ONLINE' : healthStatus === 'hibernating' ? 'HIBERNANDO (503)' : healthStatus === 'unhealthy' ? 'OFFLINE' : 'ESTADO PENDIENTE'}</span>
                </span>
              </div>
              <p className="text-[10px] sm:text-[11px] text-on-surface-variant truncate mt-0.5">
                {language === 'es'
                  ? 'Diagnóstico en tiempo real, autenticación en vivo e inspección de errores de microservicio'
                  : 'Real-time diagnostics, live auth test & microservice error inspector'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        </div>

        {/* Tab Navigation Bar */}
        <div className="px-2.5 sm:px-4 py-1.5 sm:py-2 bg-surface-container-low/40 border-b border-outline-variant/15 flex items-center gap-1 sm:gap-2 overflow-x-auto shrink-0 scrollbar-none text-xs">
          <button
            type="button"
            onClick={() => setActiveTab('diagnostics')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer text-xs ${
              activeTab === 'diagnostics'
                ? 'bg-primary text-on-primary shadow-xs font-black'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm">health_and_safety</span>
            <span>{language === 'es' ? 'Diagnóstico & Render' : 'Diagnostics & Render'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('login-tester')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer text-xs ${
              activeTab === 'login-tester'
                ? 'bg-primary text-on-primary shadow-xs font-black'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm">key</span>
            <span>{language === 'es' ? 'Probar Inicio de Sesión' : 'Test Login'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('activities-tester')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer text-xs ${
              activeTab === 'activities-tester'
                ? 'bg-primary text-on-primary shadow-xs font-black'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm">directions_run</span>
            <span>{language === 'es' ? 'Probar Actividades' : 'Test Activities'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('mfa-guide')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer text-xs ${
              activeTab === 'mfa-guide'
                ? 'bg-primary text-on-primary shadow-xs font-black'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm">menu_book</span>
            <span>{language === 'es' ? 'Guía 2FA / Móvil' : '2FA & Mobile Guide'}</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-2.5 sm:px-3 py-1.5 rounded-xl font-bold transition-all flex items-center gap-1.5 whitespace-nowrap cursor-pointer text-xs ${
              activeTab === 'logs'
                ? 'bg-primary text-on-primary shadow-xs font-black'
                : 'text-on-surface-variant hover:text-primary hover:bg-surface-container'
            }`}
          >
            <span className="material-symbols-outlined text-sm">terminal</span>
            <span>{language === 'es' ? 'Consola de Logs' : 'Logs Console'}</span>
            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-surface-container font-mono">
              {logs.length}
            </span>
          </button>
        </div>

        {/* Modal Scrollable Content Container */}
        <div 
          className="flex-1 min-h-0 overflow-y-auto p-3 sm:p-5 space-y-4 text-xs touch-pan-y overscroll-contain"
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {/* TAB 1: DIAGNOSTICS & RENDER */}
          {activeTab === 'diagnostics' && (
            <div className="space-y-4">
              {/* Server Mode & Environment Card */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {/* Server Mode Switcher */}
                <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-sm text-sky-600">dns</span>
                      {language === 'es' ? 'Modo de Conexión' : 'Connection Mode'}
                    </span>
                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {serverModeState === 'local' ? 'LOCAL (Puerto 5001)' : 'REMOTO (Render Cloud)'}
                    </span>
                  </div>

                  {!isMobileDevice ? (
                    <div className="flex items-center bg-surface-container border border-outline-variant/15 p-1 rounded-xl text-xs font-bold">
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('local')}
                        className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                          serverModeState === 'local'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Local (PC)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('render')}
                        className={`flex-1 py-1.5 rounded-lg transition-all cursor-pointer text-center ${
                          serverModeState === 'render'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Remoto (Render)
                      </button>
                    </div>
                  ) : (
                    <div className="px-3 py-1.5 rounded-xl bg-sky-500/10 text-sky-700 dark:text-sky-300 font-bold text-xs text-center border border-sky-500/20">
                      {language === 'es' ? 'Servidor Remoto (Render Cloud)' : 'Remote Server (Render Cloud)'}
                    </div>
                  )}

                  <p className="text-[10px] text-on-surface-variant leading-relaxed">
                    {isNative
                      ? (language === 'es'
                        ? 'En Android APK, Python no puede correr localmente en el móvil. Siempre se utiliza el backend remoto en Render.'
                        : 'On Android APK, Python cannot run natively on the device. Remote Render server is always used.')
                      : (serverModeState === 'local'
                        ? (language === 'es' ? 'Conectando a http://localhost:5001 en esta PC.' : 'Connecting to http://localhost:5001 on this machine.')
                        : (language === 'es' ? 'Conectando al microservicio en la nube (Render).' : 'Connecting to the Render Cloud microservice.'))}
                  </p>
                </div>

                {/* Health & Latency Card */}
                <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-black uppercase tracking-wider text-primary flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-sm text-sky-600">speed</span>
                      {language === 'es' ? 'Estado y Latencia' : 'Health & Latency'}
                    </span>
                    <span className="text-primary font-mono font-bold text-xs">
                      {latencyMs !== null ? `${latencyMs} ms` : '--'}
                    </span>
                  </div>

                  <div className="p-2.5 bg-surface-container rounded-xl flex items-center justify-between">
                    <span className="text-[11px] text-on-surface-variant">
                      {language === 'es' ? 'Respuesta Microservicio:' : 'Microservice Response:'}
                    </span>
                    <span className={`font-mono font-bold text-[11px] ${
                      healthStatus === 'healthy' ? 'text-emerald-600' : healthStatus === 'hibernating' ? 'text-amber-600' : 'text-rose-600'
                    }`}>
                      {lastPingResponse?.status ? `HTTP ${lastPingResponse.status}` : (healthStatus === 'unknown' ? 'Sin verificar' : 'Error de Conexión')}
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={handlePingHealth}
                    disabled={isPinging}
                    className="w-full bg-surface-container hover:bg-surface-container-high text-primary font-bold py-2 rounded-xl border border-outline-variant/20 flex items-center justify-center gap-2 cursor-pointer transition-all active:scale-98 disabled:opacity-50"
                  >
                    <span className={`material-symbols-outlined text-sm ${isPinging ? 'animate-spin' : ''}`}>rotate_right</span>
                    <span>{isPinging ? (language === 'es' ? 'Comprobando Conexión...' : 'Checking Connection...') : (language === 'es' ? 'Hacer Ping al Microservicio' : 'Ping Microservice')}</span>
                  </button>
                </div>
              </div>

              {/* Render Status & Wake-up Card */}
              <div className="p-4 bg-gradient-to-br from-sky-500/10 via-surface-container-low to-surface-container-low rounded-2xl border border-sky-500/20 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-sky-600 text-lg font-bold">cloud_sync</span>
                    <h4 className="text-xs font-black text-primary">
                      {language === 'es' ? 'Estado del Servidor Remoto (Render Cloud)' : 'Remote Server Status (Render Cloud)'}
                    </h4>
                  </div>

                  <span className="text-[10px] font-mono text-on-surface-variant break-all">
                    {getActiveGarminRemoteUrl()}
                  </span>
                </div>

                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'El plan gratuito de Render pone en reposo las instancias inactivas. Cuando el servidor hiberna, las peticiones fallan con "503 hibernate-wake-error" hasta que el contenedor completa su arranque (30 a 60 segundos).'
                    : 'Free-tier instances on Render sleep when idle. Requests fail with "503 hibernate-wake-error" until the cold-start completes (30-60 seconds).'}
                </p>

                {/* Wake Up Button & Progress */}
                <div className="space-y-2">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={handleWakeUpRender}
                      disabled={isWakingRender}
                      className="bg-sky-600 hover:bg-sky-700 text-white font-black px-4 py-2 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <span className={`material-symbols-outlined text-sm ${isWakingRender ? 'animate-spin' : ''}`}>
                        {isWakingRender ? 'rotate_right' : 'power_settings_new'}
                      </span>
                      <span>
                        {isWakingRender
                          ? (language === 'es' ? 'Despertando Servidor Render...' : 'Waking up Render...')
                          : (language === 'es' ? 'Despertar Servidor Render (Cold-Start)' : 'Wake up Render Server')}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setIsEditingCustomUrl(!isEditingCustomUrl)}
                      className="bg-surface-container hover:bg-surface-container-high text-on-surface font-bold px-3 py-2 rounded-xl border border-outline-variant/20 transition-all text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">edit</span>
                      <span>{language === 'es' ? 'Cambiar URL Remota' : 'Custom Remote URL'}</span>
                    </button>
                  </div>

                  {isWakingRender && (
                    <div className="flex items-center gap-2 text-[11px] font-mono text-sky-600 dark:text-sky-400 bg-sky-500/10 border border-sky-500/20 px-3 py-2 rounded-xl mt-2">
                      <span className="material-symbols-outlined text-sm animate-spin">progress_activity</span>
                      <span>{wakeMessage}</span>
                    </div>
                  )}
                  {!isWakingRender && wakeMessage && (
                    <div className="flex items-center gap-2 text-[11px] font-mono text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-3 py-2 rounded-xl mt-2">
                      <span className="material-symbols-outlined text-sm">check_circle</span>
                      <span>{wakeMessage}</span>
                    </div>
                  )}
                </div>

                {/* Custom URL Editor */}
                {isEditingCustomUrl && (
                  <motion.div
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    className="p-3 bg-surface-container rounded-xl border border-outline-variant/15 space-y-2"
                  >
                    <label className="block text-[11px] font-bold text-primary">
                      {language === 'es' ? 'URL personalizada del microservicio Garmin (Python):' : 'Custom Garmin microservice URL (Python):'}
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="url"
                        value={customRemoteUrl}
                        onChange={(e) => setCustomRemoteUrlState(e.target.value)}
                        placeholder="https://tu-servicio-render.onrender.com"
                        className="flex-1 bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-1.5 text-xs text-primary font-mono focus:outline-none focus:border-sky-500"
                      />
                      <button
                        type="button"
                        onClick={handleSaveCustomRemoteUrl}
                        className="bg-sky-600 hover:bg-sky-700 text-white font-bold px-3 py-1.5 rounded-xl cursor-pointer"
                      >
                        {language === 'es' ? 'Guardar' : 'Save'}
                      </button>
                      <button
                        type="button"
                        onClick={handleResetDefaultRemoteUrl}
                        className="bg-surface-container-high text-on-surface font-bold px-2.5 py-1.5 rounded-xl cursor-pointer text-[10px]"
                      >
                        {language === 'es' ? 'Restablecer' : 'Reset'}
                      </button>
                    </div>
                  </motion.div>
                )}
              </div>

              {/* Diagnostic Raw Details Collapsible */}
              {lastPingResponse && (
                <div className="p-3.5 bg-slate-950 text-slate-200 rounded-2xl border border-slate-800 space-y-2 font-mono text-[11px]">
                  <div className="flex items-center justify-between text-slate-400">
                    <span className="flex items-center gap-1.5">
                      <span className="material-symbols-outlined text-sm text-sky-400">code</span>
                      {language === 'es' ? 'Cabeceras y Respuesta del Servidor' : 'Server Headers & Response'}
                    </span>
                    <span className="text-[10px]">HTTP {lastPingResponse.status}</span>
                  </div>
                  <pre className="p-2 bg-slate-900 rounded-xl overflow-x-auto text-[10px] text-amber-300">
                    {JSON.stringify(lastPingResponse, null, 2)}
                  </pre>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: LIVE LOGIN TESTER & REAL ERROR INSPECTOR */}
          {activeTab === 'login-tester' && (
            <div className="space-y-4">
              <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-sky-600 text-lg font-bold">lock_open</span>
                    <h4 className="text-xs font-black text-primary">
                      {language === 'es' ? 'Probador de Autenticación Garmin en Vivo' : 'Live Garmin Authentication Tester'}
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono text-on-surface-variant">
                    Endpoint: /api/garmin/login
                  </span>
                </div>

                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Introduce o verifica tus credenciales reales de Garmin Connect. Este probador ejecutará el handshake directo con el microservicio para mostrar el error exacto que devuelve Garmin.'
                    : 'Test your Garmin Connect credentials directly. This tool performs the handshake with the Python microservice and displays the exact raw response and error reason.'}
                </p>

                {/* Server Mode Switcher for Login */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-surface-container rounded-xl border border-outline-variant/15">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-sky-600 text-base shrink-0">dns</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-primary">
                          {language === 'es' ? 'Servidor de Autenticación:' : 'Authentication Server:'}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {serverModeState === 'local' ? 'LOCAL (localhost:5001)' : 'REMOTO (Render)'}
                        </span>
                      </div>
                      <span className="text-[9px] text-on-surface-variant font-mono truncate block">
                        {serverModeState === 'local' ? 'http://localhost:5001/api/garmin/login' : `${getActiveGarminRemoteUrl()}/api/garmin/login`}
                      </span>
                    </div>
                  </div>
                  {!isMobileDevice && (
                    <div className="flex items-center bg-surface-container-lowest border border-outline-variant/15 p-0.5 rounded-lg text-xs font-bold shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('local')}
                        className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                          serverModeState === 'local'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Local (PC)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('render')}
                        className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                          serverModeState === 'render'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Remoto (Render)
                      </button>
                    </div>
                  )}
                </div>

                {/* Form Fields */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-bold text-primary mb-1">
                      {language === 'es' ? 'Correo de Garmin Connect' : 'Garmin Connect Email'}
                    </label>
                    <input
                      type="email"
                      value={loginEmail}
                      onChange={(e) => setLoginEmail(e.target.value)}
                      placeholder="atleta@garmin.com"
                      className="w-full bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs text-primary focus:outline-none focus:border-sky-500"
                    />
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-1">
                      <label className="block text-[11px] font-bold text-primary">
                        {language === 'es' ? 'Contraseña de Garmin' : 'Garmin Password'}
                      </label>
                      <button
                        type="button"
                        onClick={() => setShowPassword(!showPassword)}
                        className="text-[10px] text-sky-600 font-bold hover:underline cursor-pointer"
                      >
                        {showPassword ? (language === 'es' ? 'Ocultar' : 'Hide') : (language === 'es' ? 'Mostrar' : 'Show')}
                      </button>
                    </div>
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder="••••••••••••"
                      className="w-full bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-3 py-2 text-xs text-primary focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {/* Checkbox Save Session */}
                <div className="flex items-center gap-2 pt-1">
                  <input
                    type="checkbox"
                    id="saveSessionCheck"
                    checked={saveSessionOnSuccess}
                    onChange={(e) => setSaveSessionOnSuccess(e.target.checked)}
                    className="rounded text-sky-600 focus:ring-sky-500 h-4 w-4"
                  />
                  <label htmlFor="saveSessionCheck" className="text-[11px] font-medium text-on-surface cursor-pointer">
                    {language === 'es'
                      ? 'Conectar y guardar la sesión en Alpine Tracker si la prueba tiene éxito'
                      : 'Connect and persist session in Alpine Tracker on successful test'}
                  </label>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-2 pt-2 flex-wrap">
                  <button
                    type="button"
                    onClick={handleLiveLoginTest}
                    disabled={isLoggingIn || !loginEmail || !loginPassword}
                    className="bg-sky-600 hover:bg-sky-700 text-white font-black px-4 py-2.5 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer text-xs disabled:opacity-50"
                  >
                    {isLoggingIn ? (
                      <>
                        <span className="material-symbols-outlined text-sm animate-spin">rotate_right</span>
                        <span>{language === 'es' ? 'Autenticando en Garmin...' : 'Authenticating...'}</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-sm">login</span>
                        <span>{language === 'es' ? 'Probar Inicio de Sesión Real' : 'Test Real Garmin Login'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* SUCCESS RESULT CARD */}
              {loginResult?.success && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 bg-emerald-500/10 border-2 border-emerald-500/30 rounded-2xl space-y-2 text-emerald-800 dark:text-emerald-300"
                >
                  <div className="flex items-center gap-2 font-black text-xs">
                    <span className="material-symbols-outlined text-emerald-600">check_circle</span>
                    <span>{language === 'es' ? '¡Autenticación con Garmin Connect Exitosa!' : 'Garmin Connect Authentication Succeeded!'}</span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    {language === 'es'
                      ? `La sesión ha sido validada por el microservicio. Nombre de usuario detectado: ${loginResult.data?.fullName || loginEmail}`
                      : `Session validated. User profile name: ${loginResult.data?.fullName || loginEmail}`}
                  </p>
                  <div className="pt-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('activities-tester')}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">cloud_download</span>
                      <span>{language === 'es' ? 'Ir a Probar Descarga de Actividades' : 'Test Downloading Activities'}</span>
                    </button>
                  </div>
                </motion.div>
              )}

              {/* ERROR DIAGNOSTIC CARD */}
              {loginErrorDiagnostic && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  className="p-4 bg-rose-500/10 border-2 border-rose-500/30 rounded-2xl space-y-3"
                >
                  <div className="flex items-center justify-between flex-wrap gap-2 border-b border-rose-500/20 pb-2">
                    <div className="flex items-center gap-2">
                      <span className="material-symbols-outlined text-rose-600 font-bold">error</span>
                      <h4 className="font-black text-xs text-rose-700 dark:text-rose-300">
                        {loginErrorDiagnostic.title}
                      </h4>
                    </div>
                    {loginErrorDiagnostic.httpStatus && (
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-black bg-rose-500/20 text-rose-700 dark:text-rose-300">
                        HTTP {loginErrorDiagnostic.httpStatus}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 text-[11px]">
                    <p className="text-primary font-bold">
                      {loginErrorDiagnostic.message}
                    </p>
                    <div className="p-2.5 bg-surface-container-lowest rounded-xl border border-rose-500/20 text-on-surface-variant flex items-start gap-2">
                      <span className="material-symbols-outlined text-amber-500 text-sm shrink-0 mt-0.5">tips_and_updates</span>
                      <div>
                        <span className="font-bold text-primary block mb-0.5">{language === 'es' ? 'Acción recomendada:' : 'Recommended action:'}</span>
                        <span>{loginErrorDiagnostic.suggestion}</span>
                      </div>
                    </div>
                  </div>

                  {/* Contextual Action Shortcut */}
                  {loginErrorDiagnostic.type === 'RENDER_HIBERNATION' && (
                    <button
                      type="button"
                      onClick={handleWakeUpRender}
                      className="bg-sky-600 hover:bg-sky-700 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">power_settings_new</span>
                      <span>{language === 'es' ? 'Despertar Render Ahora' : 'Wake up Render Now'}</span>
                    </button>
                  )}

                  {loginErrorDiagnostic.type === 'MFA_REQUIRED' && (
                    <button
                      type="button"
                      onClick={() => setActiveTab('mfa-guide')}
                      className="bg-amber-600 hover:bg-amber-700 text-white font-bold px-3 py-1.5 rounded-xl text-[11px] flex items-center gap-1.5 cursor-pointer"
                    >
                      <span className="material-symbols-outlined text-sm">menu_book</span>
                      <span>{language === 'es' ? 'Ver Guía de Desactivación 2FA' : 'View 2FA Guide'}</span>
                    </button>
                  )}

                  {/* Raw Error JSON Viewer */}
                  {loginErrorDiagnostic.rawDetails && (
                    <div className="pt-1">
                      <span className="text-[10px] font-mono text-on-surface-variant block mb-1">
                        {language === 'es' ? 'Volcado de error devuelto por el microservicio:' : 'Raw error details returned by microservice:'}
                      </span>
                      <pre className="p-2.5 bg-slate-950 text-rose-300 rounded-xl overflow-x-auto text-[10px] font-mono">
                        {JSON.stringify(loginErrorDiagnostic.rawDetails, null, 2)}
                      </pre>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          )}

          {/* TAB 3: LIVE ACTIVITIES TESTER */}
          {activeTab === 'activities-tester' && (
            <div className="space-y-4">
              <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-3.5">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <span className="material-symbols-outlined text-sky-600 text-lg font-bold">directions_run</span>
                    <h4 className="text-xs font-black text-primary">
                      {language === 'es' ? 'Probador de Descarga de Actividades' : 'Activities Fetch Tester'}
                    </h4>
                  </div>
                  <span className="text-[10px] font-mono text-on-surface-variant">
                    Endpoint: /api/garmin/activities
                  </span>
                </div>

                {/* Server Mode Switcher for Activities */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 p-3 bg-surface-container rounded-xl border border-outline-variant/15">
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="material-symbols-outlined text-sky-600 text-base shrink-0">dns</span>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[11px] font-bold text-primary">
                          {language === 'es' ? 'Servidor de Actividades:' : 'Activities Server:'}
                        </span>
                        <span className="px-1.5 py-0.2 rounded text-[9px] font-mono font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {serverModeState === 'local' ? 'LOCAL (localhost:5001)' : 'REMOTO (Render)'}
                        </span>
                      </div>
                      <span className="text-[9px] text-on-surface-variant font-mono truncate block">
                        {serverModeState === 'local' ? 'http://localhost:5001/api/garmin/activities' : `${getActiveGarminRemoteUrl()}/api/garmin/activities`}
                      </span>
                    </div>
                  </div>
                  {!isMobileDevice && (
                    <div className="flex items-center bg-surface-container-lowest border border-outline-variant/15 p-0.5 rounded-lg text-xs font-bold shrink-0">
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('local')}
                        className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                          serverModeState === 'local'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Local (PC)
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleServerMode('render')}
                        className={`px-3 py-1 rounded-md transition-all cursor-pointer ${
                          serverModeState === 'render'
                            ? 'bg-primary text-on-primary shadow-xs font-black'
                            : 'text-on-surface-variant hover:text-primary'
                        }`}
                      >
                        Remoto (Render)
                      </button>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-3 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] text-on-surface-variant font-bold">
                      {language === 'es' ? 'Límite de actividades:' : 'Limit:'}
                    </span>
                    <select
                      value={activitiesLimit}
                      onChange={(e) => setActivitiesLimit(Number(e.target.value))}
                      className="bg-surface-container-lowest border border-outline-variant/20 rounded-xl px-2.5 py-1 text-xs text-primary font-bold focus:outline-none"
                    >
                      <option value={5}>5 actividades</option>
                      <option value={10}>10 actividades</option>
                      <option value={20}>20 actividades</option>
                    </select>
                  </div>

                  <button
                    type="button"
                    onClick={handleLiveFetchActivities}
                    disabled={isFetchingActivities || !loginEmail}
                    className="bg-sky-600 hover:bg-sky-700 text-white font-black px-4 py-2 rounded-xl transition-all shadow-sm active:scale-95 flex items-center gap-2 cursor-pointer text-xs disabled:opacity-50"
                  >
                    {isFetchingActivities ? (
                      <>
                        <span className="material-symbols-outlined text-sm animate-spin">rotate_right</span>
                        <span>{language === 'es' ? 'Consultando Garmin...' : 'Fetching...'}</span>
                      </>
                    ) : (
                      <>
                        <span className="material-symbols-outlined text-sm">cloud_download</span>
                        <span>{language === 'es' ? 'Probar Descarga de Actividades' : 'Fetch Activities Now'}</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Activities Error Diagnostic */}
              {activitiesErrorDiagnostic && (
                <div className="p-4 bg-rose-500/10 border-2 border-rose-500/30 rounded-2xl space-y-2">
                  <div className="flex items-center gap-2 font-black text-xs text-rose-700 dark:text-rose-300">
                    <span className="material-symbols-outlined text-rose-600">error</span>
                    <span>{activitiesErrorDiagnostic.title}</span>
                  </div>
                  <p className="text-[11px] text-primary">{activitiesErrorDiagnostic.message}</p>
                  <p className="text-[10px] text-on-surface-variant">{activitiesErrorDiagnostic.suggestion}</p>
                  {activitiesErrorDiagnostic.rawDetails && (
                    <pre className="p-2.5 bg-slate-950 text-rose-300 rounded-xl overflow-x-auto text-[10px] font-mono mt-2">
                      {JSON.stringify(activitiesErrorDiagnostic.rawDetails, null, 2)}
                    </pre>
                  )}
                </div>
              )}

              {/* Activities Result List */}
              {fetchedActivities.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-xs text-primary uppercase tracking-wider">
                      {language === 'es' ? 'Actividades recuperadas con éxito:' : 'Fetched workouts:'} ({fetchedActivities.length})
                    </span>
                  </div>

                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {fetchedActivities.map((act, i) => (
                      <div
                        key={act.id || i}
                        className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/15 flex items-center justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-[9px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300 px-1.5 py-0.5 rounded uppercase">
                              {act.type || 'Garmin'}
                            </span>
                            <span className="text-[10px] text-on-surface-variant font-mono">
                              {act.startTime || 'Reciente'}
                            </span>
                          </div>
                          <h5 className="font-bold text-primary text-xs mt-1">{act.name || 'Actividad Garmin'}</h5>
                          <p className="text-[10px] text-on-surface-variant">
                            {((act.distance || 0) / 1000).toFixed(2)} km • {Math.round((act.duration || 0) / 60)} min
                            {act.calories ? ` • ${act.calories} kcal` : ''}
                            {act.averageHR ? ` • ${act.averageHR} ppm` : ''}
                          </p>
                        </div>

                        {act.referenceUrl && (
                          <GarminConnectBadge
                            url={act.referenceUrl}
                            size="sm"
                            title={language === 'es' ? 'Ver en Garmin Connect' : 'View on Garmin Connect'}
                          />
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: MFA & MOBILE ARCHITECTURE GUIDE */}
          {activeTab === 'mfa-guide' && (
            <div className="space-y-4">
              {/* Architecture Explanation */}
              <div className="p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-sky-600 text-lg font-bold">smartphone</span>
                  <h4 className="text-xs font-black text-primary">
                    {language === 'es' ? '¿Por qué se usa un servidor remoto en móviles?' : 'Why is a remote server used on mobile devices?'}
                  </h4>
                </div>

                <div className="space-y-2 text-[11px] text-on-surface-variant leading-relaxed">
                  <p>
                    {language === 'es'
                      ? 'Los teléfonos móviles (Android / iOS) ejecutan la aplicación como un paquete compilado de Capacitor / WebView. En estos sistemas no es posible instalar ni ejecutar un entorno completo de Python con librerías nativas como garth y python-garminconnect.'
                      : 'Mobile devices run the app inside a Capacitor WebView container. Full Python environments cannot be embedded directly on mobile.'}
                  </p>
                  <p>
                    {language === 'es'
                      ? 'Por este motivo, la app en Android se comunica de forma automática y transparente con el microservicio Python alojado en Render Cloud (https://alpine-tracker-backend.onrender.com), el cual maneja la autenticación y descarga de actividades de Garmin Connect.'
                      : 'For this reason, the mobile app connects to the remote Python microservice hosted on Render Cloud, which handles Garmin Connect authentication and data retrieval.'}
                  </p>
                </div>
              </div>

              {/* 2FA / MFA Instructions */}
              <div className="p-4 bg-amber-500/10 border border-amber-500/30 rounded-2xl space-y-3">
                <div className="flex items-center gap-2 text-amber-700 dark:text-amber-300">
                  <span className="material-symbols-outlined text-lg font-bold">security</span>
                  <h4 className="text-xs font-black">
                    {language === 'es' ? 'Instrucciones para 2FA / Verificación en Dos Pasos' : '2FA / Two-Factor Authentication Instructions'}
                  </h4>
                </div>

                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Si al conectar Garmin recibes el error "MFA_REQUIRED" o "2FA", sigue estos sencillos pasos para permitir la sincronización automática:'
                    : 'If you receive an "MFA_REQUIRED" error, follow these steps to allow automated sync:'}
                </p>

                <ol className="list-decimal list-inside space-y-1.5 text-[11px] text-primary font-medium pl-1">
                  <li>
                    {language === 'es' ? 'Abre ' : 'Open '}
                    <a
                      href="https://connect.garmin.com"
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sky-600 font-bold underline"
                    >
                      connect.garmin.com
                    </a>
                    {language === 'es' ? ' e inicia sesión en tu navegador.' : ' and log in.'}
                  </li>
                  <li>
                    {language === 'es'
                      ? 'Ve a Configuración de la cuenta (icono de perfil > Configuración de la cuenta).'
                      : 'Go to Account Settings (Profile icon > Account Settings).'}
                  </li>
                  <li>
                    {language === 'es'
                      ? 'Haz clic en "Seguridad de la cuenta" y desactiva la "Verificación en dos pasos".'
                      : 'Click "Account Security" and toggle off "Two-Step Verification".'}
                  </li>
                  <li>
                    {language === 'es'
                      ? 'Vuelve a esta pantalla y pulsa "Probar Inicio de Sesión Real".'
                      : 'Return to this screen and click "Test Real Garmin Login".'}
                  </li>
                </ol>
              </div>
            </div>
          )}

          {/* TAB 5: LOGS CONSOLE */}
          {activeTab === 'logs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold text-primary">
                  {language === 'es' ? 'Registro de eventos del microservicio y red' : 'Microservice and network event stream'}
                </span>

                <button
                  type="button"
                  onClick={handleCopyDiagnosticReport}
                  className="bg-surface-container hover:bg-surface-container-high text-primary font-bold px-3 py-1.5 rounded-xl border border-outline-variant/15 flex items-center gap-1.5 cursor-pointer text-xs transition-all"
                >
                  <span className="material-symbols-outlined text-sm">{copiedReport ? 'check' : 'content_copy'}</span>
                  <span>{copiedReport ? (language === 'es' ? 'Informe Copiado' : 'Report Copied') : (language === 'es' ? 'Copiar Informe Completo' : 'Copy Full Report')}</span>
                </button>
              </div>

              <DebugConsole
                logs={logs}
                onClear={() => setLogs([])}
                title={language === 'es' ? 'Consola Garmin' : 'Garmin Console'}
                maxHeight="340px"
                language={language}
              />
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-3.5 sm:p-4 border-t border-outline-variant/15 flex items-center justify-between gap-3 bg-surface-container-low/70 shrink-0">
          <div className="flex items-center gap-2 text-[11px] text-on-surface-variant font-medium min-w-0">
            <span className="material-symbols-outlined text-sm text-emerald-600 shrink-0">verified_user</span>
            <span className="truncate">
              {language === 'es'
                ? 'Bóveda cifrada AES-256-GCM activa'
                : 'AES-256-GCM secure vault active'}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyDiagnosticReport}
              title={language === 'es' ? 'Copiar informe técnico completo' : 'Copy complete technical report'}
              className="px-3 py-2 rounded-xl font-bold bg-surface-container hover:bg-surface-container-high text-primary border border-outline-variant/15 transition-all text-xs flex items-center gap-1 cursor-pointer"
            >
              <span className="material-symbols-outlined text-sm">{copiedReport ? 'check' : 'summarize'}</span>
              <span className="hidden sm:inline">{copiedReport ? (language === 'es' ? 'Copiado' : 'Copied') : (language === 'es' ? 'Copiar Informe' : 'Copy Report')}</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2 rounded-xl font-black bg-primary text-on-primary shadow-sm hover:shadow transition-all active:scale-95 cursor-pointer text-xs"
            >
              {language === 'es' ? 'Cerrar' : 'Close'}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Capacitor } from '@capacitor/core';
import { db, auth } from '../firebase';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { getServerMode, setServerMode } from '../utils/networkUtils';

interface GarminDebuggerModalProps {
  isOpen: boolean;
  onClose: () => void;
  garminEmail: string;
  garminPassword: string;
  getAbsoluteApiUrl: (path: string) => string;
  language?: string;
}

interface LogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

interface HealthResult {
  status: string;
  garminconnect_version: string;
  cached_sessions: number;
  pingMs: number;
  firebaseInitialized?: boolean;
}

interface TestResult {
  success: boolean;
  message?: string;
  email?: string;
  fullName?: string;
  today?: string;
  dailySteps?: number;
  recentActivitiesCount?: number;
  pingMs?: number;
  error?: string;
}

export const GarminDebuggerModal: React.FC<GarminDebuggerModalProps> = ({
  isOpen,
  onClose,
  garminEmail,
  garminPassword,
  getAbsoluteApiUrl,
  language = 'es'
}) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isRunningHealthCheck, setIsRunningHealthCheck] = useState(false);
  const [isRunningAuthTest, setIsRunningAuthTest] = useState(false);
  const [healthResult, setHealthResult] = useState<HealthResult | null>(null);
  const [testResult, setTestResult] = useState<TestResult | null>(null);
  const [mfaDetected, setMfaDetected] = useState(false);
  const [mfaMessage, setMfaMessage] = useState<string | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [serverMode, setServerModeState] = useState<'local' | 'render'>(() => getServerMode());

  const consoleEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleModeChange = () => {
      setServerModeState(getServerMode());
    };
    window.addEventListener('server_mode_changed', handleModeChange);
    return () => window.removeEventListener('server_mode_changed', handleModeChange);
  }, []);

  const addLog = (type: 'info' | 'success' | 'warning' | 'error', text: string) => {
    const timeStr = new Date().toLocaleTimeString('es-ES', { hour12: false });
    const newEntry: LogEntry = {
      id: Math.random().toString(36).substring(2, 9),
      timestamp: timeStr,
      type,
      text
    };
    setLogs(prev => [...prev, newEntry]);
  };

  useEffect(() => {
    if (isOpen && logs.length === 0) {
      const targetHealthUrl = getAbsoluteApiUrl('/api/garmin/health');
      let targetBase = 'https://alpine-tracker-backend.onrender.com';
      try {
        if (targetHealthUrl.startsWith('http')) {
          targetBase = new URL(targetHealthUrl).origin;
        } else if (typeof window !== 'undefined') {
          targetBase = window.location.origin;
        }
      } catch (e) {
        targetBase = 'https://alpine-tracker-backend.onrender.com';
      }

      addLog('info', language === 'es' ? 'Depurador de Garmin inicializado.' : 'Garmin Debugger initialized.');
      addLog('info', language === 'es' 
        ? `Servidor backend objetivo: ${targetBase} (Modo: ${serverMode.toUpperCase()})` 
        : `Target backend server: ${targetBase} (Mode: ${serverMode.toUpperCase()})`);
    }
  }, [isOpen, serverMode]);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const maskEmail = (email: string) => {
    if (!email) return language === 'es' ? '(no proporcionado)' : '(not provided)';
    const parts = email.split('@');
    if (parts.length < 2) return email;
    const name = parts[0];
    const maskedName = name.length > 2 ? `${name.substring(0, 2)}***` : `${name}*`;
    return `${maskedName}@${parts[1]}`;
  };

  const runHealthCheck = async (): Promise<boolean> => {
    setIsRunningHealthCheck(true);
    const rawTargetUrl = getAbsoluteApiUrl('/api/garmin/health');
    const fullTargetUrl = rawTargetUrl.startsWith('http')
      ? rawTargetUrl
      : `${typeof window !== 'undefined' ? window.location.origin : ''}${rawTargetUrl}`;

    addLog('info', `--> GET ${fullTargetUrl}...`);
    const startTime = performance.now();

    try {
      const res = await fetch(rawTargetUrl, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      });
      const endTime = performance.now();
      const pingMs = Math.round(endTime - startTime);

      if (!res.ok) {
        let errText = `HTTP ${res.status} ${res.statusText}`;
        try {
          const errJson = await res.json();
          if (errJson.error) errText = errJson.error;
        } catch (_) {}

        addLog('error', `[HEALTH ERROR] ${errText} (${pingMs}ms)`);
        if (res.status === 503) {
          addLog('warning', language === 'es'
            ? 'Sugerencia: El servicio backend de Garmin en Render podría estarse iniciando (Cold Start). Reintenta en unos segundos.'
            : 'Hint: Garmin backend service on Render might be starting up (Cold Start). Retry in a few seconds.');
        }
        setHealthResult(null);
        return false;
      }

      const data = await res.json();
      const hData: HealthResult = {
        status: data.status || 'ok',
        garminconnect_version: data.garminconnect_version || '>=0.2.21',
        cached_sessions: typeof data.cached_sessions === 'number' ? data.cached_sessions : 0,
        pingMs
      };

      setHealthResult(hData);
      addLog('success', `[HEALTH OK] HTTP 200 (${pingMs}ms) | garminconnect: ${hData.garminconnect_version} | Sesiones activas en caché: ${hData.cached_sessions}`);
      return true;
    } catch (err: any) {
      const endTime = performance.now();
      const pingMs = Math.round(endTime - startTime);
      addLog('error', `[HEALTH FAILURE] ${err.message || String(err)} (${pingMs}ms)`);
      addLog('warning', language === 'es'
        ? 'Asegúrate de que el servidor backend esté en ejecución y sea accesible.'
        : 'Ensure the backend server is running and accessible.');
      setHealthResult(null);
      return false;
    } finally {
      setIsRunningHealthCheck(false);
    }
  };

  const runAuthTest = async (): Promise<boolean> => {
    // Retrieve local session files if they exist on user settings document or localStorage
    let sessionFiles = null;
    const currentUser = auth.currentUser;
    if (currentUser) {
      try {
        const settingsSnap = await getDoc(doc(db, 'settings', currentUser.uid));
        if (settingsSnap.exists()) {
          const settingsData = settingsSnap.data();
          sessionFiles = settingsData?.garminConfig?.sessionFiles || null;
        }
      } catch (e: any) {
        addLog('warning', `Failed to load sessionFiles from Firestore settings: ${e.message}`);
      }
    }

    if (!sessionFiles && typeof window !== 'undefined' && localStorage.getItem('garmin_session_files')) {
      try {
        sessionFiles = JSON.parse(localStorage.getItem('garmin_session_files') || 'null');
      } catch (e) {
        sessionFiles = null;
      }
    }

    if (!garminEmail || (!garminPassword && !sessionFiles)) {
      addLog('warning', language === 'es'
        ? 'Se requiere email y contraseña (o tokens de sesión guardados) para ejecutar el diagnóstico.'
        : 'Email and password (or saved session tokens) are required to run authentication diagnostic.');
      return false;
    }

    setIsRunningAuthTest(true);
    setMfaDetected(false);
    setMfaMessage(null);

    if (sessionFiles) {
      addLog('info', language === 'es'
        ? 'Se encontraron archivos de sesión local (Garth) para transferir al servidor.'
        : 'Found local session files (Garth) to pass to the server.');
    }

    const rawTargetUrl = getAbsoluteApiUrl('/api/garmin/test');
    const fullTargetUrl = rawTargetUrl.startsWith('http')
      ? rawTargetUrl
      : `${typeof window !== 'undefined' ? window.location.origin : ''}${rawTargetUrl}`;

    addLog('info', `--> POST ${fullTargetUrl} (Email: ${maskEmail(garminEmail)})...`);
    const startTime = performance.now();

    try {
      const res = await fetch(rawTargetUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: garminEmail, password: garminPassword, sessionFiles })
      });

      const endTime = performance.now();
      const pingMs = Math.round(endTime - startTime);
      const data = await res.json();

      if (!res.ok || !data.success) {
        const errorDetail = data.detail || data.error || (language === 'es' ? 'Error desconocido de autenticación' : 'Unknown auth error');
        addLog('error', `[TEST FAILED] HTTP ${res.status} (${pingMs}ms): ${errorDetail}`);

        const errLower = String(errorDetail).toLowerCase();
        if (errLower.includes('mfa') || errLower.includes('two-factor') || errLower.includes('2fa') || errLower.includes('totp') || errLower.includes('verif')) {
          setMfaDetected(true);
          setMfaMessage(errorDetail);
          addLog('warning', language === 'es'
            ? '⚠️ MFA/2FA DETECTADO: Garmin Connect requiere verificación en dos pasos. Desactívala en la configuración de seguridad de Garmin.com.'
            : '⚠️ MFA/2FA DETECTED: Garmin Connect requires two-factor verification. Disable it in Garmin.com security settings.');
        } else if (res.status === 429 || errLower.includes('429') || errLower.includes('rate limit')) {
          addLog('warning', language === 'es'
            ? '⚠️ RATE LIMIT 429: Garmin Connect ha limitado temporalmente las peticiones. La sesión local no ha sido purgada.'
            : '⚠️ RATE LIMIT 429: Garmin Connect rate limit reached. Local session was preserved.');
        } else if (res.status === 401) {
          addLog('error', language === 'es'
            ? 'Credenciales no válidas. Revisa el correo y la contraseña.'
            : 'Invalid credentials. Please verify your email and password.');
        }

        setTestResult({
          success: false,
          pingMs,
          error: errorDetail
        });
        return false;
      }

      // If the response returned fresh sessionFiles, backup them in client's settings doc and localStorage
      if (data.sessionFiles) {
        localStorage.setItem('garmin_session_files', JSON.stringify(data.sessionFiles));
        if (currentUser) {
          try {
            const settingsSnap = await getDoc(doc(db, 'settings', currentUser.uid));
            const existingGarminConfig = settingsSnap.exists() ? settingsSnap.data()?.garminConfig : {};
            await setDoc(doc(db, 'settings', currentUser.uid), {
              garminConfig: {
                ...existingGarminConfig,
                sessionFiles: data.sessionFiles
              }
            }, { merge: true });
            addLog('success', language === 'es'
              ? 'Tokens de sesión de Garth guardados con éxito en la configuración de Firestore y localStorage.'
              : 'Garth session tokens successfully backed up in Firestore settings and localStorage.');
          } catch (dbErr: any) {
            addLog('warning', `Failed to backup session tokens to Firestore: ${dbErr.message}`);
          }
        }
      }

      const tData: TestResult = {
        success: true,
        fullName: data.fullName || 'Usuario Garmin',
        today: data.today,
        dailySteps: data.dailySteps ?? 0,
        recentActivitiesCount: data.recentActivitiesCount ?? 0,
        pingMs
      };

      setTestResult(tData);
      addLog('success', `[TEST OK] Autenticación y sesión garth verificadas con éxito (${pingMs}ms)`);
      addLog('success', `Usuario: "${tData.fullName}" | Pasos hoy: ${tData.dailySteps} | Actividades recientes: ${tData.recentActivitiesCount}`);
      return true;

    } catch (err: any) {
      const endTime = performance.now();
      const pingMs = Math.round(endTime - startTime);
      addLog('error', `[TEST EXCEPTION] ${err.message || String(err)} (${pingMs}ms)`);
      setTestResult({
        success: false,
        pingMs,
        error: err.message || String(err)
      });
      return false;
    } finally {
      setIsRunningAuthTest(false);
    }
  };

  const runFullDiagnostic = async () => {
    addLog('info', '========================================');
    addLog('info', language === 'es' ? 'INICIANDO DIAGNÓSTICO COMPLETO DE GARMIN' : 'STARTING FULL GARMIN DIAGNOSTIC');
    addLog('info', '========================================');

    const healthOk = await runHealthCheck();
    if (healthOk) {
      await runAuthTest();
    } else {
      addLog('warning', language === 'es'
        ? 'El diagnóstico de autenticación se omitió porque el health check del microservicio falló.'
        : 'Auth diagnostic skipped because health check failed.');
    }
  };

  const copyDiagnosticReport = () => {
    const timestamp = new Date().toISOString();
    const reportLines = [
      `# ALPINE TRACKER - REPORTE DE DIAGNÓSTICO GARMIN CONNECT`,
      `Fecha: ${timestamp}`,
      `Navegador: ${navigator.userAgent}`,
      `Email configurado: ${maskEmail(garminEmail)}`,
      `Password presente: ${garminPassword ? 'SÍ' : 'NO'}`,
      ``,
      `--- ESTADO DEL SERVIDOR BACKEND GARMIN CONNECT ---`,
      `Backend URL: ${getAbsoluteApiUrl('') || 'https://alpine-tracker-backend.onrender.com'}`,
      `Salud: ${healthResult ? 'OK' : 'ERROR / SIN VERIFICAR'}`,
      `garminconnect Version: ${healthResult?.garminconnect_version || 'N/A'}`,
      `Sesiones en caché: ${healthResult?.cached_sessions ?? 'N/A'}`,
      `Ping Health Check: ${healthResult?.pingMs ?? 'N/A'} ms`,
      ``,
      `--- ESTADO DE AUTENTICACIÓN Y GARTH SESSION ---`,
      `Autenticación: ${testResult?.success ? 'OK' : testResult ? 'FALLÓ' : 'NO EJECUTADO'}`,
      `Nombre de usuario: ${testResult?.fullName || 'N/A'}`,
      `Pasos registrados hoy: ${testResult?.dailySteps ?? 'N/A'}`,
      `Actividades recientes obtenidas: ${testResult?.recentActivitiesCount ?? 'N/A'}`,
      `Ping Auth Test: ${testResult?.pingMs ?? 'N/A'} ms`,
      `MFA / 2FA Detectado: ${mfaDetected ? 'SÍ (2FA ACTIVADO EN GARMIN)' : 'NO'}`,
      `Detalle de Error: ${testResult?.error || 'Ninguno'}`,
      ``,
      `--- CONSOLA DE DIAGNÓSTICO (LOGS) ---`,
      ...logs.map(l => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.text}`)
    ];

    navigator.clipboard.writeText(reportLines.join('\n'));
    setCopiedReport(true);
    setTimeout(() => setCopiedReport(false), 3000);
  };

  const clearLogs = () => {
    setLogs([]);
    addLog('info', language === 'es' ? 'Consola de registros limpiada.' : 'Log console cleared.');
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-start sm:items-center justify-center p-3 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y bg-black/70 backdrop-blur-sm">
        <motion.div
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          transition={{ duration: 0.2 }}
          className="relative w-full max-w-3xl bg-surface-container-lowest dark:bg-neutral-900 border border-outline-variant/20 dark:border-neutral-800 rounded-3xl shadow-2xl overflow-hidden flex flex-col min-h-0 max-h-[calc(100dvh-1.5rem)] sm:max-h-[90vh]"
        >
          {/* Header */}
          <div className="p-5 sm:p-6 bg-surface-container-low/50 dark:bg-neutral-800/50 border-b border-outline-variant/10 flex items-center justify-between gap-4 flex-wrap sm:flex-nowrap">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-sky-500/15 flex items-center justify-center text-sky-600 dark:text-sky-400 font-bold shrink-0">
                <span className="material-symbols-outlined text-xl">bug_report</span>
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h3 className="text-base sm:text-lg font-bold text-primary">
                    {language === 'es' ? 'Depurador de Garmin Connect' : 'Garmin Connect Debugger'}
                  </h3>
                  <span 
                    className="px-2 py-0.5 text-[9px] font-black uppercase tracking-wider bg-sky-500/10 text-sky-600 dark:text-sky-400 border border-sky-500/20 rounded-full truncate max-w-[260px]" 
                    title={getAbsoluteApiUrl('/api/garmin/health')}
                  >
                    {serverMode === 'local' ? 'Local PC' : 'Render Backend'}
                  </span>
                </div>
                <p className="text-xs text-on-surface-variant/80">
                  {language === 'es'
                    ? 'Herramienta de diagnóstico en tiempo real para verificar la API y sesiones garth.'
                    : 'Real-time diagnostic tool to verify API and garth sessions.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              {/* Option available ONLY on PC / Web, hidden on mobile APK */}
              {!Capacitor.isNativePlatform() && (
                <div className="flex items-center bg-surface-container dark:bg-neutral-800 border border-outline-variant/15 p-1 rounded-2xl text-xs font-bold">
                  <button
                    type="button"
                    onClick={() => {
                      setServerMode('local');
                      setServerModeState('local');
                      addLog('info', language === 'es' ? 'Servidor cambiado a Modo LOCAL' : 'Server changed to LOCAL mode');
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                      serverMode === 'local' 
                        ? 'bg-primary text-on-primary shadow-sm font-extrabold' 
                        : 'text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    Local
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setServerMode('render');
                      setServerModeState('render');
                      addLog('info', language === 'es' ? 'Servidor cambiado a Modo RENDER' : 'Server changed to RENDER mode');
                    }}
                    className={`px-3 py-1.5 rounded-xl transition-all cursor-pointer ${
                      serverMode === 'render' 
                        ? 'bg-primary text-on-primary shadow-sm font-extrabold' 
                        : 'text-on-surface-variant hover:text-primary'
                    }`}
                  >
                    Render
                  </button>
                </div>
              )}

              <button
                onClick={onClose}
                className="w-9 h-9 rounded-full bg-surface-container hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant transition-colors cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            </div>
          </div>

          {/* Body content */}
          <div className="p-5 sm:p-6 overflow-y-auto overscroll-contain touch-pan-y min-h-0 space-y-5 flex-1" style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-y' }}>
            {/* Status overview cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {/* Card 1: Health check */}
              <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-on-surface-variant tracking-wider block">
                  1. {language === 'es' ? 'Servidor Backend' : 'Backend Server'}
                </span>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${healthResult ? 'bg-emerald-500' : 'bg-amber-500'}`} />
                    {healthResult ? 'Online (200 OK)' : (language === 'es' ? 'Pendiente/Error' : 'Pending/Error')}
                  </span>
                  {healthResult && (
                    <span className="text-[10px] font-mono font-bold text-sky-600 dark:text-sky-400">
                      {healthResult.pingMs}ms
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-on-surface-variant/70 mt-1">
                  v{healthResult?.garminconnect_version || '>=0.2.21'} • {healthResult?.cached_sessions ?? 0} {language === 'es' ? 'sesiones caché' : 'cached sessions'}
                </p>
              </div>

              {/* Card 2: Auth test */}
              <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-on-surface-variant tracking-wider block">
                  2. {language === 'es' ? 'Sesión Garth / Auth' : 'Garth Session / Auth'}
                </span>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${testResult?.success ? 'bg-emerald-500' : testResult ? 'bg-red-500' : 'bg-amber-500'}`} />
                    {testResult?.success ? 'Verificado' : testResult ? (language === 'es' ? 'Fallo Auth' : 'Auth Failed') : (language === 'es' ? 'Pendiente' : 'Pending')}
                  </span>
                  {testResult?.pingMs && (
                    <span className="text-[10px] font-mono font-bold text-sky-600 dark:text-sky-400">
                      {testResult.pingMs}ms
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-on-surface-variant/70 truncate mt-1">
                  {testResult?.fullName ? testResult.fullName : maskEmail(garminEmail)}
                </p>
              </div>

              {/* Card 3: MFA status */}
              <div className="p-3.5 rounded-2xl bg-surface-container-low border border-outline-variant/10 space-y-1">
                <span className="text-[10px] font-extrabold uppercase text-on-surface-variant tracking-wider block">
                  3. {language === 'es' ? 'Estado MFA / 2FA' : 'MFA / 2FA Status'}
                </span>
                <div className="flex items-center justify-between gap-1 pt-1">
                  <span className="text-xs font-bold text-primary flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${mfaDetected ? 'bg-amber-500 animate-ping' : 'bg-emerald-500'}`} />
                    {mfaDetected ? 'MFA REQUERIDO' : (language === 'es' ? 'Normal (Sin 2FA)' : 'Normal (No 2FA)')}
                  </span>
                </div>
                <p className="text-[10px] text-on-surface-variant/70 mt-1">
                  {mfaDetected
                    ? (language === 'es' ? 'Desactivar 2FA en Garmin' : 'Disable 2FA in Garmin')
                    : (language === 'es' ? 'Login directo permitido' : 'Direct login allowed')}
                </p>
              </div>
            </div>

            {/* MFA Notice Box if triggered */}
            {mfaDetected && (
              <div className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/20 text-amber-900 dark:text-amber-200 space-y-2 text-xs">
                <div className="flex items-center gap-2 font-black text-amber-600 dark:text-amber-400">
                  <span className="material-symbols-outlined text-lg">verified_user</span>
                  <span>{language === 'es' ? 'Garmin Connect requiere desactivar 2FA/MFA' : 'Garmin Connect requires disabling 2FA/MFA'}</span>
                </div>
                <p className="text-on-surface-variant leading-relaxed text-[11px]">
                  {mfaMessage || (language === 'es'
                    ? 'Para permitir que la app se conecte y descargue tus entrenamientos de forma autónoma, accede a tu cuenta en Garmin.com > Configuración > Seguridad y desactiva la verificación en dos pasos.'
                    : 'To allow the app to connect and fetch your workouts automatically, log in to Garmin.com > Account Settings > Security and disable two-factor authentication.')}
                </p>
              </div>
            )}

            {/* Diagnostics Controls */}
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={runFullDiagnostic}
                disabled={isRunningHealthCheck || isRunningAuthTest}
                className="bg-sky-600 hover:bg-sky-700 text-white font-extrabold px-4 py-2 rounded-xl text-xs flex items-center gap-2 active:scale-95 transition-all shadow-sm disabled:opacity-50"
              >
                <span className={`material-symbols-outlined text-base ${(isRunningHealthCheck || isRunningAuthTest) ? 'animate-spin' : ''}`}>
                  {(isRunningHealthCheck || isRunningAuthTest) ? 'sync' : 'play_arrow'}
                </span>
                {language === 'es' ? 'Ejecutar Diagnóstico Completo' : 'Run Full Diagnostic'}
              </button>

              <button
                type="button"
                onClick={runHealthCheck}
                disabled={isRunningHealthCheck || isRunningAuthTest}
                className="bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant/20 text-primary font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm text-sky-500">dns</span>
                {language === 'es' ? 'Probar Salud API' : 'Test API Health'}
              </button>

              <button
                type="button"
                onClick={runAuthTest}
                disabled={isRunningHealthCheck || isRunningAuthTest || !garminEmail || (!garminPassword && !(typeof window !== 'undefined' && localStorage.getItem('garmin_session_files')))}
                className="bg-surface-container-high hover:bg-surface-container-highest border border-outline-variant/20 text-primary font-bold px-3.5 py-2 rounded-xl text-xs flex items-center gap-1.5 transition-all disabled:opacity-50"
              >
                <span className="material-symbols-outlined text-sm text-emerald-500">lock_open</span>
                {language === 'es' ? 'Probar Autenticación' : 'Test Auth'}
              </button>

              <div className="ml-auto flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={copyDiagnosticReport}
                  className="bg-surface-container hover:bg-surface-container-high text-on-surface-variant font-bold px-3 py-2 rounded-xl text-xs flex items-center gap-1 transition-all"
                  title={language === 'es' ? 'Copiar informe de diagnóstico' : 'Copy diagnostic report'}
                >
                  <span className="material-symbols-outlined text-sm">
                    {copiedReport ? 'check' : 'content_copy'}
                  </span>
                  <span className="hidden sm:inline">
                    {copiedReport ? (language === 'es' ? 'Reporte Copiado' : 'Report Copied') : (language === 'es' ? 'Copiar Reporte' : 'Copy Report')}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={clearLogs}
                  className="p-2 rounded-xl text-on-surface-variant/70 hover:bg-surface-container hover:text-on-surface transition-colors"
                  title={language === 'es' ? 'Limpiar consola' : 'Clear console'}
                >
                  <span className="material-symbols-outlined text-sm">delete_sweep</span>
                </button>
              </div>
            </div>

            {/* Console Log Terminal */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-on-surface-variant/80 px-1">
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-xs">terminal</span>
                  {language === 'es' ? 'Consola de Registros de Diagnóstico' : 'Diagnostic Log Console'}
                </span>
                <span>{logs.length} {language === 'es' ? 'entradas' : 'entries'}</span>
              </div>

              <div className="bg-neutral-950 text-neutral-200 font-mono text-[11px] p-4 rounded-2xl border border-neutral-800 h-64 overflow-y-auto space-y-1 shadow-inner select-text">
                {logs.length === 0 ? (
                  <p className="text-neutral-500 italic">
                    {language === 'es' ? 'Presiona "Ejecutar Diagnóstico Completo" para iniciar la depuración.' : 'Press "Run Full Diagnostic" to start debugging.'}
                  </p>
                ) : (
                  logs.map(log => {
                    let colorClass = 'text-neutral-300';
                    if (log.type === 'success') colorClass = 'text-emerald-400 font-semibold';
                    if (log.type === 'warning') colorClass = 'text-amber-400 font-semibold';
                    if (log.type === 'error') colorClass = 'text-red-400 font-bold';
                    if (log.type === 'info') colorClass = 'text-sky-300';

                    return (
                      <div key={log.id} className="flex items-start gap-2 leading-relaxed break-all">
                        <span className="text-neutral-600 shrink-0 select-none">[{log.timestamp}]</span>
                        <span className={colorClass}>{log.text}</span>
                      </div>
                    );
                  })
                )}
                <div ref={consoleEndRef} />
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="p-4 bg-surface-container-low/50 dark:bg-neutral-800/50 border-t border-outline-variant/10 flex items-center justify-between gap-3 text-xs">
            <span className="text-on-surface-variant/70 text-[11px] truncate max-w-[420px]">
              {language === 'es' ? 'Servidor Backend' : 'Backend Server'}: {getAbsoluteApiUrl('/api/garmin/health').replace(/\/api\/garmin\/health$/, '')}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="bg-surface-container hover:bg-surface-container-high text-primary font-extrabold px-4 py-2 rounded-xl transition-all"
            >
              {language === 'es' ? 'Cerrar' : 'Close'}
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

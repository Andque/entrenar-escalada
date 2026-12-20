import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { db, auth } from '../firebase';
import { doc, setDoc } from 'firebase/firestore';

interface StravaDebuggerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customClientId: string;
  customClientSecret: string;
  stravaConfig?: {
    accessToken?: string;
    refreshToken?: string;
    expiresAt?: number;
    athleteId?: number | string | null;
    athleteName?: string | null;
    customClientId?: string | null;
    customClientSecret?: string | null;
  } | null;
  getAbsoluteApiUrl: (path: string) => string;
  onTokenSaved?: (tokens: any) => void;
  language?: string;
}

interface LogEntry {
  id: string;
  timestamp: string;
  type: 'info' | 'success' | 'warning' | 'error';
  text: string;
}

interface DebugServerInfo {
  envClientIdConfigured: boolean;
  envClientSecretConfigured: boolean;
  envAppUrl: string | null;
  defaultPublicDomain: string;
  pollingQueueCount: number;
  serverTime: string;
  nodeEnv: string;
}

export const StravaDebuggerModal: React.FC<StravaDebuggerModalProps> = ({
  isOpen,
  onClose,
  customClientId,
  customClientSecret,
  stravaConfig,
  getAbsoluteApiUrl,
  onTokenSaved,
  language = 'es'
}) => {
  const [logs, setLogs] = useState<LogEntry[]>([]);
  const [isDiagnosing, setIsDiagnosing] = useState(false);
  const [isExchangingCode, setIsExchangingCode] = useState(false);
  const [isTestingToken, setIsTestingToken] = useState(false);
  const [isTestingRefresh, setIsTestingRefresh] = useState(false);

  const [serverInfo, setServerInfo] = useState<DebugServerInfo | null>(null);
  const [generatedAuthUrl, setGeneratedAuthUrl] = useState<string>('');
  const [lastReturnedUrl, setLastReturnedUrl] = useState<string>(() => {
    return localStorage.getItem('last_strava_returned_url') || '';
  });
  const [manualCodeInput, setManualCodeInput] = useState<string>('');
  const [exchangeResult, setExchangeResult] = useState<any | null>(null);
  const [tokenTestResult, setTokenTestResult] = useState<any | null>(null);
  const [copiedReport, setCopiedReport] = useState(false);
  const [activeTab, setActiveTab] = useState<'diagnosis' | 'manual' | 'logs'>('diagnosis');

  useEffect(() => {
    const handleUrlEvent = (e: any) => {
      if (e.detail) {
        setLastReturnedUrl(e.detail);
      }
    };
    
    const handleConnectClicked = () => {
      addLog('info', '▶ Usuario hizo clic en "Conectar con Strava". Preparando OAuth...');
    };

    const handlePopupOpened = (e: any) => {
      addLog('info', `▶ Ventana emergente (popup) abierta hacia: ${e.detail}`);
    };

    const handleRawMessage = (e: any) => {
      addLog('info', `▶ Mensaje recibido del popup: ${JSON.stringify(e.detail, null, 2)}`);
      if (e.detail?.type === 'STRAVA_AUTH_SUCCESS') {
        addLog('success', '✓ Autenticación Strava exitosa reportada por el popup.');
      } else if (e.detail?.type === 'STRAVA_AUTH_ERROR') {
        addLog('error', `✗ Error reportado por el popup: ${e.detail.error}`);
      } else if (e.detail?.type === 'TEST_POPUP_SUCCESS' || e.detail?.type === 'STRAVA_TEST_POPUP_SUCCESS') {
        addLog('success', `✓ ¡ÉXITO! El popup ha logrado comunicarse con la ventana principal: "${e.detail.message}"`);
      }
    };

    window.addEventListener('strava-url-received', handleUrlEvent);
    window.addEventListener('strava-connect-clicked', handleConnectClicked);
    window.addEventListener('strava-popup-opened', handlePopupOpened);
    window.addEventListener('strava-raw-message', handleRawMessage);
    
    return () => {
      window.removeEventListener('strava-url-received', handleUrlEvent);
      window.removeEventListener('strava-connect-clicked', handleConnectClicked);
      window.removeEventListener('strava-popup-opened', handlePopupOpened);
      window.removeEventListener('strava-raw-message', handleRawMessage);
    };
  }, []);

  const consoleEndRef = useRef<HTMLDivElement>(null);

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
      addLog('info', language === 'es' ? '🔧 Depurador de Strava inicializado.' : '🔧 Strava Debugger initialized.');
      runFullDiagnosis();
    }
  }, [isOpen]);

  useEffect(() => {
    if (consoleEndRef.current) {
      consoleEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs]);

  const targetDomain = "ais-pre-h6tfc53dsnxj4nqcunv7bb-486663420920.europe-west2.run.app";

  const runFullDiagnosis = async () => {
    setIsDiagnosing(true);
    addLog('info', language === 'es' ? '🚀 Iniciando diagnóstico completo de Strava...' : '🚀 Running full Strava diagnostic...');

    try {
      // Step 1: Check Client Credentials
      const effectiveClientId = customClientId || '';
      const effectiveSecret = customClientSecret || '';
      
      addLog('info', `[1/5] Verificando credenciales locales...`);
      if (effectiveClientId) {
        addLog('success', `  ✓ Client ID detectado: ${effectiveClientId}`);
      } else {
        addLog('warning', `  ⚠ Client ID no configurado localmente en Ajustes. Verificando servidor...`);
      }

      if (effectiveSecret) {
        addLog('success', `  ✓ Client Secret configurado (${effectiveSecret.length} caracteres).`);
      } else {
        addLog('warning', `  ⚠ Client Secret no configurado localmente.`);
      }

      // Step 2: Check Backend Server Health & Debug info
      addLog('info', `[2/5] Comprobando servidor backend (/api/auth/strava/debug)...`);
      try {
        const debugUrl = getAbsoluteApiUrl('/api/auth/strava/debug');
        const res = await fetch(debugUrl, { headers: { 'Accept': 'application/json' } });
        if (res.ok) {
          const sData: DebugServerInfo = await res.json();
          setServerInfo(sData);
          addLog('success', `  ✓ Servidor backend responde correctamente (HTTP 200).`);
          addLog('info', `    - Servidor Client ID configurado: ${sData.envClientIdConfigured ? 'SÍ' : 'NO'}`);
          addLog('info', `    - Servidor Client Secret configurado: ${sData.envClientSecretConfigured ? 'SÍ' : 'NO'}`);
          addLog('info', `    - Dominio callback predeterminado: ${sData.defaultPublicDomain}`);
        } else {
          addLog('error', `  ✗ Error en endpoint de depuración backend (HTTP ${res.status}).`);
        }
      } catch (err: any) {
        addLog('error', `  ✗ No se pudo conectar con el backend: ${err.message}`);
      }

      // Step 3: Check / Generate Authorization URL
      addLog('info', `[3/5] Comprobando generación de URL de autorización de Strava...`);
      const authUrlEndpoint = getAbsoluteApiUrl(`/api/auth/strava/url?userId=${auth.currentUser?.uid || 'anonymous'}&customClientId=${encodeURIComponent(effectiveClientId)}&customClientSecret=${encodeURIComponent(effectiveSecret)}`);
      
      let generatedUrl = '';
      try {
        const urlRes = await fetch(authUrlEndpoint);
        if (urlRes.ok) {
          const urlData = await urlRes.json();
          generatedUrl = urlData.url;
          setGeneratedAuthUrl(generatedUrl);
          addLog('success', `  ✓ URL generada por el backend con éxito.`);
        } else {
          throw new Error(`HTTP ${urlRes.status}`);
        }
      } catch (e: any) {
        addLog('warning', `  ⚠ No se pudo obtener del backend (${e.message}). Generando en cliente...`);
        if (effectiveClientId) {
          const redirectUri = `https://${targetDomain}/api/auth/strava/callback`;
          let state = auth.currentUser?.uid || 'anonymous';
          state = `${state}:::${effectiveClientId || ''}:::${effectiveSecret || ''}:::${window.location.origin}`;
          generatedUrl = `https://www.strava.com/oauth/authorize?client_id=${effectiveClientId}&redirect_uri=${encodeURIComponent(redirectUri)}&response_type=code&approval_prompt=auto&scope=activity:read_all,activity:read&state=${encodeURIComponent(state)}`;
          setGeneratedAuthUrl(generatedUrl);
          addLog('success', `  ✓ URL generada en cliente con éxito.`);
        } else {
          addLog('error', `  ✗ No se puede generar la URL sin un Client ID.`);
        }
      }

      // Step 4: Callback Domain check
      addLog('info', `[4/5] Verificación del Dominio de Strava API...`);
      addLog('info', `  📌 Dominio exigido en Strava Developer: ${targetDomain}`);
      addLog('info', `  📌 URL de Callback: https://${targetDomain}/api/auth/strava/callback`);

      const currentReturnedUrl = localStorage.getItem('last_strava_returned_url') || '';
      if (currentReturnedUrl) {
        addLog('success', `  📌 Última URL devuelta por Strava: ${currentReturnedUrl}`);
      } else {
        addLog('info', `  ℹ No se ha registrado ninguna URL de respuesta de Strava aún.`);
      }

      // Step 5: Check Saved Tokens (if present)
      addLog('info', `[5/5] Verificando tokens de Strava guardados actualmente...`);
      if (stravaConfig?.accessToken) {
        addLog('info', `  ✓ Token de acceso detectado para atleta: ${stravaConfig.athleteName || 'Atleta'} (ID: ${stravaConfig.athleteId || 'Desconocido'})`);
        const nowSec = Math.floor(Date.now() / 1000);
        if (stravaConfig.expiresAt) {
          const diff = stravaConfig.expiresAt - nowSec;
          if (diff > 0) {
            addLog('success', `  ✓ Token válido (expira en ${Math.round(diff / 60)} minutos).`);
          } else {
            addLog('warning', `  ⚠ Token expirado hace ${Math.abs(Math.round(diff / 60))} minutos. Requiere refresco.`);
          }
        }
      } else {
        addLog('info', `  ℹ No hay token de Strava conectado actualmente.`);
      }

      addLog('success', language === 'es' ? '🏁 Diagnóstico inicial finalizado.' : '🏁 Initial diagnostic completed.');
    } catch (globalErr: any) {
      addLog('error', `Error durante el diagnóstico: ${globalErr.message}`);
    } finally {
      setIsDiagnosing(false);
    }
  };

  const handleExchangeCode = async () => {
    let cleanCode = manualCodeInput.trim();
    if (!cleanCode) {
      addLog('error', 'Por favor, pega el código o la URL que te devolvió Strava.');
      return;
    }

    // If user pasted a full URL, extract the `code=` parameter
    if (cleanCode.includes('code=')) {
      try {
        const urlObj = new URL(cleanCode.startsWith('http') ? cleanCode : `https://dummy.com/${cleanCode}`);
        const codeParam = urlObj.searchParams.get('code');
        if (codeParam) {
          cleanCode = codeParam;
          addLog('info', `Extraído código de la URL: ${cleanCode.substring(0, 8)}...`);
        }
      } catch (_) {
        const match = cleanCode.match(/[?&]code=([^&]+)/);
        if (match && match[1]) {
          cleanCode = decodeURIComponent(match[1]);
          addLog('info', `Extraído código de la URL: ${cleanCode.substring(0, 8)}...`);
        }
      }
    }

    setIsExchangingCode(true);
    addLog('info', `--> Canjeando código con Strava API... (Client ID: ${customClientId || 'Servidor'})`);

    try {
      const exchangeUrl = getAbsoluteApiUrl('/api/auth/strava/test-exchange');
      const res = await fetch(exchangeUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          code: cleanCode,
          customClientId: customClientId || undefined,
          customClientSecret: customClientSecret || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `HTTP ${res.status}: ${JSON.stringify(data.stravaResponse || {})}`);
      }

      setExchangeResult(data);
      addLog('success', `🎉 ¡ÉXITO! Código canjeado correctamente con Strava.`);
      addLog('success', `  Atleta: ${data.tokens.athleteName || 'Atleta'} (ID: ${data.tokens.athleteId})`);
      addLog('success', `  Access Token: ${data.tokens.accessToken?.substring(0, 10)}...`);

      // Automatically offer to save or save to Firestore
      if (auth.currentUser && data.tokens) {
        try {
          const docRef = doc(db, 'settings', auth.currentUser.uid);
          await setDoc(docRef, {
            stravaConfig: {
              accessToken: data.tokens.accessToken,
              refreshToken: data.tokens.refreshToken,
              expiresAt: data.tokens.expiresAt,
              athleteId: data.tokens.athleteId,
              athleteName: data.tokens.athleteName,
              customClientId: customClientId || null,
              customClientSecret: customClientSecret || null,
              connectedAt: new Date().toISOString()
            }
          }, { merge: true });

          addLog('success', `💾 ¡Credenciales guardadas con éxito en tu cuenta de Alpine Tracker!`);
          if (onTokenSaved) {
            onTokenSaved(data.tokens);
          }
        } catch (dbErr: any) {
          addLog('warning', `No se pudo guardar en Firestore directamente: ${dbErr.message}`);
        }
      }
    } catch (err: any) {
      addLog('error', `✗ Error al canjear el código: ${err.message}`);
      setExchangeResult(null);
    } finally {
      setIsExchangingCode(false);
    }
  };

  const handleTestToken = async () => {
    const tokenToTest = exchangeResult?.tokens?.accessToken || stravaConfig?.accessToken;
    if (!tokenToTest) {
      addLog('error', 'No hay ningún token de acceso para probar.');
      return;
    }

    setIsTestingToken(true);
    addLog('info', `--> Probando llamada a la API de Strava con token de acceso...`);

    try {
      const testUrl = getAbsoluteApiUrl('/api/auth/strava/test-token');
      const res = await fetch(testUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({ accessToken: tokenToTest })
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      setTokenTestResult(data);
      addLog('success', `✓ ¡Llamada a Strava exitosa!`);
      addLog('success', `  Atleta: ${data.athlete.firstname} ${data.athlete.lastname} (Ciudad: ${data.athlete.city || 'N/A'}, País: ${data.athlete.country || 'N/A'})`);
      addLog('success', `  Actividades recientes recuperadas: ${data.activitiesCount}`);
      if (data.activitiesSample?.length > 0) {
        data.activitiesSample.forEach((act: any, idx: number) => {
          addLog('info', `    [${idx + 1}] ${act.name} (${act.type}) - ${act.distanceKm} km (${act.startDate})`);
        });
      }
    } catch (err: any) {
      addLog('error', `✗ Error al verificar token con Strava: ${err.message}`);
      setTokenTestResult(null);
    } finally {
      setIsTestingToken(false);
    }
  };

  const handleTestRefresh = async () => {
    const refreshTokenToTest = exchangeResult?.tokens?.refreshToken || stravaConfig?.refreshToken;
    if (!refreshTokenToTest) {
      addLog('error', 'No hay ningún refresh token disponible para probar el refresco.');
      return;
    }

    setIsTestingRefresh(true);
    addLog('info', `--> Probando refresco de token con Strava (/api/auth/strava/refresh)...`);

    try {
      const refreshUrl = getAbsoluteApiUrl('/api/auth/strava/refresh');
      const res = await fetch(refreshUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
        body: JSON.stringify({
          refreshToken: refreshTokenToTest,
          customClientId: customClientId || undefined,
          customClientSecret: customClientSecret || undefined
        })
      });

      const data = await res.json();
      if (!res.ok || data.error) {
        throw new Error(data.error || `HTTP ${res.status}`);
      }

      addLog('success', `✓ ¡Refresco de token exitoso!`);
      addLog('success', `  Nuevo Access Token: ${data.accessToken?.substring(0, 10)}... (Expira: ${new Date(data.expiresAt * 1000).toLocaleString()})`);
      
      if (auth.currentUser) {
        try {
          const docRef = doc(db, 'settings', auth.currentUser.uid);
          await setDoc(docRef, {
            stravaConfig: {
              accessToken: data.accessToken,
              refreshToken: data.refreshToken,
              expiresAt: data.expiresAt,
              athleteId: stravaConfig?.athleteId || null,
              athleteName: stravaConfig?.athleteName || null,
              customClientId: customClientId || null,
              customClientSecret: customClientSecret || null,
              refreshedAt: new Date().toISOString()
            }
          }, { merge: true });
          addLog('success', `💾 Token refrescado actualizado en tu configuración.`);
        } catch (e: any) {
          addLog('warning', `No se pudo actualizar en Firestore: ${e.message}`);
        }
      }
    } catch (err: any) {
      addLog('error', `✗ Error al refrescar token: ${err.message}`);
    } finally {
      setIsTestingRefresh(false);
    }
  };

  const handleTestPopupCommunication = () => {
    addLog('info', '--> Abriendo popup de prueba para verificar comunicación cruzada (window.opener)...');
    try {
      const testUrl = getAbsoluteApiUrl('/api/auth/strava/test-popup');
      const testWindow = window.open(testUrl, 'strava_test_popup', 'width=500,height=600');
      if (!testWindow) {
        addLog('error', '✗ El navegador bloqueó la apertura del popup de prueba.');
      } else {
        addLog('info', '  Popup abierto. Esperando respuesta...');
      }
    } catch (e: any) {
      addLog('error', `✗ Error al intentar abrir el popup de prueba: ${e.message}`);
    }
  };

  const copyReportToClipboard = () => {
    const report = [
      '# INFORME DE DIAGNÓSTICO DE STRAVA - ALPINE TRACKER',
      `Fecha: ${new Date().toISOString()}`,
      `Dominio Callback: ${targetDomain}`,
      `Client ID configurado: ${customClientId ? customClientId : '(servidor/vacío)'}`,
      `Client Secret configurado: ${customClientSecret ? 'SÍ (' + customClientSecret.length + ' chars)' : '(vacío)'}`,
      `Tokens guardados en cuenta: ${stravaConfig?.accessToken ? 'SÍ' : 'NO'}`,
      `Atleta: ${stravaConfig?.athleteName || 'N/A'} (ID: ${stravaConfig?.athleteId || 'N/A'})`,
      `Token expira: ${stravaConfig?.expiresAt ? new Date(stravaConfig.expiresAt * 1000).toISOString() : 'N/A'}`,
      '',
      '## LOGS DETALLADOS:',
      ...logs.map(l => `[${l.timestamp}] [${l.type.toUpperCase()}] ${l.text}`)
    ].join('\n');

    navigator.clipboard.writeText(report).then(() => {
      setCopiedReport(true);
      setTimeout(() => setCopiedReport(false), 2500);
      addLog('info', '📋 Informe copiado al portapapeles.');
    });
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-surface-container-lowest border border-outline-variant/20 rounded-3xl w-full max-w-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden text-on-surface"
      >
        {/* Header */}
        <div className="p-5 bg-surface-container-low border-b border-outline-variant/10 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-orange-500/15 flex items-center justify-center text-orange-600 dark:text-orange-400 font-bold">
              <span className="material-symbols-outlined text-2xl">bug_report</span>
            </div>
            <div>
              <h2 className="text-base font-black text-primary flex items-center gap-2">
                {language === 'es' ? 'Depurador de Strava' : 'Strava Debugger'}
                <span className="text-[10px] px-2 py-0.5 rounded-full bg-orange-500/10 text-orange-600 font-extrabold uppercase tracking-wider">
                  OAuth 2.0
                </span>
              </h2>
              <p className="text-xs text-on-surface-variant font-medium">
                {language === 'es' ? 'Diagnóstico en tiempo real y pruebas de conexión' : 'Real-time diagnostics and connection test'}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-full hover:bg-surface-container-high text-on-surface-variant transition-colors cursor-pointer"
          >
            <span className="material-symbols-outlined text-xl">close</span>
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="flex border-b border-outline-variant/10 px-5 bg-surface-container-lowest gap-2 pt-2">
          <button
            onClick={() => setActiveTab('diagnosis')}
            className={`pb-2.5 px-3 text-xs font-extrabold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'diagnosis'
                ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                : 'border-transparent text-on-surface-variant hover:text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-sm">checklist</span>
            {language === 'es' ? 'Diagnóstico' : 'Diagnostics'}
          </button>
          <button
            onClick={() => setActiveTab('manual')}
            className={`pb-2.5 px-3 text-xs font-extrabold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'manual'
                ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                : 'border-transparent text-on-surface-variant hover:text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-sm">key</span>
            {language === 'es' ? 'Canje Manual' : 'Manual Exchange'}
          </button>
          <button
            onClick={() => setActiveTab('logs')}
            className={`pb-2.5 px-3 text-xs font-extrabold transition-all border-b-2 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'logs'
                ? 'border-orange-500 text-orange-600 dark:text-orange-400'
                : 'border-transparent text-on-surface-variant hover:text-primary'
            }`}
          >
            <span className="material-symbols-outlined text-sm">terminal</span>
            {language === 'es' ? 'Consola de Logs' : 'Logs Console'}
            {logs.some(l => l.type === 'error') && (
              <span className="w-2 h-2 rounded-full bg-error inline-block animate-pulse" />
            )}
          </button>
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {activeTab === 'diagnosis' && (
            <div className="space-y-4">
              {/* Quick Actions */}
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={runFullDiagnosis}
                  disabled={isDiagnosing}
                  className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className={`material-symbols-outlined text-sm ${isDiagnosing ? 'animate-spin' : ''}`}>
                    autorenew
                  </span>
                  {language === 'es' ? 'Ejecutar Diagnóstico' : 'Run Diagnostic'}
                </button>

                <button
                  onClick={handleTestPopupCommunication}
                  className="bg-purple-600 hover:bg-purple-700 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                >
                  <span className="material-symbols-outlined text-sm">
                    open_in_browser
                  </span>
                  {language === 'es' ? 'Probar Popup' : 'Test Popup'}
                </button>

                {generatedAuthUrl && (
                  <a
                    href={generatedAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="bg-surface-container-high hover:bg-surface-container-highest text-primary text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 border border-outline-variant/20 cursor-pointer"
                  >
                    <span className="material-symbols-outlined text-sm text-orange-500">open_in_new</span>
                    {language === 'es' ? 'Abrir URL de Strava' : 'Open Strava URL'}
                  </a>
                )}

                {(stravaConfig?.accessToken || exchangeResult?.tokens?.accessToken) && (
                  <button
                    onClick={handleTestToken}
                    disabled={isTestingToken}
                    className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <span className={`material-symbols-outlined text-sm ${isTestingToken ? 'animate-spin' : ''}`}>
                      verified
                    </span>
                    {language === 'es' ? 'Probar Token Strava' : 'Test Strava Token'}
                  </button>
                )}

                {(stravaConfig?.refreshToken || exchangeResult?.tokens?.refreshToken) && (
                  <button
                    onClick={handleTestRefresh}
                    disabled={isTestingRefresh}
                    className="bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-extrabold px-3.5 py-2 rounded-xl transition-all flex items-center gap-1.5 shadow-sm cursor-pointer"
                  >
                    <span className={`material-symbols-outlined text-sm ${isTestingRefresh ? 'animate-spin' : ''}`}>
                      sync
                    </span>
                    {language === 'es' ? 'Probar Refresco' : 'Test Refresh'}
                  </button>
                )}
              </div>

              {/* Step by step checklist card */}
              <div className="bg-surface-container-low/60 rounded-2xl p-4 border border-outline-variant/10 space-y-3">
                <h3 className="text-xs font-black text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-orange-500">fact_check</span>
                  {language === 'es' ? 'Comprobaciones del Sistema' : 'System Checklist'}
                </h3>

                <div className="space-y-2 text-xs">
                  {/* Item 1: Client ID & Secret */}
                  <div className="flex items-start justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/10">
                    <div className="space-y-0.5">
                      <div className="font-bold text-primary flex items-center gap-1.5">
                        <span>1. Credenciales de la API de Strava</span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant font-medium">
                        Client ID: <span className="font-mono text-primary font-bold">{customClientId || (serverInfo?.envClientIdConfigured ? 'Configurado en Servidor' : 'Sin configurar')}</span>
                      </p>
                    </div>
                    <div>
                      {customClientId || serverInfo?.envClientIdConfigured ? (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-black px-2 py-0.5 rounded-lg border border-emerald-500/20 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">check</span> OK
                        </span>
                      ) : (
                        <span className="bg-amber-500/10 text-amber-600 text-[10px] font-black px-2 py-0.5 rounded-lg border border-amber-500/20 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">warning</span> Falta
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Item 2: Callback Domain Configuration */}
                  <div className="flex items-start justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/10">
                    <div className="space-y-0.5">
                      <div className="font-bold text-primary flex items-center gap-1.5">
                        <span>2. Dominio de Autorización en Strava Developer</span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant font-mono break-all">
                        {targetDomain}
                      </p>
                      <p className="text-[10px] text-on-surface-variant/80">
                        {language === 'es'
                          ? 'En strava.com/settings/api debe estar exactamente este dominio sin https:// ni barras.'
                          : 'In strava.com/settings/api it must be this exact domain without https:// or slashes.'}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(targetDomain);
                        addLog('info', 'Dominio copiado al portapapeles.');
                      }}
                      className="p-1.5 hover:bg-surface-container text-orange-600 rounded-lg shrink-0 cursor-pointer"
                      title="Copiar dominio"
                    >
                      <span className="material-symbols-outlined text-sm">content_copy</span>
                    </button>
                  </div>

                  {/* Item 3: Auth URL Generated */}
                  <div className="flex items-start justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/10">
                    <div className="space-y-0.5 min-w-0 flex-1 pr-2">
                      <div className="font-bold text-primary flex items-center gap-1.5">
                        <span>3. URL Enviada a Strava (Autorización)</span>
                      </div>
                      <p className="text-[10.5px] text-on-surface-variant font-mono break-all line-clamp-2">
                        {generatedAuthUrl || 'Generando URL de autorización...'}
                      </p>
                    </div>
                    {generatedAuthUrl && (
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(generatedAuthUrl);
                          addLog('info', 'URL de autorización de Strava copiada al portapapeles.');
                        }}
                        className="p-1.5 hover:bg-surface-container text-orange-600 rounded-lg shrink-0 cursor-pointer"
                        title="Copiar URL enviada"
                      >
                        <span className="material-symbols-outlined text-sm">content_copy</span>
                      </button>
                    )}
                  </div>

                  {/* Item 4: Returned / Intercepted Strava URL */}
                  <div className="flex items-start justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/10">
                    <div className="space-y-1 min-w-0 flex-1 pr-2">
                      <div className="font-bold text-primary flex items-center gap-1.5">
                        <span>4. Última URL Devuelta por Strava</span>
                      </div>
                      {lastReturnedUrl ? (
                        <>
                          <div className="p-2 rounded-lg bg-orange-500/10 border border-orange-500/20 text-[10.5px] font-mono text-primary break-all">
                            {lastReturnedUrl}
                          </div>
                          <p className="text-[10px] text-emerald-600 dark:text-emerald-400 font-bold flex items-center gap-1">
                            <span className="material-symbols-outlined text-xs">check_circle</span>
                            URL devuelta o interceptada detectada en esta sesión.
                          </p>
                        </>
                      ) : (
                        <p className="text-[10.5px] text-on-surface-variant italic">
                          Aún no se ha registrado ninguna URL devuelta por Strava. Al autorizar en Strava o pulsar 'Abrir URL', el enlace de retorno aparecerá aquí.
                        </p>
                      )}
                    </div>
                    {lastReturnedUrl && (
                      <div className="flex flex-col gap-1 shrink-0">
                        <button
                          onClick={() => {
                            navigator.clipboard.writeText(lastReturnedUrl);
                            addLog('info', 'Última URL devuelta por Strava copiada al portapapeles.');
                          }}
                          className="p-1.5 hover:bg-surface-container text-orange-600 rounded-lg cursor-pointer flex items-center justify-center"
                          title="Copiar URL devuelta"
                        >
                          <span className="material-symbols-outlined text-sm">content_copy</span>
                        </button>
                        <button
                          onClick={() => {
                            setManualCodeInput(lastReturnedUrl);
                            setActiveTab('manual');
                            addLog('info', 'URL devuelta cargada en Canje Manual.');
                          }}
                          className="p-1.5 hover:bg-surface-container text-emerald-600 rounded-lg cursor-pointer flex items-center justify-center"
                          title="Usar en Canje Manual"
                        >
                          <span className="material-symbols-outlined text-sm">input</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {/* Item 5: Connection Status */}
                  <div className="flex items-start justify-between p-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/10">
                    <div className="space-y-0.5">
                      <div className="font-bold text-primary flex items-center gap-1.5">
                        <span>5. Estado de la Cuenta Conectada</span>
                      </div>
                      <p className="text-[11px] text-on-surface-variant font-medium">
                        {stravaConfig?.accessToken ? (
                          <>Atleta: <span className="font-bold text-primary">{stravaConfig.athleteName || 'Atleta'}</span> (ID: {stravaConfig.athleteId || 'N/A'})</>
                        ) : (
                          'No hay ninguna cuenta conectada todavía.'
                        )}
                      </p>
                    </div>
                    <div>
                      {stravaConfig?.accessToken ? (
                        <span className="bg-emerald-500/10 text-emerald-600 text-[10px] font-black px-2 py-0.5 rounded-lg border border-emerald-500/20 flex items-center gap-1">
                          <span className="material-symbols-outlined text-[12px]">link</span> Conectado
                        </span>
                      ) : (
                        <span className="bg-outline-variant/20 text-on-surface-variant text-[10px] font-black px-2 py-0.5 rounded-lg">
                          Desconectado
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Troubleshooting Card */}
              <div className="bg-orange-500/5 rounded-2xl p-4 border border-orange-500/10 space-y-2">
                <h4 className="text-xs font-black text-orange-700 dark:text-orange-400 flex items-center gap-1">
                  <span className="material-symbols-outlined text-sm">lightbulb</span>
                  {language === 'es' ? '¿Por qué suele fallar la ventana emergente?' : 'Why does OAuth popup typically fail?'}
                </h4>
                <ul className="text-[11px] text-on-surface-variant space-y-1.5 list-disc list-inside leading-relaxed">
                  <li>
                    <strong>Dominio de Autorización incorrecto en Strava:</strong> En <a href="https://www.strava.com/settings/api" target="_blank" rel="noreferrer" className="text-orange-600 underline font-bold">Strava API</a> debes tener puesto <code className="bg-surface-container px-1 py-0.5 rounded text-[10px] font-mono">{targetDomain}</code>. Si tienes puesto <code className="bg-surface-container px-1 py-0.5 rounded text-[10px] font-mono">ais-dev-...</code> o <code className="bg-surface-container px-1 py-0.5 rounded text-[10px] font-mono">localhost</code>, Strava rechazará la redirección con error 400 Bad Request.
                  </li>
                  <li>
                    <strong>Bloqueo de Popups / IAP de Google:</strong> Los entornos de desarrollo aislados pueden bloquear la comunicación directa de ventanas emergentes. Para solucionarlo al 100%, utiliza la pestaña <strong>Canje Manual</strong> de este depurador.
                  </li>
                  <li>
                    <strong>Permisos de actividad no aceptados:</strong> Al autorizar en Strava debes marcar la casilla <em>"Ver datos sobre tus actividades privadas y públicas"</em>.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {activeTab === 'manual' && (
            <div className="space-y-4">
              <div className="bg-surface-container-low/60 rounded-2xl p-4 border border-outline-variant/10 space-y-3">
                <h3 className="text-xs font-black text-primary uppercase tracking-wider flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-sm text-orange-500">sync_alt</span>
                  {language === 'es' ? 'Canjear Código o URL de Strava Manualmente' : 'Exchange Strava Code or URL Manually'}
                </h3>
                <p className="text-xs text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Si la redirección automática se queda cargando, abre el enlace de autorización, autoriza en Strava, y pega aquí la URL final a la que te envía el navegador (que contiene code=...):'
                    : 'If automatic redirection hangs, open the authorization link, authorize on Strava, and paste here the final URL you get redirected to (containing code=...):'}
                </p>

                {generatedAuthUrl && (
                  <div className="p-3 bg-surface-container-lowest rounded-xl border border-outline-variant/10 flex items-center justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <span className="text-[10px] font-bold text-on-surface-variant block uppercase">Paso 1: Abrir enlace</span>
                      <p className="text-[10.5px] font-mono text-primary truncate">{generatedAuthUrl}</p>
                    </div>
                    <a
                      href={generatedAuthUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="bg-orange-500 hover:bg-orange-600 text-white text-xs font-bold px-3 py-1.5 rounded-lg shrink-0 flex items-center gap-1"
                    >
                      <span className="material-symbols-outlined text-xs">open_in_new</span>
                      Abrir
                    </a>
                  </div>
                )}

                <div className="space-y-1.5 pt-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[10px] font-extrabold uppercase tracking-wider text-on-surface-variant block">
                      Paso 2: Pegar código o URL devuelta por Strava
                    </label>
                    {lastReturnedUrl && (
                      <button
                        onClick={() => {
                          setManualCodeInput(lastReturnedUrl);
                          addLog('info', 'Cargada última URL devuelta por Strava en el campo de texto.');
                        }}
                        className="text-[10px] font-bold text-orange-600 dark:text-orange-400 hover:underline flex items-center gap-1 cursor-pointer"
                      >
                        <span className="material-symbols-outlined text-xs">history</span>
                        Usar última URL recibida
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    placeholder="Pega aquí la URL (ej: https://...callback?code=7482938a&scope=read,activity:read_all...) o directamente el código 'code'"
                    value={manualCodeInput}
                    onChange={(e) => setManualCodeInput(e.target.value)}
                    className="w-full text-xs font-mono px-3 py-2.5 rounded-xl bg-surface-container-lowest border border-outline-variant/20 focus:outline-none focus:ring-2 focus:ring-orange-500/40 text-primary"
                  />
                  {lastReturnedUrl && (
                    <div className="p-2 rounded-lg bg-orange-500/5 border border-orange-500/10 flex items-center justify-between text-[10.5px]">
                      <span className="font-mono text-on-surface-variant truncate mr-2">Detectada: {lastReturnedUrl}</span>
                      <button
                        onClick={() => setManualCodeInput(lastReturnedUrl)}
                        className="bg-orange-500/10 text-orange-600 font-bold px-2 py-0.5 rounded text-[10px] shrink-0 hover:bg-orange-500/20"
                      >
                        Insertar
                      </button>
                    </div>
                  )}
                </div>

                <button
                  onClick={handleExchangeCode}
                  disabled={isExchangingCode || !manualCodeInput.trim()}
                  className="w-full bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white font-extrabold py-3 rounded-xl shadow-md transition-all flex items-center justify-center gap-2 text-xs cursor-pointer"
                >
                  <span className={`material-symbols-outlined text-sm ${isExchangingCode ? 'animate-spin' : ''}`}>
                    key
                  </span>
                  {isExchangingCode
                    ? (language === 'es' ? 'Canjeando con Strava...' : 'Exchanging with Strava...')
                    : (language === 'es' ? 'Canjear y Conectar Cuenta' : 'Exchange and Connect Account')}
                </button>
              </div>

              {exchangeResult && (
                <div className="bg-emerald-500/10 border border-emerald-500/20 rounded-2xl p-4 space-y-2">
                  <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-400 font-bold text-xs">
                    <span className="material-symbols-outlined text-base">check_circle</span>
                    <span>¡Tokens vinculados y guardados con éxito!</span>
                  </div>
                  <p className="text-[11px] text-on-surface-variant">
                    Atleta: <strong>{exchangeResult.tokens?.athleteName}</strong> (ID: {exchangeResult.tokens?.athleteId})
                  </p>
                </div>
              )}
            </div>
          )}

          {activeTab === 'logs' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-on-surface-variant">
                  {logs.length} eventos registrados
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => setLogs([])}
                    className="text-[11px] font-bold text-on-surface-variant hover:text-primary px-2 py-1 rounded-lg hover:bg-surface-container cursor-pointer"
                  >
                    Limpiar
                  </button>
                  <button
                    onClick={copyReportToClipboard}
                    className="text-[11px] font-bold text-orange-600 dark:text-orange-400 hover:bg-orange-500/10 px-2.5 py-1 rounded-lg flex items-center gap-1 cursor-pointer transition-colors"
                  >
                    <span className="material-symbols-outlined text-xs">content_copy</span>
                    {copiedReport ? '¡Copiado!' : 'Copiar Informe'}
                  </button>
                </div>
              </div>

              {/* Console terminal window */}
              <div className="bg-slate-950 text-slate-200 p-4 rounded-2xl font-mono text-[11px] leading-relaxed max-h-80 overflow-y-auto space-y-1 shadow-inner border border-slate-800">
                {logs.length === 0 ? (
                  <p className="text-slate-500 italic">No hay logs todavía. Pulsa 'Ejecutar Diagnóstico'.</p>
                ) : (
                  logs.map((log) => {
                    let colorClass = 'text-slate-300';
                    let badgeClass = 'text-slate-400 bg-slate-800';
                    if (log.type === 'success') {
                      colorClass = 'text-emerald-400';
                      badgeClass = 'text-emerald-300 bg-emerald-950/80 border border-emerald-800/50';
                    } else if (log.type === 'error') {
                      colorClass = 'text-rose-400 font-bold';
                      badgeClass = 'text-rose-300 bg-rose-950/80 border border-rose-800/50';
                    } else if (log.type === 'warning') {
                      colorClass = 'text-amber-300';
                      badgeClass = 'text-amber-300 bg-amber-950/80 border border-amber-800/50';
                    }

                    return (
                      <div key={log.id} className="flex items-start gap-2 break-all">
                        <span className="text-slate-500 select-none text-[10px] shrink-0">{log.timestamp}</span>
                        <span className={`text-[9px] px-1 rounded uppercase font-black shrink-0 ${badgeClass}`}>
                          {log.type}
                        </span>
                        <span className={colorClass}>{log.text}</span>
                      </div>
                    );
                  })
                )}
                <div ref={consoleEndRef} />
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 bg-surface-container-low border-t border-outline-variant/10 flex items-center justify-between">
          <button
            onClick={copyReportToClipboard}
            className="text-xs font-bold text-on-surface-variant hover:text-primary flex items-center gap-1.5 cursor-pointer px-2 py-1"
          >
            <span className="material-symbols-outlined text-sm">content_copy</span>
            {copiedReport ? (language === 'es' ? '¡Copiado al portapapeles!' : 'Copied to clipboard!') : (language === 'es' ? 'Copiar Informe' : 'Copy Report')}
          </button>
          
          <button
            onClick={onClose}
            className="bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold px-4 py-2 rounded-xl text-xs transition-colors cursor-pointer"
          >
            {language === 'es' ? 'Cerrar' : 'Close'}
          </button>
        </div>
      </motion.div>
    </div>
  );
};

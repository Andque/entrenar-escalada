import React, { useState, useEffect, useCallback } from 'react';
import { motion } from 'motion/react';
import { DebugConsole, DebugLogEntry } from './DebugConsole';
import { fetchWithAuth } from '../../utils/apiAuth';
import {
  normalizeGoogleSheetsUrl,
  validateGoogleSheetsUrl,
  sendDirectToGoogleSheets
} from '../../utils/googleSheetsSync';
import { triggerImpact } from '../../utils/haptics';

export interface GoogleSheetsDebugModalProps {
  isOpen: boolean;
  onClose: () => void;
  language?: 'es' | 'en' | 'fr';
  initialWebhookUrl?: string;
  onSaveWebhookUrl?: (url: string) => void;
  sampleActivity?: any;
}

type TabType = 'diagnostics' | 'inspector' | 'actions' | 'troubleshooting' | 'logs';

export interface DiagnosticCheckResult {
  id: string;
  name: string;
  status: 'idle' | 'running' | 'pass' | 'fail' | 'warn';
  latencyMs?: number;
  statusCode?: number;
  details?: string;
  error?: string;
  rawBody?: string;
}

export const GoogleSheetsDebugModal: React.FC<GoogleSheetsDebugModalProps> = ({
  isOpen,
  onClose,
  language = 'es',
  initialWebhookUrl = '',
  onSaveWebhookUrl,
  sampleActivity
}) => {
  const [activeTab, setActiveTab] = useState<TabType>('diagnostics');
  const [logs, setLogs] = useState<DebugLogEntry[]>([]);
  const [webhookUrl, setWebhookUrl] = useState<string>(initialWebhookUrl || '');
  const [isEditingUrl, setIsEditingUrl] = useState<boolean>(false);

  // Diagnostics runner state
  const [isRunningDiagnostics, setIsRunningDiagnostics] = useState<boolean>(false);
  const [diagnosticChecks, setDiagnosticChecks] = useState<DiagnosticCheckResult[]>([
    { id: 'url_format', name: language === 'es' ? '1. Formato y sintaxis de URL' : '1. URL format & syntax', status: 'idle' },
    { id: 'dns_check', name: language === 'es' ? '2. Resolución DNS del dominio' : '2. Domain DNS resolution', status: 'idle' },
    { id: 'get_ping', name: language === 'es' ? '3. Verificación Web App (doGet)' : '3. Web App verification (doGet)', status: 'idle' },
    { id: 'post_ping', name: language === 'es' ? '4. Recepción de Webhook (doPost)' : '4. Webhook payload reception (doPost)', status: 'idle' },
    { id: 'auth_access', name: language === 'es' ? '5. Permisos y acceso público (Anyone)' : '5. Permissions & public access (Anyone)', status: 'idle' }
  ]);

  const [overallVerdict, setOverallVerdict] = useState<{
    status: 'none' | 'success' | 'warning' | 'error';
    title: string;
    description: string;
    actionSteps?: string[];
  }>({ status: 'none', title: '', description: '' });

  // Inspector state
  const [inspectorData, setInspectorData] = useState<{
    method: string;
    url: string;
    requestBody: any;
    statusCode?: number;
    latencyMs?: number;
    headers?: Record<string, string>;
    rawResponse?: string;
    parsedResponse?: any;
    timestamp: string;
    error?: string;
  } | null>(null);

  // Manual actions state
  const [actionInProgress, setActionInProgress] = useState<string | null>(null);
  const [actionResult, setActionResult] = useState<{ success: boolean; message: string } | null>(null);

  // Quick feedback
  const [copiedReport, setCopiedReport] = useState<boolean>(false);

  const addLog = useCallback(
    (level: DebugLogEntry['level'], message: string, details?: any) => {
      const now = new Date();
      const timestamp = `${now.toTimeString().split(' ')[0]}.${String(now.getMilliseconds()).padStart(3, '0')}`;
      const newEntry: DebugLogEntry = {
        id: `${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
        timestamp,
        level,
        message,
        details
      };
      setLogs((prev) => [...prev, newEntry]);
    },
    []
  );

  // Initialize webhook URL from storage if empty
  useEffect(() => {
    if (!webhookUrl && typeof window !== 'undefined') {
      const stored = localStorage.getItem('googleSheetsWebhookUrl');
      if (stored) setWebhookUrl(stored);
    }
  }, [webhookUrl]);

  // Run full automated diagnostics
  const handleRunDiagnostics = async () => {
    const cleanUrl = webhookUrl.trim();
    if (!cleanUrl) {
      addLog('WARN', language === 'es' ? 'URL de webhook vacía' : 'Empty webhook URL');
      setOverallVerdict({
        status: 'error',
        title: language === 'es' ? 'Falta la URL del Webhook' : 'Webhook URL missing',
        description: language === 'es'
          ? 'Introduce la URL de tu Webhook de Google Apps Script antes de iniciar el diagnóstico.'
          : 'Enter your Google Apps Script Webhook URL before running diagnostics.',
        actionSteps: [
          language === 'es'
            ? 'Ve a tu hoja de cálculo en Google Sheets > Extensiones > Apps Script.'
            : 'Go to your spreadsheet in Google Sheets > Extensions > Apps Script.',
          language === 'es'
            ? 'Haz clic en "Implementar" > "Nueva implementación" > tipo "Aplicación web".'
            : 'Click "Deploy" > "New deployment" > type "Web app".',
          language === 'es'
            ? 'Copia la URL terminada en /exec y pégala aquí.'
            : 'Copy the URL ending in /exec and paste it here.'
        ]
      });
      return;
    }

    setIsRunningDiagnostics(true);
    addLog('INFO', language === 'es' ? 'Iniciando diagnóstico exhaustivo de Google Sheets...' : 'Starting full Google Sheets diagnostics...', { url: cleanUrl });

    // Step 1: URL validation
    setDiagnosticChecks((prev) =>
      prev.map((c) => (c.id === 'url_format' ? { ...c, status: 'running' } : { ...c, status: 'idle' }))
    );

    const urlCheck = validateGoogleSheetsUrl(cleanUrl, language);
    if (!urlCheck.valid) {
      addLog('ERROR', language === 'es' ? 'Formato de URL incorrecto' : 'Invalid URL format', { error: urlCheck.error });
      setDiagnosticChecks((prev) =>
        prev.map((c) =>
          c.id === 'url_format'
            ? { ...c, status: 'fail', error: urlCheck.error }
            : c
        )
      );

      let actionSteps = [
        language === 'es'
          ? 'Verifica que la URL empiece por https://script.google.com/macros/s/'
          : 'Ensure the URL starts with https://script.google.com/macros/s/'
      ];

      if (cleanUrl.includes('docs.google.com')) {
        actionSteps = [
          language === 'es'
            ? 'Has puesto el enlace a la hoja de cálculo. En su lugar, abre la hoja y ve a Extensiones > Apps Script.'
            : 'You pasted the spreadsheet link. Instead, open the sheet and go to Extensions > Apps Script.',
          language === 'es'
            ? 'Pega el código del script y pulsa Implementar > Nueva implementación como Aplicación Web.'
            : 'Paste the script code and click Deploy > New deployment as Web App.'
        ];
      } else if (cleanUrl.includes('/edit')) {
        actionSteps = [
          language === 'es'
            ? 'Has puesto el enlace al editor (/edit). Haz clic en el botón azul "Implementar" arriba a la derecha.'
            : 'You pasted the editor link (/edit). Click the blue "Deploy" button at the top right.',
          language === 'es'
            ? 'Selecciona "Nueva implementación" > "Aplicación web", y copia la URL que termina en /exec.'
            : 'Select "New deployment" > "Web app", and copy the URL ending in /exec.'
        ];
      }

      setOverallVerdict({
        status: 'error',
        title: language === 'es' ? 'URL no válida' : 'Invalid URL',
        description: urlCheck.error || '',
        actionSteps
      });
      setIsRunningDiagnostics(false);
      return;
    }

    const normalizedUrl = urlCheck.normalizedUrl || cleanUrl;
    if (normalizedUrl !== cleanUrl) {
      setWebhookUrl(normalizedUrl);
      if (onSaveWebhookUrl) onSaveWebhookUrl(normalizedUrl);
      localStorage.setItem('googleSheetsWebhookUrl', normalizedUrl);
      addLog('INFO', language === 'es' ? 'URL normalizada automáticamente a /exec' : 'URL automatically normalized to /exec', { normalizedUrl });
    }

    setDiagnosticChecks((prev) =>
      prev.map((c) =>
        c.id === 'url_format'
          ? { ...c, status: 'pass', details: 'HTTPS Google Apps Script (/exec)' }
          : c.id === 'dns_check'
          ? { ...c, status: 'running' }
          : c
      )
    );

    // Call server debug probe
    try {
      const startTime = Date.now();
      const res = await fetchWithAuth('/api/sheets/debug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: normalizedUrl, action: 'diagnose' })
      });

      const totalLatency = Date.now() - startTime;
      const data = await res.json().catch(() => ({}));

      addLog('HTTP', `POST /api/sheets/debug -> ${res.status}`, { latencyMs: totalLatency, response: data });

      // Inspector record
      setInspectorData({
        method: 'POST',
        url: normalizedUrl,
        requestBody: { action: 'ping', test: true, timestamp: new Date().toISOString() },
        statusCode: data?.checks?.doPostPing?.statusCode || res.status,
        latencyMs: data?.checks?.doPostPing?.latencyMs || totalLatency,
        rawResponse: data?.checks?.doPostPing?.bodyPreview || JSON.stringify(data, null, 2),
        parsedResponse: data?.checks?.doPostPing?.parsedJson,
        timestamp: new Date().toLocaleTimeString(),
        error: data?.error
      });

      // Update individual checklist steps
      setDiagnosticChecks((prev) =>
        prev.map((c) => {
          if (c.id === 'dns_check') {
            const dnsSafe = data?.dns?.safe !== false;
            return {
              ...c,
              status: dnsSafe ? 'pass' : 'fail',
              details: dnsSafe ? 'script.google.com (IP segura verificada)' : (data?.dns?.error || 'Fallo de DNS')
            };
          }
          if (c.id === 'get_ping') {
            const check = data?.checks?.doGet;
            if (!check) return { ...c, status: 'warn', details: 'No evaluado' };
            return {
              ...c,
              status: check.status === 'pass' ? 'pass' : (check.status === 'warn' ? 'warn' : 'fail'),
              statusCode: check.statusCode,
              latencyMs: check.latencyMs,
              details: check.status === 'pass' ? `200 OK (${check.latencyMs} ms)` : check.error || `HTTP ${check.statusCode}`,
              rawBody: check.bodyPreview
            };
          }
          if (c.id === 'post_ping') {
            const check = data?.checks?.doPostPing;
            if (!check) return { ...c, status: 'warn', details: 'No evaluado' };
            return {
              ...c,
              status: check.status === 'pass' ? 'pass' : 'fail',
              statusCode: check.statusCode,
              latencyMs: check.latencyMs,
              details: check.status === 'pass' ? `Responde correctamente (${check.latencyMs} ms)` : check.error || `HTTP ${check.statusCode}`,
              rawBody: check.bodyPreview
            };
          }
          if (c.id === 'auth_access') {
            const isAuthReq = data?.overallVerdict === 'AUTH_REQUIRED' || (data?.checks?.doPostPing?.bodyPreview || '').includes('ServiceLogin');
            return {
              ...c,
              status: isAuthReq ? 'fail' : 'pass',
              details: isAuthReq ? 'Requiere inicio de sesión de Google (Falta Anyone)' : 'Acceso público configurado correctamente'
            };
          }
          return c;
        })
      );

      // Set overall diagnosis verdict
      if (data?.success && data?.overallVerdict === 'HEALTHY') {
        setOverallVerdict({
          status: 'success',
          title: language === 'es' ? '¡Conexión y Webhook 100% Operativos!' : 'Connection & Webhook 100% Operational!',
          description: language === 'es'
            ? 'Google Apps Script responde a peticiones de lectura y escritura. Los datos de actividades y material se guardarán en tu hoja de Google Sheets.'
            : 'Google Apps Script responds to read and write requests. Activities and gear will sync properly.',
          actionSteps: [
            language === 'es' ? 'Puedes guardar tu Webhook con total tranquilidad.' : 'You can safely save your Webhook URL.',
            language === 'es' ? 'Pulsa en "Sincronizar Todo Ahora" para volcar los registros existentes.' : 'Click "Sync All Now" to push existing records.'
          ]
        });
      } else if (data?.overallVerdict === 'AUTH_REQUIRED') {
        setOverallVerdict({
          status: 'error',
          title: language === 'es' ? 'Falta permiso de acceso público ("Cualquier persona")' : 'Public access permission missing ("Anyone")',
          description: language === 'es'
            ? 'Google ha bloqueado la petición porque el Webhook pide inicio de sesión con tu cuenta de Google.'
            : 'Google blocked the request because the Webhook requires Google Account login.',
          actionSteps: [
            language === 'es' ? '1. Abre tu hoja de cálculo y ve a Extensiones > Apps Script.' : '1. Open your spreadsheet and go to Extensions > Apps Script.',
            language === 'es' ? '2. Haz clic en "Implementar" (Deploy) > "Gestionar implementaciones" (Manage deployments).' : '2. Click "Deploy" > "Manage deployments".',
            language === 'es' ? '3. Haz clic en el icono del lápiz (Editar).' : '3. Click the pencil icon (Edit).',
            language === 'es' ? '4. En el desplegable "Quién tiene acceso" (Who has access), selecciona "Cualquier persona" (Anyone).' : '4. In "Who has access", select "Anyone".',
            language === 'es' ? '5. Pulsa en "Implementar" (Deploy) y vuelve a probar.' : '5. Click "Deploy" and test again.'
          ]
        });
      } else if (data?.overallVerdict === 'NOT_FOUND_404') {
        setOverallVerdict({
          status: 'error',
          title: language === 'es' ? 'Error 404: Webhook no encontrado en Google' : 'Error 404: Webhook not found on Google',
          description: language === 'es'
            ? 'La URL no apunta a ninguna implementación activa o fue archivada.'
            : 'The URL does not point to an active deployment or was archived.',
          actionSteps: [
            language === 'es' ? '1. En Google Apps Script, haz clic en "Implementar" > "Nueva implementación".' : '1. In Google Apps Script, click "Deploy" > "New deployment".',
            language === 'es' ? '2. Elige "Aplicación web", pon como versión "Nueva versión" y acceso "Cualquier persona".' : '2. Choose "Web app", version "New version", access "Anyone".',
            language === 'es' ? '3. Copia la NUEVA URL que te proporcione Google y pégala aquí.' : '3. Copy the NEW URL provided by Google and paste it here.'
          ]
        });
      } else {
        setOverallVerdict({
          status: data?.diagnosis?.status || 'error',
          title: data?.diagnosis?.title || (language === 'es' ? 'Fallo de sincronización detectado' : 'Sync failure detected'),
          description: data?.diagnosis?.explanation || data?.error || (language === 'es' ? 'Error al comunicar con Google Apps Script.' : 'Error communicating with Google Apps Script.'),
          actionSteps: data?.diagnosis?.actionSteps || [
            language === 'es' ? 'Revisa que hayas pegado el código completo del script en Extensiones > Apps Script.' : 'Ensure you pasted the complete script code in Extensions > Apps Script.',
            language === 'es' ? 'Guarda el script (icono de disco 💾) antes de implementar.' : 'Save the script before deploying.'
          ]
        });
      }
    } catch (err: any) {
      addLog('WARN', language === 'es' ? 'Fallo en proxy backend, probando prueba directa del navegador...' : 'Backend proxy failed, testing direct browser probe...', { error: err?.message });
      
      // Direct browser fallback test
      try {
        const directOk = await sendDirectToGoogleSheets(normalizedUrl, { action: 'ping', test: true });
        if (directOk) {
          addLog('SUCCESS', language === 'es' ? 'El navegador pudo enviar la petición a Google Apps Script directamente' : 'Browser successfully sent request directly');
          setDiagnosticChecks((prev) =>
            prev.map((c) => ({ ...c, status: 'pass', details: 'Operativo mediante envío directo' }))
          );
          setOverallVerdict({
            status: 'success',
            title: language === 'es' ? 'Webhook alcanzable directamente' : 'Webhook reachable directly',
            description: language === 'es'
              ? 'Aunque el proxy del servidor no pudo completar la inspección, tu navegador se comunica con Google Sheets con éxito.'
              : 'The browser can communicate with Google Sheets directly.',
            actionSteps: [
              language === 'es' ? 'Puedes guardar tu URL y sincronizar tus actividades.' : 'You can save your URL and sync activities.'
            ]
          });
        } else {
          throw new Error('Direct probe failed');
        }
      } catch (directErr: any) {
        addLog('ERROR', language === 'es' ? 'Prueba directa también falló' : 'Direct probe also failed', { error: directErr?.message });
        setDiagnosticChecks((prev) =>
          prev.map((c) => (c.id === 'url_format' ? c : { ...c, status: 'fail', error: 'Sin respuesta' }))
        );
        setOverallVerdict({
          status: 'error',
          title: language === 'es' ? 'Sin respuesta del Webhook' : 'No response from Webhook',
          description: language === 'es'
            ? 'Google Apps Script no respondió. Comprueba tu conexión a Internet y que la URL pertenezca a una Aplicación Web pública de Apps Script.'
            : 'Google Apps Script did not respond. Check your connection and ensure the script is deployed publicly.',
          actionSteps: [
            language === 'es' ? 'Verifica que la URL no tenga espacios al inicio o al final.' : 'Ensure the URL has no leading or trailing spaces.',
            language === 'es' ? 'Asegúrate de haber publicado una versión con acceso "Cualquier persona".' : 'Make sure you deployed with access set to "Anyone".'
          ]
        });
      }
    } finally {
      setIsRunningDiagnostics(false);
    }
  };

  // Run a manual test action
  const handleRunAction = async (actionType: 'ping' | 'test_activity' | 'test_gear' | 'delete_test') => {
    const cleanUrl = normalizeGoogleSheetsUrl(webhookUrl);
    if (!cleanUrl) {
      setActionResult({ success: false, message: language === 'es' ? 'Introduce la URL del webhook primero' : 'Enter webhook URL first' });
      return;
    }

    setActionInProgress(actionType);
    setActionResult(null);
    triggerImpact('light');

    let payload: any = { action: 'ping', test: true };
    if (actionType === 'test_activity') {
      payload = {
        id: 'alpine-test-activity-probe',
        name: 'Prueba de Sincronización Alpine Tracker',
        date: new Date().toISOString().split('T')[0],
        type: 'Climbing',
        status: 'Logged',
        partners: 'Alpine Bot',
        comment: 'Fila de prueba generada por el Depurador de Google Sheets.',
        dataType: 'activity'
      };
    } else if (actionType === 'test_gear') {
      payload = {
        id: 'alpine-test-gear-probe',
        name: 'Material de Prueba (Depurador)',
        category: 'Mosquetones',
        units: 1,
        notes: 'Fila de prueba generada por el Depurador de Google Sheets.',
        dataType: 'gear'
      };
    } else if (actionType === 'delete_test') {
      payload = {
        id: 'alpine-test-activity-probe',
        action: 'delete',
        dataType: 'activity'
      };
    }

    addLog('INFO', `Ejecutando acción manual: ${actionType}`, { payload });

    const startTime = Date.now();
    try {
      const res = await fetchWithAuth('/api/sheets/debug', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ webhookUrl: cleanUrl, action: actionType, payload })
      });

      const latencyMs = Date.now() - startTime;
      const data = await res.json().catch(() => ({}));

      setInspectorData({
        method: 'POST',
        url: cleanUrl,
        requestBody: payload,
        statusCode: res.status,
        latencyMs,
        rawResponse: JSON.stringify(data, null, 2),
        parsedResponse: data,
        timestamp: new Date().toLocaleTimeString(),
        error: data.error
      });

      if (res.ok && data.success) {
        addLog('SUCCESS', `Acción ${actionType} completada con éxito en ${latencyMs} ms`, data);
        setActionResult({
          success: true,
          message: language === 'es'
            ? `¡Éxito! Google Sheets procesó la acción "${actionType}" (${latencyMs} ms).`
            : `Success! Google Sheets processed "${actionType}" (${latencyMs} ms).`
        });
      } else {
        // Try direct browser fallback
        addLog('WARN', `Proxy devolvió error (${res.status}), probando envío directo...`, data);
        const directSuccess = await sendDirectToGoogleSheets(cleanUrl, payload);
        if (directSuccess) {
          addLog('SUCCESS', `Acción ${actionType} enviada directamente con éxito`);
          setActionResult({
            success: true,
            message: language === 'es'
              ? `Acción enviada directamente a Google Sheets con éxito.`
              : `Action sent directly to Google Sheets successfully.`
          });
        } else {
          addLog('ERROR', `Acción ${actionType} falló`, data);
          setActionResult({
            success: false,
            message: data.error || (language === 'es' ? 'Error al enviar a Google Sheets' : 'Error sending to Google Sheets')
          });
        }
      }
    } catch (err: any) {
      addLog('ERROR', `Error en acción ${actionType}`, { error: err.message });
      const directSuccess = await sendDirectToGoogleSheets(cleanUrl, payload);
      if (directSuccess) {
        setActionResult({
          success: true,
          message: language === 'es' ? 'Enviado directamente con éxito' : 'Sent directly successfully'
        });
      } else {
        setActionResult({
          success: false,
          message: err.message || (language === 'es' ? 'Error de red' : 'Network error')
        });
      }
    } finally {
      setActionInProgress(null);
    }
  };

  const handleCopyReport = () => {
    const report = {
      timestamp: new Date().toISOString(),
      webhookUrl,
      verdict: overallVerdict,
      checks: diagnosticChecks,
      inspector: inspectorData,
      logs: logs.slice(-20)
    };
    navigator.clipboard.writeText(JSON.stringify(report, null, 2));
    setCopiedReport(true);
    triggerImpact('medium');
    setTimeout(() => setCopiedReport(false), 2000);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95, y: 10 }}
        className="bg-surface-container-lowest max-w-2xl w-full rounded-3xl border border-outline-variant/15 shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-outline-variant/10 bg-surface-container-low/60 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-emerald-500/10 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0 shadow-2xs">
              <span className="material-symbols-outlined text-2xl font-bold">table_view</span>
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-base font-black text-primary tracking-tight truncate">
                  {language === 'es' ? 'Depurador de Google Sheets / Excel' : 'Google Sheets / Excel Debugger'}
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shrink-0">
                  Live Probe
                </span>
              </div>
              <p className="text-[11px] text-on-surface-variant font-medium">
                {language === 'es' ? 'Diagnóstico en tiempo real y solución de errores del webhook' : 'Real-time webhook diagnostics and error resolution'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
            aria-label="Cerrar"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        </div>

        {/* URL banner */}
        <div className="px-4 py-2.5 bg-surface-container-low border-b border-outline-variant/10 flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="material-symbols-outlined text-xs text-on-surface-variant shrink-0">link</span>
            {isEditingUrl ? (
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full text-xs font-mono font-bold bg-surface-container px-2 py-1 rounded-lg border border-outline-variant/30 text-on-surface"
              />
            ) : (
              <span className="text-xs font-mono font-bold text-on-surface truncate">
                {webhookUrl || (language === 'es' ? '(No hay URL configurada)' : '(No URL configured)')}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {isEditingUrl ? (
              <button
                type="button"
                onClick={() => {
                  setIsEditingUrl(false);
                  if (onSaveWebhookUrl) onSaveWebhookUrl(webhookUrl.trim());
                  localStorage.setItem('googleSheetsWebhookUrl', webhookUrl.trim());
                }}
                className="px-2.5 py-1 bg-emerald-600 text-white rounded-lg text-[11px] font-bold hover:bg-emerald-700 transition-colors"
              >
                {language === 'es' ? 'Aplicar' : 'Apply'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setIsEditingUrl(true)}
                className="px-2 py-1 bg-surface-container hover:bg-surface-container-high text-on-surface-variant rounded-lg text-[11px] font-bold transition-colors"
              >
                {language === 'es' ? 'Cambiar URL' : 'Edit URL'}
              </button>
            )}

            <button
              type="button"
              onClick={handleCopyReport}
              className="px-2.5 py-1 bg-surface-container hover:bg-surface-container-high text-on-surface-variant rounded-lg text-[11px] font-bold flex items-center gap-1 transition-colors"
              title="Copiar informe de diagnóstico"
            >
              <span className="material-symbols-outlined text-xs">
                {copiedReport ? 'check' : 'content_copy'}
              </span>
              <span>{copiedReport ? (language === 'es' ? 'Copiado' : 'Copied') : (language === 'es' ? 'Copiar Informe' : 'Copy Report')}</span>
            </button>
          </div>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-4 pt-2 border-b border-outline-variant/10 overflow-x-auto bg-surface-container-lowest shrink-0 no-scrollbar">
          <button
            type="button"
            onClick={() => { setActiveTab('diagnostics'); triggerImpact('light'); }}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 cursor-pointer ${
              activeTab === 'diagnostics'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">stethoscope</span>
            <span>{language === 'es' ? 'Diagnóstico Automático' : 'Auto Diagnostics'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('inspector'); triggerImpact('light'); }}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 cursor-pointer ${
              activeTab === 'inspector'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">troubleshoot</span>
            <span>{language === 'es' ? 'Inspector HTTP' : 'HTTP Inspector'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('actions'); triggerImpact('light'); }}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 cursor-pointer ${
              activeTab === 'actions'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">send</span>
            <span>{language === 'es' ? 'Pruebas Manuales' : 'Manual Tests'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('troubleshooting'); triggerImpact('light'); }}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 cursor-pointer ${
              activeTab === 'troubleshooting'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">help</span>
            <span>{language === 'es' ? 'Solución de Errores' : 'Fix Common Errors'}</span>
          </button>

          <button
            type="button"
            onClick={() => { setActiveTab('logs'); triggerImpact('light'); }}
            className={`px-3.5 py-2 text-xs font-black rounded-t-xl transition-all flex items-center gap-1.5 border-b-2 cursor-pointer ${
              activeTab === 'logs'
                ? 'border-emerald-500 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5'
                : 'border-transparent text-on-surface-variant hover:text-on-surface'
            }`}
          >
            <span className="material-symbols-outlined text-sm">terminal</span>
            <span>{language === 'es' ? 'Consola' : 'Logs'} ({logs.length})</span>
          </button>
        </div>

        {/* Content area */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-4">
          {/* TAB 1: DIAGNOSTICS */}
          {activeTab === 'diagnostics' && (
            <div className="space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-surface-container-low rounded-2xl border border-outline-variant/15">
                <div>
                  <h4 className="text-xs font-black text-primary uppercase tracking-wider">
                    {language === 'es' ? 'Diagnóstico Completo de Conexión' : 'Full Connection Diagnostics'}
                  </h4>
                  <p className="text-[11px] text-on-surface-variant/80 mt-0.5">
                    {language === 'es'
                      ? 'Comprueba formato, DNS, permisos públicos, doGet y doPost en Google Apps Script.'
                      : 'Checks format, DNS, public permissions, doGet and doPost in Apps Script.'}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleRunDiagnostics}
                  disabled={isRunningDiagnostics}
                  className="px-4 py-2.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-extrabold shadow-md flex items-center justify-center gap-2 transition-all cursor-pointer shrink-0 active:scale-95"
                >
                  <span className={`material-symbols-outlined text-sm ${isRunningDiagnostics ? 'animate-spin' : ''}`}>
                    {isRunningDiagnostics ? 'rotate_right' : 'play_arrow'}
                  </span>
                  <span>
                    {isRunningDiagnostics
                      ? (language === 'es' ? 'Diagnosticando...' : 'Diagnosing...')
                      : (language === 'es' ? 'Ejecutar Diagnóstico' : 'Run Diagnostics')}
                  </span>
                </button>
              </div>

              {/* Checklist visual */}
              <div className="space-y-2">
                {diagnosticChecks.map((check) => (
                  <div
                    key={check.id}
                    className={`p-3 rounded-xl border flex items-center justify-between gap-3 transition-all ${
                      check.status === 'pass'
                        ? 'bg-emerald-500/5 border-emerald-500/25'
                        : check.status === 'fail'
                        ? 'bg-red-500/5 border-red-500/25'
                        : check.status === 'warn'
                        ? 'bg-amber-500/5 border-amber-500/25'
                        : check.status === 'running'
                        ? 'bg-sky-500/5 border-sky-500/25 animate-pulse'
                        : 'bg-surface-container-low/50 border-outline-variant/10'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="shrink-0">
                        {check.status === 'pass' && (
                          <span className="material-symbols-outlined text-emerald-600 dark:text-emerald-400 text-lg">check_circle</span>
                        )}
                        {check.status === 'fail' && (
                          <span className="material-symbols-outlined text-red-600 dark:text-red-400 text-lg">cancel</span>
                        )}
                        {check.status === 'warn' && (
                          <span className="material-symbols-outlined text-amber-600 dark:text-amber-400 text-lg">warning</span>
                        )}
                        {check.status === 'running' && (
                          <span className="material-symbols-outlined text-sky-600 dark:text-sky-400 text-lg animate-spin">rotate_right</span>
                        )}
                        {check.status === 'idle' && (
                          <span className="material-symbols-outlined text-on-surface-variant/40 text-lg">radio_button_unchecked</span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-black text-primary truncate">{check.name}</p>
                        {check.details && (
                          <p className="text-[11px] text-on-surface-variant font-medium truncate">{check.details}</p>
                        )}
                        {check.error && (
                          <p className="text-[11px] text-red-600 dark:text-red-400 font-bold truncate">{check.error}</p>
                        )}
                      </div>
                    </div>

                    {check.latencyMs !== undefined && (
                      <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-surface-container text-on-surface-variant shrink-0">
                        {check.latencyMs} ms
                      </span>
                    )}
                  </div>
                ))}
              </div>

              {/* Verdict Card */}
              {overallVerdict.status !== 'none' && (
                <div
                  className={`p-4 rounded-2xl border space-y-3 ${
                    overallVerdict.status === 'success'
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-950 dark:text-emerald-100'
                      : overallVerdict.status === 'warning'
                      ? 'bg-amber-500/10 border-amber-500/30 text-amber-950 dark:text-amber-100'
                      : 'bg-red-500/10 border-red-500/30 text-red-950 dark:text-red-100'
                  }`}
                >
                  <div className="flex items-start gap-2.5">
                    <span className="material-symbols-outlined text-xl shrink-0 mt-0.5">
                      {overallVerdict.status === 'success' ? 'verified' : overallVerdict.status === 'warning' ? 'warning' : 'report_problem'}
                    </span>
                    <div className="space-y-1 min-w-0">
                      <h4 className="text-xs font-black tracking-tight">{overallVerdict.title}</h4>
                      <p className="text-[11px] leading-relaxed font-medium opacity-90">{overallVerdict.description}</p>
                    </div>
                  </div>

                  {overallVerdict.actionSteps && overallVerdict.actionSteps.length > 0 && (
                    <div className="pt-2 border-t border-current/15 space-y-1.5">
                      <p className="text-[10px] font-black uppercase tracking-wider opacity-80">
                        {language === 'es' ? 'Pasos para solucionar el fallo:' : 'Steps to fix:'}
                      </p>
                      <ul className="space-y-1">
                        {overallVerdict.actionSteps.map((step, idx) => (
                          <li key={idx} className="text-[11px] font-bold flex items-start gap-1.5 opacity-95">
                            <span className="text-xs leading-none mt-0.5 shrink-0">➔</span>
                            <span>{step}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* TAB 2: INSPECTOR */}
          {activeTab === 'inspector' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h4 className="text-xs font-black text-primary uppercase tracking-wider">
                  {language === 'es' ? 'Última Petición HTTP Analizada' : 'Latest Inspected HTTP Request'}
                </h4>
                {inspectorData && (
                  <span className="text-[10px] font-mono text-on-surface-variant font-bold">
                    {inspectorData.timestamp}
                  </span>
                )}
              </div>

              {!inspectorData ? (
                <div className="p-8 text-center bg-surface-container-low rounded-2xl border border-outline-variant/10 text-on-surface-variant space-y-2">
                  <span className="material-symbols-outlined text-3xl opacity-40">find_in_page</span>
                  <p className="text-xs font-bold">
                    {language === 'es' ? 'Aún no se ha capturado ninguna petición.' : 'No request captured yet.'}
                  </p>
                  <p className="text-[11px] opacity-80">
                    {language === 'es'
                      ? 'Ejecuta el Diagnóstico Automático o una Prueba Manual para inspeccionar los códigos de respuesta y payloads.'
                      : 'Run Auto Diagnostics or a Manual Test to inspect response codes and payloads.'}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {/* Status pills */}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="p-2.5 bg-surface-container rounded-xl border border-outline-variant/10">
                      <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 block">Método</span>
                      <span className="text-xs font-black text-primary font-mono">{inspectorData.method}</span>
                    </div>

                    <div className="p-2.5 bg-surface-container rounded-xl border border-outline-variant/10">
                      <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 block">Estado HTTP</span>
                      <span className={`text-xs font-black font-mono ${
                        (inspectorData.statusCode || 0) >= 200 && (inspectorData.statusCode || 0) < 300
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-red-600 dark:text-red-400'
                      }`}>
                        {inspectorData.statusCode || 'N/A'}
                      </span>
                    </div>

                    <div className="p-2.5 bg-surface-container rounded-xl border border-outline-variant/10">
                      <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 block">Latencia</span>
                      <span className="text-xs font-black text-primary font-mono">{inspectorData.latencyMs || 0} ms</span>
                    </div>

                    <div className="p-2.5 bg-surface-container rounded-xl border border-outline-variant/10">
                      <span className="text-[9px] uppercase font-bold text-on-surface-variant/70 block">Resultado</span>
                      <span className={`text-xs font-black ${inspectorData.error ? 'text-red-600' : 'text-emerald-600'}`}>
                        {inspectorData.error ? 'Error' : 'Recibido'}
                      </span>
                    </div>
                  </div>

                  {/* URL */}
                  <div className="p-3 bg-surface-container rounded-xl border border-outline-variant/10 space-y-1">
                    <span className="text-[9px] uppercase font-black text-on-surface-variant/70 block">URL Destino</span>
                    <span className="text-xs font-mono font-bold text-primary break-all select-all block">{inspectorData.url}</span>
                  </div>

                  {/* Request Payload */}
                  <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/15 space-y-1.5">
                    <span className="text-[10px] uppercase font-black text-primary tracking-wider block">
                      {language === 'es' ? 'Payload JSON Enviado' : 'Sent JSON Payload'}
                    </span>
                    <pre className="text-[11px] font-mono bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/10 overflow-x-auto text-on-surface">
                      {JSON.stringify(inspectorData.requestBody, null, 2)}
                    </pre>
                  </div>

                  {/* Response Body */}
                  <div className="p-3 bg-surface-container-low rounded-xl border border-outline-variant/15 space-y-1.5">
                    <span className="text-[10px] uppercase font-black text-primary tracking-wider block">
                      {language === 'es' ? 'Cuerpo de Respuesta de Google Apps Script' : 'Google Apps Script Response Body'}
                    </span>
                    <pre className="text-[11px] font-mono bg-surface-container-lowest p-3 rounded-lg border border-outline-variant/10 overflow-x-auto max-h-48 text-on-surface">
                      {inspectorData.rawResponse || '(Sin respuesta recibida)'}
                    </pre>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* TAB 3: MANUAL ACTIONS */}
          {activeTab === 'actions' && (
            <div className="space-y-4">
              <div>
                <h4 className="text-xs font-black text-primary uppercase tracking-wider">
                  {language === 'es' ? 'Pruebas de Envío Inmediato' : 'Immediate Action Dispatcher'}
                </h4>
                <p className="text-[11px] text-on-surface-variant/80 mt-0.5">
                  {language === 'es'
                    ? 'Envía pruebas específicas a tu hoja para comprobar si se agregan las filas o si se recibe el ping.'
                    : 'Dispatch test rows to your sheet to verify if rows are appended.'}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => handleRunAction('ping')}
                  disabled={actionInProgress !== null}
                  className="p-3.5 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 flex items-center gap-3 transition-all cursor-pointer text-left active:scale-[0.98] disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 flex items-center justify-center shrink-0">
                    <span className={`material-symbols-outlined text-lg ${actionInProgress === 'ping' ? 'animate-spin' : ''}`}>
                      {actionInProgress === 'ping' ? 'rotate_right' : 'sensors'}
                    </span>
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-primary">{language === 'es' ? 'Ping de Verificación' : 'Verification Ping'}</h5>
                    <p className="text-[10px] text-on-surface-variant">{language === 'es' ? 'Comprueba si responde sin escribir fila' : 'Check response without row write'}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRunAction('test_activity')}
                  disabled={actionInProgress !== null}
                  className="p-3.5 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 flex items-center gap-3 transition-all cursor-pointer text-left active:scale-[0.98] disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-600 flex items-center justify-center shrink-0">
                    <span className={`material-symbols-outlined text-lg ${actionInProgress === 'test_activity' ? 'animate-spin' : ''}`}>
                      {actionInProgress === 'test_activity' ? 'rotate_right' : 'add_task'}
                    </span>
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-primary">{language === 'es' ? 'Enviar Actividad de Prueba' : 'Send Test Activity'}</h5>
                    <p className="text-[10px] text-on-surface-variant">{language === 'es' ? 'Agrega una fila en la hoja "Logged"' : 'Appends a test row in "Logged" sheet'}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRunAction('test_gear')}
                  disabled={actionInProgress !== null}
                  className="p-3.5 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 flex items-center gap-3 transition-all cursor-pointer text-left active:scale-[0.98] disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-600 flex items-center justify-center shrink-0">
                    <span className={`material-symbols-outlined text-lg ${actionInProgress === 'test_gear' ? 'animate-spin' : ''}`}>
                      {actionInProgress === 'test_gear' ? 'rotate_right' : 'backpack'}
                    </span>
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-primary">{language === 'es' ? 'Enviar Material de Prueba' : 'Send Test Gear'}</h5>
                    <p className="text-[10px] text-on-surface-variant">{language === 'es' ? 'Agrega una fila en la hoja "Material"' : 'Appends a test row in "Material" sheet'}</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => handleRunAction('delete_test')}
                  disabled={actionInProgress !== null}
                  className="p-3.5 rounded-2xl bg-surface-container-low hover:bg-surface-container border border-outline-variant/20 flex items-center gap-3 transition-all cursor-pointer text-left active:scale-[0.98] disabled:opacity-50"
                >
                  <div className="w-9 h-9 rounded-xl bg-red-500/10 text-red-600 flex items-center justify-center shrink-0">
                    <span className={`material-symbols-outlined text-lg ${actionInProgress === 'delete_test' ? 'animate-spin' : ''}`}>
                      {actionInProgress === 'delete_test' ? 'rotate_right' : 'delete'}
                    </span>
                  </div>
                  <div>
                    <h5 className="text-xs font-bold text-primary">{language === 'es' ? 'Borrar Fila de Prueba' : 'Delete Test Row'}</h5>
                    <p className="text-[10px] text-on-surface-variant">{language === 'es' ? 'Limpia la fila de prueba generada' : 'Cleans up generated test row'}</p>
                  </div>
                </button>
              </div>

              {actionResult && (
                <div
                  className={`p-3.5 rounded-xl text-xs font-bold flex items-center gap-2.5 ${
                    actionResult.success
                      ? 'bg-emerald-500/10 border border-emerald-500/25 text-emerald-700 dark:text-emerald-300'
                      : 'bg-red-500/10 border border-red-500/25 text-red-700 dark:text-red-300'
                  }`}
                >
                  <span className="material-symbols-outlined text-lg">
                    {actionResult.success ? 'check_circle' : 'error'}
                  </span>
                  <span>{actionResult.message}</span>
                </div>
              )}
            </div>
          )}

          {/* TAB 4: TROUBLESHOOTING */}
          {activeTab === 'troubleshooting' && (
            <div className="space-y-3">
              <div>
                <h4 className="text-xs font-black text-primary uppercase tracking-wider">
                  {language === 'es' ? 'Guía de Solución de Errores Frecuentes' : 'Common Errors & Troubleshooting Guide'}
                </h4>
                <p className="text-[11px] text-on-surface-variant/80 mt-0.5">
                  {language === 'es'
                    ? 'Los 5 motivos habituales por los que Google Sheets no recibe los datos y cómo resolverlos.'
                    : 'The top 5 reasons why Google Sheets fails to receive data and how to fix them.'}
                </p>
              </div>

              {/* Error 1 */}
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-2">
                <div className="flex items-center gap-2 text-amber-600 dark:text-amber-400">
                  <span className="material-symbols-outlined text-lg font-bold">lock_person</span>
                  <h5 className="text-xs font-bold">{language === 'es' ? '1. Error de Autenticación / Redirige al Login de Google' : '1. Authentication Error / Redirects to Google Login'}</h5>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Ocurre cuando la Web App se configuró con acceso restringido a "Solo yo". El script debe permitir que el webhook reciba peticiones sin pedir contraseña.'
                    : 'Occurs when the Web App was deployed with access set to "Only myself".'}
                </p>
                <div className="p-2.5 bg-surface-container-lowest rounded-xl border border-outline-variant/10 text-[11px] font-medium text-on-surface">
                  <strong>Solución:</strong> En Apps Script ➔ <em>Implementar</em> ➔ <em>Gestionar implementaciones</em> ➔ Editar ➔ Cambiar <strong>Quién tiene acceso</strong> a <strong>Cualquier persona (Anyone)</strong>.
                </div>
              </div>

              {/* Error 2 */}
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-2">
                <div className="flex items-center gap-2 text-red-600 dark:text-red-400">
                  <span className="material-symbols-outlined text-lg font-bold">link_off</span>
                  <h5 className="text-xs font-bold">{language === 'es' ? '2. Error 404 (No encontrado) o URL terminada en /dev' : '2. Error 404 (Not Found) or URL ending in /dev'}</h5>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'La URL de prueba (/dev) requiere iniciar sesión como desarrollador y no funciona como webhook público. Solo funciona la URL de producción (/exec).'
                    : 'The test URL (/dev) requires developer login. Only the production URL (/exec) works.'}
                </p>
                <div className="p-2.5 bg-surface-container-lowest rounded-xl border border-outline-variant/10 text-[11px] font-medium text-on-surface">
                  <strong>Solución:</strong> Haz clic en <em>Implementar</em> ➔ <em>Nueva implementación</em> ➔ Aplicación web ➔ Copia la URL que termina en <code>/exec</code>.
                </div>
              </div>

              {/* Error 3 */}
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-2">
                <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400">
                  <span className="material-symbols-outlined text-lg font-bold">description</span>
                  <h5 className="text-xs font-bold">{language === 'es' ? '3. Pegaste el enlace de la hoja (docs.google.com)' : '3. Pasted the spreadsheet URL (docs.google.com)'}</h5>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Un enlace a docs.google.com es una página web para humanos, no un webhook ejecutable.'
                    : 'A docs.google.com URL is a spreadsheet page, not an executable webhook endpoint.'}
                </p>
                <div className="p-2.5 bg-surface-container-lowest rounded-xl border border-outline-variant/10 text-[11px] font-medium text-on-surface">
                  <strong>Solución:</strong> En tu hoja ve a <em>Extensiones &gt; Apps Script</em>, pega el código y pulsa <em>Implementar</em> para obtener la URL que empieza por <code>script.google.com/macros/s/...</code>.
                </div>
              </div>

              {/* Error 4 */}
              <div className="p-3.5 bg-surface-container-low rounded-2xl border border-outline-variant/15 space-y-2">
                <div className="flex items-center gap-2 text-purple-600 dark:text-purple-400">
                  <span className="material-symbols-outlined text-lg font-bold">view_column</span>
                  <h5 className="text-xs font-bold">{language === 'es' ? '4. Error de coordenadas fuera de límites (28 columnas)' : '4. Coordinates out of bounds error (28 columns)'}</h5>
                </div>
                <p className="text-[11px] text-on-surface-variant leading-relaxed">
                  {language === 'es'
                    ? 'Google Sheets crea hojas nuevas con 26 columnas (A-Z). Alpine Tracker registra 28 columnas por actividad. El script actualizado añade automáticamente las columnas sobrantes.'
                    : 'Google Sheets creates default sheets with 26 columns. Alpine Tracker uses 28 columns.'}
                </p>
                <div className="p-2.5 bg-surface-container-lowest rounded-xl border border-outline-variant/10 text-[11px] font-medium text-on-surface">
                  <strong>Solución:</strong> Copia el código actualizado desde los Ajustes de la app y pégalo en tu Apps Script guardando los cambios.
                </div>
              </div>
            </div>
          )}

          {/* TAB 5: LOGS */}
          {activeTab === 'logs' && (
            <div className="space-y-3">
              <DebugConsole
                logs={logs}
                onClear={() => setLogs([])}
                title={language === 'es' ? 'Registro en Vivo del Webhook de Sheets' : 'Live Sheets Webhook Logs'}
                maxHeight="400px"
                language={language}
              />
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-outline-variant/10 bg-surface-container-low/60 flex items-center justify-between shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 bg-surface-container hover:bg-surface-container-high text-on-surface text-xs font-bold rounded-xl transition-all cursor-pointer"
          >
            {language === 'es' ? 'Cerrar' : 'Close'}
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleRunDiagnostics}
              disabled={isRunningDiagnostics}
              className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold rounded-xl shadow-xs transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span className={`material-symbols-outlined text-sm ${isRunningDiagnostics ? 'animate-spin' : ''}`}>
                {isRunningDiagnostics ? 'rotate_right' : 'play_arrow'}
              </span>
              <span>{isRunningDiagnostics ? (language === 'es' ? 'Diagnosticando...' : 'Diagnosing...') : (language === 'es' ? 'Volver a diagnosticar' : 'Re-diagnose')}</span>
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  );
};

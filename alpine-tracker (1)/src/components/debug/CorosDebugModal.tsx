import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { getAbsoluteApiUrl } from '../../utils/networkUtils';

export interface CorosDebugProps {
  language?: 'es' | 'en' | 'fr';
  authHeaderGetter?: () => Promise<Record<string, string>>;
  onClose?: () => void;
  onRefresh?: () => void;
}

export const CorosDebugModal: React.FC<CorosDebugProps> = ({
  language = 'es',
  authHeaderGetter,
  onClose,
  onRefresh,
}) => {
  const [logs, setLogs] = useState<string[]>([]);
  const [testing, setTesting] = useState(false);
  const [issuer, setIssuer] = useState('https://mcpeu.coros.com');
  const [manualToken, setManualToken] = useState('');
  const [showManualTokenInput, setShowManualTokenInput] = useState(false);

  const addLog = (msg: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const testAuthUrlGeneration = async () => {
    setTesting(true);
    addLog('Generando URL de autorización OAuth2 de COROS...');
    try {
      const headers = authHeaderGetter ? await authHeaderGetter() : {};
      const res = await fetch(getAbsoluteApiUrl(`/api/auth/coros/url?issuer=${encodeURIComponent(issuer)}`), {
        headers: { ...headers, Accept: 'application/json' }
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addLog(`URL generada con éxito:\n${data.url}`);
        if (data.loginUrl) {
          addLog(`CLI Direct Login Session URL disponible: ${data.loginUrl}`);
        }
      } else {
        addLog(`Error al generar URL: ${data.error || res.statusText}`);
      }
    } catch (e: any) {
      addLog(`Excepción de red: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  const testCorosActivities = async () => {
    setTesting(true);
    addLog('Consultando actividades de COROS (MCP querySportRecords)...');
    try {
      const headers = authHeaderGetter ? await authHeaderGetter() : {};
      const reqHeaders: Record<string, string> = { ...headers, Accept: 'application/json' };
      if (manualToken.trim()) {
        reqHeaders['x-coros-token'] = manualToken.trim();
        addLog('Usando token manual proporcionado.');
      }
      const res = await fetch(getAbsoluteApiUrl(`/api/coros/activities?issuer=${encodeURIComponent(issuer)}`), {
        headers: reqHeaders
      });
      const data = await res.json();
      if (res.ok) {
        const count = Array.isArray(data) ? data.length : 0;
        addLog(`Éxito: Se recuperaron ${count} actividades de COROS.`);
        if (count > 0) {
          data.slice(0, 3).forEach((act: any, i: number) => {
            const dist = act.distance ? `${(act.distance / 1000).toFixed(1)} km` : '0 km';
            const elev = act.elevationGain ? `${Math.round(act.elevationGain)} m+` : '0 m+';
            addLog(`  [${i + 1}] ${act.name || act.sportName} (${act.sportType}) - ${dist}, ${elev}`);
          });
        }
      } else {
        addLog(`Aviso/Error: ${data.error || res.statusText}`);
      }
    } catch (e: any) {
      addLog(`Excepción de red: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  const simulateSuccessfulConnection = async () => {
    setTesting(true);
    addLog('Simulando vinculación de cuenta COROS para pruebas...');
    try {
      const headers = authHeaderGetter ? await authHeaderGetter() : {};
      const res = await fetch(getAbsoluteApiUrl('/api/coros/simulate-connection'), {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json'
        },
        body: JSON.stringify({ athleteName: 'Atleta COROS (Simulación)', issuer })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        addLog('¡Conexión COROS simulada con éxito! Configuración guardada.');
        if (onRefresh) onRefresh();
      } else {
        addLog(`Error al simular conexión: ${data.error || res.statusText}`);
      }
    } catch (e: any) {
      addLog(`Excepción: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  const loadDemoActivities = async () => {
    setTesting(true);
    addLog('Cargando actividades de prueba / demo de COROS...');
    try {
      const headers = authHeaderGetter ? await authHeaderGetter() : {};
      const res = await fetch(getAbsoluteApiUrl('/api/coros/activities?simulate=true'), {
        headers: { ...headers, Accept: 'application/json' }
      });
      const data = await res.json();
      if (res.ok && Array.isArray(data)) {
        addLog(`Éxito: Se recuperaron ${data.length} actividades de demostración COROS.`);
        data.forEach((act: any, i: number) => {
          const dist = act.distance ? `${(act.distance / 1000).toFixed(1)} km` : '0 km';
          const elev = act.elevationGain ? `${Math.round(act.elevationGain)} m+` : '0 m+';
          addLog(`  [${i + 1}] ${act.name} (${act.sportType}) - ${dist}, ${elev}`);
        });
      } else {
        addLog(`Error al cargar demo: ${data.error || res.statusText}`);
      }
    } catch (e: any) {
      addLog(`Excepción: ${e.message}`);
    } finally {
      setTesting(false);
    }
  };

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-xs">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.95 }}
          className="bg-surface-container-lowest border border-outline-variant/20 rounded-3xl w-full max-w-2xl max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="p-5 border-b border-outline-variant/10 flex items-center justify-between">
            <div className="flex items-center gap-2.5">
              <svg
                viewBox="0 0 443 499"
                className="w-5 h-5 text-[#8B1E2D]"
                fill="currentColor"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path d="M246 0 L67 104 L67 302 L93 317 L114 153 L262 66 L419 131 L417 98 Z" />
                <path d="M268 93 L243 108 L375 215 L376 382 L242 482 L270 499 L442 400 L442 194 Z" />
                <path d="M26 153 L0 170 L0 368 L177 471 L352 371 L350 340 L198 406 L48 320 Z" />
              </svg>
              <h3 className="font-bold text-primary text-base">
                {language === 'es' ? 'Depurador y Diagnóstico COROS MCP' : 'COROS MCP Diagnostic & Debugger'}
              </h3>
            </div>
            {onClose && (
              <button
                onClick={onClose}
                className="w-8 h-8 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant transition-all cursor-pointer"
              >
                <span className="material-symbols-outlined text-lg">close</span>
              </button>
            )}
          </div>

          {/* Body */}
          <div className="p-5 space-y-4 overflow-y-auto">
            <div className="space-y-2">
              <label className="text-xs font-bold text-primary">
                {language === 'es' ? 'Servidor Gateway / Emisor COROS:' : 'COROS Issuer / Gateway Server:'}
              </label>
              <select
                value={issuer}
                onChange={(e) => setIssuer(e.target.value)}
                className="w-full bg-surface-container-low border border-outline-variant/20 rounded-xl px-3 py-2 text-xs text-primary"
              >
                <option value="https://mcpeu.coros.com">Europa (mcpeu.coros.com)</option>
                <option value="https://mcp.coros.com">Global Unificado (mcp.coros.com)</option>
                <option value="https://mcpus.coros.com">EE.UU. / América (mcpus.coros.com)</option>
                <option value="https://mcpcn.coros.com">China (mcpcn.coros.com)</option>
              </select>
            </div>

            {/* Manual Token Option */}
            <div>
              <button
                type="button"
                onClick={() => setShowManualTokenInput(!showManualTokenInput)}
                className="text-[11px] font-bold text-[#8B1E2D] hover:underline flex items-center gap-1 cursor-pointer"
              >
                <span className="material-symbols-outlined text-xs">key</span>
                <span>{language === 'es' ? 'Probar con Token MCP manual (opcional)' : 'Test with manual MCP token (optional)'}</span>
              </button>
              {showManualTokenInput && (
                <div className="mt-2 space-y-1">
                  <input
                    type="password"
                    value={manualToken}
                    onChange={(e) => setManualToken(e.target.value)}
                    placeholder="eyJhbGciOi... o token Bearer"
                    className="w-full bg-surface-container-low border border-outline-variant/20 rounded-xl px-3 py-1.5 text-xs font-mono text-primary"
                  />
                  <p className="text-[10px] text-on-surface-variant">
                    {language === 'es'
                      ? 'Si dispones de un token de acceso personal de COROS MCP, ingrésalo aquí para probarlo directamente.'
                      : 'If you have a personal COROS MCP token, enter it here to test directly.'}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 pt-2">
              <button
                onClick={testAuthUrlGeneration}
                disabled={testing}
                className="bg-orange-600 hover:bg-orange-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
              >
                <span className="material-symbols-outlined text-sm">link</span>
                {language === 'es' ? 'Generar URL OAuth' : 'Generate OAuth URL'}
              </button>
              <button
                onClick={testCorosActivities}
                disabled={testing}
                className="bg-surface-container-high hover:bg-surface-container-highest text-primary text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer border border-outline-variant/20"
              >
                <span className="material-symbols-outlined text-sm">sync</span>
                {language === 'es' ? 'Consultar Actividades' : 'Query Activities'}
              </button>
              <button
                onClick={simulateSuccessfulConnection}
                disabled={testing}
                className="bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-bold px-3.5 py-2 rounded-xl flex items-center gap-1.5 transition-all cursor-pointer shadow-xs"
                title={language === 'es' ? 'Simular reloj COROS conectado para pruebas inmediatas' : 'Simulate connected COROS watch for immediate testing'}
              >
                <span className="material-symbols-outlined text-sm">check_circle</span>
                {language === 'es' ? 'Simular Conexión' : 'Simulate Connection'}
              </button>
              <button
                onClick={loadDemoActivities}
                disabled={testing}
                className="bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant text-xs font-bold px-3 py-2 rounded-xl transition-all cursor-pointer border border-outline-variant/10"
              >
                <span className="material-symbols-outlined text-sm">dataset</span>
                {language === 'es' ? 'Cargar Demo' : 'Load Demo'}
              </button>
              <button
                onClick={() => setLogs([])}
                className="bg-surface-container-low hover:bg-surface-container-high text-on-surface-variant text-xs font-bold px-3 py-2 rounded-xl transition-all cursor-pointer ml-auto"
              >
                {language === 'es' ? 'Limpiar' : 'Clear'}
              </button>
            </div>

            {/* Console Output */}
            <div className="bg-slate-950 text-slate-100 rounded-2xl p-4 font-mono text-[11px] min-h-[220px] max-h-[300px] overflow-y-auto space-y-1 border border-slate-800">
              {logs.length === 0 ? (
                <span className="text-slate-500 italic">
                  {language === 'es' ? 'Consola lista para depuración y pruebas de llamadas COROS.' : 'Console ready for COROS call debugging and tests.'}
                </span>
              ) : (
                logs.map((log, i) => (
                  <div key={i} className="whitespace-pre-wrap break-all leading-relaxed">
                    {log}
                  </div>
                ))
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};

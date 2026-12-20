import React, { useState, useRef, useEffect } from 'react';

export interface DebugLogEntry {
  id: string;
  timestamp: string;
  level: 'INFO' | 'SUCCESS' | 'WARN' | 'ERROR' | 'HTTP' | 'TRACE';
  message: string;
  details?: any;
}

interface DebugConsoleProps {
  logs: DebugLogEntry[];
  onClear: () => void;
  title?: string;
  maxHeight?: string;
  language?: 'es' | 'en' | 'fr';
}

export const DebugConsole: React.FC<DebugConsoleProps> = ({
  logs,
  onClear,
  title = 'Consola de Diagnóstico en Tiempo Real',
  maxHeight = '300px',
  language = 'es',
}) => {
  const [filterLevel, setFilterLevel] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [autoScroll, setAutoScroll] = useState<boolean>(true);
  const [copied, setCopied] = useState<boolean>(false);
  const [expandedLogId, setExpandedLogId] = useState<string | null>(null);
  const logContainerRef = useRef<HTMLDivElement>(null);

  // Auto-scroll on new logs if enabled
  useEffect(() => {
    if (autoScroll && logContainerRef.current) {
      logContainerRef.current.scrollTop = logContainerRef.current.scrollHeight;
    }
  }, [logs, autoScroll]);

  const filteredLogs = logs.filter((log) => {
    if (filterLevel !== 'ALL' && log.level !== filterLevel) return false;
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    const msgMatch = log.message.toLowerCase().includes(q);
    const detailsMatch = log.details ? JSON.stringify(log.details).toLowerCase().includes(q) : false;
    return msgMatch || detailsMatch;
  });

  const handleCopyLogs = () => {
    if (logs.length === 0) return;
    const text = logs
      .map((l) => {
        const detailsStr = l.details ? ` | ${JSON.stringify(l.details)}` : '';
        return `[${l.timestamp}] [${l.level}] ${l.message}${detailsStr}`;
      })
      .join('\n');
    navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const getLevelBadge = (level: DebugLogEntry['level']) => {
    switch (level) {
      case 'INFO':
        return 'text-sky-400 bg-sky-950/70 border-sky-800/60';
      case 'SUCCESS':
        return 'text-emerald-400 bg-emerald-950/70 border-emerald-800/60';
      case 'WARN':
        return 'text-amber-400 bg-amber-950/70 border-amber-800/60';
      case 'ERROR':
        return 'text-rose-400 bg-rose-950/70 border-rose-800/60';
      case 'HTTP':
        return 'text-purple-400 bg-purple-950/70 border-purple-800/60';
      case 'TRACE':
      default:
        return 'text-slate-400 bg-slate-900 border-slate-700/60';
    }
  };

  return (
    <div className="bg-slate-950 border border-slate-800 rounded-2xl overflow-hidden shadow-2xl flex flex-col text-slate-200">
      {/* Console Top Header */}
      <div className="px-3.5 py-2.5 bg-slate-900/90 border-b border-slate-800/80 flex items-center justify-between gap-2 flex-wrap">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-500/80 inline-block"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-amber-500/80 inline-block"></span>
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500/80 inline-block"></span>
          </div>
          <span className="font-mono text-xs font-bold text-slate-300 flex items-center gap-1.5">
            <span className="material-symbols-outlined text-sm text-amber-400">terminal</span>
            {title}
          </span>
          <span className="px-1.5 py-0.5 rounded text-[10px] font-mono bg-slate-800 text-slate-400">
            {filteredLogs.length}/{logs.length}
          </span>
        </div>

        {/* Console Controls */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoScroll(!autoScroll)}
            title={autoScroll ? 'Desactivar auto-scroll' : 'Activar auto-scroll'}
            className={`p-1 rounded-lg text-xs font-mono transition-colors flex items-center gap-1 ${
              autoScroll ? 'bg-slate-800 text-emerald-400' : 'bg-slate-900 text-slate-500 hover:text-slate-300'
            }`}
          >
            <span className="material-symbols-outlined text-sm">
              {autoScroll ? 'vertical_align_bottom' : 'pause'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleCopyLogs}
            disabled={logs.length === 0}
            title={language === 'es' ? 'Copiar todos los logs' : 'Copy all logs'}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-mono transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">{copied ? 'check' : 'content_copy'}</span>
            <span>{copied ? (language === 'es' ? 'Copiado' : 'Copied') : (language === 'es' ? 'Copiar' : 'Copy')}</span>
          </button>

          <button
            type="button"
            onClick={onClear}
            disabled={logs.length === 0}
            title={language === 'es' ? 'Limpiar consola' : 'Clear console'}
            className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-rose-900/40 hover:text-rose-300 text-slate-400 text-[11px] font-mono transition-colors flex items-center gap-1 disabled:opacity-40 cursor-pointer"
          >
            <span className="material-symbols-outlined text-sm">delete_sweep</span>
            <span>{language === 'es' ? 'Limpiar' : 'Clear'}</span>
          </button>
        </div>
      </div>

      {/* Filter and Search Bar */}
      <div className="px-3 py-1.5 bg-slate-900/50 border-b border-slate-800/60 flex items-center justify-between gap-2 flex-wrap text-xs">
        <div className="flex items-center gap-1 overflow-x-auto py-0.5">
          {['ALL', 'INFO', 'SUCCESS', 'WARN', 'ERROR', 'HTTP'].map((lvl) => (
            <button
              key={lvl}
              type="button"
              onClick={() => setFilterLevel(lvl)}
              className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold transition-all ${
                filterLevel === lvl
                  ? 'bg-slate-700 text-white shadow-xs'
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
              }`}
            >
              {lvl}
            </button>
          ))}
        </div>

        <div className="relative min-w-[140px] max-w-[220px]">
          <span className="material-symbols-outlined absolute left-1.5 top-1/2 -translate-y-1/2 text-slate-500 text-xs">
            search
          </span>
          <input
            type="text"
            placeholder={language === 'es' ? 'Filtrar mensajes...' : 'Filter messages...'}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full bg-slate-950 border border-slate-800 rounded px-2 pl-5 py-0.5 text-[11px] font-mono text-slate-200 focus:outline-none focus:border-slate-600"
          />
        </div>
      </div>

      {/* Terminal Logs List */}
      <div
        ref={logContainerRef}
        style={{ maxHeight, WebkitOverflowScrolling: 'touch' }}
        className="overflow-y-auto p-3 space-y-1 font-mono text-xs select-text touch-pan-y overscroll-y-contain"
      >
        {filteredLogs.length === 0 ? (
          <div className="py-8 text-center text-slate-500 flex flex-col items-center justify-center gap-1.5">
            <span className="material-symbols-outlined text-2xl text-slate-600">code_off</span>
            <p className="text-[11px]">
              {logs.length === 0
                ? (language === 'es' ? '>_ Consola lista. Ejecuta una prueba para ver eventos...' : '>_ Console ready. Run a test to capture events...')
                : (language === 'es' ? 'No hay logs que coincidan con el filtro.' : 'No logs match the current filter.')}
            </p>
          </div>
        ) : (
          filteredLogs.map((log) => {
            const isExpanded = expandedLogId === log.id;
            const hasDetails = Boolean(log.details);

            return (
              <div
                key={log.id}
                className="group border-b border-slate-900/60 pb-1 pt-0.5 hover:bg-slate-900/30 rounded px-1 transition-colors"
              >
                <div className="flex items-start gap-2 flex-wrap sm:flex-nowrap leading-relaxed">
                  <span className="text-[10px] text-slate-500 shrink-0 font-mono select-none">
                    [{log.timestamp}]
                  </span>
                  <span
                    className={`text-[9px] font-black uppercase px-1.5 py-0.2 rounded border shrink-0 ${getLevelBadge(
                      log.level
                    )}`}
                  >
                    {log.level}
                  </span>
                  <span className="text-[11px] text-slate-200 break-all flex-1">{log.message}</span>
                  {hasDetails && (
                    <button
                      type="button"
                      onClick={() => setExpandedLogId(isExpanded ? null : log.id)}
                      className="text-[10px] text-amber-400/90 hover:text-amber-300 font-bold underline shrink-0 cursor-pointer ml-auto"
                    >
                      {isExpanded ? (language === 'es' ? 'Ocultar JSON' : 'Hide JSON') : (language === 'es' ? 'Ver JSON' : 'View JSON')}
                    </button>
                  )}
                </div>

                {/* Expanded Details */}
                {isExpanded && log.details && (
                  <div className="mt-1.5 p-2 bg-slate-900 rounded-lg border border-slate-800 text-[10px] text-amber-200/90 overflow-x-auto">
                    <pre>{JSON.stringify(log.details, null, 2)}</pre>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import {
  getOfflineQueue,
  resolveQueueConflict,
  retryFailedQueueItem,
  dequeueActivity,
  syncOfflineQueue,
  OfflineQueueItem
} from '../utils/offlineQueue';
import { triggerManualSync } from '../services/backgroundSyncService';
import { useModalBackHandler } from '../hooks/useModalBackHandler';

interface OfflineSyncModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshActivities?: () => void;
}

export default function OfflineSyncModal({ isOpen, onClose, onRefreshActivities }: OfflineSyncModalProps) {
  const { user } = useAuth();
  const { language } = useLanguage();
  const [queueItems, setQueueItems] = useState<OfflineQueueItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedConflict, setSelectedConflict] = useState<OfflineQueueItem | null>(null);
  const [activeTab, setActiveTab] = useState<'all' | 'conflicts' | 'errors'>('all');

  // Guarantee mobile back gesture/button closes offline sync modal without navigating away
  useModalBackHandler(isOpen, onClose, { id: 'offline-sync-modal' });

  const loadQueue = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const items = await getOfflineQueue(user.uid);
      setQueueItems(items);
    } catch (e) {
      console.error('Failed to load offline queue:', e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      loadQueue();
    }
  }, [isOpen, user]);

  if (!isOpen) return null;

  const conflictsCount = queueItems.filter(i => i.status === 'conflict').length;
  const errorsCount = queueItems.filter(i => i.status === 'failed').length;

  const filteredItems = queueItems.filter(item => {
    if (activeTab === 'conflicts') return item.status === 'conflict';
    if (activeTab === 'errors') return item.status === 'failed';
    return true;
  });

  const handleSyncAll = async () => {
    if (!user) return;
    setLoading(true);
    await triggerManualSync(user.uid);
    await loadQueue();
    if (onRefreshActivities) onRefreshActivities();
    setLoading(false);
  };

  const handleResolve = async (queueId: number, strategy: 'keep_local' | 'keep_remote' | 'smart_merge') => {
    await resolveQueueConflict(queueId, strategy);
    setSelectedConflict(null);
    await loadQueue();
    if (user) {
      await syncOfflineQueue(user.uid);
      await loadQueue();
    }
    if (onRefreshActivities) onRefreshActivities();
  };

  const handleRetry = async (queueId: number) => {
    await retryFailedQueueItem(queueId);
    await loadQueue();
    if (user) {
      await syncOfflineQueue(user.uid);
      await loadQueue();
    }
    if (onRefreshActivities) onRefreshActivities();
  };

  const handleDiscard = async (queueId: number) => {
    await dequeueActivity(queueId);
    await loadQueue();
    if (onRefreshActivities) onRefreshActivities();
  };

  return (
    <div id="offline-sync-modal" className="fixed inset-0 z-[9999] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-fade-in">
      <motion.div
        initial={{ opacity: 0, scale: 0.95, y: 10 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.95 }}
        className="bg-neutral-900 border border-neutral-700/70 text-neutral-100 rounded-3xl w-full max-w-2xl max-h-[85dvh] flex flex-col shadow-2xl overflow-hidden"
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-neutral-800 bg-neutral-900/90 gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center border border-amber-500/30 shrink-0">
              <span className="material-symbols-outlined">sync_saved_locally</span>
            </div>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold text-neutral-100 truncate">
                {language === 'en' ? 'Offline Operations & Sync' : 'Operaciones Offline y Sincronización'}
              </h2>
              <p className="text-xs text-neutral-400">
                {queueItems.length} {language === 'en' ? 'operations queued in IndexedDB' : 'operaciones en cola IndexedDB'}
              </p>
            </div>
          </div>
          <button
            id="btn-close-offline-modal"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-10 h-10 rounded-full bg-neutral-800/80 hover:bg-neutral-700 text-neutral-300 hover:text-white flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
          >
            <span className="material-symbols-outlined text-[20px] leading-none">close</span>
          </button>
        </div>

        {/* Tab filters & Sync All */}
        <div className="flex items-center justify-between px-6 py-2.5 bg-neutral-950/60 border-b border-neutral-800 text-xs">
          <div className="flex gap-1.5">
            <button
              onClick={() => setActiveTab('all')}
              className={`px-3 py-1.5 rounded-lg font-medium transition ${
                activeTab === 'all'
                  ? 'bg-neutral-800 text-white border border-neutral-700'
                  : 'text-neutral-400 hover:text-white hover:bg-neutral-850'
              }`}
            >
              {language === 'en' ? 'All' : 'Todas'} ({queueItems.length})
            </button>
            <button
              onClick={() => setActiveTab('conflicts')}
              className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 ${
                activeTab === 'conflicts'
                  ? 'bg-rose-950/80 text-rose-300 border border-rose-800/80'
                  : 'text-neutral-400 hover:text-rose-400 hover:bg-neutral-850'
              }`}
            >
              <span>{language === 'en' ? 'Conflicts' : 'Conflictos'}</span>
              {conflictsCount > 0 && (
                <span className="px-1.5 py-0.2 bg-rose-600 text-white text-[10px] rounded-full font-bold">
                  {conflictsCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab('errors')}
              className={`px-3 py-1.5 rounded-lg font-medium transition flex items-center gap-1.5 ${
                activeTab === 'errors'
                  ? 'bg-amber-950/80 text-amber-300 border border-amber-800/80'
                  : 'text-neutral-400 hover:text-amber-400 hover:bg-neutral-850'
              }`}
            >
              <span>{language === 'en' ? 'Errors' : 'Errores'}</span>
              {errorsCount > 0 && (
                <span className="px-1.5 py-0.2 bg-amber-600 text-white text-[10px] rounded-full font-bold">
                  {errorsCount}
                </span>
              )}
            </button>
          </div>

          <button
            id="btn-sync-now"
            onClick={handleSyncAll}
            disabled={loading || queueItems.length === 0}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white rounded-lg font-medium transition"
          >
            <span className={`material-symbols-outlined text-sm ${loading ? 'animate-spin' : ''}`}>rotate_right</span>
            <span>{language === 'en' ? 'Sync Now' : 'Sincronizar ahora'}</span>
          </button>
        </div>

        {/* Offline notice banner */}
        {typeof navigator !== 'undefined' && !navigator.onLine && (
          <div className="mx-6 mt-4 p-3 bg-amber-500/10 border border-amber-500/30 rounded-xl flex items-start gap-2.5 text-xs text-amber-200">
            <span className="material-symbols-outlined text-amber-400 text-lg shrink-0">cloud_off</span>
            <div>
              <p className="font-semibold text-amber-300">
                {language === 'en' ? 'Offline Mode Active' : 'Modo Sin Conexión Activo'}
              </p>
              <p className="text-amber-200/80 mt-0.5">
                {language === 'en'
                  ? 'You can continue creating, editing and viewing activities offline. All changes are stored safely in IndexedDB and will automatically sync as soon as you reconnect.'
                  : 'Puedes seguir creando, editando y consultando tus actividades sin conexión. Todo se guarda de forma segura en tu dispositivo (IndexedDB) y se sincronizará automáticamente al recuperar cobertura.'}
              </p>
            </div>
          </div>
        )}

        {/* List of items */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {filteredItems.length === 0 ? (
            <div className="text-center py-12 text-neutral-400">
              <span className="material-symbols-outlined text-4xl text-neutral-600 mb-2">cloud_done</span>
              <p className="text-sm font-medium">
                {language === 'en' ? 'No pending offline operations' : 'No hay operaciones offline pendientes'}
              </p>
              <p className="text-xs text-neutral-500 mt-1">
                {language === 'en' ? 'All changes have been safely synchronized to the cloud' : 'Todos los cambios están sincronizados con la nube'}
              </p>
            </div>
          ) : (
            filteredItems.map(item => {
              const isConflict = item.status === 'conflict';
              const isFailed = item.status === 'failed';
              const isSyncing = item.status === 'syncing';

              return (
                <div
                  key={item.queueId || item.operationId}
                  className={`p-4 rounded-xl border transition ${
                    isConflict
                      ? 'bg-rose-950/20 border-rose-800/60'
                      : isFailed
                      ? 'bg-amber-950/20 border-amber-800/60'
                      : 'bg-neutral-850 border-neutral-800 hover:border-neutral-700'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div
                        className={`p-2 rounded-lg mt-0.5 ${
                          item.action === 'delete'
                            ? 'bg-rose-500/20 text-rose-400'
                            : item.action === 'create'
                            ? 'bg-emerald-500/20 text-emerald-400'
                            : 'bg-blue-500/20 text-blue-400'
                        }`}
                      >
                        <span className="material-symbols-outlined text-lg">
                          {item.action === 'delete' ? 'delete' : item.action === 'create' ? 'add_circle' : 'edit'}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-semibold text-neutral-100">
                            {item.data?.name || item.data?.title || item.activityId}
                          </span>
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-neutral-800 text-neutral-300 font-mono">
                            {item.action.toUpperCase()}
                          </span>
                          {item.dataType && item.dataType !== 'activity' && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-purple-900/60 text-purple-300">
                              {item.dataType}
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-neutral-400 mt-0.5">
                          {new Date(item.timestamp).toLocaleString()} • ID: {item.activityId.slice(0, 8)}...
                        </p>
                        {item.lastError && (
                          <p className="text-xs text-rose-400 mt-1.5 flex items-center gap-1">
                            <span className="material-symbols-outlined text-sm">error</span>
                            <span>{item.lastError.message}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex items-center gap-2">
                      {isConflict ? (
                        <button
                          onClick={() => setSelectedConflict(item)}
                          className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white rounded-lg text-xs font-semibold flex items-center gap-1"
                        >
                          <span className="material-symbols-outlined text-xs">compare_arrows</span>
                          <span>{language === 'en' ? 'Resolve Conflict' : 'Resolver Conflicto'}</span>
                        </button>
                      ) : isFailed ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            onClick={() => handleRetry(item.queueId!)}
                            className="px-2.5 py-1.5 bg-neutral-800 hover:bg-neutral-700 text-white rounded-lg text-xs font-medium flex items-center gap-1"
                            title="Reintentar"
                          >
                            <span className="material-symbols-outlined text-xs">rotate_right</span>
                            <span>{language === 'en' ? 'Retry' : 'Reintentar'}</span>
                          </button>
                          <button
                            onClick={() => handleDiscard(item.queueId!)}
                            className="px-2.5 py-1.5 text-neutral-400 hover:text-rose-400 rounded-lg text-xs hover:bg-neutral-800 transition"
                            title="Descartar"
                          >
                            <span className="material-symbols-outlined text-xs">delete</span>
                          </button>
                        </div>
                      ) : (
                        <span className="text-xs text-neutral-400 flex items-center gap-1">
                          <span className={`material-symbols-outlined text-xs ${isSyncing ? 'animate-spin text-blue-400' : 'text-neutral-500'}`}>
                            {isSyncing ? 'rotate_right' : 'schedule'}
                          </span>
                          <span>{isSyncing ? (language === 'en' ? 'Syncing...' : 'Sincronizando...') : (language === 'en' ? 'Pending' : 'Pendiente')}</span>
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Conflict Resolution Sub-modal */}
        <AnimatePresence>
          {selectedConflict && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="absolute inset-0 bg-neutral-950/95 z-50 p-6 flex flex-col overflow-y-auto"
            >
              <div className="flex items-center justify-between pb-4 border-b border-neutral-800">
                <div>
                  <h3 className="text-base font-bold text-rose-300 flex items-center gap-2">
                    <span className="material-symbols-outlined">warning</span>
                    <span>{language === 'en' ? 'Resolve Sync Conflict' : 'Resolver Conflicto de Sincronización'}</span>
                  </h3>
                  <p className="text-xs text-neutral-400 mt-0.5">
                    {language === 'en'
                      ? 'The server document changed while you were offline. Choose how to merge.'
                      : 'El documento en el servidor cambió mientras estabas sin conexión. Elige cómo resolverlo.'}
                  </p>
                </div>
                <button
                  onClick={() => setSelectedConflict(null)}
                  className="p-1.5 text-neutral-400 hover:text-white rounded-lg hover:bg-neutral-800"
                >
                  <span className="material-symbols-outlined">close</span>
                </button>
              </div>

              {/* Side-by-side comparison */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 my-4 flex-1 overflow-y-auto">
                {/* Local Version */}
                <div className="p-4 rounded-xl bg-neutral-900 border border-blue-500/40">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-blue-400 uppercase tracking-wider">
                      {language === 'en' ? 'Local Device Changes' : 'Versión Local (Tu Dispositivo)'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-blue-950 text-blue-300">
                      Rev: {selectedConflict.data?.revision || 1}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-neutral-500 block">Título:</span>
                      <span className="font-semibold text-neutral-200">{selectedConflict.data?.name || '—'}</span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Fecha:</span>
                      <span className="text-neutral-300">{selectedConflict.data?.date || '—'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-neutral-500 block">Distancia:</span>
                        <span className="text-neutral-300">{selectedConflict.data?.distance ? `${selectedConflict.data.distance} km` : '—'}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Desnivel:</span>
                        <span className="text-neutral-300">{selectedConflict.data?.elevationGain ? `+${selectedConflict.data.elevationGain} m` : '—'}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Comentarios / Notas:</span>
                      <p className="text-neutral-300 bg-neutral-950 p-2 rounded border border-neutral-800 whitespace-pre-wrap max-h-24 overflow-y-auto">
                        {selectedConflict.data?.comment || '—'}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Remote Version */}
                <div className="p-4 rounded-xl bg-neutral-900 border border-amber-500/40">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-bold text-amber-400 uppercase tracking-wider">
                      {language === 'en' ? 'Cloud Server Version' : 'Versión en la Nube (Servidor)'}
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded bg-amber-950 text-amber-300">
                      Rev: {selectedConflict.remoteConflictData?.revision || 1}
                    </span>
                  </div>
                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-neutral-500 block">Título:</span>
                      <span className="font-semibold text-neutral-200">{selectedConflict.remoteConflictData?.name || '—'}</span>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Fecha:</span>
                      <span className="text-neutral-300">{selectedConflict.remoteConflictData?.date || '—'}</span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <span className="text-neutral-500 block">Distancia:</span>
                        <span className="text-neutral-300">{selectedConflict.remoteConflictData?.distance ? `${selectedConflict.remoteConflictData.distance} km` : '—'}</span>
                      </div>
                      <div>
                        <span className="text-neutral-500 block">Desnivel:</span>
                        <span className="text-neutral-300">{selectedConflict.remoteConflictData?.elevationGain ? `+${selectedConflict.remoteConflictData.elevationGain} m` : '—'}</span>
                      </div>
                    </div>
                    <div>
                      <span className="text-neutral-500 block">Comentarios / Notas:</span>
                      <p className="text-neutral-300 bg-neutral-950 p-2 rounded border border-neutral-800 whitespace-pre-wrap max-h-24 overflow-y-auto">
                        {selectedConflict.remoteConflictData?.comment || '—'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>

              {/* Conflict Resolution Buttons */}
              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-4 border-t border-neutral-800">
                <button
                  onClick={() => handleResolve(selectedConflict.queueId!, 'keep_remote')}
                  className="px-4 py-2 bg-neutral-800 hover:bg-neutral-700 text-neutral-200 rounded-xl text-xs font-semibold transition"
                >
                  {language === 'en' ? 'Keep Server Version' : 'Conservar Servidor'}
                </button>
                <button
                  onClick={() => handleResolve(selectedConflict.queueId!, 'keep_local')}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-500 text-white rounded-xl text-xs font-semibold transition"
                >
                  {language === 'en' ? 'Keep Local Version' : 'Conservar Local'}
                </button>
                <button
                  onClick={() => handleResolve(selectedConflict.queueId!, 'smart_merge')}
                  className="px-4 py-2 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white rounded-xl text-xs font-semibold shadow-lg shadow-emerald-950/50 transition flex items-center gap-1.5"
                >
                  <span className="material-symbols-outlined text-xs">merge</span>
                  <span>{language === 'en' ? 'Smart Merge Fields' : 'Fusionar Campos Seguros'}</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </motion.div>
    </div>
  );
}

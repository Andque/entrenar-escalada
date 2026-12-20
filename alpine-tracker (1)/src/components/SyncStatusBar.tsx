import { useEffect, useRef, useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { triggerImpact } from '../utils/haptics';
import { useBackgroundSync } from '../hooks/useBackgroundSync';

interface SyncStatusBarProps {
  queueCount: number;
  onOpenSyncModal: () => void;
}

export default function SyncStatusBar({ queueCount: propQueueCount, onOpenSyncModal }: SyncStatusBarProps) {
  const { language } = useLanguage();
  const { isOnline, pendingCount, syncSuccess } = useBackgroundSync();
  const effectivePendingCount = Math.max(propQueueCount, pendingCount);
  const [showSuccess, setShowSuccess] = useState(false);
  const [showOnlinePending, setShowOnlinePending] = useState(false);
  const successTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onlinePendingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Track offline duration (must have been offline for at least 3000ms to show success banner upon reconnect/sync)
  const offlineStartTimeRef = useRef<number | null>(!isOnline ? Date.now() : null);
  const wasOfflineLongEnoughRef = useRef<boolean>(false);

  // Monitor online / offline transitions and measure duration
  useEffect(() => {
    if (!isOnline) {
      if (offlineStartTimeRef.current === null) {
        offlineStartTimeRef.current = Date.now();
      }
    } else {
      if (offlineStartTimeRef.current !== null) {
        const offlineDuration = Date.now() - offlineStartTimeRef.current;
        if (offlineDuration >= 3000) {
          wasOfflineLongEnoughRef.current = true;
        }
        offlineStartTimeRef.current = null;
      }
    }
  }, [isOnline]);

  // Handle 500ms debounce for online pending state so brief (<0.5s) syncs don't flash
  useEffect(() => {
    if (isOnline && effectivePendingCount > 0) {
      if (!showOnlinePending && !onlinePendingTimerRef.current) {
        onlinePendingTimerRef.current = setTimeout(() => {
          setShowOnlinePending(true);
          onlinePendingTimerRef.current = null;
        }, 500);
      }
    } else {
      if (onlinePendingTimerRef.current) {
        clearTimeout(onlinePendingTimerRef.current);
        onlinePendingTimerRef.current = null;
      }
      setShowOnlinePending(false);
    }

    return () => {
      if (onlinePendingTimerRef.current) {
        clearTimeout(onlinePendingTimerRef.current);
      }
    };
  }, [isOnline, effectivePendingCount, showOnlinePending]);

  useEffect(() => {
    if (effectivePendingCount > 0) {
      setShowSuccess(false);
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
        successTimerRef.current = null;
      }
    } else if (effectivePendingCount === 0 && (syncSuccess || wasOfflineLongEnoughRef.current)) {
      // Only show if the offline period was >= 3 seconds
      if (wasOfflineLongEnoughRef.current) {
        setShowSuccess(true);
        wasOfflineLongEnoughRef.current = false;
        if (successTimerRef.current) {
          clearTimeout(successTimerRef.current);
        }
        successTimerRef.current = setTimeout(() => {
          setShowSuccess(false);
        }, 2000);
      }
    }
    return () => {
      if (successTimerRef.current) {
        clearTimeout(successTimerRef.current);
      }
    };
  }, [syncSuccess, effectivePendingCount]);

  const openDetails = () => {
    triggerImpact('light');
    onOpenSyncModal();
  };

  const shouldShowPending = effectivePendingCount > 0 && (!isOnline || showOnlinePending);

  if (shouldShowPending) {
    const isSingle = effectivePendingCount === 1;
    const pendingText = isOnline
      ? `${effectivePendingCount} ${isSingle ? 'cambio pendiente de sincronizar' : 'cambios pendientes de sincronizar'}`
      : `${effectivePendingCount} ${isSingle ? 'cambio pendiente' : 'cambios pendientes'} (guardado localmente)`;

    return (
      <button
        id="sync-status-pending-banner"
        type="button"
        aria-label={pendingText}
        title={pendingText}
        onClick={openDetails}
        className={`inline-flex h-9 items-center gap-1.5 rounded-full border px-2.5 sm:px-3 text-xs font-bold shadow-sm transition-all active:scale-95 cursor-pointer shrink-0 ${
          isOnline
            ? 'border-sky-500/25 bg-sky-500/10 text-sky-700 dark:text-sky-300 hover:bg-sky-500/20'
            : 'border-amber-500/25 bg-amber-500/10 text-amber-700 dark:text-amber-300 hover:bg-amber-500/20'
        }`}
      >
        <span className="material-symbols-outlined text-base">
          {isOnline ? 'cloud_upload' : 'cloud_off'}
        </span>
        <span className="whitespace-nowrap">{pendingText}</span>
      </button>
    );
  }

  if (showSuccess) {
    return (
      <button
        id="sync-status-success-banner"
        type="button"
        aria-label="Todo sincronizado"
        onClick={openDetails}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-emerald-500/25 bg-emerald-500/10 px-2.5 sm:px-3 text-xs font-bold text-emerald-700 shadow-sm dark:text-emerald-300 active:scale-95 transition-all cursor-pointer shrink-0 animate-in fade-in duration-200"
      >
        <span className="material-symbols-outlined text-base">check_circle</span>
        <span className="whitespace-nowrap">{language === 'es' ? 'Todo sincronizado' : language === 'fr' ? 'Tout synchronisé' : 'All synced'}</span>
      </button>
    );
  }

  // Reassuring offline mode pill when device is disconnected with 0 pending writes
  if (!isOnline && effectivePendingCount === 0) {
    const offlineTitle = language === 'es' 
      ? 'Modo sin conexión activo — Tus actividades se guardan localmente y se sincronizarán al recuperar red' 
      : language === 'fr' 
      ? 'Mode hors ligne actif — Vos activités sont enregistrées localement'
      : 'Offline mode active — Activities are saved locally';

    return (
      <button
        id="sync-status-offline-banner"
        type="button"
        aria-label={language === 'es' ? 'Modo sin conexión' : 'Offline mode'}
        title={offlineTitle}
        onClick={openDetails}
        className="inline-flex h-9 items-center gap-1.5 rounded-full border border-amber-500/25 bg-amber-500/10 px-2.5 sm:px-3 text-xs font-bold text-amber-700 dark:text-amber-300 shadow-sm transition-all active:scale-95 cursor-pointer shrink-0"
      >
        <span className="material-symbols-outlined text-base">cloud_off</span>
        <span className="whitespace-nowrap">{language === 'es' ? 'Sin conexión' : language === 'fr' ? 'Hors ligne' : 'Offline'}</span>
      </button>
    );
  }

  return null;
}

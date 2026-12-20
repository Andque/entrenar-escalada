import React from 'react';
import { useBackgroundSync } from '../hooks/useBackgroundSync';
import { useLanguage } from '../contexts/LanguageContext';
import { triggerImpact } from '../utils/haptics';

interface PendingUploadsIndicatorProps {
  variant?: 'banner' | 'chip' | 'compact';
  onOpenDetails?: () => void;
  className?: string;
}

export default function PendingUploadsIndicator({
  variant = 'banner',
  onOpenDetails,
  className = '',
}: PendingUploadsIndicatorProps) {
  const { isOnline, pendingCount, syncNow } = useBackgroundSync();
  const { language } = useLanguage();

  // Strict rule: Only render if there is at least 1 pending item. Disappear immediately when 0.
  if (pendingCount === 0) {
    return null;
  }

  const handleSyncClick = async (e: React.MouseEvent) => {
    e.stopPropagation();
    triggerImpact('light');
    await syncNow();
  };

  const handleOpenDetails = () => {
    triggerImpact('light');
    if (onOpenDetails) {
      onOpenDetails();
    }
  };

  // Keep the same static text whether offline, online, or syncing in the background
  const getStatusText = () => {
    if (!isOnline) {
      return language === 'es'
        ? `${pendingCount} cambio${pendingCount === 1 ? '' : 's'} pendiente${pendingCount === 1 ? '' : 's'} de sincronizar (guardado localmente)`
        : language === 'fr'
        ? `${pendingCount} modification${pendingCount === 1 ? '' : 's'} en attente (enregistrée localement)`
        : `${pendingCount} pending change${pendingCount === 1 ? '' : 's'} (saved locally)`;
    }

    return language === 'es'
      ? `${pendingCount} cambio${pendingCount === 1 ? '' : 's'} pendiente${pendingCount === 1 ? '' : 's'} de sincronizar`
      : language === 'fr'
      ? `${pendingCount} modification${pendingCount === 1 ? '' : 's'} en attente de synchronisation`
      : `${pendingCount} pending change${pendingCount === 1 ? '' : 's'} to sync`;
  };

  const iconName = !isOnline ? 'cloud_off' : 'cloud_upload';

  // Compact badge for header or navigation bar
  if (variant === 'compact') {
    return (
      <button
        type="button"
        onClick={handleOpenDetails}
        title={getStatusText()}
        aria-label={getStatusText()}
        className={`flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold transition-all active:scale-95 cursor-pointer shadow-sm border ${
          !isOnline
            ? 'bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30'
            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400 border-amber-500/30 hover:bg-amber-500/25'
        } ${className}`}
      >
        <span className="material-symbols-outlined text-[15px] select-none">
          {iconName}
        </span>
        <span>{pendingCount}</span>
      </button>
    );
  }

  // Chip variant
  if (variant === 'chip') {
    return (
      <div
        role="status"
        aria-live="polite"
        onClick={handleOpenDetails}
        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold border cursor-pointer select-none transition-all ${
          !isOnline
            ? 'bg-slate-500/10 text-slate-700 dark:text-slate-300 border-slate-400/30'
            : 'bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/30'
        } ${className}`}
      >
        <span className="material-symbols-outlined text-[16px] select-none">
          {iconName}
        </span>
        <span>{getStatusText()}</span>
        {isOnline && (
          <button
            type="button"
            onClick={handleSyncClick}
            className="ml-1 px-2 py-0.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-800 dark:text-amber-200 text-[11px] font-bold cursor-pointer"
          >
            {language === 'es' ? 'Sincronizar' : language === 'fr' ? 'Synchroniser' : 'Sync'}
          </button>
        )}
      </div>
    );
  }

  // Full banner variant
  return (
    <div
      role="status"
      aria-live="polite"
      className={`w-full mb-3 px-4 py-2.5 rounded-2xl text-xs font-semibold flex items-center justify-between gap-3 border shadow-sm transition-all select-none ${
        !isOnline
          ? 'bg-slate-500/10 dark:bg-slate-500/15 text-slate-700 dark:text-slate-300 border-slate-400/30'
          : 'bg-amber-500/10 dark:bg-amber-500/15 text-amber-700 dark:text-amber-300 border-amber-500/30'
      } ${className}`}
    >
      <div
        className="flex items-center gap-2.5 min-w-0 cursor-pointer flex-1"
        onClick={handleOpenDetails}
      >
        <span
          className={`material-symbols-outlined text-[18px] shrink-0 select-none ${
            !isOnline ? 'text-slate-600 dark:text-slate-400' : 'text-amber-600 dark:text-amber-400'
          }`}
        >
          {iconName}
        </span>
        <div className="flex flex-col min-w-0">
          <span className="truncate">{getStatusText()}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onOpenDetails && (
          <button
            type="button"
            onClick={handleOpenDetails}
            className="px-2 py-1 rounded-lg bg-black/5 dark:bg-white/10 hover:bg-black/10 dark:hover:bg-white/15 text-[11px] font-semibold underline cursor-pointer"
          >
            {language === 'es' ? 'Detalles' : language === 'fr' ? 'Détails' : 'Details'}
          </button>
        )}
      </div>
    </div>
  );
}

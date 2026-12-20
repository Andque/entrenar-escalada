import React, { useState } from 'react';
import { motion } from 'motion/react';
import { ActivityIcon } from './ActivityIcon';
import { SafeImage } from './SafeImage';

export interface FriendActivity {
  id: string;
  name?: string;
  type?: string;
  date?: string;
  technical?: {
    grade?: string;
    [key: string]: any;
  };
  location?: {
    sector?: string;
    town?: string;
    country?: string;
    mountainRange?: string;
    [key: string]: any;
  };
  imageUrl?: string;
  croquisUrl?: string;
  userEmail?: string;
  originalAuthorEmail?: string;
  hasGpx?: boolean;
  [key: string]: any;
}

export interface FriendActivityCardProps {
  activity?: FriendActivity;
  isAlreadyImported?: boolean;
  isImporting?: boolean;
  onImport?: () => void;
  isRestricted?: boolean;
  permissionError?: string | null;
  onRetry?: () => void;
  onRequestAccess?: () => void;
  userEmail?: string | null;
  friendEmail?: string;
  partnerEmailMap?: Record<string, string>;
  language?: string;
}

export const FriendActivityCard: React.FC<FriendActivityCardProps> = ({
  activity,
  isAlreadyImported = false,
  isImporting = false,
  onImport,
  isRestricted = false,
  permissionError,
  onRetry,
  onRequestAccess,
  userEmail,
  friendEmail,
  partnerEmailMap,
  language = 'es',
}) => {
  const [copied, setCopied] = useState(false);
  const [isRetrying, setIsRetrying] = useState(false);

  const isEs = language === 'es';
  const isFr = language === 'fr';

  const handleCopyEmail = async () => {
    if (!userEmail) return;
    try {
      if (navigator?.clipboard?.writeText) {
        await navigator.clipboard.writeText(userEmail);
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      if (onRequestAccess) {
        onRequestAccess();
      }
    } catch (err) {
      console.warn('Failed to copy email to clipboard', err);
      if (onRequestAccess) {
        onRequestAccess();
      }
    }
  };

  const handleRetry = async () => {
    if (!onRetry) return;
    setIsRetrying(true);
    try {
      await onRetry();
    } finally {
      setTimeout(() => setIsRetrying(false), 500);
    }
  };

  // RESTRICTED / MISSING PERMISSION STATE
  if (isRestricted || permissionError) {
    const isAuthRequired = permissionError === 'AUTH_REQUIRED';
    const errorIsPermissions =
      typeof permissionError === 'string' &&
      (permissionError.toLowerCase().includes('permission') ||
        permissionError.toLowerCase().includes('permiso') ||
        permissionError.toLowerCase().includes('insufficient'));

    const titleText = isAuthRequired
      ? (isEs ? 'Sesión de Firebase requerida' : isFr ? 'Session Firebase requise' : 'Firebase Session Required')
      : (isEs
      ? 'Acceso Restringido o Pendiente'
      : isFr
      ? 'Accès Restreint ou En Attente'
      : 'Access Restricted or Pending');

    const descText = isAuthRequired
      ? (isEs
        ? 'Estás en modo offline o sesión local. Para buscar actividades en la nube y clonar las rutas compartidas por tus compañeros, inicia sesión con tu cuenta de Google en línea.'
        : isFr
        ? 'Vous êtes en mode hors ligne. Veuillez vous connecter avec votre compte Google en ligne pour rechercher des activités.'
        : 'You are in offline mode. Please sign in with your Google account online to search cloud activities.')
      : (isEs
      ? 'Para ver o importar actividades de tus compañeros, tu amigo debe incluir tu correo de Google en su lista de compañeros de cordada al registrar la actividad.'
      : isFr
      ? 'Pour voir ou importer des activités, votre ami doit inclure votre e-mail Google dans sa liste de compagnons lors de l\'enregistrement.'
      : 'To view or import activities from your friends, your friend must include your Google email in their companions list when logging the activity.');

    const requestAccessText = isEs
      ? 'Copiar mi correo para pedir acceso'
      : isFr
      ? 'Copier mon e-mail pour demander l\'accès'
      : 'Copy my email to request access';

    const copiedText = isEs
      ? '¡Correo copiado!'
      : isFr
      ? 'E-mail copié !'
      : 'Email copied!';

    const retryText = isEs
      ? 'Reintentar sincronización'
      : isFr
      ? 'Réessayer la synchronisation'
      : 'Retry synchronization';

    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        className="p-5 rounded-2xl bg-surface-container-low border border-amber-500/25 dark:border-amber-500/35 shadow-sm space-y-4"
      >
        <div className="flex items-start gap-3.5">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 mt-0.5">
            <span className="material-symbols-outlined text-xl">
              {errorIsPermissions ? 'lock_person' : 'shield_person'}
            </span>
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center gap-2 flex-wrap">
              <h4 className="text-sm font-bold text-primary">
                {titleText}
              </h4>
              <span className="px-2 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-300 text-[10px] font-extrabold uppercase tracking-wide">
                {errorIsPermissions ? (isEs ? 'Permisos requeridos' : 'Permissions needed') : (isEs ? 'Sincronización' : 'Sync')}
              </span>
            </div>

            <p className="text-xs text-on-surface-variant leading-relaxed">
              {descText}
            </p>

            {userEmail && (
              <div className="pt-1 flex items-center gap-1.5 text-xs text-primary font-mono bg-surface-container-lowest/80 px-2.5 py-1.5 rounded-lg border border-outline-variant/15 w-fit max-w-full truncate">
                <span className="material-symbols-outlined text-sm text-indigo-500 shrink-0">
                  mail
                </span>
                <span className="truncate">{userEmail}</span>
              </div>
            )}
          </div>
        </div>

        {/* Action Buttons: Retry and Copy/Request */}
        <div className="flex flex-wrap items-center gap-2.5 pt-1 border-t border-outline-variant/10">
          {userEmail && (
            <button
              type="button"
              onClick={handleCopyEmail}
              className={`px-3.5 py-2 rounded-xl text-xs font-black transition-all flex items-center gap-1.5 cursor-pointer shadow-2xs active:scale-95 ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'bg-indigo-600 hover:bg-indigo-700 text-white'
              }`}
            >
              <span className="material-symbols-outlined text-sm">
                {copied ? 'check' : 'content_copy'}
              </span>
              <span>{copied ? copiedText : requestAccessText}</span>
            </button>
          )}

          {onRetry && (
            <button
              type="button"
              onClick={handleRetry}
              disabled={isRetrying}
              className="px-3.5 py-2 rounded-xl text-xs font-bold bg-surface-container hover:bg-surface-container-high text-on-surface border border-outline-variant/20 transition-all flex items-center gap-1.5 cursor-pointer active:scale-95 disabled:opacity-50"
            >
              <span
                className={`material-symbols-outlined text-sm ${
                  isRetrying ? 'animate-spin' : ''
                }`}
              >
                rotate_right
              </span>
              <span>{isRetrying ? (isEs ? 'Reintentando...' : 'Retrying...') : retryText}</span>
            </button>
          )}
        </div>
      </motion.div>
    );
  }

  // STANDARD ACTIVITY CARD
  if (!activity) return null;

  const dateObj = activity.date ? new Date(activity.date) : null;
  const dateFormatted =
    dateObj && !isNaN(dateObj.getTime())
      ? dateObj.toLocaleDateString(isEs ? 'es-ES' : isFr ? 'fr-FR' : 'en-US', {
          day: 'numeric',
          month: 'short',
          year: 'numeric',
        })
      : '';

  const rawAuthorEmail =
    activity.userEmail ||
    activity.originalAuthorEmail ||
    friendEmail ||
    '';

  let authorDisplay = rawAuthorEmail || (isEs ? 'Compañero' : 'Friend');
  if (partnerEmailMap && rawAuthorEmail) {
    const norm = rawAuthorEmail.trim().toLowerCase();
    for (const [name, mappedEmail] of Object.entries(partnerEmailMap)) {
      if (typeof mappedEmail === 'string' && mappedEmail.trim().toLowerCase() === norm) {
        authorDisplay = name.trim();
        break;
      }
    }
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, scale: 0.98 }}
      className="p-3 sm:p-3.5 rounded-2xl bg-surface-container-lowest border border-outline-variant/15 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 hover:border-indigo-500/30 transition-all group max-w-full overflow-hidden"
    >
      <div className="flex items-start gap-2.5 sm:gap-3 min-w-0 flex-1 w-full sm:w-auto">
        {/* Visual Thumbnail or Icon */}
        {(() => {
          const displayImageUrl = activity.imageUrl || activity.photo || (Array.isArray(activity.photos) && activity.photos.length > 0 ? activity.photos[0] : '');
          const displayCroquisUrl = activity.croquisUrl || activity.croquis || '';

          return (
            <div className="w-10 h-10 sm:w-11 sm:h-11 rounded-xl bg-indigo-500/10 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5 overflow-hidden border border-outline-variant/10 relative">
              {displayImageUrl ? (
                <SafeImage
                  src={displayImageUrl}
                  alt={activity.name || 'Friend activity'}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  transformations="w_200,q_auto,f_auto"
                />
              ) : displayCroquisUrl ? (
                <SafeImage
                  src={displayCroquisUrl}
                  alt={activity.name || 'Croquis'}
                  className="w-full h-full object-contain p-1 bg-surface-container-lowest"
                  disableOptimization={true}
                />
              ) : (
                <ActivityIcon type={activity.type || 'Escalada'} className="w-5 h-5" />
              )}
            </div>
          );
        })()}

        {/* Text Info */}
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[9px] font-extrabold uppercase px-1.5 py-0.5 rounded bg-surface-container text-on-surface-variant">
              {activity.type || (isEs ? 'Actividad' : 'Activity')}
            </span>
            {activity.technical?.grade && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-primary/10 text-primary">
                {activity.technical.grade}
              </span>
            )}
            {activity.hasGpx && (
              <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center gap-0.5">
                <span className="material-symbols-outlined text-[10px]">route</span>
                GPX
              </span>
            )}
          </div>

          <h5 className="text-xs font-bold text-primary truncate mt-1">
            {activity.name || (isEs ? 'Sin nombre' : 'Untitled')}
          </h5>

          <div className="flex items-center gap-2 text-[10px] text-on-surface-variant font-medium mt-0.5 flex-wrap">
            {dateFormatted && <span>{dateFormatted}</span>}
            {activity.location?.sector && <span className="truncate max-w-[140px] sm:max-w-none">• {activity.location.sector}</span>}
            {activity.location?.town && <span className="truncate max-w-[120px] sm:max-w-none">({activity.location.town})</span>}
          </div>

          <div className="mt-1 flex items-center gap-1 text-[9px] text-indigo-600 dark:text-indigo-400 font-bold truncate">
            <span className="material-symbols-outlined text-[11px] shrink-0">person</span>
            <span className="truncate">
              {isEs ? 'Subida por:' : 'Uploaded by:'} {authorDisplay}
            </span>
          </div>
        </div>
      </div>

      {/* Action / State */}
      <div className="shrink-0 self-end sm:self-center w-full sm:w-auto flex justify-end">
        {isAlreadyImported ? (
          <span className="text-[10px] font-black text-emerald-600 dark:text-emerald-400 bg-emerald-500/10 border border-emerald-500/20 px-2.5 py-1.5 rounded-xl flex items-center gap-1">
            <span className="material-symbols-outlined text-xs font-bold">check</span>
            {isEs ? 'Importada' : isFr ? 'Importée' : 'Imported'}
          </span>
        ) : (
          <button
            type="button"
            onClick={onImport}
            disabled={isImporting}
            className="w-full sm:w-auto justify-center bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-300 text-white text-[11px] font-black px-3.5 py-2 sm:py-1.5 rounded-xl transition-all active:scale-95 flex items-center gap-1 shadow-sm cursor-pointer"
          >
            {isImporting ? (
              <>
                <div className="w-3 h-3 border-2 border-white/20 border-t-white rounded-full animate-spin" />
                {isEs ? 'Importando...' : isFr ? 'Importation...' : 'Importing...'}
              </>
            ) : (
              <>
                <span className="material-symbols-outlined text-sm">download</span>
                {isEs ? 'Importar' : isFr ? 'Importer' : 'Import'}
              </>
            )}
          </button>
        )}
      </div>
    </motion.div>
  );
};

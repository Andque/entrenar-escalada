import { useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { Activity } from '../schemas/activitySchema';
import { isValidSent } from '../constants/activityTypes';
import { isSameClimbingRoute, normalizeActivityType } from '../utils/activityUtils';
import { useLanguage } from '../contexts/LanguageContext';

export interface RouteProjectSummary {
  isEligible: boolean;
  totalSessions: number;
  sessionIndex: number;
  sessionNumber: number;
  isFirstTimeEver: boolean;
  totalAttemptsAllTime: number;
  totalAttemptsSoFar: number;
  hasBeenSentEver: boolean;
  firstSendDate: string | null;
  firstSendSessionNumber: number | null;
  isCurrentSessionSend: boolean;
  sortedSessions: Activity[];
}

const NON_CLIMBING_TYPES_SET = new Set(['Andar', 'Bicicleta', 'Esquí alpino', 'Esquí de travesía']);

/**
 * Extracts and calculates climbing project progression data for a given route.
 */
export function getRouteProjectSummary(
  currentActivity: Activity | null | undefined,
  allActivities: Activity[] | null | undefined
): RouteProjectSummary | null {
  if (!currentActivity || !currentActivity.name || !currentActivity.name.trim()) {
    return null;
  }

  // Check if current activity is a climbing/grade activity
  const isClimbing = !NON_CLIMBING_TYPES_SET.has(normalizeActivityType(currentActivity.type || '')) ||
    Boolean(currentActivity.technical?.grade || currentActivity.technical?.attempts || currentActivity.technical?.sent);

  if (!isClimbing) {
    return null;
  }

  const safeList = allActivities || [];
  // Find all activities corresponding to the same climbing route
  const matches = safeList.filter(a => isSameClimbingRoute(currentActivity, a));

  // Ensure current activity is in the list
  if (!matches.some(a => a.id === currentActivity.id)) {
    matches.push(currentActivity);
  }

  // Sort chronologically (earliest to latest)
  const sorted = [...matches].sort((a, b) => {
    const tA = a.date ? new Date(a.date).getTime() : 0;
    const tB = b.date ? new Date(b.date).getTime() : 0;
    return tA - tB;
  });

  const getAttemptsCount = (act: Activity): number => {
    const raw = act.technical?.attempts;
    if (!raw || raw === '-' || raw === '0') return 1;
    const num = parseInt(String(raw), 10);
    return isNaN(num) || num <= 0 ? 1 : num;
  };

  const currentIndex = sorted.findIndex(a => a.id === currentActivity.id);
  const sessionIndex = currentIndex >= 0 ? currentIndex : sorted.length - 1;
  const sessionNumber = sessionIndex + 1;
  const totalSessions = sorted.length;
  const isFirstTimeEver = sessionIndex === 0;

  let totalAttemptsAllTime = 0;
  let totalAttemptsSoFar = 0;

  sorted.forEach((act, idx) => {
    const att = getAttemptsCount(act);
    totalAttemptsAllTime += att;
    if (idx <= sessionIndex) {
      totalAttemptsSoFar += att;
    }
  });

  const firstSendIndex = sorted.findIndex(a => isValidSent(a.technical?.sent));
  const hasBeenSentEver = firstSendIndex >= 0;
  const firstSendDate = hasBeenSentEver ? sorted[firstSendIndex].date : null;
  const firstSendSessionNumber = hasBeenSentEver ? firstSendIndex + 1 : null;
  const isCurrentSessionSend = isValidSent(currentActivity.technical?.sent);

  return {
    isEligible: true,
    totalSessions,
    sessionIndex,
    sessionNumber,
    isFirstTimeEver,
    totalAttemptsAllTime,
    totalAttemptsSoFar,
    hasBeenSentEver,
    firstSendDate,
    firstSendSessionNumber,
    isCurrentSessionSend,
    sortedSessions: sorted,
  };
}

interface RouteProjectHistoryProps {
  currentActivity: Activity;
  allActivities: Activity[];
  summary?: RouteProjectSummary | null;
}

export default function RouteProjectHistory({ currentActivity, allActivities, summary: propSummary }: RouteProjectHistoryProps) {
  const { t, language } = useLanguage();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);

  // Group and sort all activities for this specific route (skip if summary already provided by parent)
  const { sortedSessions, summary } = useMemo(() => {
    if (propSummary !== undefined) {
      return {
        sortedSessions: propSummary?.sortedSessions || [],
        summary: propSummary
      };
    }
    const summ = getRouteProjectSummary(currentActivity, allActivities);
    return {
      sortedSessions: summ?.sortedSessions || [],
      summary: summ
    };
  }, [currentActivity, allActivities, propSummary]);

  if (!summary || !summary.isEligible || summary.totalSessions <= 1) {
    return null;
  }

  const {
    totalSessions,
    sessionNumber,
    isFirstTimeEver,
    totalAttemptsAllTime,
    hasBeenSentEver,
    firstSendSessionNumber,
    isCurrentSessionSend,
  } = summary;

  // Helper to format date cleanly
  const formatDate = (dateStr: string | undefined): { full: string; relative: string } => {
    if (!dateStr) return { full: t('unknownDate'), relative: '' };
    try {
      const date = new Date(dateStr);
      if (isNaN(date.getTime())) return { full: dateStr, relative: '' };

      const locale = language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US';
      const full = date.toLocaleDateString(locale, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });

      // Relative difference
      const now = new Date();
      const diffMs = now.getTime() - date.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      let relative = '';
      if (diffDays === 0) {
        relative = language === 'es' ? 'Hoy' : language === 'fr' ? "Aujourd'hui" : 'Today';
      } else if (diffDays === 1) {
        relative = language === 'es' ? 'Ayer' : language === 'fr' ? 'Hier' : 'Yesterday';
      } else if (diffDays > 1 && diffDays < 30) {
        relative = language === 'es' ? `Hace ${diffDays} d` : language === 'fr' ? `Il y a ${diffDays} j` : `${diffDays}d ago`;
      } else if (diffDays >= 30 && diffDays < 365) {
        const months = Math.floor(diffDays / 30);
        relative = language === 'es' ? `Hace ${months} m` : language === 'fr' ? `Il y a ${months} m` : `${months}mo ago`;
      } else if (diffDays >= 365) {
        const years = Math.floor(diffDays / 365);
        relative = language === 'es' ? `Hace ${years} a` : language === 'fr' ? `Il y a ${years} an` : `${years}y ago`;
      }

      return { full, relative };
    } catch {
      return { full: dateStr, relative: '' };
    }
  };

  const getAttemptsCount = (act: Activity): number => {
    const raw = act.technical?.attempts;
    if (!raw || raw === '-' || raw === '0') return 1;
    const num = parseInt(String(raw), 10);
    return isNaN(num) || num <= 0 ? 1 : num;
  };

  // Display only first 3 and current if collapsed and many sessions
  const visibleSessions = useMemo(() => {
    if (sortedSessions.length <= 5 || expanded) {
      return sortedSessions;
    }
    // If long list, always keep current session in context
    const currentIdx = sortedSessions.findIndex(s => s.id === currentActivity.id);
    if (currentIdx <= 3) {
      return sortedSessions.slice(0, 4);
    }
    // Return first session + sessions around current
    return sortedSessions.slice(Math.max(0, currentIdx - 2), currentIdx + 2);
  }, [sortedSessions, expanded, currentActivity.id]);

  const hasHiddenSessions = sortedSessions.length > 5 && !expanded;

  return (
    <section className="bg-surface-container-lowest p-4 sm:p-6 rounded-3xl border border-outline-variant/10 shadow-sm space-y-4">
      {/* Header Section */}
      <div className="flex items-center justify-between gap-3 border-b border-outline-variant/10 pb-3 flex-wrap">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-surface-container-low flex items-center justify-center text-primary shrink-0 shadow-xs border border-outline-variant/10">
            <span className="material-symbols-outlined text-xl">timeline</span>
          </div>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className="font-extrabold text-lg text-primary tracking-tight leading-tight">
                {language === 'es' ? 'Historial del Proyecto' : language === 'fr' ? 'Historique du Projet' : 'Project History'}
              </h3>

              {/* Status Pill in Header */}
              {hasBeenSentEver ? (
                <span 
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-500/30 shadow-xs"
                  title={language === 'es' ? `Vía encadenada en la sesión #${firstSendSessionNumber}` : `Sent on session #${firstSendSessionNumber}`}
                >
                  <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: '"FILL" 1' }}>check_circle</span>
                  <span>{language === 'es' ? 'Encadenada' : language === 'fr' ? 'Enchaînée' : 'Sent'}</span>
                </span>
              ) : (
                <span 
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-black uppercase tracking-wider bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 shadow-xs"
                  title={language === 'es' ? 'Proyecto activo (no encadenada aún)' : 'Active project'}
                >
                  <span className="material-symbols-outlined text-[13px]">pending</span>
                  <span>{language === 'es' ? 'En Proyecto' : language === 'fr' ? 'En Projet' : 'Project'}</span>
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Summary Chips / KPIs */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {/* KPI 1: Sesiones totales */}
        <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-base">calendar_month</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
              {language === 'es' ? 'Sesiones' : 'Sessions'}
            </div>
            <div className="font-black text-on-surface text-base truncate mt-0.5">
              {totalSessions}
            </div>
          </div>
        </div>

        {/* KPI 2: Pegues totales */}
        <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-base">repeat</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
              {language === 'es' ? 'Pegues Totales' : 'Total tries'}
            </div>
            <div className="font-black text-on-surface text-base truncate mt-0.5">
              {totalAttemptsAllTime}
            </div>
          </div>
        </div>

        {/* KPI 3: Posición de esta sesión */}
        <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-base">flag</span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
              {language === 'es' ? 'Esta Sesión' : 'This Session'}
            </div>
            <div className="font-black text-primary text-base truncate mt-0.5">
              #{sessionNumber} <span className="text-xs font-bold text-on-surface-variant">/ {totalSessions}</span>
            </div>
          </div>
        </div>

        {/* KPI 4: Estado del proyecto */}
        <div className="p-3 bg-surface-container-low/70 rounded-2xl border border-outline-variant/10 flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-surface-container flex items-center justify-center text-primary shrink-0">
            <span className="material-symbols-outlined text-base">
              {hasBeenSentEver ? 'military_tech' : 'hourglass_top'}
            </span>
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-[9px] font-extrabold text-on-surface-variant/70 uppercase tracking-widest leading-none">
              {language === 'es' ? 'Resultado' : 'Outcome'}
            </div>
            <div className="font-black text-on-surface text-xs truncate mt-0.5">
              {isFirstTimeEver && totalSessions === 1 ? (
                <span className="text-amber-600 dark:text-amber-400 font-extrabold">
                  {language === 'es' ? '1ª vez en la vía' : '1st try'}
                </span>
              ) : isCurrentSessionSend ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                  {language === 'es' ? '¡Encadene hoy!' : 'Sent today!'}
                </span>
              ) : hasBeenSentEver ? (
                <span className="text-emerald-600 dark:text-emerald-400 font-extrabold">
                  {language === 'es' ? `Encadenada (#${firstSendSessionNumber})` : `Sent (#${firstSendSessionNumber})`}
                </span>
              ) : (
                <span className="text-amber-600 dark:text-amber-400 font-extrabold">
                  {language === 'es' ? 'En proyecto' : 'In progress'}
                </span>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Project sessions timeline */}
      <div className="space-y-2.5 pt-1">
        <div className="text-[10px] font-extrabold uppercase tracking-widest text-on-surface-variant/70 flex items-center gap-1.5">
          <span className="material-symbols-outlined text-xs text-primary">history</span>
          <span>
            {language === 'es' ? 'Cronología de Pegues y Sesiones' : language === 'fr' ? 'Chronologie des séances' : 'Sessions & Attempts Timeline'}
          </span>
        </div>

        <div className="relative pl-6 sm:pl-7 border-l-2 border-outline-variant/20 space-y-3.5 ml-2.5 sm:ml-3 py-1">
          {visibleSessions.map((sess, idx) => {
            const isCurrent = sess.id === currentActivity.id;
            const absoluteSessionNum = sortedSessions.findIndex(s => s.id === sess.id) + 1;
            const isFirst = absoluteSessionNum === 1;
            const isSent = isValidSent(sess.technical?.sent);
            const { full: dateText, relative: dateRel } = formatDate(sess.date);
            const attemptsCount = getAttemptsCount(sess);

            return (
              <div 
                key={sess.id || idx} 
                className="relative group"
              >
                {/* Timeline node icon */}
                <div 
                  className={`absolute -left-[31px] sm:-left-[35px] top-3.5 w-6 h-6 rounded-full flex items-center justify-center text-xs font-black transition-all shadow-xs border ${
                    isCurrent
                      ? 'bg-primary text-on-primary border-primary ring-4 ring-primary/20 scale-110'
                      : isSent
                      ? 'bg-emerald-600 text-white border-emerald-500 ring-2 ring-emerald-500/20'
                      : 'bg-surface-container-high text-on-surface-variant border-outline-variant/30'
                  }`}
                  title={`Sesión #${absoluteSessionNum}`}
                >
                  {isSent ? (
                    <span className="material-symbols-outlined text-[13px]" style={{ fontVariationSettings: '"FILL" 1' }}>check</span>
                  ) : (
                    <span className="text-[10px]">{absoluteSessionNum}</span>
                  )}
                </div>

                {/* Session Card */}
                <div
                  onClick={() => {
                    if (!isCurrent && sess.id) {
                      navigate(`/activity/${sess.id}`);
                    }
                  }}
                  className={`p-3.5 rounded-2xl border transition-all ${
                    isCurrent
                      ? 'bg-primary/5 dark:bg-primary/10 border-primary/40 shadow-xs ring-1 ring-primary/20'
                      : 'bg-surface-container-low/60 hover:bg-surface-container-high/80 border-outline-variant/15 cursor-pointer hover:shadow-xs active:scale-[0.99]'
                  }`}
                >
                  {/* Top Row: Session title, Date, and Grade */}
                  <div className="flex items-center justify-between gap-2 flex-wrap mb-2">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className={`text-xs font-black uppercase tracking-wider px-2 py-0.5 rounded-md ${
                        isCurrent 
                          ? 'bg-primary text-on-primary' 
                          : 'bg-surface-container-highest text-on-surface'
                      }`}>
                        {isFirst 
                          ? (language === 'es' ? '1ª vez en la vía' : '1st try') 
                          : (language === 'es' ? `Sesión #${absoluteSessionNum}` : `Session #${absoluteSessionNum}`)}
                      </span>

                      {isCurrent && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-0.5 rounded-md border border-primary/20">
                          <span className="material-symbols-outlined text-[11px]">location_on</span>
                          <span>{language === 'es' ? 'Actividad actual' : 'Current view'}</span>
                        </span>
                      )}
                    </div>

                    {sess.date ? (
                      <div className="flex items-center gap-1.5 text-xs text-on-surface-variant font-medium">
                        <span className="material-symbols-outlined text-xs">calendar_today</span>
                        <span>{dateText}</span>
                        {dateRel && <span className="opacity-70 text-[10px]">({dateRel})</span>}
                      </div>
                    ) : (
                      <div className="flex items-center gap-1.5 text-xs text-on-surface-variant font-medium">
                        <span>{dateText}</span>
                      </div>
                    )}
                  </div>

                  {/* Middle Row: Attempts, Sent status, Grade, Partners */}
                  <div className="flex items-center gap-2 flex-wrap text-xs">
                    {/* Grade Badge */}
                    {sess.technical?.grade && (
                      <span className="bg-primary/10 text-primary font-mono font-black text-xs px-2 py-0.5 rounded-lg border border-primary/20">
                        {sess.technical.grade}
                      </span>
                    )}

                    {/* Pegues Badge */}
                    <span className="inline-flex items-center gap-1 bg-surface-container-high text-on-surface font-bold px-2 py-0.5 rounded-lg border border-outline-variant/15">
                      <span className="material-symbols-outlined text-[13px] text-primary">repeat</span>
                      <span>
                        {attemptsCount} {attemptsCount === 1 
                          ? (language === 'es' ? 'pegue' : language === 'fr' ? 'essai' : 'attempt') 
                          : (language === 'es' ? 'pegues' : language === 'fr' ? 'essais' : 'attempts')}
                      </span>
                    </span>

                    {/* Sent vs Not Sent Badge */}
                    {isSent ? (
                      <span 
                        className="inline-flex items-center gap-1 bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 font-black uppercase text-[11px] px-2 py-0.5 rounded-lg border border-emerald-500/30"
                        style={{ fontVariationSettings: '"FILL" 1' }}
                      >
                        <span className="material-symbols-outlined text-[13px]">check_circle</span>
                        <span>{sess.technical?.sent}</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 bg-surface-container text-on-surface-variant/75 font-semibold text-[11px] px-2 py-0.5 rounded-lg border border-outline-variant/15">
                        <span className="material-symbols-outlined text-[13px]">radio_button_unchecked</span>
                        <span>{language === 'es' ? 'No encadenado' : language === 'fr' ? 'Non enchaîné' : 'Not sent'}</span>
                      </span>
                    )}

                    {/* Partners if any */}
                    {(sess.partners || sess.ropePartners) && (
                      <span className="inline-flex items-center gap-1 text-on-surface-variant/80 text-[11px] font-medium ml-auto truncate max-w-[200px]" title={sess.ropePartners || sess.partners}>
                        <span className="material-symbols-outlined text-xs">group</span>
                        <span className="truncate">{sess.ropePartners || sess.partners}</span>
                      </span>
                    )}
                  </div>

                  {/* Comment / Notes preview if any */}
                  {sess.comment && sess.comment.trim() && (
                    <div className="mt-2 pt-2 border-t border-outline-variant/10 text-xs italic text-on-surface-variant/85 line-clamp-2 flex items-start gap-1.5">
                      <span className="material-symbols-outlined text-xs mt-0.5 text-on-surface-variant/60 shrink-0">notes</span>
                      <span>"{sess.comment.trim()}"</span>
                    </div>
                  )}

                  {/* Navigation prompt if not current */}
                  {!isCurrent && (
                    <div className="mt-2 pt-1 flex items-center justify-end text-[11px] font-bold text-primary gap-1 opacity-80 group-hover:opacity-100 transition-opacity">
                      <span>{language === 'es' ? 'Ver detalles de este día' : 'View session details'}</span>
                      <span className="material-symbols-outlined text-xs group-hover:translate-x-0.5 transition-transform">arrow_forward</span>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Expand / Collapse button if many sessions */}
        {hasHiddenSessions && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 rounded-xl transition-colors"
            >
              <span className="material-symbols-outlined text-sm">expand_more</span>
              <span>{language === 'es' ? `Ver todas las sesiones (${sortedSessions.length})` : `Show all sessions (${sortedSessions.length})`}</span>
            </button>
          </div>
        )}

        {expanded && sortedSessions.length > 5 && (
          <div className="pt-1 text-center">
            <button
              type="button"
              onClick={() => setExpanded(false)}
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold text-primary hover:bg-primary/10 rounded-xl transition-colors"
            >
              <span className="material-symbols-outlined text-sm">expand_less</span>
              <span>{language === 'es' ? 'Mostrar menos' : 'Show less'}</span>
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

import { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Link } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import { normalizeSearchString, getActivityColor, parseActivityDateString } from '../utils/activityUtils';
import { useActivities } from '../contexts/ActivitiesContext';
import { useModalBackHandler } from '../hooks/useModalBackHandler';
import { isValidSent } from '../constants/activityTypes';

interface CompanionActivitiesModalProps {
  partnerName: string | null;
  onClose: () => void;
  activities: any[];
}

const MODAL_MESSAGES: Record<string, Record<string, string>> = {
  es: {
    title: 'Actividades con',
    empty: 'No se encontraron actividades registradas con esta persona.',
    total: 'Actividades en total',
    close: 'Cerrar',
    distance: 'Distancia',
    elevation: 'Desnivel',
    grade: 'Grado',
    showAllBtn: 'Ver todas las actividades',
    showLessBtn: 'Mostrar menos',
    route: 'Vía',
    routes: 'Vías'
  },
  en: {
    title: 'Activities with',
    empty: 'No logged activities found with this person.',
    total: 'Total activities',
    close: 'Close',
    distance: 'Distance',
    elevation: 'Elevation',
    grade: 'Grade',
    showAllBtn: 'Show all activities',
    showLessBtn: 'Show less',
    route: 'Route',
    routes: 'Routes'
  },
  fr: {
    title: 'Activités avec',
    empty: 'Aucune activité enregistrée avec cette personne.',
    total: 'Activités au total',
    close: 'Fermer',
    distance: 'Distance',
    elevation: 'Dénivelé',
    grade: 'Grade',
    showAllBtn: 'Voir toutes les activités',
    showLessBtn: 'Voir moins',
    route: 'Voie',
    routes: 'Voies'
  }
};

export default function CompanionActivitiesModal({
  partnerName,
  onClose,
  activities
}: CompanionActivitiesModalProps) {
  const { t, language } = useLanguage();
  const { settings } = useActivities();
  const [showAll, setShowAll] = useState(false);

  // URL ?partner=... already owns the history entry; skip pushing a duplicate state so closing via X never re-enters ?partner=...
  useModalBackHandler(!!partnerName, onClose, { id: 'companion-activities-modal', skipHistoryPush: true });

  // Parse and group activities by date and year
  const processedData = useMemo(() => {
    if (!partnerName) return { dayGroupsMap: {} as Record<string, any[]>, dateKeysOrdered: [] as string[] };

    const cleanPartnerName = normalizeSearchString(partnerName);
    
    // Filter activities where partner joins
    const matched = activities.filter(a => {
      if (a.status !== 'Logged') return false;
      const allPartners = [a.partners, a.ropePartners].filter(Boolean).join(',');
      if (!allPartners) return false;
      const partnersList = allPartners.split(',').map((p: string) => normalizeSearchString(p));
      return partnersList.includes(cleanPartnerName);
    });

    // Sort by date descending
    matched.sort((a, b) => {
      const dateA = a.date ? new Date(a.date).getTime() : 0;
      const dateB = b.date ? new Date(b.date).getTime() : 0;
      return dateB - dateA;
    });

    // Group activities by date key (YYYY-MM-DD) to form DayGroups
    const dayGroupsMap: Record<string, any[]> = {};
    const dateKeysOrdered: string[] = [];

    matched.forEach(a => {
      const dateKey = parseActivityDateString(a.date) || 'Unknown-Date';
      
      if (!dayGroupsMap[dateKey]) {
        dayGroupsMap[dateKey] = [];
        dateKeysOrdered.push(dateKey);
      }
      dayGroupsMap[dateKey].push(a);
    });

    return {
      dayGroupsMap,
      dateKeysOrdered // Flat list of date strings descending (unique)
    };
  }, [partnerName, activities]);

  // Handle pagination / showing all
  const INITIAL_DAYS_LIMIT = 5;
  const hasMore = processedData.dateKeysOrdered.length > INITIAL_DAYS_LIMIT;
  
  const visibleDateKeys = useMemo(() => {
    if (showAll) return processedData.dateKeysOrdered;
    return processedData.dateKeysOrdered.slice(0, INITIAL_DAYS_LIMIT);
  }, [processedData.dateKeysOrdered, showAll]);

  // Group visible dates by year
  const visibleByYear = useMemo(() => {
    const groups: Record<string, string[]> = {};
    visibleDateKeys.forEach(dk => {
      const year = dk.split('-')[0];
      if (!groups[year]) groups[year] = [];
      groups[year].push(dk);
    });
    return groups;
  }, [visibleDateKeys]);

  const visibleYearsSorted = useMemo(() => {
    return Object.keys(visibleByYear).sort((a, b) => {
      if (a === 'Unknown') return 1;
      if (b === 'Unknown') return -1;
      return parseInt(b) - parseInt(a);
    });
  }, [visibleByYear]);

  // Translate helper for this popup
  const translate = (key: string) => {
    const lang = language === 'fr' ? 'fr' : language === 'en' ? 'en' : 'es';
    return MODAL_MESSAGES[lang]?.[key] || key;
  };

  const totalCount = useMemo(() => {
    if (!partnerName) return 0;
    return Object.values<any[]>(processedData.dayGroupsMap).reduce((acc, curr) => acc + curr.length, 0);
  }, [processedData.dayGroupsMap, partnerName]);

  // Clean trigger when modal resets
  const handleClose = () => {
    onClose();
    // Wait a brief animated decay before resetting showAll page limit
    setTimeout(() => {
      setShowAll(false);
    }, 200);
  };

  return (
    <AnimatePresence>
      {partnerName && (
        <motion.div 
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2, ease: "easeOut" }}
          className="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
          onClick={handleClose}
        >
          <motion.div 
            initial={{ scale: 0.94, opacity: 0, y: 15 }}
            animate={{ scale: 1, opacity: 1, y: 0 }}
            exit={{ scale: 0.94, opacity: 0, y: 15 }}
            transition={{ type: "spring", damping: 28, stiffness: 340 }}
            className="bg-surface-container-lowest rounded-3xl p-5 shadow-2xl w-full max-w-lg flex flex-col max-h-[85dvh] border border-outline-variant/10"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-start justify-between pb-4 border-b border-outline-variant/10 gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-primary/10 flex items-center justify-center text-primary shrink-0">
                  <span className="material-symbols-outlined text-2xl">group</span>
                </div>
                <div className="min-w-0">
                  <h3 className="font-extrabold text-xl text-primary tracking-tight leading-tight">
                    {translate('title')} {partnerName}
                  </h3>
                  <p className="text-xs text-on-surface-variant font-medium mt-0.5">
                    {totalCount} {totalCount === 1 ? t('activity') : t('activities')}
                  </p>
                </div>
              </div>
              <button 
                onClick={handleClose}
                aria-label="Cerrar"
                className="w-10 h-10 rounded-full bg-surface-container-high/80 hover:bg-surface-container-highest text-on-surface-variant hover:text-on-surface flex items-center justify-center transition-colors active:scale-95 shrink-0 cursor-pointer"
              >
                <span className="material-symbols-outlined text-[20px] leading-none">close</span>
              </button>
            </div>

            {/* Scrollable Journal list */}
            <div className="flex-1 overflow-y-auto py-4 pr-1 space-y-6 min-h-0">
              {processedData.dateKeysOrdered.length === 0 ? (
                <div className="text-center py-8 text-on-surface-variant italic text-sm">
                  {translate('empty')}
                </div>
              ) : (
                visibleYearsSorted.map(year => (
                  <div key={year} className="space-y-3">
                    {/* Sticky Year reference header */}
                    <div className="sticky top-0 bg-surface-container-lowest py-1.5 z-10 flex items-center gap-2">
                      <span className="text-xs font-black text-primary uppercase tracking-wider bg-primary/10 px-3 py-1 rounded-full border border-primary/15">
                        {year}
                      </span>
                      <div className="h-px flex-1 bg-outline-variant/10"></div>
                    </div>

                    {/* Compact Same-Day Pill-Group Rows */}
                    <div className="space-y-3">
                      {visibleByYear[year].map(dk => {
                        const dayActs = processedData.dayGroupsMap[dk] || [];
                        if (dayActs.length === 0) return null;

                        // Parse the representative date from the key
                        const dateObj = new Date(dk + 'T12:00:00'); // set mid-day to prevent timezone shifts
                        const dayString = dateObj.getDate().toString();
                        const monthString = dateObj.toLocaleDateString(
                          language === 'es' ? 'es-ES' : language === 'fr' ? 'fr-FR' : 'en-US', 
                          { month: 'short' }
                        ).replace('.', '').toUpperCase();

                        return (
                          <div 
                            key={dk} 
                            className="flex items-start gap-3 bg-surface-container-low/30 p-2.5 rounded-2xl border border-outline-variant/5 hover:border-outline-variant/10 transition-all"
                          >
                            {/* Left: Beautiful Date Calendar Indicator */}
                            <div className="flex flex-col items-center justify-center bg-surface-container-low min-w-[52px] py-1.5 px-2 rounded-xl border border-outline-variant/10 shrink-0 text-center shadow-sm select-none">
                              <span className="text-[9px] uppercase font-black tracking-widest text-on-surface-variant leading-none">
                                {monthString}
                              </span>
                              <span className="text-lg font-black text-primary leading-none mt-1">
                                {dayString}
                              </span>
                            </div>

                            {/* Right: Wrapped Activities Pills */}
                            <div className="flex-1 flex flex-wrap gap-2 pt-0.5">
                              {dayActs.map(act => {
                                const typeColor = getActivityColor(act.type, settings?.customTypes || [], settings?.customColors || {});
                                
                                return (
                                  <Link
                                    key={act.id}
                                    to={`/activity/${act.id}`}
                                    onClick={() => {
                                      const persistence = localStorage.getItem('popupPersistence') !== 'false';
                                      if (!persistence) {
                                        const url = new URL(window.location.href);
                                        url.searchParams.delete('partner');
                                        window.history.replaceState(null, '', url.pathname + url.search);
                                        handleClose();
                                      }
                                    }}
                                    className="inline-flex items-center gap-2 bg-surface-container-lowest hover:bg-surface-container hover:border-primary/20 hover:scale-[1.02] border border-outline-variant/10 pl-2.5 pr-3.5 py-1.5 rounded-full text-xs font-bold text-on-surface transition-all active:scale-[0.98] shadow-sm max-w-full leading-tight shrink-0"
                                  >
                                    {/* Small colored indicator dot */}
                                    <span 
                                      className="w-2.5 h-2.5 rounded-full shrink-0" 
                                      style={{ backgroundColor: typeColor }} 
                                    />
                                    
                                    {/* Name & details summary */}
                                    <span className="truncate max-w-[120px] sm:max-w-[180px]">
                                      {act.name}
                                    </span>

                                    {/* Visual grade pill badge */}
                                    {act.technical?.grade && (
                                      <span className="bg-primary/5 text-primary text-[10px] px-1.5 py-0.5 rounded-md font-extrabold font-mono shrink-0 flex items-center gap-1">
                                        <span>{act.technical.grade}</span>
                                        {isValidSent(act.technical?.sent) && (
                                          <span 
                                            className="material-symbols-outlined text-[11px] text-emerald-600 dark:text-emerald-400 shrink-0 select-none"
                                            style={{ fontVariationSettings: '"FILL" 1' }}
                                            title={`Encadenada: ${act.technical.sent}`}
                                          >
                                            check_circle
                                          </span>
                                        )}
                                      </span>
                                    )}

                                    {/* Tiny arrow */}
                                    <span className="material-symbols-outlined text-[10px] text-on-surface-variant shrink-0 ml-0.5">
                                      arrow_forward
                                    </span>
                                  </Link>
                                );
                              })}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}

              {/* Limited Load Toggle button */}
              {hasMore && (
                <div className="pt-2 flex justify-center">
                  <button
                    onClick={() => setShowAll(!showAll)}
                    className="inline-flex items-center gap-2 px-4 py-2 text-xs font-black uppercase tracking-wider text-primary hover:text-primary-container bg-primary/5 hover:bg-primary/10 border border-primary/15 rounded-full transition-all active:scale-95"
                  >
                    <span className="material-symbols-outlined text-sm">
                      {showAll ? 'expand_less' : 'expand_more'}
                    </span>
                    <span>
                      {showAll ? translate('showLessBtn') : `${translate('showAllBtn')} (${totalCount})`}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Footer button */}
            <div className="pt-4 border-t border-outline-variant/10">
              <button 
                onClick={handleClose}
                className="w-full py-3 bg-surface-container-highest text-primary font-bold rounded-xl hover:bg-surface-container-high transition-colors active:scale-95 text-sm"
              >
                {translate('close')}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

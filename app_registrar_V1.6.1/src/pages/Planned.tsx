import React, { useState, useEffect, useLayoutEffect, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Link, useNavigate } from 'react-router-dom';
import { ImpactStyle } from '@capacitor/haptics';
import { triggerImpact, triggerSelection } from '../utils/haptics';
import { useLanguage } from '../contexts/LanguageContext';
import { shouldDisplayGrade } from '../constants/activityTypes';
import { normalizeActivityType, getTranslatedType as getTrans, activityMatchesSearch, getActivityColor, resolveActivityType, resolveActivityGrade } from '../utils/activityUtils';
import { ClimbingStyleIconBadges } from '../components/ClimbingStyleBadges';
import LocationDisplay from '../components/LocationDisplay';
import { SafeImage } from '../components/SafeImage';
import { useActivities } from '../contexts/ActivitiesContext';
import { PLANNED_ACTIVITY_PLACEHOLDER } from '../constants/images';
import { ActivityListSkeleton } from '../components/Skeletons';

const normalizeString = (str: string | undefined | null) => {
  if (!str) return '';
  return str.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, ' ').trim();
};

export default function Planned() {
  const { activities: allActivities, settings, loading } = useActivities();
  const { t, language } = useLanguage();
  const navigate = useNavigate();

  const activities = useMemo(() => {
    return allActivities.filter(a => a.status === 'Planned').sort((a, b) => {
      const aCreate = a.createdAt || '';
      const bCreate = b.createdAt || '';
      return bCreate.localeCompare(aCreate);
    });
  }, [allActivities]);

  const [customTypes, setCustomTypes] = useState<{ id: string, name: string, color: string }[]>([]);
  
  const [filterSearch, setFilterSearch] = useState(() => sessionStorage.getItem('planned-filterSearch') || '');
  const [filterType, setFilterType] = useState(() => sessionStorage.getItem('planned-filterType') || 'All');
  const [filterCountry, setFilterCountry] = useState(() => sessionStorage.getItem('planned-filterCountry') || 'All');
  const [filterRange, setFilterRange] = useState(() => sessionStorage.getItem('planned-filterRange') || 'All');
  const [filterTown, setFilterTown] = useState(() => sessionStorage.getItem('planned-filterTown') || 'All');
  const [sortBy, setSortBy] = useState<'created_desc' | 'grade_desc' | 'name_asc'>(() => {
    const saved = sessionStorage.getItem('planned-sortBy');
    if (saved === 'grade_desc' || saved === 'name_asc' || saved === 'created_desc') {
      return saved;
    }
    return 'created_desc';
  });
  const [visibleCount, setVisibleCount] = useState(() => {
    const saved = sessionStorage.getItem('planned-visible-count');
    return saved ? parseInt(saved, 10) : 20;
  });
  const [showAdvanced, setShowAdvanced] = useState(false);

  useEffect(() => {
    sessionStorage.setItem('planned-sortBy', sortBy);
  }, [sortBy]);

  useEffect(() => {
    if (filterSearch) {
      sessionStorage.setItem('planned-filterSearch', filterSearch);
    } else {
      sessionStorage.removeItem('planned-filterSearch');
    }
  }, [filterSearch]);

  useEffect(() => {
    if (filterType !== 'All') {
      sessionStorage.setItem('planned-filterType', filterType);
    } else {
      sessionStorage.removeItem('planned-filterType');
    }
  }, [filterType]);

  useEffect(() => {
    if (filterCountry !== 'All') {
      sessionStorage.setItem('planned-filterCountry', filterCountry);
    } else {
      sessionStorage.removeItem('planned-filterCountry');
    }
  }, [filterCountry]);

  useEffect(() => {
    if (filterRange !== 'All') {
      sessionStorage.setItem('planned-filterRange', filterRange);
    } else {
      sessionStorage.removeItem('planned-filterRange');
    }
  }, [filterRange]);

  useEffect(() => {
    if (filterTown !== 'All') {
      sessionStorage.setItem('planned-filterTown', filterTown);
    } else {
      sessionStorage.removeItem('planned-filterTown');
    }
  }, [filterTown]);

  // Reset pagination when search or filters change so matches are immediately visible from page 1
  useEffect(() => {
    setVisibleCount(20);
  }, [filterSearch, filterType, filterCountry, filterRange, filterTown]);

  const getTranslatedType = useCallback((type: string) => {
    if (type === 'All') return t('allStyles');
    return getTrans(type, t, customTypes);
  }, [t, customTypes]);

  useEffect(() => {
    if (settings?.customTypes) {
      const normalized = (settings.customTypes as any[]).map(ct => ({
        ...ct,
        name: normalizeActivityType(ct.name)
      }));
      setCustomTypes(normalized);
    }
  }, [settings]);

  useLayoutEffect(() => {
    if (activities.length > 0) {
      const scrollPos = sessionStorage.getItem('planned-scroll');
      if (scrollPos) {
        window.scrollTo({
          top: parseInt(scrollPos, 10),
          behavior: 'instant'
        });
        sessionStorage.removeItem('planned-scroll');
        sessionStorage.removeItem('planned-visible-count');
      }
    }
  }, [activities.length]);

  const handleActivityClick = useCallback(() => {
    triggerImpact(ImpactStyle.Light);
    sessionStorage.setItem('planned-scroll', window.scrollY.toString());
    sessionStorage.setItem('planned-visible-count', visibleCount.toString());
  }, [visibleCount]);

  // Derived state for filters
  const types = useMemo(() => {
    let filtered = activities;
    if (filterCountry !== 'All') filtered = filtered.filter(a => normalizeString(a.location?.country) === normalizeString(filterCountry));
    if (filterRange !== 'All') filtered = filtered.filter(a => normalizeString(a.location?.range) === normalizeString(filterRange));
    if (filterTown !== 'All') filtered = filtered.filter(a => normalizeString(a.location?.town) === normalizeString(filterTown));

    const uniqueMap = new Map();
    filtered.forEach(a => {
      if (a.type) {
        const normalized = normalizeActivityType(a.type);
        if (!uniqueMap.has(normalized)) {
          uniqueMap.set(normalized, normalized);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => {
      if (a === 'Other') return 1;
      if (b === 'Other') return -1;
      return getTranslatedType(a).localeCompare(getTranslatedType(b));
    });
  }, [activities, filterCountry, filterRange, filterTown, getTranslatedType]);

  const countries = useMemo(() => {
    let filtered = activities;
    if (filterType !== 'All') filtered = filtered.filter(a => normalizeActivityType(a.type) === normalizeActivityType(filterType));

    const uniqueMap = new Map();
    filtered.forEach(a => {
      if (a.location?.country) {
        const norm = normalizeString(a.location.country);
        if (!uniqueMap.has(norm)) {
          uniqueMap.set(norm, a.location.country);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => a.localeCompare(b));
  }, [activities, filterType]);

  const ranges = useMemo(() => {
    let filtered = activities;
    if (filterType !== 'All') filtered = filtered.filter(a => normalizeActivityType(a.type) === normalizeActivityType(filterType));
    if (filterCountry !== 'All') {
      filtered = filtered.filter(a => normalizeString(a.location?.country) === normalizeString(filterCountry));
    }
    const uniqueMap = new Map();
    filtered.forEach(a => {
      if (a.location?.range) {
        const norm = normalizeString(a.location.range);
        if (!uniqueMap.has(norm)) {
          uniqueMap.set(norm, a.location.range);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => a.localeCompare(b));
  }, [activities, filterType, filterCountry]);

  const towns = useMemo(() => {
    let filtered = activities;
    if (filterType !== 'All') filtered = filtered.filter(a => normalizeActivityType(a.type) === normalizeActivityType(filterType));
    if (filterCountry !== 'All') {
      filtered = filtered.filter(a => normalizeString(a.location?.country) === normalizeString(filterCountry));
    }
    if (filterRange !== 'All') {
      filtered = filtered.filter(a => normalizeString(a.location?.range) === normalizeString(filterRange));
    }
    const uniqueMap = new Map();
    filtered.forEach(a => {
      if (a.location?.town) {
        const norm = normalizeString(a.location.town);
        if (!uniqueMap.has(norm)) {
          uniqueMap.set(norm, a.location.town);
        }
      }
    });
    return Array.from(uniqueMap.values()).sort((a, b) => a.localeCompare(b));
  }, [activities, filterType, filterCountry, filterRange]);

  // Reset dependent filters when parent changes
  const handleCountryChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    triggerSelection();
    setFilterCountry(e.target.value);
    setFilterRange('All');
    setFilterTown('All');
  };

  const handleRangeChange = (e: React.ChangeEvent<HTMLSelectElement>) => {
    triggerSelection();
    setFilterRange(e.target.value);
    setFilterTown('All');
  };

  // Ensure filter state is sanitized when lists change to prevent select elements from defaulting to the last option
  useEffect(() => {
    if (filterCountry !== 'All' && !countries.some(c => normalizeString(c) === normalizeString(filterCountry))) {
      setFilterCountry('All');
    }
  }, [countries, filterCountry]);

  useEffect(() => {
    if (filterRange !== 'All' && !ranges.some(r => normalizeString(r) === normalizeString(filterRange))) {
      setFilterRange('All');
    }
  }, [ranges, filterRange]);

  useEffect(() => {
    if (filterTown !== 'All' && !towns.some(t => normalizeString(t) === normalizeString(filterTown))) {
      setFilterTown('All');
    }
  }, [towns, filterTown]);

  const filteredActivities = useMemo(() => {
    let result = activities.filter(a => {
      if (filterSearch && !activityMatchesSearch(a, filterSearch)) return false;
      if (filterType !== 'All' && normalizeActivityType(a.type) !== normalizeActivityType(filterType)) return false;
      if (filterCountry !== 'All' && normalizeString(a.location?.country) !== normalizeString(filterCountry)) return false;
      if (filterRange !== 'All' && normalizeString(a.location?.range) !== normalizeString(filterRange)) return false;
      if (filterTown !== 'All' && normalizeString(a.location?.town) !== normalizeString(filterTown)) return false;
      return true;
    });

    if (sortBy === 'grade_desc') {
      result.sort((a, b) => {
        const gA = resolveActivityGrade(a) || '';
        const gB = resolveActivityGrade(b) || '';
        return gB.localeCompare(gA);
      });
    } else if (sortBy === 'name_asc') {
      result.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
    } else {
      // Default: created_desc (recently added projects first)
      result.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    }

    return result;
  }, [activities, filterSearch, filterType, filterCountry, filterRange, filterTown, sortBy]);

  const PLACEHOLDER_IMAGE = PLANNED_ACTIVITY_PLACEHOLDER;
  const hasActiveFilters = filterSearch || filterType !== 'All' || filterCountry !== 'All' || filterRange !== 'All' || filterTown !== 'All';
  const activeAdvancedCount = (filterCountry !== 'All' ? 1 : 0) + (filterRange !== 'All' ? 1 : 0) + (filterTown !== 'All' ? 1 : 0);

  const searchMatchesInOtherFilters = useMemo(() => {
    if (!filterSearch.trim()) return 0;
    return activities.filter(a => activityMatchesSearch(a, filterSearch)).length;
  }, [activities, filterSearch]);

  const handleResetFilters = () => {
    triggerImpact(ImpactStyle.Medium);
    setFilterSearch('');
    setFilterType('All');
    setFilterCountry('All');
    setFilterRange('All');
    setFilterTown('All');
    setVisibleCount(20);
    sessionStorage.removeItem('planned-filterSearch');
    sessionStorage.removeItem('planned-filterType');
    sessionStorage.removeItem('planned-filterCountry');
    sessionStorage.removeItem('planned-filterRange');
    sessionStorage.removeItem('planned-filterTown');
    sessionStorage.removeItem('planned-visible-count');
  };

  return (
    <div className="pb-12">
      <section className="alpine-page-heading mobile-page-heading">
        <h1 className="screen-title text-on-surface">{t('plannedTitle')}</h1>

        <span className="px-3 py-1 rounded-full bg-primary/10 text-primary font-bold text-xs border border-primary/20 flex items-center gap-1.5 shadow-xs shrink-0 tabular-nums" aria-live="polite">
          <span className="material-symbols-outlined text-[15px]">flag</span>
          <span>
            {hasActiveFilters && filteredActivities.length !== activities.length
              ? `${filteredActivities.length} / ${activities.length}`
              : activities.length}
          </span>
        </span>
      </section>

      {/* Main Filter Section Container */}
      <section className="mb-4 alpine-toolbar plan-toolbar">
        <div className="flex flex-col gap-2.5">
          {/* Compact Bar: Search + Collapsible Filter Drawer Toggle */}
          <div className="flex items-center gap-2">
            <div className="relative flex-grow min-w-0">
              <span className="material-symbols-outlined absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant/40 text-[18px]">search</span>
              <input 
                id="planned-search-input"
                aria-label={t('searchPlaceholder', 'Buscar proyecto, escuela, sector o vía...')}
                type="text"
                value={filterSearch}
                onChange={(e) => {
                  setFilterSearch(e.target.value);
                  setVisibleCount(20);
                }}
                placeholder={t('searchPlaceholder', 'Buscar proyecto, escuela, sector o vía...')}
                className="alpine-control w-full bg-surface-container-low border border-outline-variant/35 rounded-lg pl-9 pr-11 py-2 text-xs font-bold text-on-surface focus:ring-2 focus:ring-primary/20 placeholder:text-on-surface-variant/40 transition-all shadow-inner-sm"
              />
              {filterSearch && (
                <button 
                  id="btn-clear-planned-search"
                  type="button"
                  aria-label={t('clearSearch', 'Limpiar búsqueda')}
                  title={t('clearSearch', 'Limpiar búsqueda')}
                  onClick={() => {
                    triggerImpact(ImpactStyle.Light);
                    setFilterSearch('');
                    setVisibleCount(20);
                    sessionStorage.removeItem('planned-filterSearch');
                  }}
                  className="absolute right-0.5 top-1/2 -translate-y-1/2 w-10 h-10 rounded-full hover:bg-surface-container-high flex items-center justify-center text-on-surface-variant hover:text-primary transition-all active:scale-95"
                >
                  <span className="material-symbols-outlined text-[16px]">close</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => {
                triggerImpact(ImpactStyle.Light);
                setShowAdvanced(!showAdvanced);
              }}
              aria-expanded={showAdvanced}
              className={`flex items-center justify-center gap-1.5 px-3 min-h-[44px] rounded-xl text-[11px] font-extrabold border transition-all shrink-0 ${
                showAdvanced || activeAdvancedCount > 0 || filterType !== 'All' || sortBy !== 'created_desc'
                  ? 'bg-primary/10 border-primary/25 text-primary shadow-sm'
                  : 'bg-surface-container-low border-outline-variant/20 text-on-surface-variant hover:bg-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]">tune</span>
              <span className="hidden xs:inline">{language === 'es' ? 'Filtros' : 'Filters'}</span>
              {(activeAdvancedCount + (filterType !== 'All' ? 1 : 0)) > 0 && (
                <span className="bg-primary text-on-primary text-[9px] px-1.5 py-0.5 rounded-full font-black leading-none min-w-[15px] text-center tabular-nums">
                  {activeAdvancedCount + (filterType !== 'All' ? 1 : 0)}
                </span>
              )}
              <span className="material-symbols-outlined text-xs transition-transform duration-200" style={{ transform: showAdvanced ? 'rotate(180deg)' : 'none' }}>
                expand_more
              </span>
            </button>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="min-w-[44px] min-h-[44px] p-2 bg-red-500/10 active:bg-red-500/20 text-red-600 rounded-xl hover:bg-red-500/15 active:scale-95 transition-all flex items-center justify-center shrink-0"
                title={language === 'es' ? 'Limpiar filtros' : 'Clear filters'}
              >
                <span className="material-symbols-outlined text-[18px]">filter_alt_off</span>
              </button>
            )}
          </div>

          {/* Collapsible Sort, Category Chips & Location Filters Drawer (collapsed by default) */}
          <AnimatePresence>
            {showAdvanced && (
              <motion.div
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: 'auto', opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                className="overflow-hidden border-t border-outline-variant/10 pt-2.5 space-y-2.5"
                transition={{ duration: 0.18 }}
              >
                {/* Sort Selector & Category Selector */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center bg-surface-container-low border border-outline-variant/5 rounded-xl px-2.5 py-1.5 min-h-[40px] shadow-inner-sm shrink-0">
                    <span className="material-symbols-outlined text-on-surface-variant text-base mr-1">sort</span>
                    <select
                      value={sortBy}
                      onChange={(e) => {
                        triggerSelection();
                        setSortBy(e.target.value as any);
                      }}
                      className="bg-transparent text-xs font-bold text-on-surface border-none outline-none cursor-pointer py-0.5"
                    >
                      <option value="created_desc">{language === 'es' ? 'Añadidos recientes' : 'Recently added'}</option>
                      <option value="grade_desc">{language === 'es' ? 'Mayor grado' : 'Highest grade'}</option>
                      <option value="name_asc">{language === 'es' ? 'Nombre (A-Z)' : 'Name (A-Z)'}</option>
                    </select>
                  </div>

                  <div className="flex gap-1.5 overflow-x-auto pb-1 scrollbar-none scroll-smooth" style={{ WebkitOverflowScrolling: 'touch' }}>
                    <button
                      type="button"
                      onClick={() => {
                        triggerImpact(ImpactStyle.Light);
                        setFilterType('All');
                      }}
                      className={`min-h-[38px] px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-all shrink-0 flex items-center gap-1.5 ${
                        filterType === 'All'
                          ? 'bg-primary text-on-primary shadow-sm font-black'
                          : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                      }`}
                    >
                      <span className="material-symbols-outlined text-[13px]">grid_view</span>
                      {t('allStyles')}
                    </button>
                    {types.map(type => {
                      const isSelected = filterType === type;
                      const typeColor = getActivityColor(type as string, customTypes, settings?.customColors || {});
                      return (
                        <button
                          type="button"
                          key={type as string}
                          onClick={() => {
                            triggerImpact(ImpactStyle.Light);
                            setFilterType(type as string);
                          }}
                          className={`min-h-[38px] px-3 py-1.5 rounded-full text-[11px] font-extrabold transition-all shrink-0 flex items-center gap-1.5 ${
                            isSelected
                              ? 'shadow-sm font-black'
                              : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high'
                          }`}
                          style={isSelected ? { backgroundColor: typeColor, color: '#fff' } : {}}
                        >
                          <span 
                            className="w-1.5 h-1.5 rounded-full shrink-0" 
                            style={{ backgroundColor: isSelected ? '#fff' : typeColor }}
                          />
                          {getTranslatedType(type as string)}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Location Selects */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] uppercase tracking-[0.12em] font-extrabold text-on-surface-variant/70 ml-1">{t('country')}</span>
                    <div className="relative">
                      <select 
                        value={countries.find(c => normalizeString(c) === normalizeString(filterCountry)) || 'All'}
                        onChange={handleCountryChange}
                        className="w-full min-h-[44px] bg-surface-container-low border border-outline-variant/5 rounded-xl px-3 py-2 text-xs font-bold text-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all"
                      >
                        <option value="All">{t('allCountries')}</option>
                        {countries.map(c => <option key={c as string} value={c as string}>{c as string}</option>)}
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-base">expand_more</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] uppercase tracking-[0.12em] font-extrabold text-on-surface-variant/70 ml-1">{t('mountainRange')}</span>
                    <div className="relative">
                      <select 
                        value={ranges.find(r => normalizeString(r) === normalizeString(filterRange)) || 'All'}
                        onChange={handleRangeChange}
                        disabled={filterCountry === 'All' && ranges.length === 0}
                        className="w-full min-h-[44px] bg-surface-container-low border border-outline-variant/5 rounded-xl px-3 py-2 text-xs font-bold text-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all disabled:opacity-40"
                      >
                        <option value="All">{t('allRanges')}</option>
                        {ranges.map(r => <option key={r as string} value={r as string}>{r as string}</option>)}
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-base">expand_more</span>
                    </div>
                  </div>

                  <div className="flex flex-col gap-1">
                    <span className="text-[9px] uppercase tracking-[0.12em] font-extrabold text-on-surface-variant/70 ml-1">{t('town')}</span>
                    <div className="relative">
                      <select 
                        value={towns.find(t => normalizeString(t) === normalizeString(filterTown)) || 'All'}
                        onChange={(e) => setFilterTown(e.target.value)}
                        disabled={(filterRange === 'All' && filterCountry === 'All') && towns.length === 0}
                        className="w-full min-h-[44px] bg-surface-container-low border border-outline-variant/5 rounded-xl px-3 py-2 text-xs font-bold text-primary focus:ring-2 focus:ring-primary/20 appearance-none transition-all disabled:opacity-40"
                      >
                        <option value="All">{t('allTowns')}</option>
                        {towns.map(t => <option key={t as string} value={t as string}>{t as string}</option>)}
                      </select>
                      <span className="material-symbols-outlined absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant pointer-events-none text-base">expand_more</span>
                    </div>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </section>

      {/* Activities Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
        {loading && filteredActivities.length === 0 ? (
          <div className="col-span-full">
            <ActivityListSkeleton count={4} />
          </div>
        ) : filteredActivities.length === 0 ? (
          <div className="col-span-full bg-surface-container-lowest rounded-3xl p-8 sm:p-10 text-center border border-outline-variant/20 flex flex-col items-center justify-center">
            <div className="w-14 h-14 rounded-2xl bg-surface-container-low border border-outline-variant/15 flex items-center justify-center text-on-surface-variant/60 mb-3">
              <span className="material-symbols-outlined text-2xl">
                {activities.length === 0 ? 'event_upcoming' : 'search_off'}
              </span>
            </div>
            <p className="text-on-surface font-bold text-sm mb-1">{t('noPlanned')}</p>
            <p className="text-xs text-on-surface-variant/80 max-w-xs leading-relaxed mb-1">
              {activities.length === 0
                ? (language === 'es'
                    ? 'Guarda tus próximos objetivos, vías o cimas para tener croquis, ubicación y notas siempre a mano.'
                    : language === 'fr'
                    ? 'Enregistrez vos prochains objectifs et voies pour garder topos et notes à portée de main.'
                    : 'Save upcoming routes, crags, or summits to keep topos, location, and notes ready.')
                : filterSearch
                ? (language === 'es' ? 'No se encontraron proyectos con los filtros aplicados.' : 'No planned projects match your current filters.')
                : (language === 'es' ? 'Prueba a limpiar los filtros para ver todos tus proyectos guardados.' : 'Clear active filters to see all your saved projects.')}
            </p>

            {/* Primary CTA when user has no planned activities yet */}
            {activities.length === 0 && (
              <Link
                to="/log?status=Planned"
                onClick={() => triggerImpact(ImpactStyle.Light)}
                className="mt-4 min-h-[44px] px-4 py-2.5 bg-primary text-on-primary font-bold text-xs rounded-xl hover:brightness-105 active:scale-[0.98] transition-all flex items-center gap-1.5"
              >
                <span className="material-symbols-outlined text-base">add</span>
                <span>{language === 'es' ? 'Planificar actividad' : language === 'fr' ? 'Planifier une activité' : 'Plan activity'}</span>
              </Link>
            )}

            {/* If there are matches outside the currently selected type/location */}
            {searchMatchesInOtherFilters > 0 && (
              <div className="mt-3 p-3 bg-primary/5 border border-primary/20 rounded-2xl max-w-sm w-full text-center">
                <p className="text-xs text-primary font-bold mb-2">
                  Hay {searchMatchesInOtherFilters} proyecto{searchMatchesInOtherFilters > 1 ? 's' : ''} que coinciden con "{filterSearch}" en otros estilos o zonas.
                </p>
                <button
                  id="btn-show-all-search-matches"
                  onClick={() => {
                    triggerImpact(ImpactStyle.Light);
                    setFilterType('All');
                    setFilterCountry('All');
                    setFilterRange('All');
                    setFilterTown('All');
                  }}
                  className="min-h-[40px] px-3.5 py-1.5 bg-primary text-on-primary font-bold text-xs rounded-xl shadow-xs hover:bg-primary/90 transition-all active:scale-95"
                >
                  Ver todos los resultados
                </button>
              </div>
            )}

            {/* Clear all active filters button */}
            {hasActiveFilters && activities.length > 0 && (
              <button
                id="btn-reset-filters-empty"
                onClick={handleResetFilters}
                className="mt-4 min-h-[44px] px-4 py-2.5 bg-surface-container-high hover:bg-surface-container-highest text-primary font-bold text-xs rounded-xl transition-all flex items-center gap-1.5 active:scale-95"
              >
                <span className="material-symbols-outlined text-[16px]">filter_alt_off</span>
                {t('clearFilters') || "Limpiar filtros"}
              </button>
            )}
          </div>
        ) : (
          <>
            {filteredActivities.slice(0, visibleCount).map(activity => {
              const effectiveType = resolveActivityType(activity, customTypes);
              const effectiveGrade = resolveActivityGrade(activity);
              const sportColor = getActivityColor(effectiveType, customTypes, settings?.customColors || {});

              return (
                <article
                  key={activity.id}
                  className="alpine-panel plan-list-row group overflow-hidden flex items-stretch p-3.5 gap-3 hover:border-primary active:scale-[0.99] transition-colors duration-150 relative"
                  style={{ 
                    viewTransitionName: `activity-card-${activity.id}`
                  }}
                >
                  {/* Left: Image Container */}
                  <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden shrink-0 bg-surface-container border border-outline-variant/10 flex items-center justify-center relative shadow-inner-sm">
                    {activity.imageUrl ? (
                      <SafeImage src={activity.imageUrl} alt={activity.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms] pointer-events-none select-none" transformations="w_320,c_limit,q_auto:best,f_auto" enableBlurUp={false} />
                    ) : activity.croquisUrl ? (
                      <SafeImage src={activity.croquisUrl} alt={activity.name} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms] pointer-events-none select-none" disableOptimization={true} />
                    ) : (
                      <img src={PLACEHOLDER_IMAGE} alt="Placeholder" className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-[350ms] opacity-80 pointer-events-none select-none" referrerPolicy="no-referrer" loading="lazy" />
                    )}
                  </div>

                  {/* Middle: Content Section */}
                  <div className="flex-1 min-w-0 flex flex-col justify-between">
                    <div>
                      {/* Clean unboxed metadata kicker row */}
                      <div className="flex gap-1.5 items-center flex-wrap mb-1 text-xs font-bold">
                        <span className="uppercase tracking-wider text-[10px] font-extrabold" style={{ color: sportColor }}>
                          {getTrans(effectiveType, t)}
                        </span>
                        {activity.technical?.style && (
                          <>
                            <span aria-hidden="true" className="text-outline-variant">·</span>
                            <span className="text-on-surface-variant text-[10px] font-bold uppercase tracking-wider">
                              {activity.technical.style}
                            </span>
                          </>
                        )}
                        {activity.referenceUrl && (
                          <>
                            <span aria-hidden="true" className="text-outline-variant">·</span>
                            <span className="text-[10px] text-primary/75 font-semibold inline-flex items-center" title="Ver croquis/link externo">
                              <span className="material-symbols-outlined text-xs leading-none">link</span>
                            </span>
                          </>
                        )}
                        {activity.isPendingOffline && (
                          <span className="bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 text-[9px] font-bold px-1.5 py-0.5 rounded-md flex items-center gap-1 shrink-0">
                            <span className="material-symbols-outlined text-[11px] animate-pulse">cloud_sync</span>
                            <span>Pendiente de sincronizar</span>
                          </span>
                        )}
                      </div>

                      {/* Main Title Row (stretched link covers the card without nesting interactive elements) */}
                      <div className="flex gap-2 items-start justify-between">
                        <h3 className="plan-list-title text-on-surface group-hover:text-primary transition-colors">
                          <Link
                            to={`/activity/${activity.id}`}
                            viewTransition
                            onClick={handleActivityClick}
                            className="after:content-[''] after:absolute after:inset-0 after:z-0 focus-visible:outline-none focus-visible:underline"
                          >
                            {activity.name}
                          </Link>
                        </h3>
                        {shouldDisplayGrade(effectiveType, effectiveGrade) && effectiveGrade && (
                          <span className="bg-primary text-on-primary px-2.5 py-0.5 rounded-lg text-xs font-black uppercase tracking-wider shrink-0 shadow-xs font-mono tabular-nums">
                            {effectiveGrade}
                          </span>
                        )}
                      </div>

                      {/* Compact Location lines */}
                      <div className="mt-1 text-on-surface-variant/85 text-xs font-semibold">
                        <LocationDisplay location={activity.location} compact={true} prominentArea={true} />
                      </div>

                      {/* Detected Climbing Style Icon Badges */}
                      <div className="mt-1.5 overflow-hidden">
                        <ClimbingStyleIconBadges activity={activity} size="sm" maxVisible="auto" className="w-full" />
                      </div>
                    </div>
                  </div>

                  {/* Right: Actions Column (sibling above stretched link) */}
                  <div className="flex items-center gap-1 shrink-0 pl-1 relative z-10">
                    <button
                      type="button"
                      title={language === 'es' ? 'Completar y registrar actividad' : 'Complete and log activity'}
                      aria-label={language === 'es' ? 'Completar y registrar actividad' : 'Complete and log activity'}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerImpact('medium');
                        const params = new URLSearchParams({
                          status: 'Logged',
                          copyFromId: activity.id,
                          name: activity.name || '',
                          type: activity.type || '',
                          grade: activity.technical?.grade || ''
                        });
                        navigate(`/log?${params.toString()}`);
                      }}
                      className="p-2 min-w-[44px] min-h-[44px] rounded-xl bg-primary/10 hover:bg-primary text-primary hover:text-on-primary transition-all active:scale-90 flex items-center justify-center cursor-pointer shadow-xs border border-primary/20"
                    >
                      <span className="material-symbols-outlined text-[21px]">check_circle</span>
                    </button>
                    {/* Visual click hint chevron */}
                    <span className="material-symbols-outlined text-on-surface-variant/25 group-hover:text-primary/60 group-hover:translate-x-0.5 transition-all text-lg pointer-events-none" aria-hidden="true">
                      chevron_right
                    </span>
                  </div>
                </article>
              );
            })}

            {visibleCount < filteredActivities.length && (
              <div className="col-span-full flex justify-center mt-4">
                <button 
                  onClick={() => setVisibleCount(prev => prev + 20)}
                  className="min-h-[44px] px-6 py-3 bg-surface-container-low text-primary font-bold rounded-xl hover:bg-surface-container-high transition-colors shadow-sm"
                >
                  {t('loadMore')}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      <button 
        onClick={() => {
          triggerImpact(ImpactStyle.Medium);
          navigate('/log?status=Planned');
        }}
        aria-label={t('planActivity', 'Planificar nueva actividad')}
        className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom,0px))] right-5 sm:right-6 w-14 h-14 min-w-[56px] min-h-[56px] bg-gradient-to-br from-primary to-primary-container text-on-primary rounded-2xl shadow-xl flex items-center justify-center group hover:opacity-90 transition-all z-40 active:scale-90 duration-200 ease-out focus-visible:ring-4 focus-visible:ring-primary/40 focus-visible:outline-none"
      >
        <span className="material-symbols-outlined text-2xl">add</span>
      </button>
    </div>
  );
}

import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  Clock,
  Layers,
  ListChecks,
  Package,
  Play,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Star,
  User,
  X,
  Zap,
} from 'lucide-react';
import type {
  ClimberTier,
  CrimpdSubcategoryId,
  EffortRatingId,
  EnvironmentId,
  ExerciseCategoryId,
  ExerciseItem,
  MacrocyclePhaseId,
  PlannedWorkoutSession,
  TaxonomyData,
  TimerPreset,
  UserBenchmarksState,
} from '../types.ts';
import { computeExerciseLoad } from '../lib/loadCalculator.ts';
import {
  evaluateUserAssessment,
  getRecommendedProgressionForRoutine,
} from '../lib/assessmentEngine.ts';
import { ESSENTIAL_EXERCISE_IDS } from '../lib/routineAssistant.ts';
import {
  CRIMPD_ROUTINE_CATEGORIES,
  CRIMPD_ROUTINES,
  CRIMPD_SUBCATEGORIES,
  CRIMPD_SUBCATEGORY_MAP,
  EFFORT_RATING_META,
  getExerciseCrimpdSubcategory,
  getExerciseEffortRating,
  getRoutineEffort,
  getRoutineSubcategory,
  routineTargetsBodyZones,
  type CrimpdRoutineCategoryId,
  type CrimpdRoutineDef,
} from '../lib/crimpdLibrary.ts';
import {
  formatExerciseTitle,
  getCategoryVisualTheme,
  getEnvironmentBadge,
  TIER_LABELS,
} from '../lib/displayHelpers.ts';
import {
  ALL_BODY_ZONES,
  BODY_ZONE_LABELS,
  exerciseTargetsBodyZones,
  getMatchingActiveInjuries,
  matchesExerciseSearch,
  normalizeText,
  type BodyZoneId,
} from '../lib/exerciseGuidance.ts';
import { BodyMapSvg } from './BodyMapSvg.tsx';
import { DAY_LABELS, estimateSessionDurationMinutes } from '../lib/planEngine.ts';

interface Props {
  exercises: ExerciseItem[];
  taxonomy: TaxonomyData;
  user: UserBenchmarksState;
  favorites: string[];
  sessionIds: string[];
  sessionsInMeso: PlannedWorkoutSession[];
  activeSessionId: string;
  customRoutines?: CrimpdRoutineDef[];
  todaySession?: PlannedWorkoutSession | null;
  todayAlreadyLogged?: boolean;
  onStartPlannedSession?: (session: PlannedWorkoutSession) => void;
  onSelectTargetSession: (sessionId: string) => void;
  onCreateQuickSession: () => void;
  onGoToPlan: () => void;
  onSelectRoutine: (routine: CrimpdRoutineDef) => void;
  onStartRoutine: (routine: CrimpdRoutineDef) => void;
  onSelectExercise: (ex: ExerciseItem) => void;
  onToggleFavorite: (id: string) => void;
  onToggleSession: (id: string) => void;
  onOpenTimer: (preset: TimerPreset, title: string, loadLabel?: string, exerciseId?: string) => void;
  onOpenAssessment?: () => void;
}

type ScopeMode = 'routines' | 'muscles' | 'exercises';

export function CatalogView({
  exercises,
  taxonomy,
  user,
  favorites,
  sessionIds,
  sessionsInMeso,
  activeSessionId,
  customRoutines = [],
  todaySession = null,
  todayAlreadyLogged = false,
  onStartPlannedSession,
  onSelectTargetSession,
  onCreateQuickSession,
  onGoToPlan,
  onSelectRoutine,
  onStartRoutine,
  onSelectExercise,
  onToggleFavorite,
  onToggleSession,
  onOpenTimer,
  onOpenAssessment,
}: Props) {
  const assessmentReport = useMemo(() => evaluateUserAssessment(user), [user]);
  const [scopeMode, setScopeMode] = useState<ScopeMode>('routines');
  const [selectedRoutineCategory, setSelectedRoutineCategory] = useState<
    CrimpdRoutineCategoryId | 'all' | 'quick_books' | 'my_routines'
  >('all');
  const [showAllRoutinesList, setShowAllRoutinesList] = useState(false);
  const [selectedSubcategory, setSelectedSubcategory] = useState<CrimpdSubcategoryId | 'all'>('all');
  const [selectedEffort, setSelectedEffort] = useState<EffortRatingId | 'all'>('all');
  const [onlyEssentials, setOnlyEssentials] = useState(false);
  const [selectedMuscleZones, setSelectedMuscleZones] = useState<BodyZoneId[]>([]);
  const [musclePrimaryOnly, setMusclePrimaryOnly] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<ExerciseCategoryId | 'all'>('all');
  const [selectedPhase, setSelectedPhase] = useState<MacrocyclePhaseId | 'all'>('all');
  const [envFilter, setEnvFilter] = useState<EnvironmentId | 'all'>('all');
  const [onlyMyEquipment, setOnlyMyEquipment] = useState(false);
  const [onlyAdded, setOnlyAdded] = useState(false);
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [query, setQuery] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [originFilter, setOriginFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<ClimberTier | 'all'>('all');
  const [hideContraindicated, setHideContraindicated] = useState(true);
  const [onlyLowTendon, setOnlyLowTendon] = useState(false);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const favSet = useMemo(() => new Set(favorites), [favorites]);

  const essentialsCount = useMemo(
    () => exercises.filter((e) => ESSENTIAL_EXERCISE_IDS.has(e.id)).length,
    [exercises]
  );

  const targetSession =
    sessionsInMeso.find((s) => s.id === activeSessionId) || sessionsInMeso[0];
  const targetSessionSet = useMemo(
    () => new Set(targetSession ? targetSession.exerciseIds : sessionIds),
    [targetSession, sessionIds]
  );
  const targetSessionMinutes = useMemo(() => {
    const resolved = Array.from(targetSessionSet)
      .map((id) => byId.get(id))
      .filter((e): e is ExerciseItem => Boolean(e));
    return estimateSessionDurationMinutes(resolved);
  }, [targetSessionSet, byId]);

  const toggleMuscleZone = (zone: BodyZoneId) => {
    setSelectedMuscleZones((prev) =>
      prev.includes(zone) ? prev.filter((z) => z !== zone) : [...prev, zone]
    );
  };

  const allRoutines = useMemo(
    () => [...customRoutines, ...CRIMPD_ROUTINES],
    [customRoutines]
  );

  const quickRoutinesCount = useMemo(
    () => CRIMPD_ROUTINES.filter((r) => r.isQuick).length,
    []
  );

  const routineMatchesQuery = (rt: CrimpdRoutineDef, rawQuery: string) => {
    const q = normalizeText(rawQuery);
    if (!q) return true;
    const catMeta = CRIMPD_ROUTINE_CATEGORIES.find((c) => c.id === rt.categoryId);
    const subMeta = CRIMPD_SUBCATEGORY_MAP[getRoutineSubcategory(rt)];
    const effMeta = EFFORT_RATING_META[getRoutineEffort(rt)];
    const progText = (rt.progressions || []).map((p) => `${p.code} ${p.label}`).join(' ');
    const stepNames = rt.steps
      .map((s) => byId.get(s.exerciseId)?.name || '')
      .join(' ');
    const haystack = normalizeText(
      `${rt.title} ${rt.subtitle} ${rt.energyTag} ${rt.levelLabel} ${rt.sourcesLabel} ${
        rt.bookBadge || ''
      } ${rt.isQuick ? 'rapida expres libro' : ''} ${rt.isCustom ? 'mi rutina propia personalizada' : ''} ${
        catMeta?.title || ''
      } ${catMeta?.englishTag || ''} ${subMeta?.label || ''} ${subMeta?.englishTag || ''} ${
        effMeta?.label || ''
      } ${effMeta?.englishLabel || ''} ${progText} ${stepNames}`
    );
    return haystack.includes(q);
  };

  const effectiveRoutineCategory =
    selectedRoutineCategory === 'my_routines' && customRoutines.length === 0
      ? 'all'
      : selectedRoutineCategory;

  const visibleSubcategoriesForRoutines = useMemo(() => {
    if (
      effectiveRoutineCategory === 'all' ||
      effectiveRoutineCategory === 'quick_books' ||
      effectiveRoutineCategory === 'my_routines'
    ) {
      return CRIMPD_SUBCATEGORIES;
    }
    const inCat = new Set(
      allRoutines
        .filter((r) => r.categoryId === effectiveRoutineCategory)
        .map((r) => getRoutineSubcategory(r))
    );
    return CRIMPD_SUBCATEGORIES.filter(
      (s) => s.parentCategoryId === effectiveRoutineCategory || inCat.has(s.id)
    );
  }, [effectiveRoutineCategory, allRoutines]);

  // Rutinas filtradas por categoría, subclasificación Crimpd y esfuerzo
  const filteredRoutines = useMemo(() => {
    return allRoutines.filter((rt) => {
      if (effectiveRoutineCategory === 'my_routines' && !rt.isCustom) return false;
      if (effectiveRoutineCategory === 'quick_books' && !rt.isQuick) return false;
      if (
        effectiveRoutineCategory !== 'all' &&
        effectiveRoutineCategory !== 'quick_books' &&
        effectiveRoutineCategory !== 'my_routines' &&
        rt.categoryId !== effectiveRoutineCategory
      ) {
        return false;
      }
      if (selectedSubcategory !== 'all' && getRoutineSubcategory(rt) !== selectedSubcategory) {
        return false;
      }
      if (selectedEffort !== 'all') {
        const matchesMain = getRoutineEffort(rt) === selectedEffort;
        const matchesProg = Boolean(rt.progressions?.some((p) => p.effort === selectedEffort));
        if (!matchesMain && !matchesProg) return false;
      }
      return routineMatchesQuery(rt, query);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRoutines, effectiveRoutineCategory, selectedSubcategory, selectedEffort, query, byId]);

  // Rutinas coincidentes para búsqueda unificada y/o filtro visual de Músculos
  const unifiedMatchingRoutines = useMemo(() => {
    const hasQuery = query.trim().length > 0;
    const hasMuscles = selectedMuscleZones.length > 0;
    if (!hasQuery && !hasMuscles) return [];
    return allRoutines.filter((rt) => {
      if (hasQuery && !routineMatchesQuery(rt, query)) return false;
      if (
        hasMuscles &&
        !routineTargetsBodyZones(rt, selectedMuscleZones, byId, musclePrimaryOnly)
      ) {
        return false;
      }
      return true;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allRoutines, query, selectedMuscleZones, musclePrimaryOnly, byId]);

  const activeRoutineCategoryMeta =
    effectiveRoutineCategory !== 'all' &&
    effectiveRoutineCategory !== 'quick_books' &&
    effectiveRoutineCategory !== 'my_routines'
      ? CRIMPD_ROUTINE_CATEGORIES.find((c) => c.id === effectiveRoutineCategory) || null
      : null;

  const showRoutinesView =
    scopeMode === 'routines' &&
    !query.trim() &&
    !onlyAdded &&
    !onlyFavorites &&
    selectedMuscleZones.length === 0;

  const effectiveScope: 'essentials' | 'all' =
    scopeMode === 'exercises' &&
    onlyEssentials &&
    !query.trim() &&
    !onlyAdded &&
    !onlyFavorites
      ? 'essentials'
      : 'all';

  const muscleZoneCounts = useMemo(() => {
    const counts: Partial<Record<BodyZoneId, number>> = {};
    for (const z of ALL_BODY_ZONES) {
      counts[z] = exercises.filter((ex) =>
        exerciseTargetsBodyZones(ex, [z], musclePrimaryOnly)
      ).length;
    }
    return counts;
  }, [exercises, musclePrimaryOnly]);

  const matchesCoreFilters = (ex: ExerciseItem) => {
    if (
      selectedMuscleZones.length > 0 &&
      !exerciseTargetsBodyZones(ex, selectedMuscleZones, musclePrimaryOnly)
    ) {
      return false;
    }
    if (onlyAdded && !targetSessionSet.has(ex.id)) return false;
    if (onlyFavorites && !favSet.has(ex.id)) return false;
    if (envFilter !== 'all' && ex.environment !== envFilter) return false;
    if (
      onlyMyEquipment &&
      ex.requiredEquipment.length > 0 &&
      user.equipment.length > 0 &&
      !ex.requiredEquipment.some((eq) => user.equipment.includes(eq))
    ) {
      return false;
    }
    if (selectedCategory !== 'all' && ex.category !== selectedCategory) return false;
    if (selectedSubcategory !== 'all' && getExerciseCrimpdSubcategory(ex) !== selectedSubcategory) {
      return false;
    }
    if (selectedEffort !== 'all' && getExerciseEffortRating(ex) !== selectedEffort) {
      return false;
    }
    if (selectedPhase !== 'all' && !ex.macrocyclePhases.includes(selectedPhase)) return false;
    if (originFilter !== 'all' && !ex.sourceOriginTags.includes(originFilter)) return false;
    if (tierFilter !== 'all' && ex.minTier !== tierFilter) return false;
    if (onlyLowTendon && ex.highTendonLoad) return false;
    if (
      hideContraindicated &&
      user.activeInjuries.length > 0 &&
      getMatchingActiveInjuries(ex, user.activeInjuries).length > 0
    ) {
      return false;
    }
    return matchesExerciseSearch(ex, query, taxonomy);
  };

  const allMatchingWithoutScope = useMemo(
    () => exercises.filter(matchesCoreFilters),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      exercises,
      selectedMuscleZones,
      musclePrimaryOnly,
      onlyAdded,
      onlyFavorites,
      targetSessionSet,
      favSet,
      envFilter,
      onlyMyEquipment,
      user.equipment,
      selectedCategory,
      selectedSubcategory,
      selectedEffort,
      selectedPhase,
      originFilter,
      tierFilter,
      onlyLowTendon,
      hideContraindicated,
      user.activeInjuries,
      query,
      taxonomy,
    ]
  );

  const filtered = useMemo(() => {
    if (effectiveScope === 'essentials') {
      return allMatchingWithoutScope.filter((ex) => ESSENTIAL_EXERCISE_IDS.has(ex.id));
    }
    return allMatchingWithoutScope;
  }, [allMatchingWithoutScope, effectiveScope]);

  const hiddenInFullCatalogCount =
    effectiveScope === 'essentials'
      ? Math.max(0, allMatchingWithoutScope.length - filtered.length)
      : 0;

  const extraFiltersCount =
    (originFilter !== 'all' ? 1 : 0) +
    (onlyLowTendon ? 1 : 0) +
    (user.activeInjuries.length > 0 && !hideContraindicated ? 1 : 0);

  const clearAllFilters = () => {
    setQuery('');
    setSelectedRoutineCategory('all');
    setSelectedSubcategory('all');
    setSelectedEffort('all');
    setSelectedMuscleZones([]);
    setSelectedCategory('all');
    setSelectedPhase('all');
    setEnvFilter('all');
    setOnlyMyEquipment(false);
    setOnlyAdded(false);
    setOnlyFavorites(false);
    setOriginFilter('all');
    setTierFilter('all');
    setOnlyLowTendon(false);
  };

  const activeFilterChips: Array<{ id: string; label: string; onClear: () => void }> = [];
  for (const mz of selectedMuscleZones) {
    activeFilterChips.push({
      id: `mz:${mz}`,
      label: `Músculo: ${BODY_ZONE_LABELS[mz]}`,
      onClear: () => toggleMuscleZone(mz),
    });
  }
  if (selectedSubcategory !== 'all') {
    activeFilterChips.push({
      id: 'subcat',
      label: `Clasificación: ${CRIMPD_SUBCATEGORY_MAP[selectedSubcategory].label}`,
      onClear: () => setSelectedSubcategory('all'),
    });
  }
  if (selectedEffort !== 'all') {
    activeFilterChips.push({
      id: 'eff',
      label: `Esfuerzo: ${EFFORT_RATING_META[selectedEffort].label}`,
      onClear: () => setSelectedEffort('all'),
    });
  }
  if (query.trim()) {
    activeFilterChips.push({ id: 'q', label: `Búsqueda: "${query.trim()}"`, onClear: () => setQuery('') });
  }
  if (selectedCategory !== 'all') {
    const c = taxonomy.categories.find((x) => x.id === selectedCategory);
    activeFilterChips.push({
      id: 'cat',
      label: `Tipo: ${c?.shortLabel || selectedCategory}`,
      onClear: () => setSelectedCategory('all'),
    });
  }
  if (selectedPhase !== 'all') {
    const p = taxonomy.macrocyclePhases.find((x) => x.id === selectedPhase);
    activeFilterChips.push({
      id: 'phase',
      label: `Objetivo: ${p?.shortLabel || selectedPhase}`,
      onClear: () => setSelectedPhase('all'),
    });
  }
  if (tierFilter !== 'all') {
    activeFilterChips.push({
      id: 'tier',
      label: `Nivel: ${TIER_LABELS[tierFilter]}`,
      onClear: () => setTierFilter('all'),
    });
  }
  if (envFilter !== 'all') {
    activeFilterChips.push({
      id: 'env',
      label: `Lugar: ${getEnvironmentBadge(envFilter).short}`,
      onClear: () => setEnvFilter('all'),
    });
  }
  if (onlyMyEquipment) {
    activeFilterChips.push({ id: 'myeq', label: 'Solo mi equipo', onClear: () => setOnlyMyEquipment(false) });
  }
  if (onlyFavorites) {
    activeFilterChips.push({ id: 'fav', label: 'Solo favoritos', onClear: () => setOnlyFavorites(false) });
  }
  if (onlyAdded) {
    activeFilterChips.push({ id: 'added', label: 'En sesión actual', onClear: () => setOnlyAdded(false) });
  }
  if (originFilter !== 'all') {
    activeFilterChips.push({ id: 'src', label: `Fuente: ${originFilter}`, onClear: () => setOriginFilter('all') });
  }
  if (onlyLowTendon) {
    activeFilterChips.push({ id: 'tendon', label: 'Carga tendinosa baja/media', onClear: () => setOnlyLowTendon(false) });
  }

  const totalScopeBase = effectiveScope === 'essentials' ? essentialsCount : exercises.length;

  const isMinimalistCategoryHome =
    showRoutinesView &&
    !showAllRoutinesList &&
    !query.trim() &&
    effectiveRoutineCategory === 'all' &&
    selectedSubcategory === 'all' &&
    selectedEffort === 'all';

  return (
    <div className="space-y-3 pb-16">
      {/* Píldora compacta de 1 línea con el entreno planificado para HOY (solo si ya entraste a ver listas/ejercicios) */}
      {!isMinimalistCategoryHome && todaySession && todaySession.exerciseIds.length > 0 && (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50/90 px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <button
            type="button"
            onClick={onGoToPlan}
            className="min-w-0 flex-1 text-left flex items-center gap-1.5 truncate"
          >
            <span className="rounded bg-emerald-700 text-white px-1.5 py-0.5 text-[10px] font-mono font-bold shrink-0">
              HOY · {DAY_LABELS[todaySession.dayOfWeek].short}
            </span>
            <span className="font-bold text-emerald-950 truncate">{todaySession.title}</span>
            {todayAlreadyLogged && (
              <span className="text-[10px] font-semibold text-emerald-800 shrink-0">✓ Hecho</span>
            )}
          </button>
          {onStartPlannedSession && (
            <button
              type="button"
              onClick={() => onStartPlannedSession(todaySession)}
              className="shrink-0 rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-slate-800"
            >
              <Play className="h-3 w-3 fill-current" />
              Empezar
            </button>
          )}
        </div>
      )}

      {/* Barra de destino: sesión activa (visible en modo Músculos / Ejercicios) */}
      {!showRoutinesView && sessionsInMeso.length > 0 && targetSession && (
        <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0 flex-1">
            <span className="text-[11px] font-semibold text-slate-500 shrink-0">Sesión:</span>
            <select
              value={targetSession.id}
              onChange={(e) => {
                if (e.target.value === '__new__') {
                  onCreateQuickSession();
                  return;
                }
                onSelectTargetSession(e.target.value);
              }}
              aria-label="Sesión activa de destino"
              className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1.5 text-xs font-semibold text-slate-900 truncate"
            >
              {sessionsInMeso.map((s) => (
                <option key={s.id} value={s.id}>
                  {DAY_LABELS[s.dayOfWeek].short} · {s.title} ({s.exerciseIds.length})
                </option>
              ))}
              <option value="__new__">+ Crear sesión nueva...</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnlyAdded((v) => !v);
              setScopeMode('exercises');
            }}
            className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
              onlyAdded
                ? 'border-emerald-600 bg-emerald-600 text-white'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            En sesión ({targetSessionSet.size})
          </button>
        </div>
      )}

      {/* Buscador principal estilo Crimpd (píldora blanca limpia) */}
      <div className="flex gap-2">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-[#1d85e1] absolute left-3.5 top-3" />
          <input
            type="text"
            placeholder={
              showRoutinesView
                ? '¿Qué quieres entrenar hoy? (Max Hangs, 6 in 6, ARC...)'
                : '¿Qué quieres entrenar hoy? (ejercicio, músculo o equipo...)'
            }
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label={showRoutinesView ? 'Buscar rutinas' : 'Buscar ejercicios'}
            className="w-full rounded-full border border-slate-200/90 bg-white shadow-xs pl-10 pr-9 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#1d85e1] focus:ring-2 focus:ring-[#1d85e1]/15"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Limpiar búsqueda"
              className="absolute right-2.5 top-2 rounded-full p-1 text-slate-400 hover:text-slate-700"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
        {!showRoutinesView && (
          <button
            type="button"
            onClick={() => setShowFilters((s) => !s)}
            className={`rounded-full border px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-xs ${
              showFilters || extraFiltersCount > 0
                ? 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200/90 bg-white text-slate-700'
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
            <span>Más</span>
            {extraFiltersCount > 0 && (
              <span className="rounded-full bg-amber-400 text-slate-950 px-1.5 text-[10px] font-bold">
                {extraFiltersCount}
              </span>
            )}
          </button>
        )}
      </div>

      {/* Selector de vista: Rutinas Crimpd (24) | Por Músculo (Visual) | Ejercicios (234) */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => {
            setOnlyAdded(false);
            setOnlyFavorites(false);
            setSelectedMuscleZones([]);
            setScopeMode('routines');
          }}
          className={`rounded-lg py-2 text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
            showRoutinesView
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Layers className="h-3.5 w-3.5" />
          <span>Rutinas ({allRoutines.length})</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOnlyAdded(false);
            setOnlyFavorites(false);
            setScopeMode('muscles');
          }}
          className={`rounded-lg py-2 text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
            scopeMode === 'muscles' || selectedMuscleZones.length > 0
              ? 'bg-white text-emerald-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <User className="h-3.5 w-3.5" />
          <span>Músculos</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setOnlyAdded(false);
            setOnlyFavorites(false);
            setSelectedMuscleZones([]);
            setScopeMode('exercises');
          }}
          className={`rounded-lg py-2 text-xs font-semibold transition inline-flex items-center justify-center gap-1.5 ${
            scopeMode === 'exercises' || onlyAdded || onlyFavorites
              ? 'bg-white text-slate-900 shadow-xs'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <ListChecks className="h-3.5 w-3.5" />
          <span>Ejercicios ({exercises.length})</span>
        </button>
      </div>

      {/* Filtro visual anatómico de músculos (cuando estás en pestaña Músculos) */}
      {scopeMode === 'muscles' && (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 px-0.5 text-xs">
            <span className="font-semibold text-slate-800">Selector muscular anatómico</span>
            <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px]">
              <button
                type="button"
                onClick={() => setMusclePrimaryOnly(true)}
                className={`rounded-md px-2 py-1 font-semibold ${
                  musclePrimaryOnly ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Solo principal
              </button>
              <button
                type="button"
                onClick={() => setMusclePrimaryOnly(false)}
                className={`rounded-md px-2 py-1 font-semibold ${
                  !musclePrimaryOnly ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                Principal + apoyo
              </button>
            </div>
          </div>
          <BodyMapSvg
            mode="filter"
            selectedZones={selectedMuscleZones}
            onToggleZone={toggleMuscleZone}
            zoneCounts={muscleZoneCounts}
          />
        </div>
      )}

      {/* PORTADA MINIMALISTA TIPO CRIMPD: solo 6 Categorías en portada; lista al elegir categoría o buscar */}
      {showRoutinesView ? (
        <div className="space-y-3.5">
          {isMinimalistCategoryHome && (
            <>
              {/* 6 Categorías estilo Crimpd con barra inferior de color */}
              <div className="grid grid-cols-2 gap-2.5">
                {CRIMPD_ROUTINE_CATEGORIES.map((cat) => {
                  const count = CRIMPD_ROUTINES.filter((r) => r.categoryId === cat.id).length;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => {
                        setSelectedRoutineCategory(cat.id);
                        setSelectedSubcategory('all');
                        setShowAllRoutinesList(true);
                      }}
                      style={{ borderBottomColor: cat.barColorHex }}
                      className="text-left rounded-2xl border border-slate-200/90 border-b-4 bg-white p-3.5 space-y-1.5 shadow-xs hover:shadow-sm transition active:scale-[0.99]"
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-mono font-bold truncate ${cat.badgeClass}`}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.barColorHex }}
                          />
                          {cat.englishTag}
                        </span>
                        <span className="text-[11px] font-mono font-bold text-slate-600 shrink-0">
                          {count} →
                        </span>
                      </div>
                      <div className="text-sm font-bold leading-tight text-slate-900">
                        {cat.title}
                      </div>
                      <p className="text-[11px] text-slate-500 leading-snug line-clamp-2">
                        {cat.subtitle}
                      </p>
                    </button>
                  );
                })}
              </div>

              {/* Accesos rápidos discretos debajo de las 6 categorías */}
              <div className="flex flex-wrap items-center gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoutineCategory('quick_books');
                    setSelectedSubcategory('all');
                    setShowAllRoutinesList(true);
                  }}
                  className="flex-1 min-w-[140px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:border-emerald-400 inline-flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Zap className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>Rápidas ({quickRoutinesCount})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRoutineCategory('all');
                    setShowAllRoutinesList(true);
                  }}
                  className="flex-1 min-w-[140px] rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-800 hover:border-[#1d85e1] inline-flex items-center justify-center gap-1.5 shadow-xs"
                >
                  <Layers className="h-3.5 w-3.5 text-[#1d85e1] shrink-0" />
                  <span>Ver todas ({allRoutines.length})</span>
                </button>
                {customRoutines.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRoutineCategory('my_routines');
                      setShowAllRoutinesList(true);
                    }}
                    className="w-full rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs font-semibold text-amber-950 inline-flex items-center justify-center gap-1.5"
                  >
                    <Star className="h-3.5 w-3.5 text-amber-600" fill="currentColor" />
                    <span>Mis Rutinas Guardadas ({customRoutines.length})</span>
                  </button>
                )}
              </div>

              {onOpenAssessment && !assessmentReport.isCalibrated && (
                <button
                  type="button"
                  onClick={onOpenAssessment}
                  className="w-full rounded-xl border border-[#bedcf7] bg-[#f0f7ff]/80 px-3 py-2 text-xs font-semibold text-[#0e4a80] flex items-center justify-between hover:bg-[#e5f2ff] transition"
                >
                  <span>Calibra tu nivel A / B / C con los tests guiados</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              )}
            </>
          )}

          {/* Lista detallada de rutinas (cuando eliges categoría, Rápidas, Ver todas o buscas) */}
          {!isMinimalistCategoryHome && (
            <>
              {effectiveRoutineCategory === 'all' && !query.trim() && (
                <button
                  type="button"
                  onClick={() => {
                    setShowAllRoutinesList(false);
                    setSelectedSubcategory('all');
                    setSelectedEffort('all');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#1d85e1] hover:underline"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  Volver a las 6 categorías
                </button>
              )}

          {/* Cabecera cuando se ha elegido Mis Rutinas */}
          {effectiveRoutineCategory === 'my_routines' && (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 p-3.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedRoutineCategory('all');
                  setShowAllRoutinesList(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-amber-950 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Todas las categorías ({allRoutines.length})
              </button>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-amber-950 inline-flex items-center gap-1.5">
                  <Star className="h-4 w-4 text-amber-600" fill="currentColor" />
                  Mis Rutinas Guardadas ({customRoutines.length})
                </h2>
              </div>
              <p className="text-xs text-amber-900/90">
                Plantillas propias guardadas desde tus sesiones en Planes. Ábrelas para lanzarlas al cronómetro, añadirlas a cualquier semana o eliminarlas.
              </p>
            </div>
          )}

          {/* Cabecera cuando se ha elegido Rutinas Rápidas de Libros */}
          {selectedRoutineCategory === 'quick_books' && (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-3.5 space-y-1">
              <button
                type="button"
                onClick={() => {
                  setSelectedRoutineCategory('all');
                  setShowAllRoutinesList(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-emerald-950 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Todas las categorías ({CRIMPD_ROUTINES.length})
              </button>
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-emerald-950 inline-flex items-center gap-1.5">
                  <Zap className="h-4 w-4 text-emerald-700" />
                  Rutinas Rápidas de los Libros ({quickRoutinesCount})
                </h2>
                <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-mono font-bold text-emerald-900">
                  15–35 min
                </span>
              </div>
              <p className="text-xs text-emerald-900/90">
                Sesiones cortas y listas para hacer extraídas directamente de los 8 libros del proyecto (calentamiento, casa sin pesas, anillas, barra, movilidad diaria, SMR, técnica y entreno mental).
              </p>
            </div>
          )}

          {/* Cabecera cuando se ha elegido una categoría concreta */}
          {activeRoutineCategoryMeta && (
            <div
              className={`rounded-2xl border ${activeRoutineCategoryMeta.accentBorder} ${activeRoutineCategoryMeta.accentBg} p-3.5 space-y-1`}
            >
              <button
                type="button"
                onClick={() => {
                  setSelectedRoutineCategory('all');
                  setShowAllRoutinesList(false);
                }}
                className="inline-flex items-center gap-1 text-xs font-bold text-slate-800 hover:underline"
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Todas las categorías ({CRIMPD_ROUTINES.length} rutinas)
              </button>
              <div className="flex items-center justify-between gap-2">
                <h2 className={`text-base font-bold ${activeRoutineCategoryMeta.accentText}`}>
                  {activeRoutineCategoryMeta.title}
                </h2>
                <span className="rounded bg-white/80 px-2 py-0.5 text-[10px] font-mono font-bold text-slate-700">
                  {activeRoutineCategoryMeta.englishTag}
                </span>
              </div>
              <p className="text-xs text-slate-700">{activeRoutineCategoryMeta.subtitle}</p>
            </div>
          )}

          {/* Chips rápidos de categoría */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => {
                setSelectedRoutineCategory('all');
                setSelectedSubcategory('all');
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                effectiveRoutineCategory === 'all'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              Todas ({allRoutines.length})
            </button>
            {customRoutines.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedRoutineCategory('my_routines');
                  setSelectedSubcategory('all');
                }}
                className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition inline-flex items-center gap-1 ${
                  effectiveRoutineCategory === 'my_routines'
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-amber-300 bg-amber-50 text-amber-950 hover:bg-amber-100'
                }`}
              >
                <Star className="h-3 w-3" fill="currentColor" />
                Mis Rutinas ({customRoutines.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                setSelectedRoutineCategory('quick_books');
                setSelectedSubcategory('all');
              }}
              className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition inline-flex items-center gap-1 ${
                selectedRoutineCategory === 'quick_books'
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-emerald-300 bg-emerald-50 text-emerald-950 hover:bg-emerald-100'
              }`}
            >
              <Zap className="h-3 w-3" />
              Rápidas · Libros ({quickRoutinesCount})
            </button>
            {CRIMPD_ROUTINE_CATEGORIES.map((cat) => {
              const active = selectedRoutineCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoutineCategory(cat.id);
                    setSelectedSubcategory('all');
                  }}
                  className={`shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {cat.title}
                </button>
              );
            })}
          </div>

          {/* Filtro por Clasificación oficial Crimpd + Calificación de Esfuerzo */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-2.5 space-y-2 shadow-2xs">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-700">
                Clasificación Crimpd ({filteredRoutines.length})
              </span>
              {(selectedSubcategory !== 'all' || selectedEffort !== 'all') && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubcategory('all');
                    setSelectedEffort('all');
                  }}
                  className="text-[11px] font-semibold text-[#1d85e1] hover:underline"
                >
                  Limpiar filtros
                </button>
              )}
            </div>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
              <button
                type="button"
                onClick={() => setSelectedSubcategory('all')}
                className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition ${
                  selectedSubcategory === 'all'
                    ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                }`}
              >
                Todas las clasificaciones
              </button>
              {visibleSubcategoriesForRoutines.map((sub) => {
                const subCount = allRoutines.filter((r) => {
                  if (
                    effectiveRoutineCategory !== 'all' &&
                    effectiveRoutineCategory !== 'quick_books' &&
                    effectiveRoutineCategory !== 'my_routines' &&
                    r.categoryId !== effectiveRoutineCategory
                  ) {
                    return false;
                  }
                  if (effectiveRoutineCategory === 'quick_books' && !r.isQuick) return false;
                  if (effectiveRoutineCategory === 'my_routines' && !r.isCustom) return false;
                  return getRoutineSubcategory(r) === sub.id;
                }).length;
                if (subCount === 0) return null;
                const active = selectedSubcategory === sub.id;
                return (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setSelectedSubcategory(active ? 'all' : sub.id)}
                    className={`shrink-0 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition inline-flex items-center gap-1.5 ${
                      active
                        ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? '#ffffff' : sub.colorHex }}
                    />
                    {sub.label} ({subCount})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-0.5">
              <span className="text-[10px] font-mono uppercase text-slate-500 shrink-0 pr-0.5">
                Esfuerzo:
              </span>
              <button
                type="button"
                onClick={() => setSelectedEffort('all')}
                className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold ${
                  selectedEffort === 'all'
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-slate-50 text-slate-600'
                }`}
              >
                Todos
              </button>
              {(['easy', 'moderate', 'hard', 'very_hard', 'max_effort'] as const).map((effId) => {
                const meta = EFFORT_RATING_META[effId];
                const active = selectedEffort === effId;
                return (
                  <button
                    key={effId}
                    type="button"
                    onClick={() => setSelectedEffort(active ? 'all' : effId)}
                    className={`shrink-0 rounded-md border px-2 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: meta.colorHex }}
                    />
                    {meta.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Enlace a búsqueda en ejercicios sueltos si hay texto en el buscador */}
          {query.trim() && (
            <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-600">
                <strong className="text-slate-900">{filteredRoutines.length}</strong> rutinas coinciden con "{query.trim()}".
              </span>
              <button
                type="button"
                onClick={() => setScopeMode('exercises')}
                className="shrink-0 font-semibold text-sky-800 hover:underline"
              >
                Ver {allMatchingWithoutScope.length} ejercicios sueltos →
              </button>
            </div>
          )}

          {/* Lista de rutinas completas (agrupadas por categoría cuando están todas visibles) */}
          {filteredRoutines.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2">
              <div className="text-sm font-bold text-slate-900">
                No hay rutinas que coincidan con "{query.trim()}"
              </div>
              <p className="text-xs text-slate-600">
                Puedes buscar en los {exercises.length} ejercicios individuales o limpiar la búsqueda.
              </p>
              <div className="flex justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setScopeMode('exercises')}
                  className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                >
                  Buscar en {exercises.length} ejercicios ({allMatchingWithoutScope.length})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQuery('');
                    setSelectedRoutineCategory('all');
                  }}
                  className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700"
                >
                  Limpiar
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-5">
              {(effectiveRoutineCategory === 'all' ||
              effectiveRoutineCategory === 'quick_books' ||
              effectiveRoutineCategory === 'my_routines'
                ? CRIMPD_ROUTINE_CATEGORIES
                : CRIMPD_ROUTINE_CATEGORIES.filter((c) => c.id === effectiveRoutineCategory)
              ).map((cat) => {
                const routinesInCat = filteredRoutines.filter((r) => r.categoryId === cat.id);
                if (routinesInCat.length === 0) return null;
                return (
                  <div key={cat.id} className="space-y-2.5">
                    {(effectiveRoutineCategory === 'all' ||
                      effectiveRoutineCategory === 'quick_books' ||
                      effectiveRoutineCategory === 'my_routines') && (
                      <div className="flex items-center justify-between px-0.5">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: cat.barColorHex }}
                          />
                          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-900">
                            {cat.title}
                          </h3>
                          <span className="text-[10px] font-mono text-slate-500">
                            {cat.englishTag}
                          </span>
                        </div>
                        <span className="text-[11px] font-mono text-slate-500">
                          {routinesInCat.length} rutinas
                        </span>
                      </div>
                    )}

                    <div className="space-y-2.5">
                      {routinesInCat.map((rt) => {
                        const resolved = rt.steps
                          .map((s) => {
                            const ex = byId.get(s.exerciseId);
                            return ex ? { step: s, ex } : null;
                          })
                          .filter(
                            (x): x is { step: (typeof rt.steps)[number]; ex: ExerciseItem } =>
                              x !== null
                          );
                        const mins = estimateSessionDurationMinutes(resolved.map((x) => x.ex));
                        const subMeta = CRIMPD_SUBCATEGORY_MAP[getRoutineSubcategory(rt)];
                        const effMeta = EFFORT_RATING_META[getRoutineEffort(rt)];
                        const routineRec =
                          rt.progressions && rt.progressions.length > 0
                            ? getRecommendedProgressionForRoutine(rt, user, byId)
                            : null;
                        const hasHighTendon = resolved.some((x) => x.ex.highTendonLoad);
                        const hasInjuryHit =
                          user.activeInjuries.length > 0 &&
                          resolved.some(
                            (x) => getMatchingActiveInjuries(x.ex, user.activeInjuries).length > 0
                          );

                        return (
                          <div
                            key={rt.id}
                            onClick={() => onSelectRoutine(rt)}
                            style={{ borderLeftColor: cat.barColorHex }}
                            className="rounded-2xl border border-slate-200/90 border-l-4 bg-white p-3.5 space-y-2.5 shadow-xs hover:border-slate-300 hover:shadow-sm active:bg-slate-50 cursor-pointer transition"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1 space-y-1">
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                  <span
                                    className={`rounded border px-1.5 py-0.5 font-semibold ${cat.badgeClass}`}
                                  >
                                    {subMeta.label}
                                  </span>
                                  <span
                                    className={`rounded border px-1.5 py-0.5 font-semibold inline-flex items-center gap-1 ${effMeta.pillClass}`}
                                    title={`Esfuerzo: ${effMeta.label} (${effMeta.bars}/5)`}
                                  >
                                    <span className="inline-flex items-end gap-[1px] h-2" aria-hidden="true">
                                      {[1, 2, 3, 4, 5].map((bar) => (
                                        <span
                                          key={bar}
                                          className="w-[2px] rounded-xs"
                                          style={{
                                            height: `${3 + bar * 1.2}px`,
                                            backgroundColor:
                                              bar <= effMeta.bars ? effMeta.colorHex : '#cbd5e1',
                                          }}
                                        />
                                      ))}
                                    </span>
                                    {effMeta.label}
                                  </span>
                                  {rt.progressions && rt.progressions.length > 0 && (
                                    <span className="rounded bg-[#e0effe] text-[#0e4a80] border border-[#a8d1f7] px-1.5 py-0.5 font-bold">
                                      {routineRec
                                        ? `Nivel ${routineRec.recommendedCode} · A·B·C`
                                        : 'A·B·C'}
                                    </span>
                                  )}
                                  {rt.isCustom && (
                                    <span className="rounded bg-amber-100 text-amber-950 border border-amber-300 px-1.5 py-0.5 font-semibold inline-flex items-center gap-0.5">
                                      <Star className="h-2.5 w-2.5" fill="currentColor" />
                                      Mi Rutina
                                    </span>
                                  )}
                                  {rt.isQuick && (
                                    <span className="rounded bg-emerald-100 text-emerald-950 border border-emerald-300 px-1.5 py-0.5 font-semibold inline-flex items-center gap-0.5">
                                      <Zap className="h-2.5 w-2.5" />
                                      Rápida
                                    </span>
                                  )}
                                  {rt.bookBadge && (
                                    <span className="rounded bg-slate-100 text-slate-800 border border-slate-200 px-1.5 py-0.5 font-semibold inline-flex items-center gap-0.5">
                                      <BookOpen className="h-2.5 w-2.5" />
                                      {rt.bookBadge}
                                    </span>
                                  )}
                                  {hasHighTendon && (
                                    <span className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 font-semibold">
                                      Alta carga tendón
                                    </span>
                                  )}
                                  {hasInjuryHit && (
                                    <span className="rounded bg-rose-100 text-rose-800 px-1.5 py-0.5 font-semibold inline-flex items-center gap-0.5">
                                      <AlertTriangle className="h-2.5 w-2.5" /> Revisar lesión
                                    </span>
                                  )}
                                </div>
                                <h4 className="text-sm font-bold text-slate-900 leading-snug">
                                  {rt.title}
                                </h4>
                                <p className="text-xs text-slate-600 leading-snug">{rt.subtitle}</p>
                              </div>
                              <div className="shrink-0 rounded-full bg-slate-100 border border-slate-200/80 px-2 py-1 text-[10px] font-mono font-semibold text-slate-700 inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 text-slate-500" />
                                ~{mins}m
                              </div>
                            </div>

                            {/* Vista rápida numerada de los ejercicios dentro de la rutina */}
                            <ol className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 space-y-1">
                              {resolved.map(({ step, ex }, i) => (
                                <li
                                  key={`${rt.id}-${ex.id}-${i}`}
                                  className="flex items-baseline gap-2 text-[11px] leading-snug"
                                >
                                  <span className="font-mono font-bold text-slate-400 w-3 shrink-0">
                                    {i + 1}.
                                  </span>
                                  <span className="text-slate-800 font-medium truncate flex-1">
                                    {formatExerciseTitle(ex.name).shortTitle}
                                  </span>
                                  <span className="text-[10px] font-mono text-slate-500 shrink-0">
                                    {step.roleLabel}
                                  </span>
                                </li>
                              ))}
                            </ol>

                            <div className="flex items-center justify-between gap-2 pt-0.5">
                              <span className="text-[10px] text-slate-500 truncate">
                                {rt.levelLabel} · {rt.sourcesLabel}
                              </span>
                              <div
                                className="flex items-center gap-1.5 shrink-0"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  onClick={() => onSelectRoutine(rt)}
                                  className="rounded-xl border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-50"
                                >
                                  Ver rutina
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onStartRoutine(rt)}
                                  className="rounded-xl bg-slate-900 text-white px-3 py-1.5 text-xs font-bold inline-flex items-center gap-1 hover:bg-slate-800"
                                >
                                  <Play className="h-3.5 w-3.5 fill-current" />
                                  Empezar
                                </button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
            </>
          )}
        </div>
      ) : (
        <>
          {/* Bloque unificado de Rutinas coincidentes (al buscar texto o al elegir zonas en Músculos) */}
          {(query.trim().length > 0 || selectedMuscleZones.length > 0) &&
            unifiedMatchingRoutines.length > 0 && (
              <div className="rounded-2xl border border-slate-200 bg-white p-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <Layers className="h-3.5 w-3.5 text-slate-700" />
                    Rutinas que coinciden ({unifiedMatchingRoutines.length})
                  </span>
                  <span className="text-[11px] text-slate-500">
                    {selectedMuscleZones.length > 0
                      ? 'Trabajan las zonas elegidas'
                      : 'Búsqueda unificada'}
                  </span>
                </div>
                <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
                  {unifiedMatchingRoutines.slice(0, 8).map((rt) => {
                    const resolved = rt.steps
                      .map((s) => byId.get(s.exerciseId))
                      .filter((x): x is ExerciseItem => Boolean(x));
                    const mins = estimateSessionDurationMinutes(resolved);
                    const rtCat = CRIMPD_ROUTINE_CATEGORIES.find((c) => c.id === rt.categoryId);
                    return (
                      <div
                        key={`uni-${rt.id}`}
                        onClick={() => onSelectRoutine(rt)}
                        style={{ borderLeftColor: rtCat?.barColorHex || '#1d85e1' }}
                        className="rounded-xl border border-slate-200/90 border-l-4 bg-white p-2.5 flex items-center justify-between gap-2 cursor-pointer hover:border-slate-300 shadow-2xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1 text-[10px] font-mono">
                            {rt.isCustom && (
                              <span className="rounded bg-amber-100 text-amber-950 px-1.5 py-0.5 font-semibold">
                                ★ Mi Rutina
                              </span>
                            )}
                            {rt.isQuick && (
                              <span className="rounded bg-emerald-100 text-emerald-950 px-1.5 py-0.5 font-semibold">
                                ⚡ Rápida
                              </span>
                            )}
                            <span className="text-slate-500">
                              ~{mins} min · {resolved.length} ej
                            </span>
                          </div>
                          <div className="text-xs font-bold text-slate-900 truncate mt-0.5">
                            {rt.title}
                          </div>
                          <div className="text-[11px] text-slate-600 truncate">{rt.subtitle}</div>
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onStartRoutine(rt);
                          }}
                          className="shrink-0 rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-slate-800"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Empezar
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {/* Conmutador rápido Todos (234) / Esenciales (42) dentro de Ejercicios */}
          {scopeMode === 'exercises' && (
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs">
              <span className="text-slate-600">
                {onlyEssentials ? (
                  <>
                    Mostrando <strong>Esenciales ({essentialsCount})</strong>
                    {hiddenInFullCatalogCount > 0 && ` (+${hiddenInFullCatalogCount} en catálogo)`}
                  </>
                ) : (
                  <>
                    Catálogo completo: <strong>{exercises.length} ejercicios</strong>
                  </>
                )}
              </span>
              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px] shrink-0">
                <button
                  type="button"
                  onClick={() => setOnlyEssentials(false)}
                  className={`rounded-md px-2 py-1 font-semibold ${
                    !onlyEssentials ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Todos ({exercises.length})
                </button>
                <button
                  type="button"
                  onClick={() => setOnlyEssentials(true)}
                  className={`rounded-md px-2 py-1 font-semibold ${
                    onlyEssentials ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                  }`}
                >
                  Esenciales ({essentialsCount})
                </button>
              </div>
            </div>
          )}

          {/* Filtros directos combinables: Clasificación Crimpd + Esfuerzo + Objetivo + Nivel */}
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Clasificación Crimpd</span>
              <select
                value={selectedSubcategory}
                onChange={(e) =>
                  setSelectedSubcategory(e.target.value as CrimpdSubcategoryId | 'all')
                }
                aria-label="Filtrar por clasificación Crimpd"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">Todas las clasificaciones</option>
                {CRIMPD_SUBCATEGORIES.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.label} ({sub.englishTag})
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Esfuerzo</span>
              <select
                value={selectedEffort}
                onChange={(e) => setSelectedEffort(e.target.value as EffortRatingId | 'all')}
                aria-label="Filtrar por calificación de esfuerzo"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">Cualquier esfuerzo</option>
                {(['easy', 'moderate', 'hard', 'very_hard', 'max_effort'] as const).map((effId) => (
                  <option key={effId} value={effId}>
                    {EFFORT_RATING_META[effId].label} ({EFFORT_RATING_META[effId].bars}/5)
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Objetivo / Fase</span>
              <select
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value as MacrocyclePhaseId | 'all')}
                aria-label="Filtrar por objetivo o fase"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">Todos los objetivos</option>
                {taxonomy.macrocyclePhases.map((ph) => (
                  <option key={ph.id} value={ph.id}>
                    {ph.shortLabel}
                  </option>
                ))}
              </select>
            </label>
            <label className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600">Nivel mínimo</span>
              <select
                value={tierFilter}
                onChange={(e) => setTierFilter(e.target.value as ClimberTier | 'all')}
                aria-label="Filtrar por nivel"
                className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium text-slate-800"
              >
                <option value="all">Todos los niveles</option>
                <option value="novice">Novato</option>
                <option value="intermediate">Intermedio</option>
                <option value="advanced">Avanzado</option>
                <option value="elite">Élite</option>
              </select>
            </label>
          </div>

          {/* Filtro rápido por equipo, favoritos y lugar */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setOnlyMyEquipment((v) => !v)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                onlyMyEquipment
                  ? 'border-emerald-700 bg-emerald-700 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Solo mi equipo
            </button>
            <button
              type="button"
              onClick={() => setOnlyFavorites((v) => !v)}
              className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border inline-flex items-center gap-1 ${
                onlyFavorites
                  ? 'border-amber-500 bg-amber-500 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              <Star className="h-3 w-3" fill={onlyFavorites ? 'currentColor' : 'none'} />
              Favoritos ({favorites.length})
            </button>
            {(
              [
                ['all', 'Todo lugar'],
                ['wall', 'Pared'],
                ['hangboard_campus', 'Multipresa'],
                ['gym_weights_rings', 'Gym / Pesas'],
                ['home_mat', 'Suelo / Casa'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setEnvFilter(id)}
                className={`shrink-0 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border ${
                  envFilter === id
                    ? 'border-slate-900 bg-slate-800 text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Chips horizontales de categoría */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            <button
              type="button"
              onClick={() => setSelectedCategory('all')}
              className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border ${
                selectedCategory === 'all'
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-700'
              }`}
            >
              Todos los tipos
            </button>
            {taxonomy.categories.map((cat) => {
              const active = selectedCategory === cat.id;
              return (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setSelectedCategory(cat.id)}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium border ${
                    active
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {cat.shortLabel}
                </button>
              );
            })}
          </div>

          {/* Panel de Filtros Adicionales */}
          {showFilters && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Fuente o metodología</span>
                <select
                  value={originFilter}
                  onChange={(e) => setOriginFilter(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white"
                >
                  <option value="all">Todas las fuentes</option>
                  <option value="Libros del Proyecto">Libros del Proyecto</option>
                  <option value="Crimpd / Lattice">Crimpd / Lattice</option>
                  <option value="Power Company">Power Company</option>
                  <option value="Camp4 / Tyler Nelson">Camp4 / Tyler Nelson</option>
                  <option value="Hooper's Beta / Dr. Vagy">Hooper&apos;s Beta / Dr. Vagy</option>
                </select>
              </label>
              <div className="flex flex-wrap gap-3 pt-1">
                <label className="inline-flex items-center gap-2 text-slate-700">
                  <input
                    type="checkbox"
                    checked={onlyLowTendon}
                    onChange={(e) => setOnlyLowTendon(e.target.checked)}
                    className="rounded border-slate-300"
                  />
                  Solo carga tendinosa baja/media
                </label>
                {user.activeInjuries.length > 0 && (
                  <label className="inline-flex items-center gap-2 text-slate-700">
                    <input
                      type="checkbox"
                      checked={hideContraindicated}
                      onChange={(e) => setHideContraindicated(e.target.checked)}
                      className="rounded border-slate-300"
                    />
                    Ocultar contraindicados con mi lesión
                  </label>
                )}
              </div>
            </div>
          )}

          {/* Contador de coincidencias + Borrar filtros */}
          <div className="space-y-2 px-0.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-medium text-slate-700">
                Mostrando <strong>{filtered.length}</strong> de {totalScopeBase}{' '}
                {effectiveScope === 'essentials' ? 'esenciales' : 'ejercicios'}
              </span>
              {activeFilterChips.length > 0 && (
                <button
                  type="button"
                  onClick={clearAllFilters}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <RotateCcw className="h-3 w-3" />
                  Borrar filtros
                </button>
              )}
            </div>

            {activeFilterChips.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {activeFilterChips.map((chip) => (
                  <button
                    key={chip.id}
                    type="button"
                    onClick={chip.onClear}
                    className="inline-flex items-center gap-1 rounded-full bg-slate-200/80 text-slate-800 px-2.5 py-1 text-[11px] font-medium hover:bg-slate-300/80"
                  >
                    <span>{chip.label}</span>
                    <X className="h-3 w-3" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Estado vacío claro y recuperable */}
          {filtered.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-3">
              <div className="text-sm font-bold text-slate-900">
                No hay ejercicios que coincidan con estos filtros
              </div>
              <p className="text-xs text-slate-600 leading-relaxed max-w-md mx-auto">
                {hiddenInFullCatalogCount > 0
                  ? `Hay ${hiddenInFullCatalogCount} ejercicios que sí coinciden fuera de la vista Esenciales.`
                  : user.activeInjuries.length > 0 && hideContraindicated
                    ? 'Algunos ejercicios pueden estar ocultos por tu lesión activa o por la combinación actual de filtros.'
                    : 'Prueba a quitar algún filtro o cambiar las palabras de búsqueda.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                {hiddenInFullCatalogCount > 0 && (
                  <button
                    type="button"
                    onClick={() => setOnlyEssentials(false)}
                    className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
                  >
                    Ver los {hiddenInFullCatalogCount} en catálogo completo
                  </button>
                )}
                {activeFilterChips.length > 0 && (
                  <button
                    type="button"
                    onClick={clearAllFilters}
                    className="rounded-xl border border-slate-300 bg-white text-slate-800 px-4 py-2 text-xs font-semibold"
                  >
                    Borrar todos los filtros
                  </button>
                )}
                {user.activeInjuries.length > 0 && hideContraindicated && (
                  <button
                    type="button"
                    onClick={() => setHideContraindicated(false)}
                    className="rounded-xl border border-amber-300 bg-amber-50 text-amber-900 px-4 py-2 text-xs font-semibold"
                  >
                    Mostrar también con aviso de lesión
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((ex) => {
                const fav = favSet.has(ex.id);
                const added = targetSessionSet.has(ex.id);
                const load = computeExerciseLoad(ex, user);
                const hasInjuryWarn = getMatchingActiveInjuries(ex, user.activeInjuries).length > 0;
                const missingEq =
                  ex.requiredEquipment.length > 0 &&
                  user.equipment.length > 0 &&
                  !ex.requiredEquipment.some((eq) => user.equipment.includes(eq));
                const { shortTitle, subtitle } = formatExerciseTitle(ex.name);
                const theme = getCategoryVisualTheme(ex.category);
                const envBadge = getEnvironmentBadge(ex.environment);
                const exSubMeta = CRIMPD_SUBCATEGORY_MAP[getExerciseCrimpdSubcategory(ex)];
                const exEffMeta = EFFORT_RATING_META[getExerciseEffortRating(ex)];

                return (
                  <div
                    key={ex.id}
                    onClick={() => onSelectExercise(ex)}
                    className={`rounded-xl border ${
                      added ? 'border-emerald-300 bg-emerald-50/20' : 'border-slate-200 bg-white'
                    } border-l-4 ${theme.borderClass} p-3.5 space-y-2 active:bg-slate-50 cursor-pointer shadow-2xs`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${theme.badgeClass}`}
                          >
                            {exSubMeta.label}
                          </span>
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold inline-flex items-center gap-1 ${exEffMeta.pillClass}`}
                          >
                            <span className="inline-flex items-end gap-[1px] h-2" aria-hidden="true">
                              {[1, 2, 3, 4, 5].map((bar) => (
                                <span
                                  key={bar}
                                  className="w-[2px] rounded-xs"
                                  style={{
                                    height: `${3 + bar * 1.1}px`,
                                    backgroundColor:
                                      bar <= exEffMeta.bars ? exEffMeta.colorHex : '#cbd5e1',
                                  }}
                                />
                              ))}
                            </span>
                            {exEffMeta.label}
                          </span>
                          <span className="rounded bg-slate-100 text-slate-600 px-1.5 py-0.5 text-[10px] font-medium">
                            {TIER_LABELS[ex.minTier]}
                          </span>
                          <span className="rounded bg-slate-100 text-slate-600 px-1.5 py-0.5 text-[10px] font-medium">
                            {envBadge.short}
                          </span>
                          {added && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 text-emerald-900 px-1.5 py-0.5 text-[10px] font-semibold">
                              <Check className="h-2.5 w-2.5" /> En sesión
                            </span>
                          )}
                          {fav && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 text-[10px] font-semibold">
                              <Star className="h-2.5 w-2.5" fill="currentColor" /> Favorito
                            </span>
                          )}
                          {hasInjuryWarn && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-red-100 text-red-800 px-1.5 py-0.5 text-[10px] font-semibold">
                              <AlertTriangle className="h-2.5 w-2.5" /> Aviso lesión
                            </span>
                          )}
                          {missingEq && (
                            <span className="inline-flex items-center gap-0.5 rounded bg-amber-50 border border-amber-200 text-amber-900 px-1.5 py-0.5 text-[10px] font-semibold">
                              Falta equipo
                            </span>
                          )}
                        </div>
                        <h3 className="text-sm font-bold text-slate-900 leading-snug">{shortTitle}</h3>
                        {subtitle && (
                          <div className="text-[11px] font-mono text-slate-500 truncate">{subtitle}</div>
                        )}
                      </div>

                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onOpenTimer(ex.timerPreset, ex.name, load.headline, ex.id)}
                          className="rounded-xl p-2.5 border border-slate-200 bg-slate-900 text-white hover:bg-slate-800"
                          aria-label="Empezar cronómetro"
                          title="Empezar entreno"
                        >
                          <Play className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleFavorite(ex.id)}
                          className={`rounded-xl p-2.5 border ${
                            fav
                              ? 'border-amber-400 bg-amber-50 text-amber-600'
                              : 'border-slate-200 text-slate-400'
                          }`}
                          aria-label={fav ? 'Quitar de favoritos' : 'Marcar como favorito'}
                        >
                          <Star className="h-3.5 w-3.5" fill={fav ? 'currentColor' : 'none'} />
                        </button>
                        <button
                          type="button"
                          onClick={() => onToggleSession(ex.id)}
                          className={`rounded-xl px-2.5 py-2.5 border font-semibold text-xs inline-flex items-center gap-1 ${
                            added
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-slate-300 bg-slate-50 text-slate-800 hover:border-slate-900'
                          }`}
                          aria-label={added ? 'Quitar de sesión' : 'Añadir a sesión'}
                        >
                          {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                        </button>
                      </div>
                    </div>

                    <p className="text-xs text-slate-600 line-clamp-2">{ex.shortSummary}</p>

                    <div className="flex items-start gap-1.5 text-[11px] text-slate-700 bg-slate-50 rounded-lg px-2 py-1 border border-slate-200/80">
                      <Package className="h-3.5 w-3.5 text-slate-500 shrink-0 mt-0.5" />
                      <span className="leading-snug">
                        <strong className="font-semibold text-slate-800">Material:</strong>{' '}
                        {ex.equipmentText.join(' · ')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 text-[11px]">
                      <span className="font-mono font-semibold text-slate-900">{load.headline}</span>
                      <span className="font-mono text-slate-500">
                        {ex.sets ? `${ex.sets}× ` : ''}
                        {ex.reps || `${ex.durationMinutes}m`}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}

      {/* Píldora flotante inferior con resumen de la sesión activa (solo al elegir ejercicios sueltos) */}
      {!showRoutinesView && targetSession && (
        <div className="fixed bottom-16 inset-x-0 z-20 px-4 pointer-events-none">
          <div className="mx-auto max-w-2xl pointer-events-auto">
            <button
              type="button"
              onClick={onGoToPlan}
              className="w-full rounded-xl bg-slate-900 text-white px-4 py-2.5 shadow-lg flex items-center justify-between text-xs hover:bg-slate-800"
            >
              <span className="truncate">
                <strong className="text-emerald-400">{targetSession.title}</strong> ·{' '}
                {targetSessionSet.size} ej · ~{targetSessionMinutes} min
              </span>
              <span className="inline-flex items-center gap-1 font-semibold shrink-0 ml-2">
                Ir a Planes
                <ArrowRight className="h-3.5 w-3.5" />
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

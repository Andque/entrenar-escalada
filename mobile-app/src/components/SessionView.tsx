import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookmarkPlus,
  CalendarDays,
  Check,
  CheckCircle2,
  Circle,
  ClipboardCheck,
  MoreHorizontal,
  Pencil,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Sparkles,
  Star,
  Timer,
  Trash2,
  Unlock,
  Wand2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ExerciseItem,
  MacrocyclePhaseId,
  MacrocyclePlanMobile,
  MacrocycleTemplateType,
  MasterPlanData,
  MasterPlanSession,
  MesocycleBlock,
  PlannedWorkoutSession,
  SavedExerciseLoadOverride,
  TaxonomyData,
  TimerPreset,
  TimerQueueItem,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import { computeExerciseLoad } from '../lib/loadCalculator.ts';
import {
  computeLiveProgressionAdvice,
  getProgressionBadgeClasses,
} from '../lib/progressionEngine.ts';
import {
  getAutoregulationCueForExercise,
  getRecommendedProgressionForRoutine,
} from '../lib/assessmentEngine.ts';
import {
  computeMacrocycleTimeline,
  computeWeeklyCoachSummary,
  formatShortDateEs,
} from '../lib/macrocycleTimeline.ts';
import {
  getCurrentWeekCompletedDays,
  getTodayDayOfWeek,
} from '../lib/logbookEngine.ts';
import {
  detectCurrentMasterPlanWeek,
  isMasterPlanSessionCompleted,
} from '../lib/syncEngine.ts';
import {
  DAY_LABELS,
  estimateSessionDurationMinutes,
  sortSessionPhysiologically,
  validateSession,
  validateWeeklyTendonSpacing,
} from '../lib/planEngine.ts';
import {
  ESSENTIAL_EXERCISE_IDS,
  generateCustomMultiWeekPlan,
  getExercisesForSlot,
  getSimilarExercises,
  getSlotBadgeLabel,
  type GuidedGoal,
  type GuidedPlace,
  type PlanDurationWeeks,
  type SessionMinutesChoice,
  type SessionSlotId,
} from '../lib/routineAssistant.ts';
import { formatExerciseTitle, getCategoryVisualTheme, EQUIPMENT_LABELS } from '../lib/displayHelpers.ts';
import { CRIMPD_ROUTINES, UNLOCKED_TRAINING_PLANS } from '../lib/crimpdLibrary.ts';
import {
  buildMacrocycleFromSkillTemplate,
  CRIMPD_SKILL_TEMPLATES,
} from '../lib/skillTemplates.ts';
import type { LogDraftSeed } from './WorkoutLogModal.tsx';

interface Props {
  exercises: ExerciseItem[];
  taxonomy: TaxonomyData;
  user: UserBenchmarksState;
  favorites: string[];
  plans: MacrocyclePlanMobile[];
  activePlanId: string;
  activeSessionId: string;
  onSelectPlan: (planId: string) => void;
  onCreatePlan: (template: MacrocycleTemplateType) => void;
  onInsertCustomPlan: (plan: MacrocyclePlanMobile) => void;
  onDeletePlan: (planId: string) => void;
  onUpdatePlan: (updated: MacrocyclePlanMobile) => void;
  onSelectTargetSession: (sessionId: string) => void;
  onSelectExercise: (ex: ExerciseItem) => void;
  onToggleFavorite: (id: string) => void;
  onOpenTimer: (preset: TimerPreset, title: string, loadLabel?: string, exerciseId?: string) => void;
  onStartSessionTimer: (queue: TimerQueueItem[], sessionTitle?: string) => void;
  onLogSession?: (seed: LogDraftSeed) => void;
  onSaveSessionAsRoutine?: (session: PlannedWorkoutSession) => void;
  workoutLogs?: WorkoutLogEntry[];
  loadOverrides?: Record<string, SavedExerciseLoadOverride>;
  onOpenAssessment?: () => void;
  openWizardSignal?: number;
  masterPlan?: MasterPlanData | null;
  masterPlanSelectedWeek?: number;
  onSelectMasterPlanWeek?: (week: number) => void;
  onLaunchMasterSession?: (session: MasterPlanSession, weekNumber: number) => void;
  onLogMasterSession?: (session: MasterPlanSession, weekNumber: number) => void;
  onOpenMasterPlanModal?: () => void;
}

type PlanSubTab = 'week' | 'library' | 'phases' | 'favorites';

export function SessionView({
  exercises,
  taxonomy,
  user,
  favorites,
  plans,
  activePlanId,
  activeSessionId,
  onSelectPlan,
  onCreatePlan,
  onInsertCustomPlan,
  onDeletePlan,
  onUpdatePlan,
  onSelectTargetSession,
  onSelectExercise,
  onToggleFavorite,
  onOpenTimer,
  onStartSessionTimer,
  onLogSession,
  onSaveSessionAsRoutine,
  workoutLogs = [],
  loadOverrides = {},
  onOpenAssessment,
  openWizardSignal = 0,
  masterPlan = null,
  masterPlanSelectedWeek,
  onSelectMasterPlanWeek,
  onLaunchMasterSession,
  onLogMasterSession,
  onOpenMasterPlanModal,
}: Props) {
  const [subTab, setSubTab] = useState<PlanSubTab>('week');
  const [showTimelineEditor, setShowTimelineEditor] = useState(false);
  const [routinePickerQuery, setRoutinePickerQuery] = useState('');
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);
  const todayDow = useMemo(() => getTodayDayOfWeek(), []);
  const [selectedStripDay, setSelectedStripDay] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(todayDow);
  const [savedRoutineSessionId, setSavedRoutineSessionId] = useState<string | null>(null);
  const completedWeekDays = useMemo(
    () => getCurrentWeekCompletedDays(workoutLogs),
    [workoutLogs]
  );

  // Asistente avanzado de creación de planes (4, 8 o 12 semanas)
  const [showWizard, setShowWizard] = useState(false);
  const [wizName, setWizName] = useState('');
  const [wizGoal, setWizGoal] = useState<GuidedGoal>('all_around');
  const [wizWeeks, setWizWeeks] = useState<PlanDurationWeeks>(8);
  const [wizSelectedDays, setWizSelectedDays] = useState<Array<1 | 2 | 3 | 4 | 5 | 6 | 7>>([2, 4, 6]);
  const [wizMinutes, setWizMinutes] = useState<SessionMinutesChoice>(60);
  const [wizPlaces, setWizPlaces] = useState<GuidedPlace[]>(['wall', 'hangboard', 'weights']);

  useEffect(() => {
    if (openWizardSignal > 0) {
      setSubTab('week');
      setShowWizard(true);
      setShowReadyList(false);
    }
  }, [openWizardSignal]);

  // Sesiones listas en 1 toque
  const [showReadyList, setShowReadyList] = useState(false);
  const [readyDay, setReadyDay] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(3);

  // Añadir por bloques (4 huecos)
  const [slotPicker, setSlotPicker] = useState<{
    sessionId: string;
    slot: SessionSlotId;
  } | null>(null);
  const [slotSubFocus, setSlotSubFocus] = useState<string>('all');
  const [slotShowAllVariants, setSlotShowAllVariants] = useState(false);

  // Buscador multi-selección de los 234
  const [multiPickerSessionId, setMultiPickerSessionId] = useState<string | null>(null);
  const [multiQuery, setMultiQuery] = useState('');

  // Menú expandible por fila (en lugar de 5 botones pequeños)
  const [expandedRowKey, setExpandedRowKey] = useState<string | null>(null);

  // Editor de nota/series personalizadas
  const [editingNote, setEditingNote] = useState<{
    sessionId: string;
    exerciseId: string;
    value: string;
  } | null>(null);

  // Cambiar por otro parecido
  const [swapTarget, setSwapTarget] = useState<{
    sessionId: string;
    exerciseIndex: number;
    exercise: ExerciseItem;
  } | null>(null);

  // Nueva sesión simple
  const [showNewSession, setShowNewSession] = useState(false);
  const [newSessionDay, setNewSessionDay] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(2);
  const [newSessionTitle, setNewSessionTitle] = useState('');

  // Controles de Fases (avanzado)
  const [showNewMacro, setShowNewMacro] = useState(false);
  const [showNewMeso, setShowNewMeso] = useState(false);
  const [newMesoPhase, setNewMesoPhase] = useState<MacrocyclePhaseId | 'deload'>('max_strength');
  const [newMesoWeeks, setNewMesoWeeks] = useState(3);
  const [newMesoName, setNewMesoName] = useState('');

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const favList = useMemo(
    () => favorites.map((id) => byId.get(id)).filter((x): x is ExerciseItem => Boolean(x)),
    [favorites, byId]
  );

  const activePlan = plans.find((p) => p.id === activePlanId) || plans[0];
  const activeMeso =
    activePlan?.mesocycles.find((m) => m.id === activePlan.activeMesocycleId) ||
    activePlan?.mesocycles[0];

  const weeklyWarnings = useMemo(() => {
    if (!activeMeso) return [];
    return validateWeeklyTendonSpacing(activeMeso.sessions, byId);
  }, [activeMeso, byId]);

  const updateMeso = (mesoId: string, updater: (m: MesocycleBlock) => MesocycleBlock) => {
    if (!activePlan) return;
    onUpdatePlan({
      ...activePlan,
      mesocycles: activePlan.mesocycles.map((m) => (m.id === mesoId ? updater(m) : m)),
    });
  };

  const updateSession = (
    mesoId: string,
    sessionId: string,
    updater: (s: PlannedWorkoutSession) => PlannedWorkoutSession
  ) => {
    updateMeso(mesoId, (m) => ({
      ...m,
      sessions: m.sessions.map((s) => (s.id === sessionId ? updater(s) : s)),
    }));
  };

  const toggleWizardPlace = (place: GuidedPlace) => {
    setWizPlaces((prev) => {
      if (prev.includes(place)) {
        return prev.length > 1 ? prev.filter((p) => p !== place) : prev;
      }
      return [...prev, place];
    });
  };

  const toggleWizardDay = (day: 1 | 2 | 3 | 4 | 5 | 6 | 7) => {
    setWizSelectedDays((prev) => {
      const exists = prev.includes(day);
      if (exists && prev.length <= 1) return prev;
      return exists ? prev.filter((d) => d !== day) : [...prev, day].sort((a, b) => a - b);
    });
  };

  const wizardPreviewPlan = useMemo(() => {
    if (!showWizard) return null;
    return generateCustomMultiWeekPlan({
      customName: wizName,
      goal: wizGoal,
      durationWeeks: wizWeeks,
      selectedDays: wizSelectedDays,
      sessionMinutes: wizMinutes,
      places: wizPlaces,
      activeInjuries: user.activeInjuries,
      exercisesById: byId,
    });
  }, [showWizard, wizName, wizGoal, wizWeeks, wizSelectedDays, wizMinutes, wizPlaces, user.activeInjuries, byId]);

  const handleGenerateGuided = () => {
    const generated = generateCustomMultiWeekPlan({
      customName: wizName,
      goal: wizGoal,
      durationWeeks: wizWeeks,
      selectedDays: wizSelectedDays,
      sessionMinutes: wizMinutes,
      places: wizPlaces,
      activeInjuries: user.activeInjuries,
      exercisesById: byId,
    });
    onInsertCustomPlan(generated);
    setWizName('');
    setShowWizard(false);
  };

  const handleAddEmptySession = () => {
    if (!activeMeso) return;
    const newSesId = `ses_${Date.now().toString(36)}`;
    const created: PlannedWorkoutSession = {
      id: newSesId,
      dayOfWeek: newSessionDay,
      title: newSessionTitle.trim() || `Entreno ${DAY_LABELS[newSessionDay].full}`,
      exerciseIds: ['mob_warmup_progressive_100moves'],
    };
    updateMeso(activeMeso.id, (m) => ({
      ...m,
      sessions: [...m.sessions, created].sort((a, b) => a.dayOfWeek - b.dayOfWeek),
    }));
    onSelectTargetSession(newSesId);
    setNewSessionTitle('');
    setShowNewSession(false);
  };

  const handleAddMeso = () => {
    if (!activePlan) return;
    const isDeload = newMesoPhase === 'deload';
    const phaseMeta = taxonomy.macrocyclePhases.find((p) => p.id === newMesoPhase);
    const defaultName = isDeload
      ? 'Semana de Descarga (-40% vol)'
      : `${activePlan.mesocycles.length + 1}. ${phaseMeta?.shortLabel || newMesoPhase}`;
    const newId = `meso_${Date.now().toString(36)}`;
    const newMeso: MesocycleBlock = {
      id: newId,
      name: newMesoName.trim() || defaultName,
      phaseId: newMesoPhase,
      weeksCount: newMesoWeeks,
      isDeload,
      sessions: [
        {
          id: `ses_${Date.now().toString(36)}`,
          dayOfWeek: 2,
          title: 'Sesión principal',
          exerciseIds: ['mob_warmup_progressive_100moves'],
        },
      ],
    };
    onUpdatePlan({
      ...activePlan,
      activeMesocycleId: newId,
      mesocycles: [...activePlan.mesocycles, newMeso],
    });
    setNewMesoName('');
    setShowNewMeso(false);
  };

  const handleLaunchSessionTimer = (session: PlannedWorkoutSession) => {
    const queue: TimerQueueItem[] = session.exerciseIds
      .map((id) => byId.get(id))
      .filter((ex): ex is ExerciseItem => Boolean(ex))
      .map((ex) => {
        const calc = computeExerciseLoad(ex, user, undefined, loadOverrides[ex.id]);
        return {
          exerciseId: ex.id,
          title: formatExerciseTitle(ex.name).shortTitle,
          loadLabel:
            calc.isModified
              ? calc.headline
              : session.overrides?.[ex.id]?.customPrescription || calc.headline,
          preset: ex.timerPreset,
          autoregCue: getAutoregulationCueForExercise(ex),
          adjustKind: calc.adjustKind,
          stepKg: calc.stepKg,
          coachingCues: ex.coachingCues,
          howToPerform: ex.howToPerform,
        };
      });
    if (queue.length > 0) {
      onStartSessionTimer(queue, session.title);
    }
  };

  const moveExercise = (mesoId: string, sessionId: string, exIdx: number, dir: -1 | 1) => {
    updateSession(mesoId, sessionId, (s) => {
      const target = exIdx + dir;
      if (target < 0 || target >= s.exerciseIds.length) return s;
      const next = [...s.exerciseIds];
      const [item] = next.splice(exIdx, 1);
      next.splice(target, 0, item);
      return { ...s, exerciseIds: next };
    });
  };

  const toggleCompletedExercise = (mesoId: string, sessionId: string, exerciseId: string) => {
    updateSession(mesoId, sessionId, (s) => {
      const done = s.completedIds ?? [];
      const exists = done.includes(exerciseId);
      return {
        ...s,
        completedIds: exists ? done.filter((x) => x !== exerciseId) : [...done, exerciseId],
      };
    });
  };

  const slotCandidates = useMemo(() => {
    if (!slotPicker) return [];
    const all = getExercisesForSlot(slotPicker.slot, slotSubFocus, exercises, user.activeInjuries);
    if (slotShowAllVariants) return all;
    const essentials = all.filter((e) => ESSENTIAL_EXERCISE_IDS.has(e.id));
    return essentials.length > 0 ? essentials : all;
  }, [slotPicker, slotSubFocus, slotShowAllVariants, exercises, user.activeInjuries]);

  const multiCandidates = useMemo(() => {
    if (!multiPickerSessionId) return [];
    const q = multiQuery.trim().toLowerCase();
    return exercises
      .filter((ex) => {
        if (!q) return ESSENTIAL_EXERCISE_IDS.has(ex.id);
        return (
          ex.name.toLowerCase().includes(q) ||
          ex.shortSummary.toLowerCase().includes(q) ||
          ex.primaryMuscles.some((m) => m.toLowerCase().includes(q))
        );
      })
      .slice(0, 60);
  }, [multiPickerSessionId, multiQuery, exercises]);

  const swapCandidates = useMemo(() => {
    if (!swapTarget || !activeMeso) return [];
    const ses = activeMeso.sessions.find((s) => s.id === swapTarget.sessionId);
    return getSimilarExercises(
      swapTarget.exercise,
      exercises,
      ses ? ses.exerciseIds : [],
      user.activeInjuries
    );
  }, [swapTarget, activeMeso, exercises, user.activeInjuries]);

  return (
    <div className="space-y-4">
      {/* Selector limpio: Mi Semana | Planes Listos | Fases | Favoritos */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab('week')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
            subTab === 'week' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Mi Semana
        </button>
        <button
          type="button"
          onClick={() => setSubTab('library')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
            subTab === 'library' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Planes ({CRIMPD_SKILL_TEMPLATES.length + UNLOCKED_TRAINING_PLANS.length})
        </button>
        <button
          type="button"
          onClick={() => setSubTab('phases')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition ${
            subTab === 'phases' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          Por Fases
        </button>
        <button
          type="button"
          onClick={() => setSubTab('favorites')}
          className={`rounded-lg py-1.5 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 ${
            subTab === 'favorites' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Star className="h-3 w-3 text-amber-500" fill="currentColor" />
          ({favList.length})
        </button>
      </div>

      {subTab === 'library' && (
        <section className="space-y-4">
          <div className="rounded-2xl bg-slate-900 text-white p-4 space-y-1">
            <div className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              <Unlock className="h-3.5 w-3.5" />
              Crimpd+ Skill Templates · 100% Desbloqueados
            </div>
            <h2 className="text-base font-bold">Bloques Focalizados (2 a 10 Semanas)</h2>
            <p className="text-xs text-slate-300 leading-relaxed">
              Plantillas multi-semana con progresión automática y descargas de los 8 libros, calibradas al instante a tus marcas A / B / C.
            </p>
          </div>

          <div className="space-y-2.5">
            {CRIMPD_SKILL_TEMPLATES.map((st) => (
              <div
                key={st.id}
                style={{ borderLeftColor: st.accentHex }}
                className="rounded-xl border border-slate-200 border-l-4 bg-white p-3.5 space-y-2 shadow-2xs"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded bg-slate-900 text-white px-2 py-0.5 text-[10px] font-mono font-bold">
                    {st.badge}
                  </span>
                  <span className="rounded bg-sky-50 text-sky-900 border border-sky-200 px-2 py-0.5 text-[10px] font-mono font-semibold">
                    {st.sessionsPerWeek} días/sem · {st.blocks.length} bloques
                  </span>
                </div>
                <h3 className="text-sm font-bold text-slate-900">{st.title}</h3>
                <p className="text-xs text-slate-600 leading-relaxed">{st.summary}</p>
                <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-1.5 text-[11px] font-mono text-slate-700">
                  {st.progressionLogic}
                </div>
                <div className="text-[10px] text-slate-500">
                  <strong>Fuentes:</strong> {st.citation}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const built = buildMacrocycleFromSkillTemplate(st, user, byId);
                    onInsertCustomPlan(built);
                    setSubTab('week');
                  }}
                  className="w-full rounded-xl bg-[#1d85e1] text-white py-2 text-xs font-bold hover:bg-[#1772c4] transition"
                >
                  Activar bloque calibrado en Mi Semana
                </button>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-bold uppercase tracking-wider text-slate-600 px-0.5">
              Macrociclos Completos ({UNLOCKED_TRAINING_PLANS.length})
            </div>
            {UNLOCKED_TRAINING_PLANS.map((tpl) => (
              <div
                key={tpl.id}
                className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2 shadow-2xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5 mb-1">
                      <span className="rounded bg-slate-900 text-white px-2 py-0.5 text-[10px] font-semibold">
                        {tpl.tag}
                      </span>
                      <span className="rounded bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-mono">
                        {tpl.weeksCount} sem · {tpl.daysPerWeek} días/sem
                      </span>
                      <span className="rounded bg-emerald-50 text-emerald-900 border border-emerald-200 px-2 py-0.5 text-[10px] font-semibold">
                        {tpl.levelLabel}
                      </span>
                    </div>
                    <h3 className="text-sm font-bold text-slate-900">{tpl.title}</h3>
                  </div>
                </div>

                <p className="text-xs text-slate-600 leading-relaxed">{tpl.summary}</p>

                <div className="flex flex-wrap gap-1">
                  {tpl.equipmentSummary.map((eq) => (
                    <span
                      key={eq}
                      className="rounded bg-slate-100 text-slate-700 px-2 py-0.5 text-[10px] font-medium"
                    >
                      {EQUIPMENT_LABELS[eq]}
                    </span>
                  ))}
                </div>

                <div className="text-[10px] text-slate-500 pt-1 border-t border-slate-100">
                  <strong>Fuentes:</strong> {tpl.sourcesLabel}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const built = tpl.build();
                    onInsertCustomPlan(built);
                    setSubTab('week');
                  }}
                  className="w-full rounded-xl bg-slate-900 text-white py-2 text-xs font-semibold hover:bg-slate-800"
                >
                  Activar este plan en Mi Semana
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {subTab === 'favorites' && (
        <section className="space-y-2.5">
          {favList.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-white p-6 text-center text-xs text-slate-500">
              Marca ejercicios con <strong>★</strong> en la pestaña <strong>Ejercicios</strong> para guardarlos aquí.
            </div>
          ) : (
            favList.map((ex) => {
              const load = computeExerciseLoad(ex, user);
              return (
                <div
                  key={ex.id}
                  onClick={() => onSelectExercise(ex)}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">
                      {formatExerciseTitle(ex.name).shortTitle}
                    </div>
                    <div className="text-xs font-mono text-slate-600">{load.headline}</div>
                    <div className="text-[11px] text-slate-500 truncate">{ex.primaryMuscles.join(' · ')}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onOpenTimer(ex.timerPreset, ex.name, load.headline)}
                      className="rounded-lg border border-slate-200 p-2 text-slate-700"
                      aria-label="Cronómetro"
                    >
                      <Timer className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(ex.id)}
                      className="rounded-lg p-2 text-amber-500"
                      aria-label="Quitar favorito"
                    >
                      <Star className="h-4 w-4" fill="currentColor" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </section>
      )}

      {subTab === 'phases' && activePlan && activeMeso && (
        <div className="space-y-3">
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900">Planificación por Fases (Macrociclo)</span>
              <div className="flex items-center gap-1.5">
                {confirmDeletePlanId === activePlan.id ? (
                  <button
                    type="button"
                    onClick={() => {
                      onDeletePlan(activePlan.id);
                      setConfirmDeletePlanId(null);
                    }}
                    className="rounded-lg bg-rose-600 text-white px-2.5 py-1 text-[11px] font-bold hover:bg-rose-700"
                  >
                    ¿Confirmar quitar?
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePlanId(activePlan.id)}
                    className="text-[11px] text-red-700 hover:underline px-1.5 font-semibold"
                  >
                    Quitar plan
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setShowNewMacro((s) => !s)}
                  className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-xs font-semibold text-slate-800 inline-flex items-center gap-1"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Plantilla
                </button>
              </div>
            </div>

            <select
              value={activePlan.id}
              onChange={(e) => onSelectPlan(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-slate-900"
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.mesocycles.reduce((a, m) => a + m.weeksCount, 0)} sem)
                </option>
              ))}
            </select>

            {showNewMacro && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
                <div className="text-xs font-bold text-slate-900">Plantillas completas (10–12 semanas):</div>
                <div className="grid grid-cols-1 gap-1.5">
                  {(
                    [
                      ['linear_4321', 'Lineal 4-3-2-1 (10 sem · Hörst)', 'Base 4s → Fuerza 3s → Resistencia 2s → Pico 1s'],
                      ['atr_blocks', 'Bloques ATR + Descargas (12 sem · Consuegra)', 'Acumulación → Descarga → Fuerza/RFD → Descarga → PE → Pico'],
                      ['custom', 'En blanco / Personalizado', 'Empieza con 1 fase limpia a tu medida'],
                    ] as const
                  ).map(([tpl, title, desc]) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => {
                        onCreatePlan(tpl);
                        setShowNewMacro(false);
                      }}
                      className="text-left rounded-lg border border-slate-200 bg-white p-2.5 hover:border-slate-900"
                    >
                      <div className="text-xs font-semibold text-slate-900">{title}</div>
                      <div className="text-[11px] text-slate-500">{desc}</div>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-1">
              {activePlan.mesocycles.map((m) => {
                const selected = m.id === activeMeso.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => {
                      onUpdatePlan({ ...activePlan, activeMesocycleId: m.id });
                      setSubTab('week');
                    }}
                    className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-left transition ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : m.isDeload
                          ? 'border-teal-300 bg-teal-50 text-teal-900'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    <div className="text-[11px] font-semibold leading-tight">{m.name}</div>
                    <div className={`text-[10px] font-mono ${selected ? 'text-slate-300' : 'text-slate-500'}`}>
                      {m.weeksCount} sem · {m.sessions.length} ses.
                    </div>
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setShowNewMeso((s) => !s)}
                className="shrink-0 rounded-lg border border-dashed border-slate-300 px-2.5 py-2 text-[11px] font-semibold text-slate-600 hover:border-slate-900"
              >
                + Fase
              </button>
            </div>

            {showNewMeso && (
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2.5 text-xs">
                <div className="font-bold text-slate-900">Añadir fase / mesociclo</div>
                <div className="grid grid-cols-3 gap-2">
                  <select
                    value={newMesoPhase}
                    onChange={(e) => setNewMesoPhase(e.target.value as MacrocyclePhaseId | 'deload')}
                    className="col-span-2 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                  >
                    {taxonomy.macrocyclePhases.map((ph) => (
                      <option key={ph.id} value={ph.id}>
                        {ph.shortLabel}
                      </option>
                    ))}
                    <option value="deload">Semana de Descarga (-40% vol)</option>
                  </select>
                  <select
                    value={newMesoWeeks}
                    onChange={(e) => setNewMesoWeeks(Number(e.target.value))}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-mono"
                  >
                    {[1, 2, 3, 4, 5, 6].map((w) => (
                      <option key={w} value={w}>
                        {w} sem
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  placeholder="Nombre opcional (ej. Bloque Fuerza Dedos)"
                  value={newMesoName}
                  onChange={(e) => setNewMesoName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setShowNewMeso(false)} className="px-2.5 py-1 text-slate-600">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={handleAddMeso}
                    className="rounded-lg bg-slate-900 text-white px-3 py-1 font-semibold"
                  >
                    Añadir fase
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-500">
              Pulsa cualquier fase para ver y editar sus sesiones en <strong>Mi Semana</strong>.
            </p>
          </div>
        </div>
      )}

      {(subTab === 'week' || subTab === 'phases') && (!activePlan || !activeMeso) && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center space-y-3">
          <CalendarDays className="h-8 w-8 text-slate-400 mx-auto" />
          <div className="space-y-1">
            <h3 className="text-sm font-bold text-slate-900">Sin plan activo</h3>
            <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
              Ahora mismo entrenas por libre con <strong>Coach</strong> y <strong>Entrenos</strong>. Cuando quieras seguir un ciclo, activa una plantilla Crimpd+ o crea tu semana.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => setSubTab('library')}
              className="rounded-xl bg-[#1d85e1] text-white px-4 py-2 text-xs font-bold hover:bg-[#1772c4]"
            >
              Ver Plantillas Crimpd+ ({CRIMPD_SKILL_TEMPLATES.length + UNLOCKED_TRAINING_PLANS.length})
            </button>
            <button
              type="button"
              onClick={() => onCreatePlan('custom')}
              className="rounded-xl border border-slate-300 bg-white text-slate-800 px-4 py-2 text-xs font-semibold hover:bg-slate-50"
            >
              + Crear semana vacía
            </button>
          </div>
        </div>
      )}

      {subTab === 'week' && masterPlan && masterPlan.microcycles.length > 0 && (() => {
        const effectiveWeek =
          masterPlanSelectedWeek ?? detectCurrentMasterPlanWeek(masterPlan);
        const activeMasterMc =
          masterPlan.microcycles.find((m) => m.weekNumber === effectiveWeek) ||
          masterPlan.microcycles[0];
        const todayMasterSession =
          activeMasterMc.sessions.find((s) => s.dayOfWeek === todayDow) ||
          activeMasterMc.sessions.find(
            (s) => !isMasterPlanSessionCompleted(s.id, masterPlan.id, workoutLogs)
          ) ||
          activeMasterMc.sessions[0];
        const completedInWeek = activeMasterMc.sessions.filter((s) =>
          isMasterPlanSessionCompleted(s.id, masterPlan.id, workoutLogs)
        ).length;

        return (
          <div className="rounded-2xl border border-sky-300 bg-gradient-to-br from-slate-900 to-slate-800 text-white p-4 space-y-3 shadow-sm">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
                  Plan Maestro (Coach) · Sem {activeMasterMc.weekNumber}/{masterPlan.totalWeeks}
                  {activeMasterMc.isDeload ? ' · Descarga' : ''}
                </div>
                <div className="text-sm font-bold truncate mt-0.5">{masterPlan.title}</div>
                <div className="text-[11px] text-slate-300 truncate">
                  {activeMasterMc.intensityFocus} · {completedInWeek}/{activeMasterMc.sessions.length} hechas
                </div>
              </div>
              {onOpenMasterPlanModal && (
                <button
                  type="button"
                  onClick={onOpenMasterPlanModal}
                  className="shrink-0 rounded-lg border border-white/20 bg-white/10 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-white/20"
                >
                  Ver Plan / Sync
                </button>
              )}
            </div>

            {/* Selector rápido de semana (persistido en localStorage) */}
            <div className="flex items-center gap-1 overflow-x-auto pb-0.5 no-scrollbar">
              {masterPlan.microcycles.map((mc) => {
                const isSelected = mc.weekNumber === activeMasterMc.weekNumber;
                const doneCnt = mc.sessions.filter((s) =>
                  isMasterPlanSessionCompleted(s.id, masterPlan.id, workoutLogs)
                ).length;
                return (
                  <button
                    key={mc.weekNumber}
                    type="button"
                    onClick={() => onSelectMasterPlanWeek?.(mc.weekNumber)}
                    className={`shrink-0 rounded-lg px-2 py-1 text-[10px] font-mono font-bold border transition ${
                      isSelected
                        ? 'border-emerald-400 bg-emerald-500 text-slate-950'
                        : mc.isDeload
                          ? 'border-teal-400/40 bg-teal-500/20 text-teal-100'
                          : 'border-white/15 bg-white/10 text-slate-200 hover:bg-white/20'
                    }`}
                  >
                    S{mc.weekNumber}
                    {doneCnt > 0 ? ` ✓${doneCnt}` : ''}
                  </button>
                );
              })}
            </div>

            {/* Acceso directo 1 toque a la sesión de HOY o siguiente pendiente */}
            {todayMasterSession && (
              <div className="rounded-xl bg-white/10 border border-white/15 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2 text-[11px] font-mono">
                  <span className="font-bold text-emerald-300">
                    {todayMasterSession.dayOfWeek === todayDow ? 'HOY · ' : 'SIGUIENTE · '}
                    {todayMasterSession.dayLabel}
                  </span>
                  <span className="text-slate-200">
                    {todayMasterSession.durationMinutes} min · RPE {todayMasterSession.targetRpe}
                    {isMasterPlanSessionCompleted(todayMasterSession.id, masterPlan.id, workoutLogs)
                      ? ' · ✓'
                      : ''}
                  </span>
                </div>
                <div className="text-xs font-bold text-white leading-snug">
                  {todayMasterSession.title}
                </div>
                <div className="flex items-center gap-2">
                  {onLaunchMasterSession && (
                    <button
                      type="button"
                      onClick={() =>
                        onLaunchMasterSession(todayMasterSession, activeMasterMc.weekNumber)
                      }
                      className="flex-1 rounded-lg bg-emerald-500 text-slate-950 py-2 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-400"
                    >
                      <Play className="h-3.5 w-3.5 fill-current" />
                      Entrenar (Cronómetro)
                    </button>
                  )}
                  {onLogMasterSession && (
                    <button
                      type="button"
                      onClick={() =>
                        onLogMasterSession(todayMasterSession, activeMasterMc.weekNumber)
                      }
                      className="rounded-lg border border-white/25 bg-white/10 text-white py-2 px-3 text-xs font-bold inline-flex items-center justify-center gap-1 hover:bg-white/20"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                      Registrar
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Lista compacta de sesiones de la semana con insignias ✓ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              {activeMasterMc.sessions.map((s) => {
                const done = isMasterPlanSessionCompleted(s.id, masterPlan.id, workoutLogs);
                return (
                  <div
                    key={s.id}
                    className={`rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] ${
                      done
                        ? 'border-emerald-400/50 bg-emerald-500/15 text-emerald-50'
                        : 'border-white/15 bg-white/5 text-slate-100'
                    }`}
                  >
                    <div className="min-w-0 truncate">
                      <span className="font-mono font-bold mr-1.5">
                        {done ? '✓ ' : ''}
                        {s.dayLabel}
                      </span>
                      <span className="opacity-90">{s.title}</span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      {onLaunchMasterSession && (
                        <button
                          type="button"
                          onClick={() => onLaunchMasterSession(s, activeMasterMc.weekNumber)}
                          aria-label={`Entrenar ${s.title}`}
                          className="rounded bg-emerald-500/90 text-slate-950 p-1 hover:bg-emerald-400"
                        >
                          <Play className="h-3 w-3 fill-current" />
                        </button>
                      )}
                      {onLogMasterSession && (
                        <button
                          type="button"
                          onClick={() => onLogMasterSession(s, activeMasterMc.weekNumber)}
                          aria-label={`Registrar ${s.title}`}
                          className="rounded bg-white/15 text-white p-1 hover:bg-white/25"
                        >
                          <ClipboardCheck className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })()}

      {subTab === 'week' && activePlan && activeMeso && (
        <div className="space-y-3.5">
          {/* Macrociclo Pro: Selector Plan/Fase + Gantt Visual + Fecha Inicio / Fecha Objetivo */}
          {(() => {
            const timeline = computeMacrocycleTimeline(activePlan);
            const coachSum = computeWeeklyCoachSummary(activeMeso, byId);
            return (
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5 text-xs shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold text-slate-500 uppercase shrink-0">
                    Plan activo
                  </span>
                  <select
                    value={activePlan.id}
                    onChange={(e) => {
                      onSelectPlan(e.target.value);
                      setConfirmDeletePlanId(null);
                    }}
                    aria-label="Seleccionar plan activo"
                    className="min-w-0 w-full flex-1 rounded-lg border border-slate-300 bg-slate-50 px-2 py-1 text-xs font-bold text-slate-900 truncate"
                  >
                    {plans.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                  {confirmDeletePlanId === activePlan.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        onDeletePlan(activePlan.id);
                        setConfirmDeletePlanId(null);
                      }}
                      className="rounded-lg bg-rose-600 text-white px-2 py-1 text-[10px] font-bold hover:bg-rose-700 shrink-0"
                    >
                      ¿Quitar?
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeletePlanId(activePlan.id)}
                      aria-label="Quitar plan activo"
                      title="Quitar este plan activo"
                      className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-400 hover:text-rose-600 hover:border-rose-200 shrink-0"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {/* Resumen temporal del Macrociclo + botón Fechas/Objetivo */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px]">
                      <span className="rounded bg-slate-900 text-white px-2 py-0.5 font-bold">
                        Sem {timeline.currentWeekNumber}/{timeline.totalWeeks}
                      </span>
                      <span className="text-slate-600">
                        {formatShortDateEs(timeline.startDateIso)} → {formatShortDateEs(timeline.endDateIso)}
                      </span>
                      {timeline.targetDateIso && (
                        <span className="rounded bg-emerald-50 border border-emerald-200 text-emerald-900 px-1.5 py-0.5 font-semibold">
                          {timeline.targetName ? `${timeline.targetName}: ` : 'Objetivo: '}
                          {timeline.weeksRemaining === 0
                            ? '¡Esta sem!'
                            : `en ${timeline.weeksRemaining} sem`}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowTimelineEditor((v) => !v)}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-bold text-[#1d85e1] hover:bg-sky-50 shrink-0"
                  >
                    {showTimelineEditor ? 'Cerrar' : 'Fechas / Objetivo'}
                  </button>
                </div>

                {/* Editor dual: Fecha Inicio o Planificación hacia atrás por Fecha Objetivo */}
                {showTimelineEditor && (
                  <div className="rounded-xl border border-[#bedcf7] bg-[#f0f7ff]/70 p-2.5 space-y-2">
                    <div className="text-[11px] font-bold text-[#0e4a80]">
                      Calendario del Macrociclo ({timeline.totalWeeks} semanas)
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-semibold text-slate-600">
                          Fecha de inicio
                        </span>
                        <input
                          type="date"
                          value={activePlan.startDate || timeline.startDateIso}
                          onChange={(e) =>
                            onUpdatePlan({
                              ...activePlan,
                              startDate: e.target.value || undefined,
                              targetDate: undefined,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono"
                        />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-[10px] font-semibold text-slate-600">
                          O Fecha Objetivo (hacia atrás)
                        </span>
                        <input
                          type="date"
                          value={activePlan.targetDate || ''}
                          onChange={(e) =>
                            onUpdatePlan({
                              ...activePlan,
                              targetDate: e.target.value || undefined,
                              startDate: e.target.value ? undefined : activePlan.startDate,
                            })
                          }
                          className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono"
                        />
                      </label>
                    </div>
                    <label className="block space-y-0.5">
                      <span className="text-[10px] font-semibold text-slate-600">
                        Nombre del viaje / proyecto (opcional)
                      </span>
                      <input
                        type="text"
                        placeholder="Ej. Viaje a Rodellar / Proyecto 7b"
                        value={activePlan.targetName || ''}
                        onChange={(e) =>
                          onUpdatePlan({
                            ...activePlan,
                            targetName: e.target.value || undefined,
                          })
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs"
                      />
                    </label>
                  </div>
                )}

                {/* Barra Gantt visual interactiva de fases */}
                <div className="space-y-1">
                  <div className="flex w-full h-3.5 rounded-full overflow-hidden bg-slate-100 gap-[2px]">
                    {timeline.ganttBlocks.map((blk) => {
                      const selected = blk.mesoId === activeMeso.id;
                      return (
                        <button
                          key={blk.mesoId}
                          type="button"
                          onClick={() =>
                            onUpdatePlan({ ...activePlan, activeMesocycleId: blk.mesoId })
                          }
                          style={{
                            width: `${blk.widthPct}%`,
                            backgroundColor: blk.colorHex,
                            opacity: selected ? 1 : blk.isPast ? 0.45 : 0.72,
                          }}
                          title={`${blk.name} (Sem ${blk.startWeek}–${blk.endWeek})`}
                          className={`h-full relative transition ${
                            selected ? 'ring-2 ring-slate-900 ring-inset' : ''
                          }`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex items-center justify-between text-[10px] text-slate-500">
                    <span className="font-semibold text-slate-800 truncate">
                      Fase actual vista: {activeMeso.name} ({activeMeso.weeksCount} sem)
                    </span>
                    {timeline.currentMesocycleId !== activeMeso.id && (
                      <button
                        type="button"
                        onClick={() =>
                          onUpdatePlan({
                            ...activePlan,
                            activeMesocycleId: timeline.currentMesocycleId,
                          })
                        }
                        className="text-[#1d85e1] font-bold hover:underline shrink-0 ml-2"
                      >
                        Ir a semana actual →
                      </button>
                    )}
                  </div>
                </div>

                {/* Aviso de Hito de Re-Test al cerrar fase */}
                {timeline.isRetestMilestoneWeek && timeline.retestReason && (
                  <div className="rounded-xl border border-sky-200 bg-sky-50 px-2.5 py-2 flex items-center justify-between gap-2 text-[11px] text-sky-950">
                    <span>
                      <strong>Hito Re-Test:</strong> {timeline.retestReason}
                    </span>
                    {onOpenAssessment && (
                      <button
                        type="button"
                        onClick={onOpenAssessment}
                        className="rounded-lg bg-[#1d85e1] text-white px-2 py-1 text-[10px] font-bold shrink-0"
                      >
                        Re-testar
                      </button>
                    )}
                  </div>
                )}

                {/* Panel Semanal de Entrenador (volumen + carga tendinosa + reparto) */}
                <div className="border-t border-slate-100 pt-2 flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                  <div className="flex flex-wrap items-center gap-1.5 font-mono">
                    <span className="rounded bg-slate-100 text-slate-800 px-2 py-0.5 font-bold">
                      {coachSum.totalHoursLabel}/sem
                    </span>
                    <span
                      className={`rounded px-2 py-0.5 font-bold ${
                        coachSum.tendonStatus === 'high'
                          ? 'bg-rose-100 text-rose-900'
                          : coachSum.tendonStatus === 'caution'
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-emerald-50 text-emerald-900'
                      }`}
                    >
                      Tendón alto: {coachSum.highTendonCount} ses
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {coachSum.qualityCounts.map((q) => (
                      <span
                        key={q.label}
                        className="inline-flex items-center gap-1 rounded bg-slate-50 border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-700"
                      >
                        <span
                          className="h-1.5 w-1.5 rounded-full"
                          style={{ backgroundColor: q.colorHex }}
                        />
                        {q.label} {q.count}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            );
          })()}

          {/* Tira semanal interactiva L–D + Tarjeta destacada "Entreno de hoy" */}
          {(() => {
            const daysList: Array<1 | 2 | 3 | 4 | 5 | 6 | 7> = [1, 2, 3, 4, 5, 6, 7];
            const sessionsByDay = new Map<number, PlannedWorkoutSession[]>();
            for (const s of activeMeso.sessions) {
              const arr = sessionsByDay.get(s.dayOfWeek) || [];
              arr.push(s);
              sessionsByDay.set(s.dayOfWeek, arr);
            }
            const focusSessions = sessionsByDay.get(selectedStripDay) || [];
            const isTodaySelected = selectedStripDay === todayDow;
            const isFocusCompleted = completedWeekDays.has(selectedStripDay);

            return (
              <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <CalendarDays className="h-4 w-4 text-slate-700" />
                    Tu Semana ({DAY_LABELS[todayDow].full})
                  </span>
                  <span className="text-[11px] font-mono text-slate-500">
                    {completedWeekDays.size} día{completedWeekDays.size === 1 ? '' : 's'} registrado
                    {completedWeekDays.size === 1 ? '' : 's'}
                  </span>
                </div>

                {/* Tira L M X J V S D */}
                <div className="grid grid-cols-7 gap-1">
                  {daysList.map((d) => {
                    const hasPlanned = (sessionsByDay.get(d) || []).length > 0;
                    const isDone = completedWeekDays.has(d);
                    const isToday = d === todayDow;
                    const isSelected = d === selectedStripDay;
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setSelectedStripDay(d)}
                        className={`rounded-xl py-2 px-1 flex flex-col items-center justify-center gap-1 border transition ${
                          isSelected
                            ? 'border-slate-900 bg-slate-900 text-white shadow-2xs'
                            : isToday
                              ? 'border-emerald-500 bg-emerald-50/70 text-emerald-950'
                              : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                        }`}
                      >
                        <span className="text-[10px] font-mono font-bold uppercase">
                          {DAY_LABELS[d].short.slice(0, 3)}
                        </span>
                        <div className="h-4 flex items-center justify-center">
                          {isDone ? (
                            <span
                              className={`h-4 w-4 rounded-full inline-flex items-center justify-center ${
                                isSelected
                                  ? 'bg-emerald-400 text-slate-950'
                                  : 'bg-emerald-600 text-white'
                              }`}
                              title="Entreno registrado esta semana"
                            >
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          ) : hasPlanned ? (
                            <span
                              className={`h-2 w-2 rounded-full ${
                                isSelected ? 'bg-amber-300' : 'bg-sky-600'
                              }`}
                              title="Sesión planificada"
                            />
                          ) : (
                            <span
                              className={`text-[10px] ${
                                isSelected ? 'text-slate-400' : 'text-slate-300'
                              }`}
                            >
                              ·
                            </span>
                          )}
                        </div>
                        {isToday && (
                          <span
                            className={`text-[8px] font-mono font-bold uppercase leading-none ${
                              isSelected ? 'text-emerald-300' : 'text-emerald-700'
                            }`}
                          >
                            HOY
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Tarjeta destacada del día seleccionado / HOY */}
                {focusSessions.length > 0 ? (
                  <div className="space-y-2">
                    {focusSessions.map((ses) => {
                      const resolvedSes = ses.exerciseIds
                        .map((id) => byId.get(id))
                        .filter((e): e is ExerciseItem => Boolean(e));
                      const minsSes = estimateSessionDurationMinutes(resolvedSes);
                      return (
                        <div
                          key={`today-${ses.id}`}
                          className="rounded-xl bg-slate-900 text-white p-3 space-y-2.5"
                        >
                          <div className="flex items-center justify-between gap-2.5">
                            <div className="min-w-0 flex-1 space-y-0.5">
                              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                <span className="text-emerald-400 font-bold uppercase">
                                  {isTodaySelected
                                    ? 'Entreno de hoy'
                                    : `Planificado · ${DAY_LABELS[selectedStripDay].full}`}
                                </span>
                                {isFocusCompleted && (
                                  <span className="rounded bg-emerald-500/20 text-emerald-300 px-1.5 py-0.5 font-semibold">
                                    ✓ Registrado
                                  </span>
                                )}
                              </div>
                              <div className="text-sm font-bold truncate">{ses.title}</div>
                              <div className="text-[11px] font-mono text-slate-300">
                                {resolvedSes.length} ejercicios · ~{minsSes} min
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              {resolvedSes.length > 0 && onLogSession && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onLogSession({
                                      sessionTitle: ses.title,
                                      durationMinutes: minsSes,
                                      category: resolvedSes.find((e) => e.category !== 'mobility_prehab')
                                        ?.category,
                                      highTendonLoad: resolvedSes.some((e) => e.highTendonLoad),
                                      exerciseEntries: resolvedSes.map((e) => ({
                                        exerciseId: e.id,
                                        title: formatExerciseTitle(e.name).shortTitle,
                                        completed: true,
                                      })),
                                    })
                                  }
                                  className="rounded-xl bg-white/10 text-white px-2.5 py-2 text-xs font-semibold hover:bg-white/20"
                                  title="Registrar sesión"
                                >
                                  <ClipboardCheck className="h-4 w-4" />
                                </button>
                              )}
                              {resolvedSes.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() => handleLaunchSessionTimer(ses)}
                                  className="rounded-xl bg-emerald-500 text-slate-950 px-3 py-2 text-xs font-bold inline-flex items-center gap-1 hover:bg-emerald-400"
                                >
                                  <Play className="h-3.5 w-3.5 fill-current" />
                                  Empezar
                                </button>
                              )}
                            </div>
                          </div>

                          {/* Calendario Flexible Crimpd+ en 1 toque */}
                          <div className="border-t border-white/15 pt-2 flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                            <div className="flex items-center gap-1">
                              <span className="text-slate-400 font-semibold mr-0.5">Mover:</span>
                              {([1, 2, 3, 4, 5, 6, 7] as const).map((targetD) => (
                                <button
                                  key={targetD}
                                  type="button"
                                  onClick={() => {
                                    if (targetD === ses.dayOfWeek) return;
                                    updateMeso(activeMeso.id, (m) => ({
                                      ...m,
                                      sessions: m.sessions
                                        .map((row) =>
                                          row.id === ses.id ? { ...row, dayOfWeek: targetD } : row
                                        )
                                        .sort((a, b) => a.dayOfWeek - b.dayOfWeek),
                                    }));
                                    setSelectedStripDay(targetD);
                                  }}
                                  className={`h-6 w-6 rounded-md font-mono font-bold transition ${
                                    targetD === ses.dayOfWeek
                                      ? 'bg-[#1d85e1] text-white'
                                      : 'bg-white/10 text-slate-200 hover:bg-white/20'
                                  }`}
                                  title={`Mover al ${DAY_LABELS[targetD].full}`}
                                >
                                  {DAY_LABELS[targetD].short}
                                </button>
                              ))}
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  const nextDay = (ses.dayOfWeek === 7 ? 1 : ses.dayOfWeek + 1) as
                                    | 1
                                    | 2
                                    | 3
                                    | 4
                                    | 5
                                    | 6
                                    | 7;
                                  updateMeso(activeMeso.id, (m) => ({
                                    ...m,
                                    sessions: m.sessions
                                      .map((row) =>
                                        row.id === ses.id ? { ...row, dayOfWeek: nextDay } : row
                                      )
                                      .sort((a, b) => a.dayOfWeek - b.dayOfWeek),
                                  }));
                                  setSelectedStripDay(nextDay);
                                }}
                                className="rounded-md bg-white/10 hover:bg-white/20 px-2 py-1 text-[10px] font-semibold text-sky-200"
                                title="Desplazar +1 día por lluvia o descanso"
                              >
                                +1 día
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  const cloneDay = (ses.dayOfWeek <= 4 ? ses.dayOfWeek + 3 : ses.dayOfWeek - 3) as
                                    | 1
                                    | 2
                                    | 3
                                    | 4
                                    | 5
                                    | 6
                                    | 7;
                                  const cloned: PlannedWorkoutSession = {
                                    ...ses,
                                    id: `ses_clone_${Date.now().toString(36)}`,
                                    dayOfWeek: cloneDay,
                                    completedIds: [],
                                  };
                                  updateMeso(activeMeso.id, (m) => ({
                                    ...m,
                                    sessions: [...m.sessions, cloned].sort(
                                      (a, b) => a.dayOfWeek - b.dayOfWeek
                                    ),
                                  }));
                                  setSelectedStripDay(cloneDay);
                                }}
                                className="rounded-md bg-white/10 hover:bg-white/20 px-2 py-1 text-[10px] font-semibold text-emerald-200"
                                title="Clonar esta sesión a otro día (+3 días)"
                              >
                                Clonar
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-2.5 flex items-center justify-between gap-2 text-xs text-slate-600">
                    <span>
                      <strong>
                        {isTodaySelected
                          ? 'Hoy es día de descanso'
                          : `${DAY_LABELS[selectedStripDay].full}: descanso`}
                      </strong>
                      {isFocusCompleted
                        ? ' · Ya registraste actividad este día ✓'
                        : ' · Puedes mover cualquier sesión a este día con su selector.'}
                    </span>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Acciones rápidas para crear planes o añadir sesiones */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                setShowWizard((s) => !s);
                setShowReadyList(false);
              }}
              className="rounded-xl bg-slate-900 text-white px-3 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs hover:bg-slate-800"
            >
              <Wand2 className="h-4 w-4 text-emerald-400" />
              Crear Mi Plan
            </button>
            <button
              type="button"
              onClick={() => {
                setShowReadyList((s) => !s);
                setShowWizard(false);
              }}
              className="rounded-xl border border-slate-300 bg-white text-slate-800 px-3 py-2.5 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:border-slate-900"
            >
              <Zap className="h-4 w-4 text-amber-500" />
              Sesiones listas (1 toque)
            </button>
          </div>

          {/* Asistente mejorado de creación de planes (4, 8 o 12 semanas con descargas) */}
          {showWizard && (
            <div className="rounded-xl border-2 border-slate-900 bg-white p-4 space-y-3.5 text-xs shadow-sm">
              <div className="flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-900 text-sm">Crear Plan Multi-Semana</span>
                  <p className="text-[11px] text-slate-500">
                    Incluye fases progresivas, descargas automáticas y filtro de lesiones activas.
                  </p>
                </div>
                <button type="button" onClick={() => setShowWizard(false)} className="text-slate-400 p-1">
                  <X className="h-4 w-4" />
                </button>
              </div>

              <label className="block space-y-1">
                <span className="font-semibold text-slate-700">Nombre del plan (opcional)</span>
                <input
                  type="text"
                  placeholder="Ej. Preparación viaje a Siurana 8 sem"
                  value={wizName}
                  onChange={(e) => setWizName(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs bg-white"
                />
              </label>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">1. Objetivo principal</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['all_around', 'Fuerza y escalada'],
                      ['fingers', 'Fuerza de dedos'],
                      ['boulder', 'Subir en bloque'],
                      ['routes', 'Subir en vías'],
                      ['gym_strength', 'Gym sin pared'],
                      ['mobility', 'Movilidad y salud'],
                    ] as const
                  ).map(([g, label]) => (
                    <button
                      key={g}
                      type="button"
                      onClick={() => setWizGoal(g)}
                      className={`rounded-full px-3 py-1 font-medium border ${
                        wizGoal === g
                          ? 'border-slate-900 bg-slate-900 text-white'
                          : 'border-slate-200 bg-slate-50 text-slate-700'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">2. Duración del ciclo</div>
                  <div className="grid grid-cols-3 gap-1">
                    {([4, 8, 12] as const).map((w) => (
                      <button
                        key={w}
                        type="button"
                        onClick={() => setWizWeeks(w)}
                        className={`rounded-lg py-1.5 font-semibold border ${
                          wizWeeks === w
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {w} sem
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="font-semibold text-slate-700">Tiempo / sesión</div>
                  <div className="grid grid-cols-3 gap-1">
                    {([45, 60, 90] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setWizMinutes(m)}
                        className={`rounded-lg py-1.5 font-semibold border ${
                          wizMinutes === m
                            ? 'border-slate-900 bg-slate-900 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-700'
                        }`}
                      >
                        {m}m
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-slate-700">
                    3. Elige tus días exactos ({wizSelectedDays.length} días/sem)
                  </span>
                  <span className="text-[10px] text-slate-500">Deja ≥1 día entre sesiones duras</span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {([1, 2, 3, 4, 5, 6, 7] as const).map((d) => {
                    const active = wizSelectedDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleWizardDay(d)}
                        className={`rounded-lg py-2 text-xs font-mono font-bold border transition ${
                          active
                            ? 'border-emerald-600 bg-emerald-600 text-white'
                            : 'border-slate-200 bg-slate-50 text-slate-600'
                        }`}
                      >
                        {DAY_LABELS[d].short}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="font-semibold text-slate-700">4. Equipo disponible</div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      ['wall', 'Rocódromo / Pared'],
                      ['hangboard', 'Multipresa'],
                      ['weights', 'Pesas / Barra'],
                      ['home', 'Suelo / Casa'],
                    ] as const
                  ).map(([place, label]) => {
                    const active = wizPlaces.includes(place);
                    return (
                      <button
                        key={place}
                        type="button"
                        onClick={() => toggleWizardPlace(place)}
                        className={`rounded-full px-3 py-1 font-medium border ${
                          active
                            ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                            : 'border-slate-200 bg-white text-slate-600'
                        }`}
                      >
                        {active ? '✓ ' : ''}
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Vista previa de las fases antes de crear */}
              {wizardPreviewPlan && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div className="text-[11px] font-bold text-slate-900">
                    Vista previa de tu ciclo ({wizWeeks} semanas · {wizardPreviewPlan.mesocycles.length} fases)
                  </div>
                  <div className="space-y-1">
                    {wizardPreviewPlan.mesocycles.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between text-[11px] text-slate-700"
                      >
                        <span className={m.isDeload ? 'font-semibold text-indigo-800' : ''}>
                          {m.name}
                        </span>
                        <span className="font-mono text-slate-500">
                          {m.sessions.length} ses/sem
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="button"
                onClick={handleGenerateGuided}
                className="w-full rounded-xl bg-emerald-600 text-white py-2.5 text-xs font-bold hover:bg-emerald-700"
              >
                Crear y activar plan de {wizWeeks} semanas
              </button>
            </div>
          )}

          {/* Panel de 92 Rutinas Crimpd listas en 1 toque para añadir a cualquier día */}
          {showReadyList && (
            <div className="rounded-xl border border-slate-300 bg-white p-3.5 space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-slate-900">
                  Añadir rutina ({CRIMPD_ROUTINES.length}) al día:
                </span>
                <div className="flex items-center gap-2">
                  <select
                    value={readyDay}
                    onChange={(e) => setReadyDay(Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7)}
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                  >
                    {Object.entries(DAY_LABELS).map(([day, lbl]) => (
                      <option key={day} value={day}>
                        {lbl.full}
                      </option>
                    ))}
                  </select>
                  <button type="button" onClick={() => setShowReadyList(false)} className="text-slate-400 p-1">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <input
                type="text"
                value={routinePickerQuery}
                onChange={(e) => setRoutinePickerQuery(e.target.value)}
                placeholder="Buscar entre las 92 rutinas (Max Hangs, ARC, 4x4, Core...)"
                className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs"
              />

              <div className="grid grid-cols-1 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                {CRIMPD_ROUTINES.filter((rt) => {
                  const q = routinePickerQuery.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    rt.title.toLowerCase().includes(q) ||
                    rt.subtitle.toLowerCase().includes(q) ||
                    rt.energyTag.toLowerCase().includes(q)
                  );
                })
                  .slice(0, 24)
                  .map((rt) => {
                    const rec = getRecommendedProgressionForRoutine(rt, user, byId);
                    const prog =
                      rt.progressions?.find((p) => p.code === rec.recommendedCode) ||
                      rt.progressions?.[0];
                    const steps = prog?.stepsOverride || rt.steps;
                    const resolved = steps
                      .map((s) => byId.get(s.exerciseId))
                      .filter((e): e is ExerciseItem => Boolean(e));
                    const mins = estimateSessionDurationMinutes(resolved);
                    return (
                      <button
                        key={rt.id}
                        type="button"
                        onClick={() => {
                          const newSes: PlannedWorkoutSession = {
                            id: `ses_rt_${Date.now().toString(36)}`,
                            dayOfWeek: readyDay,
                            title: prog ? `${rt.title} (${prog.code})` : rt.title,
                            exerciseIds: resolved.map((e) => e.id),
                          };
                          updateMeso(activeMeso.id, (m) => ({
                            ...m,
                            sessions: [...m.sessions, newSes].sort(
                              (a, b) => a.dayOfWeek - b.dayOfWeek
                            ),
                          }));
                          setSelectedStripDay(readyDay);
                          setShowReadyList(false);
                        }}
                        className="text-left rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 flex items-center justify-between gap-2 hover:border-[#1d85e1]"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-slate-900 truncate">
                            {rt.title}
                          </div>
                          <div className="text-[11px] text-slate-500 truncate">{rt.subtitle}</div>
                        </div>
                        <span className="shrink-0 font-mono text-[10px] font-bold text-[#0e4a80] bg-sky-50 border border-sky-200 rounded px-1.5 py-0.5">
                          Niv.{rec.recommendedCode} · {mins}m
                        </span>
                      </button>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Cabecera limpia de la semana activa */}
          <div className="flex items-center justify-between px-0.5">
            <div className="min-w-0">
              <div className="text-xs font-bold text-slate-900 truncate">{activePlan.name}</div>
              <div className="text-[11px] text-slate-500">
                {activeMeso.name} · {activeMeso.sessions.length} sesiones/sem
              </div>
            </div>
            <button
              type="button"
              onClick={() => setShowNewSession((s) => !s)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-800 inline-flex items-center gap-1 shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Día vacío
            </button>
          </div>

          {showNewSession && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2.5 text-xs">
              <div className="font-bold text-slate-900">Añadir día de entreno</div>
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={newSessionDay}
                  onChange={(e) => setNewSessionDay(Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7)}
                  className="rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                >
                  {Object.entries(DAY_LABELS).map(([day, lbl]) => (
                    <option key={day} value={day}>
                      {lbl.full}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  placeholder="Nombre (ej. Bloque + Core)"
                  value={newSessionTitle}
                  onChange={(e) => setNewSessionTitle(e.target.value)}
                  className="col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowNewSession(false)} className="px-2.5 py-1 text-slate-600">
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={handleAddEmptySession}
                  className="rounded-lg bg-slate-900 text-white px-3 py-1 font-semibold"
                >
                  Crear día
                </button>
              </div>
            </div>
          )}

          {/* Aviso semanal 48h tendón */}
          {weeklyWarnings.map((w, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-amber-300 bg-amber-50 p-3 flex items-start gap-2 text-xs text-amber-950"
            >
              <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              <div>
                <div className="font-bold">Margen tendinoso &lt;48h en la semana</div>
                <p className="text-[11px] text-amber-900 mt-0.5">{w.detail}</p>
              </div>
            </div>
          ))}

          {/* Tarjetas de sesión */}
          <div className="space-y-3">
            {activeMeso.sessions.map((session) => {
              const resolved = session.exerciseIds
                .map((id) => byId.get(id))
                .filter((x): x is ExerciseItem => Boolean(x));
              const missingIds = session.exerciseIds.filter((id) => !byId.has(id));
              const totalMinutes = estimateSessionDurationMinutes(resolved);
              const warnings = validateSession(session.exerciseIds, byId, user.activeInjuries);
              const isTarget = session.id === activeSessionId;
              const hasWarmupWarning = warnings.some((w) => w.code === 'missing_warmup_high_tendon');
              const canAutoSort = warnings.some((w) => w.canAutoFixOrder);
              const completedIds = session.completedIds ?? [];
              const completedCount = resolved.filter((e) => completedIds.includes(e.id)).length;

              return (
                <div
                  key={session.id}
                  className={`rounded-xl border bg-white overflow-hidden ${
                    isTarget ? 'border-slate-900 shadow-xs' : 'border-slate-200'
                  }`}
                >
                  <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0 flex-1">
                        <select
                          value={session.dayOfWeek}
                          onChange={(e) =>
                            updateSession(activeMeso.id, session.id, (s) => ({
                              ...s,
                              dayOfWeek: Number(e.target.value) as 1 | 2 | 3 | 4 | 5 | 6 | 7,
                            }))
                          }
                          aria-label="Día de la sesión"
                          className="rounded-md border border-slate-300 bg-white px-2 py-1 text-[11px] font-mono font-bold text-slate-900 shrink-0"
                        >
                          {Object.entries(DAY_LABELS).map(([day, lbl]) => (
                            <option key={day} value={day}>
                              {lbl.full}
                            </option>
                          ))}
                        </select>
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-slate-900 truncate">{session.title}</div>
                          <div className="text-[11px] font-mono text-slate-500 truncate">
                            {resolved.length} ej · ~{totalMinutes} min
                            {completedCount > 0 && ` · ${completedCount}/${resolved.length} hechos`}
                          </div>
                        </div>
                      </div>
                      {activeMeso.sessions.length > 1 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateMeso(activeMeso.id, (m) => ({
                              ...m,
                              sessions: m.sessions.filter((s) => s.id !== session.id),
                            }))
                          }
                          className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 shrink-0"
                          aria-label="Eliminar sesión"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {completedCount > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSession(activeMeso.id, session.id, (s) => ({
                              ...s,
                              completedIds: [],
                            }))
                          }
                          className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600"
                          title="Reiniciar checks"
                        >
                          <RotateCcw className="h-3.5 w-3.5" />
                        </button>
                      )}
                      {resolved.length > 0 && onSaveSessionAsRoutine && (
                        <button
                          type="button"
                          onClick={() => {
                            onSaveSessionAsRoutine(session);
                            setSavedRoutineSessionId(session.id);
                            window.setTimeout(() => {
                              setSavedRoutineSessionId((cur) => (cur === session.id ? null : cur));
                            }, 2500);
                          }}
                          className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                            savedRoutineSessionId === session.id
                              ? 'border-emerald-600 bg-emerald-50 text-emerald-900'
                              : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-100'
                          }`}
                          title="Guardar esta sesión en Entrenos → Mis Rutinas"
                        >
                          {savedRoutineSessionId === session.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-emerald-700" />
                              Guardada
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="h-3.5 w-3.5 text-slate-600" />
                              Guardar
                            </>
                          )}
                        </button>
                      )}
                      {resolved.length > 0 && onLogSession && (
                        <button
                          type="button"
                          onClick={() =>
                            onLogSession({
                              sessionTitle: session.title,
                              durationMinutes: totalMinutes,
                              category: resolved.find((e) => e.category !== 'mobility_prehab')?.category,
                              highTendonLoad: resolved.some((e) => e.highTendonLoad),
                              exerciseEntries: resolved.map((e) => ({
                                exerciseId: e.id,
                                title: formatExerciseTitle(e.name).shortTitle,
                                completed: completedIds.length > 0 ? completedIds.includes(e.id) : true,
                              })),
                            })
                          }
                          className="rounded-lg border border-slate-300 bg-white text-slate-800 px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 hover:bg-slate-100"
                          title="Registrar sesión completada"
                        >
                          <ClipboardCheck className="h-3.5 w-3.5 text-emerald-700" />
                          Registrar
                        </button>
                      )}
                      {resolved.length > 0 && (
                        <button
                          type="button"
                          onClick={() => handleLaunchSessionTimer(session)}
                          className="ml-auto rounded-lg bg-emerald-600 text-white px-3 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-emerald-700"
                        >
                          <Play className="h-3 w-3 fill-current" />
                          Entrenar
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Avisos fisiológicos */}
                  {warnings.length > 0 && (
                    <div className="px-3.5 py-2.5 bg-slate-50/70 border-b border-slate-200 space-y-2">
                      {warnings.map((w) => (
                        <div
                          key={w.code}
                          className={`rounded-lg border p-2 text-[11px] ${
                            w.severity === 'critical'
                              ? 'border-red-300 bg-red-50 text-red-900'
                              : 'border-amber-300 bg-amber-50 text-amber-950'
                          }`}
                        >
                          <div className="font-bold flex items-center gap-1">
                            <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                            {w.title}
                          </div>
                          <p className="mt-0.5 opacity-90">{w.detail}</p>
                        </div>
                      ))}

                      <div className="flex flex-wrap gap-1.5">
                        {hasWarmupWarning &&
                          !session.exerciseIds.includes('mob_warmup_progressive_100moves') && (
                            <button
                              type="button"
                              onClick={() =>
                                updateSession(activeMeso.id, session.id, (s) => ({
                                  ...s,
                                  exerciseIds: ['mob_warmup_progressive_100moves', ...s.exerciseIds],
                                }))
                              }
                              className="rounded-lg border border-slate-900 bg-slate-900 text-white px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                            >
                              <Plus className="h-3 w-3" />
                              Añadir calentamiento
                            </button>
                          )}
                        {canAutoSort && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSession(activeMeso.id, session.id, (s) => ({
                                ...s,
                                exerciseIds: sortSessionPhysiologically(s.exerciseIds, byId),
                              }))
                            }
                            className="rounded-lg border border-slate-300 bg-white text-slate-800 px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                          >
                            <Sparkles className="h-3 w-3" />
                            Ordenar bien
                          </button>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Lista limpia de ejercicios: Check + Título/Carga + Solo 2 botones táctiles (⏱ y ⋯) */}
                  <div className="divide-y divide-slate-100">
                    {missingIds.map((missingId) => (
                      <div
                        key={`missing:${session.id}:${missingId}`}
                        className="px-3.5 py-2.5 bg-amber-50/70 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-semibold text-amber-950">Ejercicio no disponible en el catálogo</div>
                          <div className="text-[11px] font-mono text-amber-800 truncate">
                            Referencia guardada: {missingId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateSession(activeMeso.id, session.id, (s) => ({
                              ...s,
                              exerciseIds: s.exerciseIds.filter((x) => x !== missingId),
                            }))
                          }
                          className="shrink-0 rounded-lg border border-amber-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                    {resolved.map((ex, idx) => {
                      const load = computeExerciseLoad(ex, user);
                      const slotMeta = getSlotBadgeLabel(ex);
                      const theme = getCategoryVisualTheme(ex.category);
                      const { shortTitle } = formatExerciseTitle(ex.name);
                      const isDone = completedIds.includes(ex.id);
                      const customNote = session.overrides?.[ex.id]?.customPrescription;
                      const rowKey = `${session.id}:${ex.id}:${idx}`;
                      const isExpanded = expandedRowKey === rowKey;
                      const liveAdvice = computeLiveProgressionAdvice(ex, workoutLogs, user.bodyWeightKg);

                      return (
                        <div key={rowKey} className="px-3.5 py-2.5 space-y-2">
                          <div className="flex items-center gap-2.5">
                            <button
                              type="button"
                              onClick={() => toggleCompletedExercise(activeMeso.id, session.id, ex.id)}
                              className={`shrink-0 rounded-full p-0.5 ${
                                isDone ? 'text-emerald-600' : 'text-slate-300 hover:text-slate-600'
                              }`}
                              aria-label={isDone ? 'Desmarcar ejercicio' : 'Marcar como hecho'}
                            >
                              {isDone ? (
                                <CheckCircle2 className="h-5 w-5" />
                              ) : (
                                <Circle className="h-5 w-5" />
                              )}
                            </button>

                            <div
                              className="flex-1 min-w-0 cursor-pointer"
                              onClick={() => onSelectExercise(ex)}
                            >
                              <div className="flex items-center gap-1.5">
                                <span className={`h-2 w-2 rounded-full shrink-0 ${theme.dotClass}`} />
                                <span className="text-[10px] font-mono text-slate-500 uppercase shrink-0">
                                  {slotMeta.label}
                                </span>
                                <div
                                  className={`text-xs font-semibold truncate ${
                                    isDone ? 'line-through text-slate-400' : 'text-slate-900'
                                  }`}
                                >
                                  {shortTitle}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono text-slate-600 mt-0.5">
                                <span className="truncate">
                                  {customNote ? (
                                    <span className="text-sky-800 font-semibold">{customNote}</span>
                                  ) : (
                                    load.headline
                                  )}
                                </span>
                                {liveAdvice.action !== 'baseline' && liveAdvice.action !== 'routine' && (
                                  <span
                                    className={`rounded border px-1.5 py-0 text-[9px] font-sans font-bold shrink-0 ${getProgressionBadgeClasses(
                                      liveAdvice.action
                                    )}`}
                                    title={`${liveAdvice.deltaSummary} · ${liveAdvice.rationale}`}
                                  >
                                    {liveAdvice.badgeLabel}: {liveAdvice.deltaSummary}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  onOpenTimer(ex.timerPreset, shortTitle, customNote || load.headline)
                                }
                                className="rounded-lg border border-slate-200 p-2 text-slate-700 hover:bg-slate-50"
                                aria-label="Cronómetro"
                              >
                                <Timer className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setExpandedRowKey(isExpanded ? null : rowKey)}
                                className={`rounded-lg border p-2 ${
                                  isExpanded
                                    ? 'border-slate-900 bg-slate-900 text-white'
                                    : 'border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                                aria-label="Más opciones"
                              >
                                <MoreHorizontal className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Barra de acciones expandible limpia */}
                          {isExpanded && (
                            <div className="pl-7 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                onClick={() => {
                                  setSwapTarget({
                                    sessionId: session.id,
                                    exerciseIndex: idx,
                                    exercise: ex,
                                  });
                                  setExpandedRowKey(null);
                                }}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 inline-flex items-center gap-1"
                              >
                                <RefreshCw className="h-3 w-3" />
                                Cambiar similar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setEditingNote({
                                    sessionId: session.id,
                                    exerciseId: ex.id,
                                    value: customNote || load.headline,
                                  })
                                }
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-slate-800 inline-flex items-center gap-1"
                              >
                                <Pencil className="h-3 w-3" />
                                Editar series/kg
                              </button>
                              <button
                                type="button"
                                onClick={() => moveExercise(activeMeso.id, session.id, idx, -1)}
                                disabled={idx === 0}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-30 inline-flex items-center gap-1"
                              >
                                <ArrowUp className="h-3 w-3" />
                                Subir
                              </button>
                              <button
                                type="button"
                                onClick={() => moveExercise(activeMeso.id, session.id, idx, 1)}
                                disabled={idx === resolved.length - 1}
                                className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-medium text-slate-700 disabled:opacity-30 inline-flex items-center gap-1"
                              >
                                <ArrowDown className="h-3 w-3" />
                                Bajar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  updateSession(activeMeso.id, session.id, (s) => ({
                                    ...s,
                                    exerciseIds: s.exerciseIds.filter((_, i) => i !== idx),
                                  }));
                                  setExpandedRowKey(null);
                                }}
                                className="rounded-lg border border-red-200 bg-red-50 px-2.5 py-1 text-[11px] font-medium text-red-700 inline-flex items-center gap-1"
                              >
                                <Trash2 className="h-3 w-3" />
                                Quitar
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Barra inferior de receta en 4 bloques + buscador múltiple */}
                  <div className="px-3 py-2.5 bg-slate-50 border-t border-slate-200 flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        ['warmup', '+ Calentar'],
                        ['main_climb', '+ Escalada/Dedos'],
                        ['strength_core', '+ Fuerza/Core'],
                        ['cooldown_mobility', '+ Estirar'],
                      ] as const
                    ).map(([slot, label]) => (
                      <button
                        key={slot}
                        type="button"
                        onClick={() => {
                          setSlotSubFocus('all');
                          setSlotShowAllVariants(false);
                          setSlotPicker({ sessionId: session.id, slot });
                        }}
                        className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:border-slate-900"
                      >
                        {label}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setMultiQuery('');
                        setMultiPickerSessionId(session.id);
                      }}
                      className="rounded-full border border-slate-900 bg-slate-900 text-white px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 ml-auto"
                    >
                      <Search className="h-3 w-3" />
                      Elegir varios
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Modal: Editar nota/series personalizada */}
      {editingNote && activeMeso && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-sm rounded-t-2xl sm:rounded-2xl p-4 space-y-3 safe-bottom">
            <div className="text-xs font-bold text-slate-900">Personalizar series o peso en esta sesión</div>
            <input
              type="text"
              value={editingNote.value}
              onChange={(e) => setEditingNote({ ...editingNote, value: e.target.value })}
              placeholder="Ej. 4×5 con +12 kg"
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-mono"
            />
            <div className="flex justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  updateSession(activeMeso.id, editingNote.sessionId, (s) => {
                    const nextOverrides = { ...(s.overrides || {}) };
                    delete nextOverrides[editingNote.exerciseId];
                    return { ...s, overrides: nextOverrides };
                  });
                  setEditingNote(null);
                }}
                className="text-xs text-slate-500 underline"
              >
                Restaurar automático
              </button>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingNote(null)}
                  className="px-3 py-1.5 text-xs text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  onClick={() => {
                    updateSession(activeMeso.id, editingNote.sessionId, (s) => ({
                      ...s,
                      overrides: {
                        ...(s.overrides || {}),
                        [editingNote.exerciseId]: { customPrescription: editingNote.value.trim() },
                      },
                    }));
                    setEditingNote(null);
                  }}
                  className="rounded-lg bg-slate-900 text-white px-3.5 py-1.5 text-xs font-semibold"
                >
                  Guardar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Elegir varios ejercicios rápido desde el catálogo */}
      {multiPickerSessionId && activeMeso && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[88vh] flex flex-col overflow-hidden safe-bottom">
            <div className="px-4 py-3 border-b border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900">Añadir varios ejercicios</h3>
                <button
                  type="button"
                  onClick={() => setMultiPickerSessionId(null)}
                  className="rounded-lg bg-slate-900 text-white px-3 py-1 text-xs font-semibold"
                >
                  Listo
                </button>
              </div>
              <div className="relative">
                <Search className="h-4 w-4 text-slate-400 absolute left-3 top-2" />
                <input
                  type="text"
                  placeholder="Buscar en los 234 ejercicios..."
                  value={multiQuery}
                  onChange={(e) => setMultiQuery(e.target.value)}
                  className="w-full rounded-lg border border-slate-300 pl-9 pr-3 py-1.5 text-xs"
                />
              </div>
            </div>
            <div className="flex-1 overflow-y-auto p-3 space-y-1.5">
              {multiCandidates.map((ex) => {
                const ses = activeMeso.sessions.find((s) => s.id === multiPickerSessionId);
                const added = ses?.exerciseIds.includes(ex.id) ?? false;
                const { shortTitle } = formatExerciseTitle(ex.name);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      updateSession(activeMeso.id, multiPickerSessionId, (s) => ({
                        ...s,
                        exerciseIds: added
                          ? s.exerciseIds.filter((x) => x !== ex.id)
                          : sortSessionPhysiologically([...s.exerciseIds, ex.id], byId),
                      }));
                    }}
                    className={`w-full text-left rounded-xl border px-3 py-2.5 flex items-center justify-between gap-2 ${
                      added ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900 truncate">{shortTitle}</div>
                      <div className="text-[11px] text-slate-500 truncate">{ex.primaryMuscles.slice(0, 2).join(' · ')}</div>
                    </div>
                    {added ? (
                      <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Plus className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Añadir ejercicio por bloque guiado (4 huecos) */}
      {slotPicker && activeMeso && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[85vh] flex flex-col overflow-hidden safe-bottom">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  {slotPicker.slot === 'warmup' && '1. Elegir Calentamiento'}
                  {slotPicker.slot === 'main_climb' && '2. Bloque Principal (Escalada / Dedos)'}
                  {slotPicker.slot === 'strength_core' && '3. Fuerza, Core o Prevención'}
                  {slotPicker.slot === 'cooldown_mobility' && '4. Movilidad / Estiramiento Final'}
                </h3>
                <p className="text-[11px] text-slate-500">Se colocará automáticamente en su orden correcto</p>
              </div>
              <button
                type="button"
                onClick={() => setSlotPicker(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {slotPicker.slot === 'main_climb' && (
              <div className="px-4 py-2 border-b border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['all', 'Todos'],
                    ['fingers', 'Dedos'],
                    ['power', 'Bloque/Potencia'],
                    ['endurance', 'Resistencia'],
                    ['technique', 'Pies/Técnica'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSlotSubFocus(id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
                      slotSubFocus === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            {slotPicker.slot === 'strength_core' && (
              <div className="px-4 py-2 border-b border-slate-100 flex gap-1.5 overflow-x-auto no-scrollbar">
                {(
                  [
                    ['all', 'Todos'],
                    ['pull_push', 'Dominadas/Empuje'],
                    ['core', 'Core'],
                    ['legs', 'Pierna'],
                    ['prehab', 'Prevención'],
                  ] as const
                ).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSlotSubFocus(id)}
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[11px] font-medium border ${
                      slotSubFocus === id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
            )}

            <div className="px-4 py-2 bg-slate-50 border-b border-slate-100 flex items-center justify-between text-[11px]">
              <span className="text-slate-600">
                {slotShowAllVariants ? `Todas las variantes (${slotCandidates.length})` : `Esenciales (${slotCandidates.length})`}
              </span>
              <button
                type="button"
                onClick={() => setSlotShowAllVariants((v) => !v)}
                className="font-semibold text-slate-900 underline"
              >
                {slotShowAllVariants ? 'Ver solo esenciales' : 'Ver todas las variantes'}
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {slotCandidates.map((ex) => {
                const ses = activeMeso.sessions.find((s) => s.id === slotPicker.sessionId);
                const alreadyIn = ses?.exerciseIds.includes(ex.id) ?? false;
                const load = computeExerciseLoad(ex, user);
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      updateSession(activeMeso.id, slotPicker.sessionId, (s) => {
                        const nextIds = alreadyIn
                          ? s.exerciseIds.filter((x) => x !== ex.id)
                          : sortSessionPhysiologically([...s.exerciseIds, ex.id], byId);
                        return { ...s, exerciseIds: nextIds };
                      });
                    }}
                    className={`w-full text-left rounded-xl border p-3 flex items-center justify-between gap-2 ${
                      alreadyIn ? 'border-emerald-600 bg-emerald-50' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        {formatExerciseTitle(ex.name).shortTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{ex.shortSummary}</div>
                      <div className="text-[11px] font-mono text-slate-700 mt-0.5">{load.headline}</div>
                    </div>
                    {alreadyIn ? (
                      <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Plus className="h-4 w-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Modal: Cambiar por otro parecido */}
      {swapTarget && activeMeso && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
          <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl max-h-[80vh] flex flex-col overflow-hidden safe-bottom">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="min-w-0 pr-2">
                <div className="text-[11px] font-mono text-slate-500">CAMBIAR EJERCICIO</div>
                <h3 className="text-xs font-bold text-slate-900 truncate">{swapTarget.exercise.name}</h3>
              </div>
              <button
                type="button"
                onClick={() => setSwapTarget(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-3 space-y-2">
              {swapCandidates.length === 0 ? (
                <p className="text-xs text-slate-500 p-4 text-center">
                  No hay alternativas disponibles fuera de tu sesión actual.
                </p>
              ) : (
                swapCandidates.map((alt) => {
                  const load = computeExerciseLoad(alt, user);
                  return (
                    <button
                      key={alt.id}
                      type="button"
                      onClick={() => {
                        updateSession(activeMeso.id, swapTarget.sessionId, (s) => {
                          const next = [...s.exerciseIds];
                          next[swapTarget.exerciseIndex] = alt.id;
                          return { ...s, exerciseIds: next };
                        });
                        setSwapTarget(null);
                      }}
                      className="w-full text-left rounded-xl border border-slate-200 bg-white p-3 hover:border-slate-900 space-y-1"
                    >
                      <div className="text-xs font-semibold text-slate-900">
                        {formatExerciseTitle(alt.name).shortTitle}
                      </div>
                      <div className="text-[11px] text-slate-500 line-clamp-1">{alt.shortSummary}</div>
                      <div className="flex items-center justify-between text-[11px] font-mono text-slate-700">
                        <span>{load.headline}</span>
                        <span>{alt.primaryMuscles.slice(0, 2).join(' · ')}</span>
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

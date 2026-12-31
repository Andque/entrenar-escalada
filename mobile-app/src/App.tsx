import { useEffect, useMemo, useState } from 'react';
import { Activity, ClipboardList, Compass, Dumbbell, RefreshCw, Scale, Timer } from 'lucide-react';
import ejerciciosJson from './data/generated/ejercicios.json';
import taxonomiaJson from './data/generated/taxonomia_ejercicios.json';
import fuentesJson from './data/generated/fuentes.json';
import reglasLesionesJson from './data/generated/reglas_lesiones.json';
import type {
  BenchmarkHistoryEntry,
  ClimbingSendEntry,
  ExerciseItem,
  InjuryId,
  InjuryRule,
  MacrocyclePlanMobile,
  MacrocycleTemplateType,
  MasterPlanData,
  MasterPlanSession,
  PlannedWorkoutSession,
  SavedExerciseLoadOverride,
  SourceItem,
  TaxonomyData,
  TimerPreset,
  TimerQueueItem,
  UserBenchmarksState,
  WeeklyCheckIn,
  WorkoutLogEntry,
} from './types.ts';
import { computeExerciseLoad, getDefaultBenchmarks } from './lib/loadCalculator.ts';
import {
  getAutoregulationCueForExercise,
  getRecommendedProgressionForRoutine,
} from './lib/assessmentEngine.ts';
import {
  createMacrocycleFromTemplate,
  estimateSessionDurationMinutes,
} from './lib/planEngine.ts';
import { formatExerciseTitle } from './lib/displayHelpers.ts';
import {
  buildCustomRoutineFromSession,
  type CrimpdRoutineDef,
} from './lib/crimpdLibrary.ts';
import {
  getCurrentWeekCompletedDays,
  getTodayDayOfWeek,
} from './lib/logbookEngine.ts';
import {
  adaptMasterPlanSessionToTimerQueue,
  buildMobileSyncBundle,
  detectCurrentMasterPlanWeek,
  extractShortBlockLoadHint,
  inferCategoryFromMasterSession,
  mergeIncomingSyncBundle,
  resolveTimerFinishedMetadata,
  type MasterSessionTimerMeta,
} from './lib/syncEngine.ts';
import { formatSignedKg, parseLoadKg } from './lib/progressionEngine.ts';
import { CatalogView } from './components/CatalogView.tsx';
import { CoachView } from './components/CoachView.tsx';
import { SessionView } from './components/SessionView.tsx';
import { LogbookView } from './components/LogbookView.tsx';
import { ExerciseDetailModal } from './components/ExerciseDetailModal.tsx';
import { RoutineDetailModal } from './components/RoutineDetailModal.tsx';
import { MarksDrawer } from './components/MarksDrawer.tsx';
import { QuickTimerDrawer } from './components/QuickTimerDrawer.tsx';
import { WorkoutLogModal, type LogDraftSeed } from './components/WorkoutLogModal.tsx';
import { LevelAssessmentModal } from './components/LevelAssessmentModal.tsx';
import { SendLogModal } from './components/SendLogModal.tsx';
import { CoachSyncModal } from './components/CoachSyncModal.tsx';
import { WeeklyCheckInModal } from './components/WeeklyCheckInModal.tsx';

type MainTab = 'coach' | 'catalog' | 'session' | 'logbook';

const STORAGE_KEYS = {
  user: 'atlas_user_benchmarks_v1',
  favorites: 'atlas_favorites_v1',
  legacySession: 'atlas_session_ids_v1',
  plans: 'atlas_macrocycle_plans_v1',
  activePlanId: 'atlas_active_plan_id_v1',
  activeSessionId: 'atlas_active_session_id_v1',
  levels: 'atlas_progression_levels_v1',
  workoutLogs: 'atlas_workout_logs_v1',
  benchmarkHistory: 'atlas_benchmark_history_v1',
  customRoutines: 'atlas_custom_routines_v1',
  loadOverrides: 'atlas_load_overrides_v1',
  climbingSends: 'atlas_climbing_sends_v1',
  weeklyCheckIns: 'atlas_weekly_checkins_v1',
  masterPlan: 'atlas_master_plan_v1',
  masterPlanSelectedWeek: 'atlas_master_plan_selected_week_v1',
  lanSyncUrl: 'atlas_sync_lan_url_v1',
  lanSyncToken: 'atlas_sync_lan_token_v1',
  githubSyncRepo: 'atlas_github_sync_repo_v1',
  githubSyncToken: 'atlas_github_sync_token_v1',
};

function readStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

const DEFAULT_TIMER_PRESET: TimerPreset = {
  mode: 'hang_repeaters',
  prepSeconds: 5,
  sets: 5,
  repsPerSet: 6,
  workSeconds: 7,
  restBetweenRepsSeconds: 3,
  restBetweenSetsSeconds: 180,
};

function initMacrocyclePlans(): MacrocyclePlanMobile[] {
  const saved = readStorage<MacrocyclePlanMobile[] | null>(STORAGE_KEYS.plans, null);
  if (Array.isArray(saved)) return saved;
  const starter = createMacrocycleFromTemplate('linear_4321');
  const legacyIds = readStorage<string[]>(STORAGE_KEYS.legacySession, []);
  if (legacyIds.length > 0 && starter.mesocycles[0]?.sessions[0]) {
    starter.mesocycles[0].sessions[0].exerciseIds = Array.from(
      new Set([...starter.mesocycles[0].sessions[0].exerciseIds, ...legacyIds])
    );
  }
  return [starter];
}

export function App() {
  const exercises = ejerciciosJson as ExerciseItem[];
  const taxonomy = taxonomiaJson as TaxonomyData;
  const sources = fuentesJson as SourceItem[];
  const injuryRules = reglasLesionesJson as unknown as Record<InjuryId, InjuryRule>;

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const sourcesMap = useMemo(
    () => Object.fromEntries(sources.map((s) => [s.id, s])),
    [sources]
  );

  const [tab, setTab] = useState<MainTab>('catalog');
  const [user, setUser] = useState<UserBenchmarksState>(() => {
    const defaults = getDefaultBenchmarks();
    const saved = readStorage<Partial<UserBenchmarksState> | null>(STORAGE_KEYS.user, null);
    if (!saved) return defaults;
    return {
      ...defaults,
      ...saved,
      schemaVersion: 2,
      activeInjuries: Array.isArray(saved.activeInjuries)
        ? saved.activeInjuries
        : defaults.activeInjuries,
      equipment: Array.isArray(saved.equipment) ? saved.equipment : defaults.equipment,
    };
  });
  const [favorites, setFavorites] = useState<string[]>(() =>
    readStorage(STORAGE_KEYS.favorites, [])
  );
  const [plans, setPlans] = useState<MacrocyclePlanMobile[]>(initMacrocyclePlans);
  const [activePlanId, setActivePlanId] = useState<string>(() =>
    readStorage(STORAGE_KEYS.activePlanId, '')
  );
  const [activeSessionId, setActiveSessionId] = useState<string>(() =>
    readStorage(STORAGE_KEYS.activeSessionId, '')
  );
  const [stepLevels, setStepLevels] = useState<Record<string, number>>(() =>
    readStorage(STORAGE_KEYS.levels, {})
  );
  const [workoutLogs, setWorkoutLogs] = useState<WorkoutLogEntry[]>(() =>
    readStorage(STORAGE_KEYS.workoutLogs, [])
  );
  const [benchmarkHistory, setBenchmarkHistory] = useState<BenchmarkHistoryEntry[]>(() =>
    readStorage(STORAGE_KEYS.benchmarkHistory, [])
  );
  const [customRoutines, setCustomRoutines] = useState<CrimpdRoutineDef[]>(() =>
    readStorage(STORAGE_KEYS.customRoutines, [])
  );
  const [loadOverrides, setLoadOverrides] = useState<Record<string, SavedExerciseLoadOverride>>(() =>
    readStorage(STORAGE_KEYS.loadOverrides, {})
  );
  const [climbingSends, setClimbingSends] = useState<ClimbingSendEntry[]>(() =>
    readStorage(STORAGE_KEYS.climbingSends, [])
  );
  const [weeklyCheckIns, setWeeklyCheckIns] = useState<WeeklyCheckIn[]>(() =>
    readStorage(STORAGE_KEYS.weeklyCheckIns, [])
  );
  const [masterPlan, setMasterPlan] = useState<MasterPlanData | null>(() =>
    readStorage<MasterPlanData | null>(STORAGE_KEYS.masterPlan, null)
  );
  const [masterPlanSelectedWeek, setMasterPlanSelectedWeek] = useState<number>(() => {
    const saved = readStorage<number | null>(STORAGE_KEYS.masterPlanSelectedWeek, null);
    if (typeof saved === 'number' && Number.isFinite(saved) && saved >= 1) return Math.round(saved);
    const savedPlan = readStorage<MasterPlanData | null>(STORAGE_KEYS.masterPlan, null);
    return detectCurrentMasterPlanWeek(savedPlan);
  });
  const [lanSyncUrl, setLanSyncUrl] = useState<string>(() =>
    readStorage(STORAGE_KEYS.lanSyncUrl, 'http://192.168.1.50:3001')
  );
  const [lanSyncToken, setLanSyncToken] = useState<string>(() =>
    readStorage(STORAGE_KEYS.lanSyncToken, '')
  );
  const [githubSyncRepo, setGithubSyncRepo] = useState<string>(() =>
    readStorage(STORAGE_KEYS.githubSyncRepo, '')
  );
  const [githubSyncToken, setGithubSyncToken] = useState<string>(() =>
    readStorage(STORAGE_KEYS.githubSyncToken, '')
  );
  const [sendToast, setSendToast] = useState<string | null>(null);

  const [activeRoutine, setActiveRoutine] = useState<CrimpdRoutineDef | null>(null);
  const [activeExercise, setActiveExercise] = useState<ExerciseItem | null>(null);
  const [marksOpen, setMarksOpen] = useState(false);
  const [sendModalOpen, setSendModalOpen] = useState(false);
  const [syncModalOpen, setSyncModalOpen] = useState(false);
  const [checkInModalOpen, setCheckInModalOpen] = useState(false);
  const [assessmentOpen, setAssessmentOpen] = useState<boolean>(() => {
    const savedUser = readStorage(STORAGE_KEYS.user, getDefaultBenchmarks());
    return !savedUser.assessment?.completedAt && !savedUser.assessment?.skippedAt;
  });
  const [logSeed, setLogSeed] = useState<LogDraftSeed | null>(null);
  const [openWizardSignal, setOpenWizardSignal] = useState(0);

  const [timerState, setTimerState] = useState<{
    open: boolean;
    preset: TimerPreset;
    title: string;
    sessionTitle?: string;
    loadLabel?: string;
    exerciseId?: string;
    loadVersion: number;
    queue?: TimerQueueItem[];
    queueIndex: number;
    masterSessionMeta?: MasterSessionTimerMeta;
  }>({
    open: false,
    preset: DEFAULT_TIMER_PRESET,
    title: 'Repeaters 7:3',
    loadVersion: 0,
    queueIndex: 0,
  });

  const [timerLive, setTimerLive] = useState<{
    running: boolean;
    secondsLeft: number;
    phaseLabel: string;
    title: string;
  }>({
    running: false,
    secondsLeft: 0,
    phaseLabel: '',
    title: '',
  });

  const activePlan = plans.find((p) => p.id === activePlanId) || plans[0];
  const activeMeso =
    activePlan?.mesocycles.find((m) => m.id === activePlan.activeMesocycleId) ||
    activePlan?.mesocycles[0];
  const targetSession =
    activeMeso?.sessions.find((s) => s.id === activeSessionId) || activeMeso?.sessions[0];

  const targetSessionIds = useMemo(
    () => (targetSession ? targetSession.exerciseIds : []),
    [targetSession]
  );

  const todayDow = useMemo(() => getTodayDayOfWeek(), []);
  const todaySession = useMemo(
    () => activeMeso?.sessions.find((s) => s.dayOfWeek === todayDow) || null,
    [activeMeso, todayDow]
  );
  const todayAlreadyLogged = useMemo(
    () => getCurrentWeekCompletedDays(workoutLogs).has(todayDow),
    [workoutLogs, todayDow]
  );

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.customRoutines, JSON.stringify(customRoutines));
    } catch {
      // ignore
    }
  }, [customRoutines]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.loadOverrides, JSON.stringify(loadOverrides));
    } catch {
      // ignore
    }
  }, [loadOverrides]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.climbingSends, JSON.stringify(climbingSends));
    } catch {
      // ignore
    }
  }, [climbingSends]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.weeklyCheckIns, JSON.stringify(weeklyCheckIns));
    } catch {
      // ignore
    }
  }, [weeklyCheckIns]);

  useEffect(() => {
    try {
      if (masterPlan) {
        localStorage.setItem(STORAGE_KEYS.masterPlan, JSON.stringify(masterPlan));
      } else {
        localStorage.removeItem(STORAGE_KEYS.masterPlan);
      }
    } catch {
      // ignore
    }
  }, [masterPlan]);

  useEffect(() => {
    try {
      localStorage.setItem(
        STORAGE_KEYS.masterPlanSelectedWeek,
        JSON.stringify(masterPlanSelectedWeek)
      );
    } catch {
      // ignore
    }
  }, [masterPlanSelectedWeek]);

  useEffect(() => {
    if (!sendToast) return;
    const id = window.setTimeout(() => setSendToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [sendToast]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.lanSyncUrl, JSON.stringify(lanSyncUrl));
      localStorage.setItem(STORAGE_KEYS.lanSyncToken, JSON.stringify(lanSyncToken));
      localStorage.setItem(STORAGE_KEYS.githubSyncRepo, JSON.stringify(githubSyncRepo));
      localStorage.setItem(STORAGE_KEYS.githubSyncToken, JSON.stringify(githubSyncToken));
    } catch {
      // ignore
    }
  }, [lanSyncUrl, lanSyncToken, githubSyncRepo, githubSyncToken]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.user, JSON.stringify(user));
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.favorites, JSON.stringify(favorites));
    } catch {
      // ignore
    }
  }, [favorites]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.plans, JSON.stringify(plans));
      if (activePlan) localStorage.setItem(STORAGE_KEYS.activePlanId, JSON.stringify(activePlan.id));
      if (targetSession) localStorage.setItem(STORAGE_KEYS.activeSessionId, JSON.stringify(targetSession.id));
    } catch {
      // ignore
    }
  }, [plans, activePlan, targetSession]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.levels, JSON.stringify(stepLevels));
    } catch {
      // ignore
    }
  }, [stepLevels]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.workoutLogs, JSON.stringify(workoutLogs));
    } catch {
      // ignore
    }
  }, [workoutLogs]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.benchmarkHistory, JSON.stringify(benchmarkHistory));
    } catch {
      // ignore
    }
  }, [benchmarkHistory]);

  const toggleFavorite = (id: string) => {
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const toggleExerciseInSession = (sessionId: string, exerciseId: string) => {
    if (!activePlan || !activeMeso) return;
    setPlans((prev) =>
      prev.map((p) => {
        if (p.id !== activePlan.id) return p;
        return {
          ...p,
          mesocycles: p.mesocycles.map((m) => {
            if (m.id !== activeMeso.id) return m;
            return {
              ...m,
              sessions: m.sessions.map((s) => {
                if (s.id !== sessionId) return s;
                const exists = s.exerciseIds.includes(exerciseId);
                return {
                  ...s,
                  exerciseIds: exists
                    ? s.exerciseIds.filter((x) => x !== exerciseId)
                    : [...s.exerciseIds, exerciseId],
                };
              }),
            };
          }),
        };
      })
    );
  };

  const handleToggleSessionFromCatalog = (exerciseId: string) => {
    if (!targetSession) return;
    toggleExerciseInSession(targetSession.id, exerciseId);
  };

  const handleCreateQuickFreeSession = () => {
    if (!activePlan || !activeMeso) return;
    const newId = `ses_${Date.now().toString(36)}`;
    const newSession: PlannedWorkoutSession = {
      id: newId,
      dayOfWeek: 3,
      title: `Mi Sesión ${activeMeso.sessions.length + 1}`,
      exerciseIds: [],
    };
    setPlans((prev) =>
      prev.map((p) =>
        p.id !== activePlan.id
          ? p
          : {
              ...p,
              mesocycles: p.mesocycles.map((m) =>
                m.id !== activeMeso.id ? m : { ...m, sessions: [...m.sessions, newSession] }
              ),
            }
      )
    );
    setActiveSessionId(newId);
  };

  const handleInsertCustomPlan = (created: MacrocyclePlanMobile) => {
    setPlans((prev) => [created, ...prev]);
    setActivePlanId(created.id);
    if (created.mesocycles[0]?.sessions[0]) {
      setActiveSessionId(created.mesocycles[0].sessions[0].id);
    }
  };

  const handleCreatePlan = (template: MacrocycleTemplateType) => {
    handleInsertCustomPlan(createMacrocycleFromTemplate(template));
  };

  const handleDeletePlan = (planId: string) => {
    setPlans((prev) => {
      const next = prev.filter((p) => p.id !== planId);
      setActivePlanId(next[0]?.id || '');
      setActiveSessionId(next[0]?.mesocycles[0]?.sessions[0]?.id || '');
      return next;
    });
  };

  const handleUpdatePlan = (updated: MacrocyclePlanMobile) => {
    setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleOpenExerciseTimer = (
    preset: TimerPreset,
    title: string,
    loadLabel?: string,
    exerciseId?: string
  ) => {
    setTimerState((t) => ({
      open: true,
      preset,
      title,
      loadLabel,
      exerciseId,
      loadVersion: t.loadVersion + 1,
      queue: undefined,
      queueIndex: 0,
      masterSessionMeta: undefined,
    }));
  };

  const handleStartSessionTimer = (
    queue: TimerQueueItem[],
    sessionTitle?: string,
    masterSessionMeta?: MasterSessionTimerMeta
  ) => {
    if (queue.length === 0) return;
    setTimerState((t) => ({
      open: true,
      preset: queue[0].preset,
      title: queue[0].title,
      sessionTitle,
      loadLabel: queue[0].loadLabel,
      exerciseId: queue[0].exerciseId,
      loadVersion: t.loadVersion + 1,
      queue,
      queueIndex: 0,
      masterSessionMeta,
    }));
  };

  const handleStartPlannedSession = (session: PlannedWorkoutSession) => {
    const queue: TimerQueueItem[] = session.exerciseIds
      .map((id) => byId.get(id))
      .filter((ex): ex is ExerciseItem => Boolean(ex))
      .map((ex) => {
        const calc = computeExerciseLoad(ex, user, undefined, loadOverrides[ex.id]);
        return {
          exerciseId: ex.id,
          title: formatExerciseTitle(ex.name).shortTitle,
          loadLabel: calc.isModified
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
    if (queue.length === 0) return;
    handleStartSessionTimer(queue, session.title);
  };

  const handleSaveSend = (entry: ClimbingSendEntry, updateCurrentMaxGrade: boolean) => {
    setClimbingSends((prev) => [entry, ...prev]);
    if (updateCurrentMaxGrade) {
      setUser((prev) =>
        entry.discipline === 'route'
          ? { ...prev, currentRouteGrade: entry.grade }
          : { ...prev, currentBoulderGrade: entry.grade }
      );
    }
    const styleLabel =
      entry.style === 'onsight'
        ? 'A vista'
        : entry.style === 'flash'
          ? 'Flash'
          : entry.style === 'repeat'
            ? 'Repetida'
            : `RP ${entry.attempts}p`;
    setSendToast(
      `Encadene guardado: ${entry.grade} (${styleLabel} · ${entry.environment === 'outdoor' ? 'Roca' : 'Roco'})`
    );
  };

  const handleDeleteSend = (id: string) => {
    setClimbingSends((prev) => prev.filter((s) => s.id !== id));
  };

  const handleSaveWeeklyCheckIn = (entry: WeeklyCheckIn) => {
    setWeeklyCheckIns((prev) => [entry, ...prev]);
  };

  const handleDeleteWeeklyCheckIn = (id: string) => {
    setWeeklyCheckIns((prev) => prev.filter((c) => c.id !== id));
  };

  const handleBuildOutgoingBundle = () =>
    buildMobileSyncBundle({
      user,
      workoutLogs,
      climbingSends,
      weeklyCheckIns,
      benchmarkHistory,
      masterPlan,
    });

  const handleApplyIncomingBundle = (incoming: unknown) => {
    const merged = mergeIncomingSyncBundle(
      { workoutLogs, climbingSends, weeklyCheckIns, masterPlan },
      incoming
    );
    setWorkoutLogs(merged.workoutLogs);
    setClimbingSends(merged.climbingSends);
    setWeeklyCheckIns(merged.weeklyCheckIns);
    if (merged.masterPlan) setMasterPlan(merged.masterPlan);
    return merged.stats;
  };

  const handleBuildMergedBundleAfterPull = (remoteBundle: unknown | null) => {
    if (!remoteBundle) return handleBuildOutgoingBundle();
    const merged = mergeIncomingSyncBundle(
      { workoutLogs, climbingSends, weeklyCheckIns, masterPlan },
      remoteBundle
    );
    return buildMobileSyncBundle({
      user,
      workoutLogs: merged.workoutLogs,
      climbingSends: merged.climbingSends,
      weeklyCheckIns: merged.weeklyCheckIns,
      benchmarkHistory,
      masterPlan: merged.masterPlan,
    });
  };

  const handleLaunchMasterSession = (session: MasterPlanSession, weekNumber?: number) => {
    const queue = adaptMasterPlanSessionToTimerQueue(session, workoutLogs, user.bodyWeightKg);
    if (queue.length === 0) return;
    const resolvedWeek =
      typeof weekNumber === 'number' && weekNumber >= 1
        ? weekNumber
        : masterPlan?.microcycles.find((m) => m.sessions.some((s) => s.id === session.id))
            ?.weekNumber || masterPlanSelectedWeek;
    const blocksDurationSum = session.blocks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
    setSyncModalOpen(false);
    handleStartSessionTimer(queue, `${session.dayLabel}: ${session.title}`, {
      planId: masterPlan?.id,
      sessionId: session.id,
      weekNumber: resolvedWeek,
      durationMinutes: session.durationMinutes || blocksDurationSum || 60,
      highTendonLoad: Boolean(session.highTendonLoad),
      category: inferCategoryFromMasterSession(session),
    });
  };

  const handleLogMasterSession = (session: MasterPlanSession, weekNumber?: number) => {
    const resolvedWeek =
      typeof weekNumber === 'number' && weekNumber >= 1
        ? weekNumber
        : masterPlan?.microcycles.find((m) => m.sessions.some((s) => s.id === session.id))
            ?.weekNumber || masterPlanSelectedWeek;
    const blocksDurationSum = session.blocks.reduce((acc, b) => acc + (b.durationMinutes || 0), 0);
    setSyncModalOpen(false);
    setLogSeed({
      planId: masterPlan?.id,
      sessionId: session.id,
      weekNumber: resolvedWeek,
      sessionTitle: `${session.dayLabel}: ${session.title}`,
      category: inferCategoryFromMasterSession(session),
      durationMinutes: session.durationMinutes || blocksDurationSum || 60,
      highTendonLoad: Boolean(session.highTendonLoad),
      exerciseEntries: session.blocks.map((b) => ({
        exerciseId: b.protocolId,
        title: b.name,
        completed: true,
        loadUsed: extractShortBlockLoadHint(b, workoutLogs, user.bodyWeightKg),
      })),
    });
  };

  const handleSaveSessionAsRoutine = (session: PlannedWorkoutSession) => {
    const built = buildCustomRoutineFromSession(session, byId);
    if (built.steps.length === 0) return;
    setCustomRoutines((prev) => [built, ...prev]);
  };

  const handleDeleteCustomRoutine = (routineId: string) => {
    setCustomRoutines((prev) => prev.filter((r) => r.id !== routineId));
  };

  const handleAdjustExerciseLoad = (
    exerciseId: string,
    updater: (prev?: SavedExerciseLoadOverride) => SavedExerciseLoadOverride | undefined
  ) => {
    setLoadOverrides((prev) => {
      const next = updater(prev[exerciseId]);
      if (!next) {
        const copy = { ...prev };
        delete copy[exerciseId];
        return copy;
      }
      return { ...prev, [exerciseId]: next };
    });
  };

  const handleNudgeTimerLoad = (exerciseId: string, delta: number, kind: 'kg' | 'grade') => {
    const ex = byId.get(exerciseId);
    const prevOv = loadOverrides[exerciseId];
    const nextOv: SavedExerciseLoadOverride =
      kind === 'kg'
        ? {
            ...prevOv,
            kgDeltaOffset: Math.round(((prevOv?.kgDeltaOffset ?? 0) + delta) * 10) / 10,
            updatedAt: new Date().toISOString(),
          }
        : {
            ...prevOv,
            gradeOffsetDelta: (prevOv?.gradeOffsetDelta ?? 0) + delta,
            updatedAt: new Date().toISOString(),
          };
    setLoadOverrides((prev) => ({ ...prev, [exerciseId]: nextOv }));

    if (ex) {
      const recalculated = computeExerciseLoad(ex, user, undefined, nextOv);
      setTimerState((t) => {
        const updatedQueue = t.queue?.map((item, idx) =>
          idx === t.queueIndex && item.exerciseId === exerciseId
            ? { ...item, loadLabel: recalculated.headline }
            : item
        );
        return {
          ...t,
          loadLabel: recalculated.headline,
          queue: updatedQueue,
        };
      });
      return;
    }

    // Master Plan protocol live kg nudge (protocolId not in ejercicios.json)
    if (kind === 'kg') {
      setTimerState((t) => {
        const currentItem = t.queue?.[t.queueIndex];
        const baseKg = parseLoadKg(currentItem?.loadLabel || t.loadLabel) ?? 0;
        const nextKg = Math.max(-40, Math.min(80, Math.round((baseKg + delta) * 2) / 2));
        const nextLabel = `Lastre objetivo: ${formatSignedKg(nextKg)}`;
        const updatedQueue = t.queue?.map((item, idx) =>
          idx === t.queueIndex && item.exerciseId === exerciseId
            ? { ...item, loadLabel: nextLabel }
            : item
        );
        return {
          ...t,
          loadLabel: nextLabel,
          queue: updatedQueue,
        };
      });
    }
  };

  const handleSaveCalibratedAssessment = (nextUser: UserBenchmarksState) => {
    setUser(nextUser);
    const now = new Date().toISOString();
    const hangKg = Math.round(nextUser.bodyWeightKg * (nextUser.maxHang20mmPctBw / 100) * 10) / 10;
    const pullKg = Math.round(nextUser.bodyWeightKg * (nextUser.weightedPullupPctBw / 100) * 10) / 10;
    const newEntries: BenchmarkHistoryEntry[] = [
      {
        id: `bm_${Date.now().toString(36)}_hang`,
        recordedAt: now,
        metric: 'max_hang_20mm_pct',
        valueLabel: `Test Dedos: ${nextUser.maxHang20mmPctBw}% PC (${hangKg} kg)`,
        numericValue: nextUser.maxHang20mmPctBw,
      },
      {
        id: `bm_${Date.now().toString(36)}_pull`,
        recordedAt: now,
        metric: 'weighted_pullup_pct',
        valueLabel: `Test Tracción: ${nextUser.weightedPullupPctBw}% PC (${pullKg} kg)`,
        numericValue: nextUser.weightedPullupPctBw,
      },
    ];
    if (typeof nextUser.assessment?.hollowBodySec === 'number') {
      newEntries.push({
        id: `bm_${Date.now().toString(36)}_core`,
        recordedAt: now,
        metric: 'hollow_body_sec',
        valueLabel: `Test Core Hollow: ${nextUser.assessment.hollowBodySec} s`,
        numericValue: nextUser.assessment.hollowBodySec,
      });
    }
    setBenchmarkHistory((prev) => [...newEntries, ...prev]);
    setAssessmentOpen(false);
  };

  const handleSkipAssessment = () => {
    setUser((prev) => ({
      ...prev,
      assessment: {
        ...prev.assessment,
        skippedAt: new Date().toISOString(),
      },
    }));
    setAssessmentOpen(false);
  };

  const handleStartRoutine = (routine: CrimpdRoutineDef, prebuiltQueue?: TimerQueueItem[]) => {
    const rec = getRecommendedProgressionForRoutine(routine, user, byId);
    const autoProg =
      routine.progressions?.find((p) => p.code === rec.recommendedCode) ||
      routine.progressions?.[0];
    const activeSteps = autoProg?.stepsOverride || routine.steps;
    const queue: TimerQueueItem[] =
      prebuiltQueue && prebuiltQueue.length > 0
        ? prebuiltQueue
        : activeSteps
            .map((step, idx): TimerQueueItem | null => {
              const ex = byId.get(step.exerciseId);
              if (!ex) return null;
              const isFirstMain =
                step.roleLabel === 'Principal' &&
                activeSteps.findIndex((s) => s.roleLabel === 'Principal') === idx;
              const load = computeExerciseLoad(
                ex,
                user,
                isFirstMain ? autoProg?.targetPctOverride : undefined,
                loadOverrides[ex.id]
              );
              const mergedPreset =
                isFirstMain && autoProg?.primaryTimerOverride
                  ? { ...ex.timerPreset, ...autoProg.primaryTimerOverride }
                  : ex.timerPreset;
              return {
                exerciseId: ex.id,
                title: `${step.roleLabel}: ${formatExerciseTitle(ex.name).shortTitle}`,
                loadLabel: load.headline,
                preset: mergedPreset,
                routineId: routine.id,
                autoregCue: getAutoregulationCueForExercise(ex),
                adjustKind: load.adjustKind,
                stepKg: load.stepKg,
                coachingCues: ex.coachingCues,
                howToPerform: ex.howToPerform,
              };
            })
            .filter((item): item is TimerQueueItem => item !== null);
    if (queue.length === 0) return;
    setActiveRoutine(null);
    handleStartSessionTimer(queue, routine.title);
  };

  const handleAddRoutineToDay = (
    routine: CrimpdRoutineDef,
    dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7,
    resolvedExerciseIds?: string[],
    progressionSuffix?: string,
    overrides?: Record<string, { customPrescription?: string }>
  ) => {
    const newId = `ses_rt_${Date.now().toString(36)}`;
    const newSession: PlannedWorkoutSession = {
      id: newId,
      dayOfWeek,
      title: progressionSuffix ? `${routine.title} (${progressionSuffix})` : routine.title,
      exerciseIds:
        resolvedExerciseIds && resolvedExerciseIds.length > 0
          ? resolvedExerciseIds
          : routine.steps.map((s) => s.exerciseId),
      overrides,
    };
    if (!activePlan || !activeMeso) {
      const freshPlan = createMacrocycleFromTemplate('custom');
      freshPlan.name = 'Mi Semana';
      freshPlan.mesocycles[0].sessions = [newSession];
      setPlans([freshPlan]);
      setActivePlanId(freshPlan.id);
      setActiveSessionId(newId);
      return;
    }
    setPlans((prev) =>
      prev.map((p) =>
        p.id !== activePlan.id
          ? p
          : {
              ...p,
              mesocycles: p.mesocycles.map((m) =>
                m.id !== activeMeso.id ? m : { ...m, sessions: [...m.sessions, newSession] }
              ),
            }
      )
    );
    setActiveSessionId(newId);
  };

  const handleSaveWorkoutLog = (entry: WorkoutLogEntry) => {
    setWorkoutLogs((prev) => [entry, ...prev]);
  };

  const handleDeleteWorkoutLog = (id: string) => {
    setWorkoutLogs((prev) => prev.filter((l) => l.id !== id));
  };

  const handleRecordCurrentMarks = () => {
    const now = new Date().toISOString();
    const hangKg = Math.round(user.bodyWeightKg * (user.maxHang20mmPctBw / 100) * 10) / 10;
    const pullKg = Math.round(user.bodyWeightKg * (user.weightedPullupPctBw / 100) * 10) / 10;
    const entries: BenchmarkHistoryEntry[] = [
      {
        id: `bm_h_${Date.now().toString(36)}`,
        recordedAt: now,
        metric: 'max_hang_20mm_pct',
        numericValue: user.maxHang20mmPctBw,
        valueLabel: `20mm 7s: ${user.maxHang20mmPctBw}% PC (${hangKg} kg)`,
      },
      {
        id: `bm_p_${Date.now().toString(36)}_2`,
        recordedAt: now,
        metric: 'weighted_pullup_pct',
        numericValue: user.weightedPullupPctBw,
        valueLabel: `1RM Dominada: ${user.weightedPullupPctBw}% PC (${pullKg} kg)`,
      },
    ];
    setBenchmarkHistory((prev) => [...entries, ...prev]);
  };

  return (
    <div className="min-h-screen bg-[#f5f7f9] text-slate-900 flex flex-col">
      {/* Cabecera compacta */}
      <header className="sticky top-0 z-30 bg-white border-b border-slate-200 safe-top">
        <div className="mx-auto max-w-2xl px-4 py-2.5 flex items-center justify-between gap-2">
          <div>
            <h1 className="text-sm font-bold tracking-tight text-slate-900">Atlas Escalada</h1>
            <p className="text-[11px] text-slate-500 font-mono">
              Vía {user.currentRouteGrade} · Bloque {user.currentBoulderGrade}
            </p>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSyncModalOpen(true)}
              className={`rounded-lg border px-2 py-1.5 text-xs font-mono font-semibold inline-flex items-center gap-1 ${
                masterPlan
                  ? 'border-sky-300 bg-sky-50 text-sky-900 hover:bg-sky-100'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
              aria-label="Sincronizar y Plan Maestro"
              title="Plan Maestro y Sincronización LAN / JSON"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Sync</span>
            </button>
            <button
              type="button"
              onClick={() => setTimerState((t) => ({ ...t, open: true }))}
              className={`rounded-lg border px-2.5 py-1.5 text-xs font-mono font-semibold inline-flex items-center gap-1 ${
                timerLive.running && !timerState.open
                  ? 'border-emerald-600 bg-emerald-600 text-white'
                  : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
              aria-label="Abrir cronómetro"
            >
              <Timer className="h-3.5 w-3.5" />
              {timerLive.running && !timerState.open && (
                <span>
                  {Math.floor(timerLive.secondsLeft / 60)}:
                  {String(timerLive.secondsLeft % 60).padStart(2, '0')}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setMarksOpen(true)}
              className="rounded-lg border border-slate-900 bg-slate-900 text-white px-2.5 py-1.5 text-xs font-mono font-semibold inline-flex items-center gap-1.5"
              aria-label="Editar marcas y peso"
            >
              <Scale className="h-3.5 w-3.5" />
              <span>{user.bodyWeightKg}kg</span>
            </button>
          </div>
        </div>
      </header>

      {/* Contenido principal */}
      <main className="flex-1 mx-auto w-full max-w-2xl px-4 py-4 pb-24">
        {tab === 'coach' && (
          <CoachView
            exercisesById={byId}
            user={user}
            logs={workoutLogs}
            customRoutines={customRoutines}
            loadOverrides={loadOverrides}
            onSelectRoutine={setActiveRoutine}
            onStartRoutine={(rt) => handleStartRoutine(rt)}
            onOpenAssessment={() => setAssessmentOpen(true)}
          />
        )}
        {tab === 'catalog' && (
          <CatalogView
            exercises={exercises}
            taxonomy={taxonomy}
            user={user}
            favorites={favorites}
            sessionIds={targetSessionIds}
            sessionsInMeso={activeMeso?.sessions || []}
            activeSessionId={targetSession?.id || ''}
            customRoutines={customRoutines}
            todaySession={todaySession}
            todayAlreadyLogged={todayAlreadyLogged}
            onStartPlannedSession={handleStartPlannedSession}
            onSelectTargetSession={setActiveSessionId}
            onCreateQuickSession={handleCreateQuickFreeSession}
            onGoToPlan={() => setTab('session')}
            onSelectRoutine={setActiveRoutine}
            onStartRoutine={(rt) => handleStartRoutine(rt)}
            onSelectExercise={setActiveExercise}
            onToggleFavorite={toggleFavorite}
            onToggleSession={handleToggleSessionFromCatalog}
            onOpenTimer={handleOpenExerciseTimer}
            onOpenAssessment={() => setAssessmentOpen(true)}
          />
        )}
        {tab === 'session' && (
          <SessionView
            exercises={exercises}
            taxonomy={taxonomy}
            user={user}
            favorites={favorites}
            plans={plans}
            activePlanId={activePlan?.id || ''}
            activeSessionId={targetSession?.id || ''}
            onSelectPlan={setActivePlanId}
            onCreatePlan={handleCreatePlan}
            onInsertCustomPlan={handleInsertCustomPlan}
            onDeletePlan={handleDeletePlan}
            onUpdatePlan={handleUpdatePlan}
            onSelectTargetSession={setActiveSessionId}
            onSelectExercise={setActiveExercise}
            onToggleFavorite={toggleFavorite}
            onOpenTimer={handleOpenExerciseTimer}
            onStartSessionTimer={handleStartSessionTimer}
            onLogSession={(seed) => setLogSeed(seed)}
            onSaveSessionAsRoutine={handleSaveSessionAsRoutine}
            workoutLogs={workoutLogs}
            loadOverrides={loadOverrides}
            onOpenAssessment={() => setAssessmentOpen(true)}
            openWizardSignal={openWizardSignal}
            masterPlan={masterPlan}
            masterPlanSelectedWeek={masterPlanSelectedWeek}
            onSelectMasterPlanWeek={setMasterPlanSelectedWeek}
            onLaunchMasterSession={handleLaunchMasterSession}
            onLogMasterSession={handleLogMasterSession}
            onOpenMasterPlanModal={() => setSyncModalOpen(true)}
          />
        )}
        {tab === 'logbook' && (
          <LogbookView
            exercises={exercises}
            sources={sources}
            user={user}
            logs={workoutLogs}
            benchmarkHistory={benchmarkHistory}
            sends={climbingSends}
            weeklyCheckIns={weeklyCheckIns}
            onOpenQuickLog={(seed) => setLogSeed(seed)}
            onOpenSendLog={() => setSendModalOpen(true)}
            onOpenWeeklyCheckIn={() => setCheckInModalOpen(true)}
            onDeleteCheckIn={handleDeleteWeeklyCheckIn}
            onDeleteSend={handleDeleteSend}
            onDeleteLog={handleDeleteWorkoutLog}
            onRecordCurrentMarks={handleRecordCurrentMarks}
            onSelectExercise={setActiveExercise}
            onOpenTimer={handleOpenExerciseTimer}
            onOpenMarks={() => setMarksOpen(true)}
            onOpenAssessment={() => setAssessmentOpen(true)}
            onGoToCreatePlan={() => {
              setTab('session');
              setOpenWizardSignal((n) => n + 1);
            }}
          />
        )}
      </main>

      {/* Barra inferior estilo Crimpd+ de 4 pestañas: Coach | Entrenos | Planes | Registro */}
      <nav className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 safe-bottom">
        <div className="mx-auto max-w-2xl grid grid-cols-4">
          {(
            [
              ['coach', 'Coach', Compass],
              ['catalog', 'Entrenos', Dumbbell],
              ['session', 'Planes', ClipboardList],
              ['logbook', 'Registro', Activity],
            ] as const
          ).map(([id, label, Icon]) => {
            const active = tab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`py-2.5 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition ${
                  active ? 'text-[#1d85e1]' : 'text-slate-400 hover:text-slate-700'
                }`}
              >
                <Icon className="h-5 w-5" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </nav>

      {/* Modales y Drawers */}
      <RoutineDetailModal
        routine={activeRoutine}
        exercisesById={byId}
        user={user}
        injuryRules={injuryRules}
        workoutLogs={workoutLogs}
        activePlanTitle={activePlan?.name}
        loadOverrides={loadOverrides}
        onAdjustExerciseLoad={handleAdjustExerciseLoad}
        onOpenAssessment={() => {
          setActiveRoutine(null);
          setAssessmentOpen(true);
        }}
        onSelectExercise={setActiveExercise}
        onStartRoutineTimer={(rt, q) => handleStartRoutine(rt, q)}
        onAddRoutineToDay={handleAddRoutineToDay}
        onLogRoutine={(rt, totalMinutes, primaryCategory, highTendonLoad) => {
          setActiveRoutine(null);
          setLogSeed({
            sessionTitle: rt.title,
            category: primaryCategory,
            durationMinutes: totalMinutes,
            highTendonLoad,
            exerciseEntries: rt.steps
              .map((s) => byId.get(s.exerciseId))
              .filter((e): e is ExerciseItem => Boolean(e))
              .map((e) => ({
                exerciseId: e.id,
                title: formatExerciseTitle(e.name).shortTitle,
                completed: true,
              })),
          });
        }}
        onDeleteCustomRoutine={handleDeleteCustomRoutine}
        onGoToPlan={() => setTab('session')}
        onClose={() => setActiveRoutine(null)}
      />

      <ExerciseDetailModal
        exercise={activeExercise}
        allExercises={exercises}
        user={user}
        taxonomy={taxonomy}
        sourcesMap={sourcesMap}
        injuryRules={injuryRules}
        isFavorite={activeExercise ? favorites.includes(activeExercise.id) : false}
        inSession={activeExercise ? targetSessionIds.includes(activeExercise.id) : false}
        activeSessionTitle={targetSession?.title}
        sessionIds={targetSessionIds}
        isDeloadWeek={Boolean(activeMeso?.isDeload)}
        workoutLogs={workoutLogs}
        currentStepLevel={activeExercise ? stepLevels[activeExercise.id] || 1 : 1}
        onToggleFavorite={toggleFavorite}
        onToggleSession={handleToggleSessionFromCatalog}
        onSelectStepLevel={(id, lvl) => setStepLevels((prev) => ({ ...prev, [id]: lvl }))}
        onSelectExercise={setActiveExercise}
        onOpenTimer={handleOpenExerciseTimer}
        onLogExercise={(ex, loadHeadline) =>
          setLogSeed({
            exerciseId: ex.id,
            sessionTitle: ex.name,
            category: ex.category,
            durationMinutes: ex.durationMinutes,
            loadUsed: loadHeadline,
            highTendonLoad: ex.highTendonLoad,
          })
        }
        onClose={() => setActiveExercise(null)}
      />

      <MarksDrawer
        open={marksOpen}
        user={user}
        injuryRules={injuryRules}
        onChange={setUser}
        onOpenAssessment={() => setAssessmentOpen(true)}
        onClose={() => setMarksOpen(false)}
      />

      <LevelAssessmentModal
        open={assessmentOpen}
        user={user}
        isFirstRunPrompt={!user.assessment?.completedAt && !user.assessment?.skippedAt}
        onSaveCalibrated={handleSaveCalibratedAssessment}
        onSkipForNow={handleSkipAssessment}
        onClose={() => setAssessmentOpen(false)}
      />

      <QuickTimerDrawer
        open={timerState.open}
        preset={timerState.preset}
        title={timerState.title}
        loadLabel={timerState.loadLabel}
        exerciseId={timerState.exerciseId}
        workoutLogs={workoutLogs}
        loadVersion={timerState.loadVersion}
        queue={timerState.queue}
        queueIndex={timerState.queueIndex}
        onSelectQueueIndex={(nextIdx) => {
          const item = timerState.queue?.[nextIdx];
          if (!item) return;
          setTimerState((t) => ({
            ...t,
            queueIndex: nextIdx,
            preset: item.preset,
            title: item.title,
            loadLabel: item.loadLabel,
            exerciseId: item.exerciseId,
            loadVersion: t.loadVersion + 1,
          }));
        }}
        onSelectQuickPreset={(preset, title) =>
          setTimerState((t) => ({
            ...t,
            preset,
            title,
            sessionTitle: undefined,
            loadLabel: undefined,
            exerciseId: undefined,
            loadVersion: t.loadVersion + 1,
            queue: undefined,
            queueIndex: 0,
            masterSessionMeta: undefined,
          }))
        }
        onNudgeLoad={handleNudgeTimerLoad}
        onRunningChange={setTimerLive}
        onLogFinished={(draft) => {
          const ex = timerState.exerciseId ? byId.get(timerState.exerciseId) : undefined;
          const queueResolved = (timerState.queue || [])
            .map((q) => byId.get(q.exerciseId))
            .filter((e): e is ExerciseItem => Boolean(e));
          const resolved = resolveTimerFinishedMetadata({
            masterSessionMeta: timerState.masterSessionMeta,
            queue: timerState.queue,
            resolvedCatalogExercises: queueResolved,
            singleCatalogExercise: ex,
            estimateCatalogDuration: (exs) =>
              estimateSessionDurationMinutes(exs as ExerciseItem[]),
            sessionTitle: timerState.sessionTitle,
            fallbackTitle: timerState.title,
            draftLoadUsed: draft?.loadUsed,
            timerLoadLabel: timerState.loadLabel,
          });
          setTimerState((t) => ({ ...t, open: false }));
          setLogSeed({
            ...resolved,
            exerciseEntries: draft?.exerciseEntries,
          });
        }}
        onClose={() => setTimerState((t) => ({ ...t, open: false }))}
      />

      <WorkoutLogModal
        open={Boolean(logSeed)}
        seed={logSeed}
        onSave={handleSaveWorkoutLog}
        onClose={() => setLogSeed(null)}
      />

      <SendLogModal
        open={sendModalOpen}
        user={user}
        onSaveSend={handleSaveSend}
        onClose={() => setSendModalOpen(false)}
      />

      <CoachSyncModal
        open={syncModalOpen}
        masterPlan={masterPlan}
        selectedWeek={masterPlanSelectedWeek}
        onSelectWeek={setMasterPlanSelectedWeek}
        bodyWeightKg={user.bodyWeightKg}
        workoutLogs={workoutLogs}
        climbingSends={climbingSends}
        weeklyCheckIns={weeklyCheckIns}
        lanUrl={lanSyncUrl}
        onChangeLanUrl={setLanSyncUrl}
        lanToken={lanSyncToken}
        onChangeLanToken={setLanSyncToken}
        githubRepo={githubSyncRepo}
        onChangeGithubRepo={setGithubSyncRepo}
        githubToken={githubSyncToken}
        onChangeGithubToken={setGithubSyncToken}
        onBuildOutgoingBundle={handleBuildOutgoingBundle}
        onBuildMergedBundleAfterPull={handleBuildMergedBundleAfterPull}
        onApplyIncomingBundle={handleApplyIncomingBundle}
        onImportBundledMasterPlan={setMasterPlan}
        onLaunchMasterSession={handleLaunchMasterSession}
        onLogMasterSession={handleLogMasterSession}
        onClose={() => setSyncModalOpen(false)}
      />

      {sendToast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-50 w-[92%] max-w-md rounded-xl bg-slate-900 text-white border border-emerald-400/50 px-4 py-2.5 text-xs font-semibold shadow-xl flex items-center justify-between gap-2"
        >
          <span>✓ {sendToast}</span>
          <button
            type="button"
            onClick={() => setSendToast(null)}
            className="text-slate-300 hover:text-white text-[11px] font-bold"
          >
            OK
          </button>
        </div>
      )}

      <WeeklyCheckInModal
        open={checkInModalOpen}
        defaultWeekNumber={
          masterPlan?.startDate
            ? Math.max(
                1,
                Math.min(
                  masterPlan.totalWeeks || 12,
                  Math.floor((Date.now() - Date.parse(masterPlan.startDate)) / (7 * 86400000)) + 1
                )
              )
            : weeklyCheckIns.length + 1
        }
        onSaveCheckIn={handleSaveWeeklyCheckIn}
        onClose={() => setCheckInModalOpen(false)}
      />
    </div>
  );
}

export default App;

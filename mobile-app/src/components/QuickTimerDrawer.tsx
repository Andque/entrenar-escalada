import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  History,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SkipForward,
  SlidersHorizontal,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import type {
  TimerPreset,
  TimerQueueItem,
  WorkoutExerciseLogEntry,
  WorkoutLogEntry,
} from '../types.ts';
import { getLastExerciseLog } from '../lib/logbookEngine.ts';
import {
  playCue,
  releaseScreenWakeLock,
  requestScreenWakeLock,
  type WakeLockHandle,
} from '../lib/audioHaptics.ts';
import {
  advanceTimerPhasePure,
  createInitialTimerState,
  getWorkSeconds,
  tickTimerSecondPure,
  type TimerEngineState,
  type TimerPhaseKind,
} from '../lib/timerEngine.ts';

interface Props {
  open: boolean;
  preset: TimerPreset;
  title: string;
  loadLabel?: string;
  exerciseId?: string;
  workoutLogs?: WorkoutLogEntry[];
  loadVersion?: number;
  queue?: TimerQueueItem[];
  queueIndex?: number;
  onSelectQueueIndex?: (index: number) => void;
  onSelectQuickPreset?: (preset: TimerPreset, title: string) => void;
  onNudgeLoad?: (exerciseId: string, delta: number, kind: 'kg' | 'grade') => void;
  onRunningChange?: (info: {
    running: boolean;
    secondsLeft: number;
    phaseLabel: string;
    title: string;
  }) => void;
  onLogFinished?: (draft?: {
    exerciseEntries?: WorkoutExerciseLogEntry[];
    loadUsed?: string;
  }) => void;
  onClose: () => void;
}

type TimerModeTab = 'intervals' | 'free';

export const QUICK_TIMER_PRESETS: Array<{ label: string; title: string; preset: TimerPreset }> = [
  {
    label: 'Repeaters 7:3',
    title: 'Repeaters 7:3 (5×6)',
    preset: {
      mode: 'hang_repeaters',
      prepSeconds: 5,
      sets: 5,
      repsPerSet: 6,
      workSeconds: 7,
      restBetweenRepsSeconds: 3,
      restBetweenSetsSeconds: 180,
    },
  },
  {
    label: 'Max Hang 10s',
    title: 'Max Hang 10s (5×1)',
    preset: {
      mode: 'max_hang',
      prepSeconds: 5,
      sets: 5,
      repsPerSet: 1,
      workSeconds: 10,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds: 180,
    },
  },
  {
    label: 'Max Hang 7s',
    title: 'Max Hang 7s Crimpd (6×1)',
    preset: {
      mode: 'max_hang',
      prepSeconds: 5,
      sets: 6,
      repsPerSet: 1,
      workSeconds: 7,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds: 120,
    },
  },
  {
    label: 'Repeaters 10:5',
    title: 'Repeaters 10:5 (4×4)',
    preset: {
      mode: 'hang_repeaters',
      prepSeconds: 5,
      sets: 4,
      repsPerSet: 4,
      workSeconds: 10,
      restBetweenRepsSeconds: 5,
      restBetweenSetsSeconds: 180,
    },
  },
  {
    label: 'EMOM 6 in 6',
    title: 'EMOM 6 in 6 (25s/35s)',
    preset: {
      mode: 'emom',
      prepSeconds: 5,
      sets: 1,
      repsPerSet: 6,
      workSeconds: 25,
      restBetweenRepsSeconds: 35,
      restBetweenSetsSeconds: 0,
    },
  },
  {
    label: '4×4 Bloque',
    title: '4×4 Bloque (4×4 · 4m)',
    preset: {
      mode: 'interval',
      prepSeconds: 5,
      sets: 4,
      repsPerSet: 4,
      workSeconds: 40,
      restBetweenRepsSeconds: 20,
      restBetweenSetsSeconds: 240,
    },
  },
  {
    label: 'PNF CRAC',
    title: 'PNF CRAC (12s / 3s / 20s)',
    preset: {
      mode: 'pnf_crac',
      prepSeconds: 5,
      sets: 3,
      repsPerSet: 1,
      workSeconds: 35,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds: 30,
      phases: [
        { label: 'Contraer isométrico', seconds: 12 },
        { label: 'Relajar', seconds: 3 },
        { label: 'Estirar pasivo', seconds: 20 },
      ],
    },
  },
];

function formatClock(totalSec: number): string {
  const safe = Math.max(0, totalSec);
  return `${Math.floor(safe / 60)}:${String(safe % 60).padStart(2, '0')}`;
}

export function QuickTimerDrawer({
  open,
  preset,
  title,
  loadLabel,
  exerciseId,
  workoutLogs = [],
  loadVersion = 0,
  queue,
  queueIndex = 0,
  onSelectQueueIndex,
  onSelectQuickPreset,
  onNudgeLoad,
  onRunningChange,
  onLogFinished,
  onClose,
}: Props) {
  const [modeTab, setModeTab] = useState<TimerModeTab>('intervals');
  const [localPreset, setLocalPreset] = useState<TimerPreset>(preset);
  const [localTitle, setLocalTitle] = useState<string>(title);
  const [engine, setEngine] = useState<TimerEngineState>(() => createInitialTimerState(preset));

  // Checklist simple + carga real por ejercicio durante el entreno
  const [completedMap, setCompletedMap] = useState<Record<string, boolean>>({});
  const [loadInputs, setLoadInputs] = useState<Record<string, string>>({});

  // Modo Descanso / Libre (cronómetro ascendente o cuenta atrás 1-4 min)
  const [freeModeKind, setFreeModeKind] = useState<'stopwatch' | 'countdown'>('stopwatch');
  const [freeSeconds, setFreeSeconds] = useState(0);
  const [freeRunning, setFreeRunning] = useState(false);

  const [muted, setMuted] = useState(false);
  const [showControls, setShowControls] = useState(false);
  const [showTechCues, setShowTechCues] = useState(false);
  const [feedbackToast, setFeedbackToast] = useState<{
    exerciseId: string;
    label: string;
    undoDelta: number;
    kind: 'kg' | 'grade';
  } | null>(null);
  const [autoAdvanceQueue, setAutoAdvanceQueue] = useState(true);
  const [nextItemCountdown, setNextItemCountdown] = useState<number | null>(null);

  const engineRef = useRef<TimerEngineState>(engine);
  const presetRef = useRef<TimerPreset>(localPreset);
  const mutedRef = useRef<boolean>(muted);
  const wakeLockRef = useRef<WakeLockHandle | null>(null);

  engineRef.current = engine;
  presetRef.current = localPreset;
  mutedRef.current = muted;

  const hasQueue = Boolean(queue && queue.length > 0);
  const hasNextInQueue = Boolean(queue && queueIndex + 1 < queue.length);

  const sessionSignature = hasQueue
    ? `q:${queue!.map((q) => q.exerciseId).join('|')}`
    : `s:${exerciseId || title}`;
  const prevSessionSigRef = useRef<string>(sessionSignature);

  useEffect(() => {
    if (prevSessionSigRef.current !== sessionSignature) {
      prevSessionSigRef.current = sessionSignature;
      setCompletedMap({});
      setLoadInputs({});
    }
  }, [sessionSignature]);

  const activeExerciseId = hasQueue ? queue![queueIndex]?.exerciseId : exerciseId;
  const activeKey = hasQueue ? `${queueIndex}:${activeExerciseId || ''}` : `single:${exerciseId || 'free'}`;
  const lastLogCurrent = useMemo(
    () => getLastExerciseLog(activeExerciseId, workoutLogs),
    [activeExerciseId, workoutLogs]
  );

  // Marcar automáticamente el ejercicio actual como hecho al terminar sus series
  useEffect(() => {
    if (engine.phase === 'done') {
      setCompletedMap((prev) => (prev[activeKey] ? prev : { ...prev, [activeKey]: true }));
    }
  }, [engine.phase, activeKey]);

  const buildLogDraft = (): { exerciseEntries?: WorkoutExerciseLogEntry[]; loadUsed?: string } => {
    if (hasQueue && queue) {
      const entries: WorkoutExerciseLogEntry[] = queue.map((item, idx) => {
        const key = `${idx}:${item.exerciseId}`;
        return {
          exerciseId: item.exerciseId,
          title: item.title,
          completed: Boolean(completedMap[key]),
          loadUsed: loadInputs[key]?.trim() || undefined,
        };
      });
      const firstLoad = entries.find((e) => e.loadUsed)?.loadUsed;
      return {
        exerciseEntries: entries,
        loadUsed: firstLoad,
      };
    }
    const singleLoad = loadInputs[activeKey]?.trim() || undefined;
    if (exerciseId) {
      return {
        loadUsed: singleLoad || loadLabel,
        exerciseEntries: [
          {
            exerciseId,
            title: localTitle,
            completed: completedMap[activeKey] ?? true,
            loadUsed: singleLoad || loadLabel,
          },
        ],
      };
    }
    return { loadUsed: singleLoad || loadLabel };
  };

  // Solo reinicia cuando cambia explícitamente el ejercicio/preset solicitado (loadVersion)
  useEffect(() => {
    const initial = createInitialTimerState(preset);
    setLocalPreset(preset);
    setLocalTitle(title);
    setEngine(initial);
    engineRef.current = initial;
    presetRef.current = preset;
    setNextItemCountdown(null);
    setShowTechCues(false);
    setFeedbackToast(null);
    setModeTab('intervals');
  }, [loadVersion]);

  const activePhases = localPreset.phases && localPreset.phases.length > 0 ? localPreset.phases : null;

  const phaseLabelMap: Record<TimerPhaseKind, string> = {
    prep: 'PREPARACIÓN',
    work: activePhases ? activePhases[engine.subPhaseIdx]?.label.toUpperCase() || 'TRABAJO' : 'TRABAJO',
    rep_rest: 'MICRO-PAUSA',
    set_rest: 'DESCANSO SERIE',
    done: 'COMPLETADO',
  };

  useEffect(() => {
    if (modeTab === 'free') {
      onRunningChange?.({
        running: freeRunning,
        secondsLeft: freeSeconds,
        phaseLabel: freeModeKind === 'stopwatch' ? 'CRONÓMETRO' : 'DESCANSO',
        title: 'Modo Libre',
      });
      return;
    }
    onRunningChange?.({
      running: engine.running,
      secondsLeft: engine.secondsLeft,
      phaseLabel: phaseLabelMap[engine.phase],
      title: localTitle,
    });
  }, [
    modeTab,
    freeRunning,
    freeSeconds,
    freeModeKind,
    engine.running,
    engine.secondsLeft,
    engine.phase,
    engine.subPhaseIdx,
    localTitle,
  ]);

  // Wake Lock mientras cualquiera de los dos modos esté corriendo
  const anyRunning = modeTab === 'intervals' ? engine.running : freeRunning;
  useEffect(() => {
    if (anyRunning) {
      void requestScreenWakeLock().then((handle) => {
        wakeLockRef.current = handle;
      });
    } else if (wakeLockRef.current) {
      void releaseScreenWakeLock(wakeLockRef.current);
      wakeLockRef.current = null;
    }
    return () => {
      if (wakeLockRef.current) {
        void releaseScreenWakeLock(wakeLockRef.current);
        wakeLockRef.current = null;
      }
    };
  }, [anyRunning]);

  // Motor principal de 1 segundo SIN efectos secundarios dentro de updaters de React
  useEffect(() => {
    if (modeTab !== 'intervals' || !engine.running || engine.phase === 'done') return;
    let lastTickMs = Date.now();
    const id = window.setInterval(() => {
      const now = Date.now();
      const elapsedSec = Math.max(1, Math.min(5, Math.round((now - lastTickMs) / 1000)));
      lastTickMs = now;

      let current = engineRef.current;
      let latestCue: ReturnType<typeof tickTimerSecondPure>['cue'] = null;
      for (let i = 0; i < elapsedSec; i++) {
        const step = tickTimerSecondPure(current, presetRef.current);
        current = step.state;
        if (step.cue) latestCue = step.cue;
        if (current.phase === 'done') break;
      }

      engineRef.current = current;
      setEngine(current);
      if (latestCue) playCue(latestCue, mutedRef.current);
      if (current.phase === 'done' && hasNextInQueue && autoAdvanceQueue) {
        setNextItemCountdown(10);
      }
    }, 1000);

    return () => window.clearInterval(id);
  }, [modeTab, engine.running, engine.phase, hasNextInQueue, autoAdvanceQueue]);

  // Motor del modo Libre / Descanso
  useEffect(() => {
    if (modeTab !== 'free' || !freeRunning) return;
    const id = window.setInterval(() => {
      setFreeSeconds((prev) => {
        if (freeModeKind === 'stopwatch') return prev + 1;
        if (prev <= 1) {
          setFreeRunning(false);
          playCue('complete', mutedRef.current);
          return 0;
        }
        if (prev <= 4) playCue('countdown', mutedRef.current);
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [modeTab, freeRunning, freeModeKind]);

  // Avance automático al siguiente ejercicio de la sesión
  useEffect(() => {
    if (engine.phase !== 'done' || nextItemCountdown === null || !hasNextInQueue) return;
    const id = window.setTimeout(() => {
      if (nextItemCountdown <= 1) {
        setNextItemCountdown(null);
        onSelectQueueIndex?.(queueIndex + 1);
      } else {
        setNextItemCountdown(nextItemCountdown - 1);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [engine.phase, nextItemCountdown, hasNextInQueue, queueIndex, onSelectQueueIndex]);

  if (!open) return null;

  const phaseColor: Record<TimerPhaseKind, string> = {
    prep: 'bg-amber-500',
    work: 'bg-emerald-600',
    rep_rest: 'bg-sky-600',
    set_rest: 'bg-slate-800',
    done: 'bg-slate-900',
  };

  const resetIntervals = (p: TimerPreset = localPreset) => {
    const fresh = createInitialTimerState(p);
    engineRef.current = fresh;
    setEngine(fresh);
    setNextItemCountdown(null);
  };

  const handleAdvancePhase = () => {
    const { state: nextState, cue } = advanceTimerPhasePure(engineRef.current, presetRef.current);
    engineRef.current = nextState;
    setEngine(nextState);
    if (cue) playCue(cue, mutedRef.current);
    if (nextState.phase === 'done' && hasNextInQueue && autoAdvanceQueue) {
      setNextItemCountdown(10);
    }
  };

  const updateCustomField = (field: keyof TimerPreset, delta: number, minVal: number) => {
    setLocalPreset((prev) => {
      const current = typeof prev[field] === 'number' ? (prev[field] as number) : 0;
      const nextVal = Math.max(minVal, current + delta);
      const updated: TimerPreset = { ...prev, [field]: nextVal };
      presetRef.current = updated;
      if (!engineRef.current.running) {
        if (field === 'workSeconds' && engineRef.current.phase === 'work') {
          const patched = { ...engineRef.current, secondsLeft: getWorkSeconds(updated, 0) };
          engineRef.current = patched;
          setEngine(patched);
        } else if (engineRef.current.phase === 'prep') {
          const patched = createInitialTimerState(updated);
          engineRef.current = patched;
          setEngine(patched);
        }
      }
      return updated;
    });
  };

  const applyQuickPreset = (item: { title: string; preset: TimerPreset }) => {
    setModeTab('intervals');
    setLocalPreset(item.preset);
    setLocalTitle(item.title);
    presetRef.current = item.preset;
    resetIntervals(item.preset);
    onSelectQuickPreset?.(item.preset, item.title);
  };

  const startQuickRest = (seconds: number) => {
    setModeTab('free');
    setFreeModeKind('countdown');
    setFreeSeconds(seconds);
    setFreeRunning(true);
    playCue('work_start', mutedRef.current);
  };

  const headerBg = modeTab === 'free' ? 'bg-slate-900' : phaseColor[engine.phase];
  const headerPhaseText =
    modeTab === 'free'
      ? freeModeKind === 'stopwatch'
        ? 'CRONÓMETRO LIBRE'
        : 'DESCANSO RÁPIDO'
      : phaseLabelMap[engine.phase];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-xl safe-bottom max-h-[92vh] flex flex-col">
        {/* Cabecera */}
        <div className={`${headerBg} text-white px-5 py-4 flex items-center justify-between shrink-0`}>
          <div className="min-w-0 pr-2">
            <div className="text-[11px] font-mono tracking-wider opacity-90">{headerPhaseText}</div>
            <div className="text-sm font-semibold truncate">
              {modeTab === 'free' ? 'Reloj / Descanso entre pegues' : localTitle}
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {modeTab === 'intervals' &&
              hasQueue &&
              queue?.[queueIndex] &&
              ((queue[queueIndex].coachingCues?.length ?? 0) > 0 ||
                (queue[queueIndex].howToPerform?.length ?? 0) > 0) && (
                <button
                  type="button"
                  onClick={() => setShowTechCues((s) => !s)}
                  className={`rounded-lg px-2 py-1 text-[11px] font-bold inline-flex items-center gap-1 ${
                    showTechCues ? 'bg-white text-slate-900' : 'bg-white/15 hover:bg-white/25 text-white'
                  }`}
                  aria-label="Ver técnica del ejercicio"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  <span>Técnica</span>
                </button>
              )}
            {modeTab === 'intervals' && (
              <button
                type="button"
                onClick={() => setShowControls((s) => !s)}
                className={`rounded-lg p-1.5 ${showControls ? 'bg-white/25' : 'hover:bg-white/15'}`}
                aria-label="Presets y ajuste de tiempos"
              >
                <SlidersHorizontal className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="rounded-lg p-1.5 hover:bg-white/15"
              aria-label="Silenciar"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 hover:bg-white/15" aria-label="Minimizar">
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Selector de modo: Por Series | Descanso / Libre */}
        <div className="px-4 pt-3 shrink-0">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setModeTab('intervals')}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                modeTab === 'intervals' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Por Series (Auto)
            </button>
            <button
              type="button"
              onClick={() => setModeTab('free')}
              className={`rounded-lg py-1.5 text-xs font-semibold ${
                modeTab === 'free' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Descanso / Libre
            </button>
          </div>
        </div>

        {/* Barra de cola de sesión */}
        {modeTab === 'intervals' && hasQueue && queue && (
          <div className="mt-2 bg-slate-100 border-y border-slate-200 px-4 py-2 flex items-center justify-between text-xs shrink-0">
            <button
              type="button"
              disabled={queueIndex <= 0}
              onClick={() => onSelectQueueIndex?.(queueIndex - 1)}
              className="rounded-md p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30"
              aria-label="Ejercicio anterior"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="font-mono font-semibold text-slate-800">
              Sesión · Ejercicio {queueIndex + 1} / {queue.length}
            </div>
            <button
              type="button"
              disabled={!hasNextInQueue}
              onClick={() => onSelectQueueIndex?.(queueIndex + 1)}
              className="rounded-md p-1 text-slate-600 hover:bg-slate-200 disabled:opacity-30"
              aria-label="Siguiente ejercicio"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        )}

        <div className="overflow-y-auto p-5 text-center space-y-4">
          {modeTab === 'free' ? (
            <div className="space-y-4">
              <div className="flex justify-center gap-1.5">
                {([60, 120, 180, 240] as const).map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => startQuickRest(sec)}
                    className="rounded-lg border border-slate-300 bg-slate-50 px-3 py-1.5 text-xs font-mono font-semibold text-slate-800 hover:border-slate-900"
                  >
                    {sec / 60}:00
                  </button>
                ))}
              </div>

              <div className="text-6xl font-mono font-bold tracking-tight tabular-nums text-slate-900">
                {formatClock(freeSeconds)}
              </div>

              <div className="flex items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setFreeRunning(false);
                    setFreeModeKind('stopwatch');
                    setFreeSeconds(0);
                  }}
                  className="rounded-xl border border-slate-300 p-3 text-slate-700 hover:bg-slate-50"
                  aria-label="Reiniciar cronómetro"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setFreeRunning((r) => !r)}
                  className="rounded-xl bg-slate-900 text-white px-8 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
                >
                  {freeRunning ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                  {freeRunning ? 'Pausar' : 'Iniciar'}
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Panel rápido de técnica sin salir del temporizador */}
              {showTechCues && hasQueue && queue?.[queueIndex] && (
                <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3 text-left space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-[#0e4a80]">
                      Claves técnicas en vivo
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowTechCues(false)}
                      className="text-[11px] font-semibold text-slate-500 hover:text-slate-800"
                    >
                      Ocultar
                    </button>
                  </div>
                  {(queue[queueIndex].coachingCues || []).length > 0 && (
                    <ul className="space-y-1 text-[11px] text-slate-800 list-disc pl-4">
                      {queue[queueIndex].coachingCues!.slice(0, 4).map((cue, i) => (
                        <li key={i}>{cue}</li>
                      ))}
                    </ul>
                  )}
                  {(queue[queueIndex].howToPerform || []).length > 0 && (
                    <ol className="space-y-1 text-[11px] text-slate-700 list-decimal pl-4 border-t border-sky-200/70 pt-1.5">
                      {queue[queueIndex].howToPerform!.slice(0, 4).map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                  )}
                </div>
              )}

              {/* Panel desplegable de presets rápidos y edición manual */}
              {showControls && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-left space-y-3">
                  <div>
                    <div className="text-[11px] font-bold text-slate-700 uppercase tracking-wide mb-1.5">
                      Presets rápidos
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {QUICK_TIMER_PRESETS.map((qp) => (
                        <button
                          key={qp.label}
                          type="button"
                          onClick={() => applyQuickPreset(qp)}
                          className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-800 hover:border-slate-900"
                        >
                          {qp.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    {(
                      [
                        ['sets', 'Series', 1, 1],
                        ['repsPerSet', 'Reps/serie', 1, 1],
                        ['workSeconds', 'Trabajo (s)', 5, 1],
                        ['restBetweenRepsSeconds', 'Pausa rep (s)', 5, 0],
                        ['restBetweenSetsSeconds', 'Desc. serie (s)', 15, 0],
                      ] as const
                    ).map(([field, label, step, minVal]) => (
                      <div
                        key={field}
                        className="flex items-center justify-between rounded-lg border border-slate-200 bg-white px-2 py-1.5"
                      >
                        <span className="text-[11px] text-slate-600">{label}</span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => updateCustomField(field, -step, minVal)}
                            className="rounded p-0.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="font-mono font-semibold text-slate-900 w-7 text-center">
                            {localPreset[field] as number}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateCustomField(field, step, minVal)}
                            className="rounded p-0.5 text-slate-600 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {(() => {
                const currentItem = hasQueue && queue ? queue[queueIndex] : undefined;
                const activeLabel = currentItem?.loadLabel || loadLabel;
                const canNudge =
                  Boolean(onNudgeLoad) &&
                  Boolean(activeExerciseId) &&
                  (currentItem?.adjustKind === 'kg' || currentItem?.adjustKind === 'grade');
                const step = currentItem?.stepKg ?? 2.5;
                if (!activeLabel && !currentItem?.autoregCue) return null;
                return (
                  <div className="space-y-1.5">
                    {activeLabel && (
                      <div className="inline-flex flex-wrap items-center justify-center gap-1.5">
                        {canNudge && (
                          <button
                            type="button"
                            onClick={() =>
                              onNudgeLoad?.(
                                activeExerciseId!,
                                currentItem!.adjustKind === 'kg' ? -step : -1,
                                currentItem!.adjustKind as 'kg' | 'grade'
                              )
                            }
                            className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-slate-700 hover:bg-slate-100"
                            aria-label="Reducir carga en vivo"
                          >
                            −{currentItem!.adjustKind === 'kg' ? `${step} kg` : '1 gr'}
                          </button>
                        )}
                        <div className="inline-block rounded-full bg-slate-100 border border-slate-200 px-3 py-1 text-xs font-mono font-semibold text-slate-800">
                          {activeLabel}
                        </div>
                        {canNudge && (
                          <button
                            type="button"
                            onClick={() =>
                              onNudgeLoad?.(
                                activeExerciseId!,
                                currentItem!.adjustKind === 'kg' ? step : 1,
                                currentItem!.adjustKind as 'kg' | 'grade'
                              )
                            }
                            className="rounded-full border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-slate-700 hover:bg-slate-100"
                            aria-label="Subir carga en vivo"
                          >
                            +{currentItem!.adjustKind === 'kg' ? `${step} kg` : '1 gr'}
                          </button>
                        )}
                      </div>
                    )}
                    {currentItem?.autoregCue && (
                      <p className="text-[11px] text-slate-500 max-w-sm mx-auto leading-snug">
                        {currentItem.autoregCue}
                      </p>
                    )}
                  </div>
                );
              })()}

              {lastLogCurrent && (
                <div className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 border border-indigo-200 px-3 py-1 text-[11px] font-medium text-indigo-950">
                  <History className="h-3 w-3 text-indigo-700 shrink-0" />
                  <span>
                    Última vez: <strong>{lastLogCurrent.summaryText}</strong>
                  </span>
                </div>
              )}

              <div className="text-6xl font-mono font-bold tracking-tight tabular-nums text-slate-900">
                {formatClock(engine.secondsLeft)}
              </div>

              {engine.phase !== 'done' && (
                <div className="flex flex-wrap items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setEngine((prev) => {
                        const next = { ...prev, secondsLeft: Math.max(1, prev.secondsLeft - 15) };
                        engineRef.current = next;
                        return next;
                      })
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-slate-600 hover:bg-slate-50"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setEngine((prev) => {
                        const next = { ...prev, secondsLeft: prev.secondsLeft + 15 };
                        engineRef.current = next;
                        return next;
                      })
                    }
                    className="rounded-lg border border-slate-200 px-2.5 py-1 text-[11px] font-mono text-slate-600 hover:bg-slate-50"
                  >
                    +15s
                  </button>
                  <span className="text-slate-300 text-xs px-0.5">|</span>
                  {([120, 180, 240] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => startQuickRest(sec)}
                      className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-1 text-[11px] font-mono font-semibold text-sky-900 hover:bg-sky-100"
                      title={`Iniciar descanso rápido de ${sec / 60} min`}
                    >
                      Desc. {sec / 60}m
                    </button>
                  ))}
                </div>
              )}

              <div className="flex justify-center gap-6 text-xs font-mono text-slate-600">
                <span>
                  Serie <strong className="text-slate-900">{engine.setIdx}/{localPreset.sets}</strong>
                </span>
                <span>
                  Rep <strong className="text-slate-900">{engine.repIdx}/{localPreset.repsPerSet}</strong>
                </span>
              </div>

              {activePhases && engine.phase === 'work' && (
                <div className="flex justify-center gap-1.5">
                  {activePhases.map((p, idx) => (
                    <span
                      key={p.label}
                      className={`rounded-md px-2 py-0.5 text-[10px] font-mono ${
                        idx === engine.subPhaseIdx
                          ? 'bg-emerald-600 text-white font-semibold'
                          : 'bg-slate-100 text-slate-500'
                      }`}
                    >
                      {p.label} ({p.seconds}s)
                    </span>
                  ))}
                </div>
              )}

              <div className="flex items-center justify-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => resetIntervals()}
                  className="rounded-xl border border-slate-300 p-3 text-slate-700 hover:bg-slate-50"
                  aria-label="Reiniciar"
                >
                  <RotateCcw className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (engine.phase === 'done') {
                      const restarted = { ...createInitialTimerState(localPreset), running: true };
                      engineRef.current = restarted;
                      setEngine(restarted);
                      setNextItemCountdown(null);
                      return;
                    }
                    setEngine((prev) => {
                      const next = { ...prev, running: !prev.running };
                      engineRef.current = next;
                      return next;
                    });
                  }}
                  className="rounded-xl bg-slate-900 text-white px-8 py-3.5 text-sm font-semibold inline-flex items-center gap-2"
                >
                  {engine.running ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
                  {engine.running ? 'Pausar' : engine.phase === 'done' ? 'Repetir' : 'Iniciar'}
                </button>
                <button
                  type="button"
                  onClick={handleAdvancePhase}
                  disabled={engine.phase === 'done'}
                  className="rounded-xl border border-slate-300 p-3 text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  aria-label="Saltar fase"
                >
                  <SkipForward className="h-5 w-5" />
                </button>
              </div>

              {hasQueue && (
                <div className="pt-2 border-t border-slate-100 space-y-2">
                  <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600">
                    <input
                      type="checkbox"
                      checked={autoAdvanceQueue}
                      onChange={(e) => {
                        setAutoAdvanceQueue(e.target.checked);
                        if (!e.target.checked) setNextItemCountdown(null);
                      }}
                      className="rounded border-slate-300"
                    />
                    Avance automático al siguiente ejercicio (10s)
                  </label>

                  {engine.phase === 'done' && hasNextInQueue && queue && (
                    <button
                      type="button"
                      onClick={() => {
                        setNextItemCountdown(null);
                        onSelectQueueIndex?.(queueIndex + 1);
                      }}
                      className="w-full rounded-xl bg-emerald-600 text-white py-2.5 px-4 text-xs font-semibold hover:bg-emerald-700"
                    >
                      Siguiente: {queue[queueIndex + 1].title}
                      {nextItemCountdown !== null ? ` (${nextItemCountdown}s)` : ''} →
                    </button>
                  )}
                </div>
              )}

              {/* Auto-progresión inteligente post-ejercicio (1 toque + Deshacer) */}
              {(() => {
                const currentItem = hasQueue && queue ? queue[queueIndex] : undefined;
                const canAutoProgress =
                  Boolean(onNudgeLoad) &&
                  Boolean(activeExerciseId) &&
                  (currentItem?.adjustKind === 'kg' || currentItem?.adjustKind === 'grade');
                if (!canAutoProgress || !currentItem) return null;
                const kind = currentItem.adjustKind as 'kg' | 'grade';
                const step = currentItem.stepKg ?? 2.5;
                const downStep = kind === 'kg' ? Math.min(2.5, step * 2) : 1;
                const upLabel = kind === 'kg' ? `+${step} kg` : '+1 grado';
                const downLabel = kind === 'kg' ? `−${downStep} kg` : '−1 grado';

                return (
                  <div className="pt-2 border-t border-slate-100 text-left space-y-2">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      ¿Cómo fue la carga? (calibra tu próxima sesión)
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          onNudgeLoad?.(activeExerciseId!, kind === 'kg' ? step : 1, kind);
                          setFeedbackToast({
                            exerciseId: activeExerciseId!,
                            label: `Próxima sesión ajustada (${upLabel})`,
                            undoDelta: kind === 'kg' ? -step : -1,
                            kind,
                          });
                        }}
                        className="rounded-xl border border-emerald-300 bg-emerald-50 py-2 px-1.5 text-center hover:bg-emerald-100"
                      >
                        <div className="text-[11px] font-bold text-emerald-950">Sobró</div>
                        <div className="text-[10px] font-mono text-emerald-700">{upLabel}</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCompletedMap((p) => ({ ...p, [activeKey]: true }));
                          setFeedbackToast({
                            exerciseId: activeExerciseId!,
                            label: 'Carga perfecta mantenida ✓',
                            undoDelta: 0,
                            kind,
                          });
                        }}
                        className="rounded-xl border border-slate-300 bg-slate-50 py-2 px-1.5 text-center hover:bg-slate-100"
                      >
                        <div className="text-[11px] font-bold text-slate-900">Justo ✓</div>
                        <div className="text-[10px] font-mono text-slate-500">Mantener</div>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onNudgeLoad?.(activeExerciseId!, kind === 'kg' ? -downStep : -1, kind);
                          setFeedbackToast({
                            exerciseId: activeExerciseId!,
                            label: `Próxima sesión bajada (${downLabel})`,
                            undoDelta: kind === 'kg' ? downStep : 1,
                            kind,
                          });
                        }}
                        className="rounded-xl border border-amber-300 bg-amber-50 py-2 px-1.5 text-center hover:bg-amber-100"
                      >
                        <div className="text-[11px] font-bold text-amber-950">Fallé / &gt;15°</div>
                        <div className="text-[10px] font-mono text-amber-800">{downLabel}</div>
                      </button>
                    </div>

                    {feedbackToast && feedbackToast.exerciseId === activeExerciseId && (
                      <div className="rounded-lg bg-slate-900 text-white px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
                        <span>{feedbackToast.label}</span>
                        {feedbackToast.undoDelta !== 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              onNudgeLoad?.(
                                feedbackToast.exerciseId,
                                feedbackToast.undoDelta,
                                feedbackToast.kind
                              );
                              setFeedbackToast(null);
                            }}
                            className="font-bold text-sky-300 hover:underline shrink-0"
                          >
                            Deshacer
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })()}

              {/* Checklist simple + campo rápido de carga real */}
              <div className="pt-3 border-t border-slate-200 text-left space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wide text-slate-600">
                    {hasQueue
                      ? `Checklist de sesión (${
                          queue!.filter((item, i) => completedMap[`${i}:${item.exerciseId}`]).length
                        }/${queue!.length})`
                      : 'Anotar carga real'}
                  </span>
                  {onLogFinished && (
                    <button
                      type="button"
                      onClick={() => onLogFinished(buildLogDraft())}
                      className="rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold hover:bg-emerald-700"
                    >
                      ✓ Registrar entreno
                    </button>
                  )}
                </div>

                {hasQueue && queue ? (
                  <div className="space-y-1.5 max-h-44 overflow-y-auto pr-0.5">
                    {queue.map((item, idx) => {
                      const key = `${idx}:${item.exerciseId}`;
                      const checked = Boolean(completedMap[key]);
                      const isCurrent = idx === queueIndex;
                      const prev = getLastExerciseLog(item.exerciseId, workoutLogs);
                      return (
                        <div
                          key={key}
                          className={`rounded-xl border px-2.5 py-2 flex items-center gap-2 transition ${
                            isCurrent
                              ? 'border-slate-900 bg-slate-50'
                              : checked
                                ? 'border-emerald-200 bg-emerald-50/40'
                                : 'border-slate-200 bg-white'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCompletedMap((p) => ({ ...p, [key]: !p[key] }))
                            }
                            aria-label={checked ? 'Marcar pendiente' : 'Marcar como hecho'}
                            className={`h-5 w-5 rounded flex items-center justify-center border shrink-0 ${
                              checked
                                ? 'border-emerald-600 bg-emerald-600 text-white'
                                : 'border-slate-300 bg-white text-transparent'
                            }`}
                          >
                            <Check className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onSelectQueueIndex?.(idx)}
                            className="min-w-0 flex-1 text-left"
                          >
                            <div
                              className={`text-xs font-semibold truncate ${
                                checked ? 'line-through text-slate-500' : 'text-slate-900'
                              }`}
                            >
                              {idx + 1}. {item.title}
                            </div>
                            {prev?.loadUsed && (
                              <div className="text-[10px] font-mono text-indigo-700 truncate">
                                Última: {prev.loadUsed}
                              </div>
                            )}
                          </button>
                          <input
                            type="text"
                            value={loadInputs[key] || ''}
                            onChange={(e) =>
                              setLoadInputs((p) => ({ ...p, [key]: e.target.value }))
                            }
                            placeholder={prev?.loadUsed || 'Carga...'}
                            aria-label={`Carga real para ${item.title}`}
                            className="w-24 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-mono text-slate-900 focus:border-slate-900 focus:outline-none"
                          />
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-2 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setCompletedMap((p) => ({ ...p, [activeKey]: !p[activeKey] }))
                      }
                      aria-label="Marcar como hecho"
                      className={`h-5 w-5 rounded flex items-center justify-center border shrink-0 ${
                        completedMap[activeKey]
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <input
                      type="text"
                      value={loadInputs[activeKey] || ''}
                      onChange={(e) =>
                        setLoadInputs((p) => ({ ...p, [activeKey]: e.target.value }))
                      }
                      placeholder={
                        lastLogCurrent?.loadUsed
                          ? `Última vez: ${lastLogCurrent.loadUsed}`
                          : 'Carga real usada (ej. +15 kg, 7a+, PC)'
                      }
                      aria-label="Carga real usada"
                      className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-mono text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>
                )}
              </div>

              {engine.phase === 'done' && onLogFinished && (
                <button
                  type="button"
                  onClick={() => onLogFinished(buildLogDraft())}
                  className="w-full rounded-xl bg-emerald-600 text-white py-2.5 px-4 text-xs font-bold hover:bg-emerald-700"
                >
                  ✓ Guardar este entreno en mi Registro
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

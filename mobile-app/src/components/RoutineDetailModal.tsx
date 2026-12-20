import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CalendarPlus,
  Check,
  ChevronRight,
  ClipboardCheck,
  Clock,
  Dumbbell,
  History,
  Minus,
  Package,
  Play,
  Plus,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import type {
  ExerciseCategoryId,
  ExerciseItem,
  InjuryId,
  InjuryRule,
  SavedExerciseLoadOverride,
  TimerQueueItem,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import { getLastExerciseLog } from '../lib/logbookEngine.ts';
import {
  getAutoregulationCueForExercise,
  getRecommendedProgressionForRoutine,
} from '../lib/assessmentEngine.ts';
import {
  CRIMPD_ROUTINE_CATEGORIES,
  CRIMPD_SUBCATEGORY_MAP,
  EFFORT_RATING_META,
  getRoutineEffort,
  getRoutineSubcategory,
  type CrimpdRoutineDef,
  type CrimpdRoutineStepRole,
} from '../lib/crimpdLibrary.ts';
import { computeExerciseLoad } from '../lib/loadCalculator.ts';
import { formatExerciseTitle } from '../lib/displayHelpers.ts';
import {
  analyzeExerciseMuscles,
  getMatchingActiveInjuries,
  type BodyZoneId,
  type MuscleAnalysis,
} from '../lib/exerciseGuidance.ts';
import { DAY_LABELS, estimateSessionDurationMinutes } from '../lib/planEngine.ts';
import { BodyMapSvg } from './BodyMapSvg.tsx';

interface Props {
  routine: CrimpdRoutineDef | null;
  exercisesById: Map<string, ExerciseItem>;
  user: UserBenchmarksState;
  injuryRules: Partial<Record<InjuryId, InjuryRule>> & Record<string, InjuryRule | undefined>;
  workoutLogs?: WorkoutLogEntry[];
  activePlanTitle?: string;
  loadOverrides?: Record<string, SavedExerciseLoadOverride>;
  onAdjustExerciseLoad?: (
    exerciseId: string,
    updater: (prev?: SavedExerciseLoadOverride) => SavedExerciseLoadOverride | undefined
  ) => void;
  onOpenAssessment?: () => void;
  onSelectExercise: (ex: ExerciseItem) => void;
  onStartRoutineTimer: (routine: CrimpdRoutineDef, queue: TimerQueueItem[]) => void;
  onAddRoutineToDay: (
    routine: CrimpdRoutineDef,
    dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7,
    resolvedExerciseIds?: string[],
    progressionSuffix?: string,
    overrides?: Record<string, { customPrescription?: string }>
  ) => void;
  onLogRoutine: (
    routine: CrimpdRoutineDef,
    totalMinutes: number,
    primaryCategory: ExerciseCategoryId,
    highTendonLoad: boolean
  ) => void;
  onDeleteCustomRoutine?: (routineId: string) => void;
  onGoToPlan: () => void;
  onClose: () => void;
}

const ROLE_STYLES: Record<CrimpdRoutineStepRole['roleLabel'], string> = {
  Calentamiento: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  Activación: 'bg-teal-50 text-teal-800 border-teal-200',
  Principal: 'bg-slate-900 text-white border-slate-900',
  Complemento: 'bg-sky-50 text-sky-900 border-sky-200',
  Core: 'bg-indigo-50 text-indigo-900 border-indigo-200',
  'Prehab / Cierre': 'bg-amber-50 text-amber-900 border-amber-200',
};

const DAYS: Array<1 | 2 | 3 | 4 | 5 | 6 | 7> = [1, 2, 3, 4, 5, 6, 7];

export function RoutineDetailModal({
  routine,
  exercisesById,
  user,
  injuryRules,
  workoutLogs = [],
  activePlanTitle,
  loadOverrides = {},
  onAdjustExerciseLoad,
  onOpenAssessment,
  onSelectExercise,
  onStartRoutineTimer,
  onAddRoutineToDay,
  onLogRoutine,
  onDeleteCustomRoutine,
  onGoToPlan,
  onClose,
}: Props) {
  const [showDayPicker, setShowDayPicker] = useState(false);
  const [selectedDay, setSelectedDay] = useState<1 | 2 | 3 | 4 | 5 | 6 | 7>(2);
  const [addedConfirmDay, setAddedConfirmDay] = useState<number | null>(null);
  const [selectedProgCode, setSelectedProgCode] = useState<'A' | 'B' | 'C'>('B');
  const [lowDayMode, setLowDayMode] = useState(false);

  const recommendation = useMemo(
    () => (routine ? getRecommendedProgressionForRoutine(routine, user, exercisesById) : null),
    [routine, user, exercisesById]
  );

  useEffect(() => {
    if (!routine) return;
    setLowDayMode(false);
    setAddedConfirmDay(null);
    setShowDayPicker(false);
    if (!routine.progressions || routine.progressions.length === 0) return;
    const rec = getRecommendedProgressionForRoutine(routine, user, exercisesById);
    const matched =
      routine.progressions.find((p) => p.code === rec.recommendedCode) ||
      routine.progressions.find((p) => p.code === 'B') ||
      routine.progressions[0];
    setSelectedProgCode(matched.code);
  }, [routine, user.assessment?.completedAt, user.maxHang20mmPctBw, user.weightedPullupPctBw]);

  const activeProgression = useMemo(() => {
    if (!routine?.progressions || routine.progressions.length === 0) return null;
    return (
      routine.progressions.find((p) => p.code === selectedProgCode) || routine.progressions[0]
    );
  }, [routine, selectedProgCode]);

  const resolvedSteps = useMemo(() => {
    if (!routine) return [];
    const activeSteps = activeProgression?.stepsOverride || routine.steps;
    return activeSteps
      .map((step) => {
        const ex = exercisesById.get(step.exerciseId);
        return ex ? { step, ex } : null;
      })
      .filter(
        (item): item is { step: CrimpdRoutineStepRole; ex: ExerciseItem } => item !== null
      );
  }, [routine, activeProgression, exercisesById]);

  const totalMinutes = useMemo(() => {
    const base = estimateSessionDurationMinutes(resolvedSteps.map((s) => s.ex));
    return Math.max(10, base + (activeProgression?.durationDeltaMin || 0));
  }, [resolvedSteps, activeProgression]);

  const highTendonLoad = useMemo(
    () => resolvedSteps.some((s) => s.ex.highTendonLoad),
    [resolvedSteps]
  );

  const primaryCategory: ExerciseCategoryId = useMemo(() => {
    const mainStep = resolvedSteps.find((s) => s.step.roleLabel === 'Principal');
    return mainStep?.ex.category || resolvedSteps[0]?.ex.category || 'finger_strength';
  }, [resolvedSteps]);

  const equipmentSummary = useMemo(() => {
    const unique = new Set<string>();
    for (const { ex } of resolvedSteps) {
      for (const rawItem of ex.equipmentText || []) {
        const chunk = rawItem.trim();
        if (chunk && !/^sin equipo/i.test(chunk) && !/^ninguno/i.test(chunk)) {
          unique.add(chunk);
        }
      }
    }
    return Array.from(unique).slice(0, 8);
  }, [resolvedSteps]);

  const injuryAlerts = useMemo(() => {
    if (user.activeInjuries.length === 0) return [];
    const alerts: Array<{
      exerciseTitle: string;
      injuryName: string;
      maxPain?: number;
      rule24hCheck?: string;
      exercise: ExerciseItem;
    }> = [];
    for (const { ex } of resolvedSteps) {
      const matched = getMatchingActiveInjuries(ex, user.activeInjuries);
      for (const injId of matched) {
        const rule = injuryRules[injId];
        alerts.push({
          exerciseTitle: formatExerciseTitle(ex.name).shortTitle,
          injuryName: rule?.label || injId,
          maxPain: rule?.maxAcceptablePainScale0to10,
          rule24hCheck: rule?.rule24hCheck,
          exercise: ex,
        });
      }
    }
    return alerts;
  }, [resolvedSteps, user.activeInjuries, injuryRules]);

  const combinedMuscleAnalysis = useMemo<MuscleAnalysis>(() => {
    const primSet = new Set<BodyZoneId>();
    const secSet = new Set<BodyZoneId>();
    const mainRoles = new Set<CrimpdRoutineStepRole['roleLabel']>([
      'Principal',
      'Complemento',
      'Core',
    ]);

    for (const { step, ex } of resolvedSteps) {
      const analysis = analyzeExerciseMuscles(ex);
      if (mainRoles.has(step.roleLabel)) {
        analysis.primaryZones.forEach((z) => primSet.add(z));
        analysis.secondaryZones.forEach((z) => secSet.add(z));
      } else {
        analysis.primaryZones.forEach((z) => secSet.add(z));
        analysis.secondaryZones.forEach((z) => secSet.add(z));
      }
    }
    // Si una rutina es 100% movilidad/activación y primSet quedó vacío, promover secSet
    if (primSet.size === 0) {
      for (const { ex } of resolvedSteps) {
        analyzeExerciseMuscles(ex).primaryZones.forEach((z) => primSet.add(z));
      }
    }
    for (const z of primSet) secSet.delete(z);

    return {
      primaryZones: Array.from(primSet),
      secondaryZones: Array.from(secSet),
      hasLocalizedBodyMap: primSet.size > 0 || secSet.size > 0,
      primaryRoleSummary:
        'Zonas protagonistas de los bloques principales y complementarios de la rutina.',
      secondaryRoleSummary:
        'Zonas estabilizadoras, calentamiento y prevención/antagonistas de cierre.',
      isGlobalOrSystemic: primSet.size === 0 && secSet.size === 0,
    };
  }, [resolvedSteps]);

  if (!routine) return null;

  const categoryMeta = CRIMPD_ROUTINE_CATEGORIES.find((c) => c.id === routine.categoryId);
  const subMeta = CRIMPD_SUBCATEGORY_MAP[getRoutineSubcategory(routine)];
  const activeEffortId = activeProgression?.effort || getRoutineEffort(routine);
  const effortMeta = EFFORT_RATING_META[activeEffortId];

  const lowDayFactor = lowDayMode ? 0.9 : 1;

  const nudgeExerciseLoad = (ex: ExerciseItem, direction: -1 | 1, kind: 'kg' | 'grade', stepKg: number) => {
    if (!onAdjustExerciseLoad) return;
    onAdjustExerciseLoad(ex.id, (prev) => {
      if (kind === 'kg') {
        const nextKg = Math.round(((prev?.kgDeltaOffset ?? 0) + direction * stepKg) * 10) / 10;
        return {
          ...prev,
          kgDeltaOffset: nextKg,
          updatedAt: new Date().toISOString(),
        };
      }
      const nextGrade = (prev?.gradeOffsetDelta ?? 0) + direction;
      return {
        ...prev,
        gradeOffsetDelta: nextGrade,
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const resetExerciseLoad = (exId: string) => {
    if (!onAdjustExerciseLoad) return;
    onAdjustExerciseLoad(exId, () => undefined);
  };

  const buildTimerQueue = (): TimerQueueItem[] =>
    resolvedSteps.map(({ step, ex }, idx) => {
      const isFirstMain =
        step.roleLabel === 'Principal' &&
        resolvedSteps.findIndex((s) => s.step.roleLabel === 'Principal') === idx;
      const load = computeExerciseLoad(
        ex,
        user,
        isFirstMain ? activeProgression?.targetPctOverride : undefined,
        loadOverrides[ex.id],
        lowDayFactor
      );
      const mergedPreset =
        isFirstMain && activeProgression?.primaryTimerOverride
          ? { ...ex.timerPreset, ...activeProgression.primaryTimerOverride }
          : ex.timerPreset;
      const mergedLoadLabel =
        isFirstMain && activeProgression
          ? `${activeProgression.code} (${activeProgression.label}) · ${
              activeProgression.targetPctOverride || load.isModified
                ? load.headline
                : activeProgression.primaryPrescriptionOverride || load.headline
            }`
          : load.headline;
      return {
        exerciseId: ex.id,
        title: `${step.roleLabel}: ${formatExerciseTitle(ex.name).shortTitle}`,
        loadLabel: mergedLoadLabel,
        preset: mergedPreset,
        routineId: routine.id,
        autoregCue: getAutoregulationCueForExercise(ex),
        adjustKind: load.adjustKind,
        stepKg: load.stepKg,
        coachingCues: ex.coachingCues,
        howToPerform: ex.howToPerform,
      };
    });

  const handleConfirmAddToDay = () => {
    const ids = resolvedSteps.map((s) => s.ex.id);
    const overrides: Record<string, { customPrescription?: string }> = {};
    resolvedSteps.forEach(({ step, ex }, idx) => {
      const isFirstMain =
        step.roleLabel === 'Principal' &&
        resolvedSteps.findIndex((s) => s.step.roleLabel === 'Principal') === idx;
      const load = computeExerciseLoad(
        ex,
        user,
        isFirstMain ? activeProgression?.targetPctOverride : undefined,
        loadOverrides[ex.id],
        lowDayFactor
      );
      if (isFirstMain && activeProgression) {
        overrides[ex.id] = {
          customPrescription:
            activeProgression.targetPctOverride || load.isModified
              ? `${activeProgression.code} (${activeProgression.label}) · ${load.headline}`
              : activeProgression.primaryPrescriptionOverride || activeProgression.prescriptionNote,
        };
      } else if (load.isModified) {
        overrides[ex.id] = {
          customPrescription: load.headline,
        };
      }
    });
    onAddRoutineToDay(
      routine,
      selectedDay,
      ids,
      activeProgression ? `${activeProgression.code} · ${activeProgression.label}` : undefined,
      Object.keys(overrides).length > 0 ? overrides : undefined
    );
    setAddedConfirmDay(selectedDay);
    setShowDayPicker(false);
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-2xl h-[93vh] sm:h-[90vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        {/* Cabecera */}
        <div className="px-4 py-3 border-b border-slate-200 bg-white">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                {categoryMeta && (
                  <span
                    className={`rounded border px-2 py-0.5 font-semibold ${categoryMeta.badgeClass}`}
                  >
                    {categoryMeta.title}
                  </span>
                )}
                {subMeta && (
                  <span className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-semibold text-slate-700">
                    {subMeta.label}
                  </span>
                )}
                <span
                  className={`rounded border px-2 py-0.5 font-semibold inline-flex items-center gap-1 ${effortMeta.pillClass}`}
                  title={`Calificación de esfuerzo: ${effortMeta.label} (${effortMeta.bars}/5)`}
                >
                  <span className="inline-flex items-end gap-[1.5px] h-2.5" aria-hidden="true">
                    {[1, 2, 3, 4, 5].map((bar) => (
                      <span
                        key={bar}
                        className="w-[2.5px] rounded-xs"
                        style={{
                          height: `${4 + bar * 1.4}px`,
                          backgroundColor: bar <= effortMeta.bars ? effortMeta.colorHex : '#cbd5e1',
                        }}
                      />
                    ))}
                  </span>
                  {effortMeta.label}
                </span>
                {routine.isQuick && (
                  <span className="rounded bg-emerald-100 text-emerald-950 border border-emerald-300 px-2 py-0.5 font-semibold inline-flex items-center gap-1">
                    <Zap className="h-3 w-3" />
                    Rápida{routine.bookBadge ? ` · ${routine.bookBadge}` : ''}
                  </span>
                )}
                <span className="rounded bg-slate-100 text-slate-600 px-2 py-0.5 inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" />~{totalMinutes} min · {resolvedSteps.length} ejercicios
                </span>
                {highTendonLoad && (
                  <span className="rounded bg-amber-100 text-amber-900 px-2 py-0.5 font-semibold">
                    Alta carga tendinosa (≥48h)
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">{routine.title}</h2>
              <p className="text-xs text-slate-600">{routine.subtitle}</p>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {routine.isCustom && onDeleteCustomRoutine && (
                <button
                  type="button"
                  onClick={() => {
                    onDeleteCustomRoutine(routine.id);
                    onClose();
                  }}
                  aria-label="Eliminar mi rutina"
                  title="Eliminar esta rutina guardada"
                  className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onClose}
                aria-label="Cerrar rutina"
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </div>

        {/* Cuerpo scrollable */}
        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
          {/* Alerta de lesión activa si aplica */}
          {injuryAlerts.length > 0 && (
            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 space-y-1.5">
              <div className="flex items-center gap-1.5 text-xs font-bold text-rose-900">
                <AlertTriangle className="h-4 w-4 shrink-0" />
                Precaución por tu lesión registrada
              </div>
              <p className="text-xs text-rose-900 leading-relaxed">
                {injuryAlerts.length === 1
                  ? `El ejercicio "${injuryAlerts[0].exerciseTitle}" está contraindicado para ${injuryAlerts[0].injuryName}.`
                  : `${injuryAlerts.length} ejercicios de esta rutina tienen restricción con tus lesiones activas.`}
                {' '}Toca el ejercicio en la lista inferior para revisar su alternativa segura.
              </p>
              {injuryAlerts[0]?.rule24hCheck && (
                <p className="text-[11px] text-rose-900/90 leading-snug pt-0.5">
                  {typeof injuryAlerts[0].maxPain === 'number' && (
                    <strong className="font-mono">Dolor máx ≤{injuryAlerts[0].maxPain}/10 · </strong>
                  )}
                  {injuryAlerts[0].rule24hCheck}
                </p>
              )}
            </div>
          )}

          {/* Confirmación de añadido al plan */}
          {addedConfirmDay !== null && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 px-3 py-2.5 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs text-emerald-950">
                <Check className="h-4 w-4 text-emerald-700 shrink-0" />
                <span>
                  Rutina añadida al <strong>{DAY_LABELS[addedConfirmDay as 1 | 2 | 3 | 4 | 5 | 6 | 7]?.full}</strong>
                  {activePlanTitle ? ` en "${activePlanTitle}"` : ''}.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToPlan();
                }}
                className="rounded-lg bg-emerald-700 text-white px-2.5 py-1 text-[11px] font-semibold shrink-0 hover:bg-emerald-800"
              >
                Ver en Planes →
              </button>
            </div>
          )}

          {/* Aviso de prerrequisito científico si aplica (López-Rivera, Feehally, CB3, Hörst) */}
          {recommendation?.safetyCaution && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 space-y-1">
              <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
                <ShieldAlert className="h-4 w-4 text-amber-700 shrink-0" />
                Prerrequisito fisiológico (según tus tests)
              </div>
              <p className="text-xs text-amber-900 leading-relaxed">
                {recommendation.safetyCaution}
              </p>
            </div>
          )}

          {/* Selector interactivo de Progresiones A / B / C (estilo Crimpd, preseleccionado por tus tests) */}
          {routine.progressions && routine.progressions.length > 0 && activeProgression && (
            <section className="rounded-xl border border-[#bedcf7] bg-[#f0f7ff]/70 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#0e4a80]">
                  Progresión Crimpd (A / B / C)
                </span>
                {recommendation?.isCalibrated ? (
                  <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                    Nivel {recommendation.recommendedCode} por tus tests
                  </span>
                ) : onOpenAssessment ? (
                  <button
                    type="button"
                    onClick={onOpenAssessment}
                    className="text-[10px] font-bold text-[#1d85e1] bg-white border border-[#bedcf7] rounded px-2 py-0.5 hover:bg-sky-50"
                  >
                    Calibrar mi nivel →
                  </button>
                ) : (
                  <span className="text-[10px] font-mono font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded px-1.5 py-0.5">
                    3 niveles desbloqueados
                  </span>
                )}
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {routine.progressions.map((prog) => {
                  const selected = prog.code === activeProgression.code;
                  const isRecommended = recommendation?.recommendedCode === prog.code;
                  const pEffort = EFFORT_RATING_META[prog.effort];
                  return (
                    <button
                      key={prog.code}
                      type="button"
                      onClick={() => setSelectedProgCode(prog.code)}
                      className={`rounded-xl border px-2 py-2 text-left transition ${
                        selected
                          ? 'border-[#1d85e1] bg-[#1d85e1] text-white shadow-xs'
                          : isRecommended
                            ? 'border-emerald-400 bg-emerald-50/60 text-slate-900 hover:border-[#1d85e1]'
                            : 'border-slate-200 bg-white text-slate-800 hover:border-[#1d85e1]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-xs font-mono font-extrabold inline-flex items-center gap-1">
                          {prog.code}
                          {isRecommended && (
                            <span
                              className={`rounded px-1 text-[8px] font-sans font-bold uppercase ${
                                selected
                                  ? 'bg-white/25 text-white'
                                  : 'bg-emerald-600 text-white'
                              }`}
                            >
                              Tu nivel
                            </span>
                          )}
                        </span>
                        <span
                          className={`text-[9px] font-mono font-semibold ${
                            selected ? 'text-sky-100' : 'text-slate-500'
                          }`}
                        >
                          {pEffort.label}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] font-bold truncate mt-0.5 ${
                          selected ? 'text-white' : 'text-slate-900'
                        }`}
                      >
                        {prog.label}
                      </div>
                    </button>
                  );
                })}
              </div>
              <div className="rounded-lg bg-white border border-slate-200/90 px-2.5 py-2 text-xs text-slate-800 space-y-1">
                <div>
                  <strong className="text-[#0e4a80]">Nivel {activeProgression.code}:</strong>{' '}
                  {activeProgression.prescriptionNote}
                </div>
                {recommendation && (
                  <div className="text-[11px] text-slate-500 font-mono">
                    Base ({recommendation.areaLabel}): {recommendation.reason}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Por qué funciona + nivel + fuentes */}
          <section className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                Lógica fisiológica de la sesión
              </h3>
              <span className="text-[11px] font-mono text-slate-600">{routine.levelLabel}</span>
            </div>
            <p className="text-xs text-slate-700 leading-relaxed">{routine.whyItWorks}</p>
            <div className="pt-1 border-t border-slate-200/80 flex items-center gap-1.5 text-[11px] text-slate-600">
              <BookOpen className="h-3.5 w-3.5 text-slate-500 shrink-0" />
              <span>
                <strong className="text-slate-700">Fuentes:</strong> {routine.sourcesLabel}
              </span>
            </div>
          </section>

          {/* Material necesario */}
          <section className="space-y-1.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-600 inline-flex items-center gap-1.5">
              <Package className="h-3.5 w-3.5" />
              Material necesario para la rutina
            </h3>
            {equipmentSummary.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {equipmentSummary.map((item) => (
                  <span
                    key={item}
                    className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700"
                  >
                    {item}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-600">
                Sin material especial requerido (peso corporal / suelo).
              </p>
            )}
          </section>

          {/* Secuencia ordenada de ejercicios con ajuste directo de cargas */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 inline-flex items-center gap-1.5">
                <Dumbbell className="h-3.5 w-3.5" />
                Secuencia de ejercicios ({resolvedSteps.length} pasos)
              </h3>
              <button
                type="button"
                onClick={() => setLowDayMode((v) => !v)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1 transition ${
                  lowDayMode
                    ? 'border-amber-500 bg-amber-100 text-amber-950'
                    : 'border-slate-200 bg-white text-slate-600 hover:border-slate-400'
                }`}
                title="Si te notas cansado en el calentamiento, reduce 10% la carga o 1 grado toda la sesión (Beastmaking p. 216)"
              >
                <SlidersHorizontal className="h-3 w-3" />
                {lowDayMode ? 'Día bajo activo (−10%)' : 'Día bajo (−10%)'}
              </button>
            </div>

            <ol className="space-y-2.5">
              {resolvedSteps.map(({ step, ex }, idx) => {
                const isFirstMain =
                  step.roleLabel === 'Principal' &&
                  resolvedSteps.findIndex((s) => s.step.roleLabel === 'Principal') === idx;
                const exOverride = loadOverrides[ex.id];
                const load = computeExerciseLoad(
                  ex,
                  user,
                  isFirstMain ? activeProgression?.targetPctOverride : undefined,
                  exOverride,
                  lowDayFactor
                );
                const formatted = formatExerciseTitle(ex.name);
                const isContraindicated =
                  user.activeInjuries.length > 0 &&
                  getMatchingActiveInjuries(ex, user.activeInjuries).length > 0;
                const canAdjust =
                  Boolean(onAdjustExerciseLoad) &&
                  (load.adjustKind === 'kg' || load.adjustKind === 'grade');
                const stepKg = load.stepKg ?? 2.5;
                const autoregCue = getAutoregulationCueForExercise(ex);

                return (
                  <li
                    key={`${activeProgression?.code || 'base'}-${ex.id}-${idx}`}
                    className={`rounded-xl border overflow-hidden transition ${
                      isContraindicated
                        ? 'border-rose-300 bg-rose-50/70'
                        : isFirstMain && activeProgression
                          ? 'border-[#1d85e1]/50 bg-[#f0f7ff]/40'
                          : 'border-slate-200 bg-white'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onSelectExercise(ex)}
                      className="w-full text-left p-3 hover:bg-slate-50/50 transition flex items-start gap-3"
                    >
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-slate-900 text-white text-xs font-mono font-bold mt-0.5">
                        {idx + 1}
                      </span>
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${ROLE_STYLES[step.roleLabel]}`}
                          >
                            {step.roleLabel}
                          </span>
                          {isFirstMain && activeProgression && (
                            <span className="rounded bg-[#1d85e1] text-white px-1.5 py-0.5 text-[10px] font-mono font-bold">
                              Nivel {activeProgression.code} · {activeProgression.label}
                            </span>
                          )}
                          <span className="text-[11px] font-mono text-slate-500">
                            {ex.durationMinutes} min
                          </span>
                          {isContraindicated && (
                            <span className="rounded bg-rose-200 text-rose-950 px-1.5 py-0.5 text-[10px] font-bold">
                              Revisar lesión
                            </span>
                          )}
                        </div>
                        <p className="text-sm font-bold text-slate-900 leading-snug">
                          {formatted.shortTitle}
                        </p>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <p className="text-xs font-mono font-bold text-amber-800">
                            {load.headline}
                          </p>
                          {load.isModified && (
                            <span className="rounded bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 text-[9px] font-mono font-bold">
                              Ajustada
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500">{load.detail}</p>
                        {isFirstMain && activeProgression?.primaryPrescriptionOverride && (
                          <p className="text-[11px] font-mono font-semibold text-[#0e4a80]">
                            ↳ {activeProgression.primaryPrescriptionOverride}
                          </p>
                        )}
                        {(() => {
                          const prev = getLastExerciseLog(ex.id, workoutLogs);
                          if (!prev) return null;
                          return (
                            <p className="text-[11px] font-medium text-indigo-800 inline-flex items-center gap-1">
                              <History className="h-3 w-3 shrink-0" />
                              Última vez: {prev.summaryText}
                            </p>
                          );
                        })()}
                        <p className="text-[11px] text-slate-600 line-clamp-2">{ex.shortSummary}</p>
                      </div>
                      <ChevronRight className="h-4 w-4 text-slate-400 shrink-0 mt-1" />
                    </button>

                    {/* Barra de ajuste rápido de carga + regla de autorregulación */}
                    {canAdjust && (
                      <div className="px-3 py-2 border-t border-slate-200/80 bg-slate-50/90 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-slate-600">
                            Ajustar carga
                          </span>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() =>
                                nudgeExerciseLoad(
                                  ex,
                                  -1,
                                  load.adjustKind as 'kg' | 'grade',
                                  stepKg
                                )
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-0.5"
                              aria-label={`Reducir carga de ${formatted.shortTitle}`}
                            >
                              <Minus className="h-3 w-3" />
                              {load.adjustKind === 'kg' ? `${stepKg} kg` : '1 grado'}
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                nudgeExerciseLoad(
                                  ex,
                                  1,
                                  load.adjustKind as 'kg' | 'grade',
                                  stepKg
                                )
                              }
                              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-mono font-bold text-slate-800 hover:bg-slate-100 inline-flex items-center gap-0.5"
                              aria-label={`Subir carga de ${formatted.shortTitle}`}
                            >
                              <Plus className="h-3 w-3" />
                              {load.adjustKind === 'kg' ? `${stepKg} kg` : '1 grado'}
                            </button>
                            {exOverride && (
                              <button
                                type="button"
                                onClick={() => resetExerciseLoad(ex.id)}
                                className="rounded-lg border border-slate-200 bg-white p-1 text-slate-500 hover:text-slate-900"
                                title="Restaurar carga calculada por tus tests"
                                aria-label="Restaurar carga original"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <p className="text-[10px] text-slate-600 leading-snug">{autoregCue}</p>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          </section>

          {/* Mapa anatómico combinado de toda la rutina */}
          <section className="space-y-2">
            <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700">
              Mapa muscular combinado de la rutina
            </h3>
            <BodyMapSvg mode="display" analysis={combinedMuscleAnalysis} />
          </section>
        </div>

        {/* Selector de día desplegable para añadir a Mi Semana */}
        {showDayPicker && (
          <div className="px-4 py-3 border-t border-slate-200 bg-slate-50 space-y-2.5">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-slate-900">
                ¿Qué día quieres añadir esta rutina a tu semana?
              </p>
              <button
                type="button"
                onClick={() => setShowDayPicker(false)}
                className="text-xs text-slate-500 hover:text-slate-800"
              >
                Cancelar
              </button>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {DAYS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setSelectedDay(d)}
                  className={`rounded-lg py-2 text-xs font-bold border transition ${
                    selectedDay === d
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  {DAY_LABELS[d].short}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={handleConfirmAddToDay}
              className="w-full rounded-xl bg-emerald-600 text-white py-2 text-xs font-bold hover:bg-emerald-700"
            >
              Confirmar y añadir al {DAY_LABELS[selectedDay].full}
            </button>
          </div>
        )}

        {/* Barra inferior fija de acciones */}
        <div className="px-3 py-3 border-t border-slate-200 bg-white grid grid-cols-12 gap-1.5 safe-bottom">
          <button
            type="button"
            onClick={() =>
              onLogRoutine(routine, totalMinutes, primaryCategory, highTendonLoad)
            }
            className="col-span-3 rounded-xl border border-slate-300 bg-white px-2 py-2.5 text-[11px] font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1"
          >
            <ClipboardCheck className="h-3.5 w-3.5 shrink-0" />
            <span>Registrar</span>
          </button>
          <button
            type="button"
            onClick={() => setShowDayPicker((v) => !v)}
            className="col-span-4 rounded-xl border border-slate-300 bg-slate-100 px-2 py-2.5 text-[11px] font-semibold text-slate-900 hover:bg-slate-200 inline-flex items-center justify-center gap-1"
          >
            <CalendarPlus className="h-3.5 w-3.5 shrink-0" />
            <span>+ Semana</span>
          </button>
          <button
            type="button"
            onClick={() => onStartRoutineTimer(routine, buildTimerQueue())}
            className="col-span-5 rounded-xl bg-slate-900 text-white px-2.5 py-2.5 text-xs font-bold hover:bg-slate-800 inline-flex items-center justify-center gap-1.5"
          >
            <Play className="h-3.5 w-3.5 shrink-0 fill-current" />
            <span>Empezar</span>
          </button>
        </div>
      </div>
    </div>
  );
}

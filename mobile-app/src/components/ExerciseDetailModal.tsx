import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownCircle,
  ArrowLeft,
  ArrowRight,
  ArrowUpCircle,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  History,
  Info,
  Package,
  Plus,
  RefreshCw,
  ShieldAlert,
  Star,
  Timer,
  X,
} from 'lucide-react';
import type {
  ExerciseItem,
  InjuryId,
  InjuryRule,
  SourceItem,
  TaxonomyData,
  TimerPreset,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import { computeExerciseLoad } from '../lib/loadCalculator.ts';
import { getLastExerciseLog } from '../lib/logbookEngine.ts';
import {
  computeLiveProgressionAdvice,
  getProgressionBadgeClasses,
} from '../lib/progressionEngine.ts';
import { TIER_LABELS, formatExerciseTitle } from '../lib/displayHelpers.ts';
import {
  analyzeExerciseMuscles,
  buildExecutionGuide,
  evaluateExercisePrecautions,
  extractGlossaryTerms,
  getLoadProgressionGuidance,
} from '../lib/exerciseGuidance.ts';
import { getRecommendedAlternatives } from '../lib/routineAssistant.ts';
import { ExerciseDiagram } from './ExerciseDiagram.tsx';
import { BodyMapSvg } from './BodyMapSvg.tsx';

interface Props {
  exercise: ExerciseItem | null;
  allExercises: ExerciseItem[];
  user: UserBenchmarksState;
  taxonomy: TaxonomyData;
  sourcesMap: Record<string, SourceItem>;
  injuryRules: Partial<Record<InjuryId, InjuryRule>> & Record<string, InjuryRule | undefined>;
  isFavorite: boolean;
  inSession: boolean;
  activeSessionTitle?: string;
  sessionIds: string[];
  isDeloadWeek?: boolean;
  workoutLogs?: WorkoutLogEntry[];
  currentStepLevel: number;
  onToggleFavorite: (id: string) => void;
  onToggleSession: (id: string) => void;
  onSelectStepLevel: (id: string, level: number) => void;
  onSelectExercise: (ex: ExerciseItem) => void;
  onOpenTimer: (preset: TimerPreset, title: string, loadLabel?: string, exerciseId?: string) => void;
  onLogExercise?: (ex: ExerciseItem, loadHeadline: string) => void;
  onClose: () => void;
}

export function ExerciseDetailModal({
  exercise,
  allExercises,
  user,
  taxonomy,
  sourcesMap,
  injuryRules,
  isFavorite,
  inSession,
  activeSessionTitle,
  sessionIds,
  isDeloadWeek,
  workoutLogs = [],
  currentStepLevel,
  onToggleFavorite,
  onToggleSession,
  onSelectStepLevel,
  onSelectExercise,
  onOpenTimer,
  onLogExercise,
  onClose,
}: Props) {
  const [sliderPct, setSliderPct] = useState<number | undefined>(undefined);
  const [historyStack, setHistoryStack] = useState<ExerciseItem[]>([]);
  const [showGlossary, setShowGlossary] = useState(false);

  // Al cambiar de ejercicio desde fuera o abrir alternativa, reiniciar deslizador
  useEffect(() => {
    setSliderPct(undefined);
    setShowGlossary(false);
  }, [exercise?.id]);

  // Si se cierra el modal, limpiar historial interno
  useEffect(() => {
    if (!exercise) {
      setHistoryStack([]);
    }
  }, [exercise]);

  const alternatives = useMemo(() => {
    if (!exercise) return [];
    return getRecommendedAlternatives(exercise, allExercises, user, sessionIds);
  }, [exercise, allExercises, user, sessionIds]);

  if (!exercise) return null;

  const prescription = computeExerciseLoad(exercise, user, sliderPct);
  const categoryObj = taxonomy.categories.find((c) => c.id === exercise.category);
  const precautions = evaluateExercisePrecautions(exercise, user, injuryRules);
  const muscleAnalysis = analyzeExerciseMuscles(exercise);
  const guide = buildExecutionGuide(exercise);
  const loadGuidance = getLoadProgressionGuidance(exercise, currentStepLevel, isDeloadWeek);
  const glossary = extractGlossaryTerms(exercise);
  const primaryCitation = exercise.citations[0];
  const primarySource = primaryCitation ? sourcesMap[primaryCitation.sourceId] : undefined;

  const handlePreviewAlternative = (alt: ExerciseItem) => {
    setHistoryStack((prev) => [...prev, exercise]);
    onSelectExercise(alt);
  };

  const handleGoBack = () => {
    const prev = historyStack[historyStack.length - 1];
    if (!prev) return;
    setHistoryStack((stack) => stack.slice(0, -1));
    onSelectExercise(prev);
  };

  const previousExercise = historyStack[historyStack.length - 1];

  return (
    <div className="fixed inset-0 z-[45] bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-2xl h-[93vh] sm:h-[90vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden">
        {/* Cabecera limpia y legible */}
        <div className="px-4 py-3 border-b border-slate-200 bg-white space-y-1.5">
          {previousExercise && (
            <button
              type="button"
              onClick={handleGoBack}
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-sky-800 hover:text-sky-950"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Volver a {formatExerciseTitle(previousExercise.name).shortTitle}
            </button>
          )}
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
                <span className="rounded bg-slate-100 text-slate-700 px-2 py-0.5 font-semibold">
                  {categoryObj?.shortLabel || exercise.category}
                </span>
                <span className="rounded bg-slate-100 text-slate-600 px-2 py-0.5">
                  {TIER_LABELS[exercise.minTier]} · {exercise.durationMinutes} min
                </span>
                {exercise.highTendonLoad && (
                  <span className="rounded bg-amber-100 text-amber-900 px-2 py-0.5 font-semibold">
                    Alta carga tendinosa (≥48h)
                  </span>
                )}
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">{exercise.name}</h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl p-2 text-slate-500 hover:bg-slate-100 shrink-0"
              aria-label="Cerrar ficha"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        {/* Contenido scrollable optimizado para uso en móvil mientras entrenas */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          <p className="text-xs text-slate-700 leading-relaxed">{exercise.shortSummary}</p>

          {/* 1. Precauciones personalizadas (lesión, equipo faltante o nivel) */}
          {precautions.length > 0 && (
            <div className="space-y-2">
              {precautions.map((prec, idx) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-3.5 space-y-1.5 ${
                    prec.severity === 'critical'
                      ? 'border-red-300 bg-red-50 text-red-950'
                      : 'border-amber-300 bg-amber-50 text-amber-950'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-xs font-bold">
                    {prec.severity === 'critical' ? (
                      <ShieldAlert className="h-4 w-4 text-red-700 shrink-0" />
                    ) : (
                      <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0" />
                    )}
                    <span>{prec.title}</span>
                  </div>
                  <p className="text-xs leading-relaxed">{prec.reason}</p>
                  {prec.detail && <p className="text-[11px] opacity-90">{prec.detail}</p>}
                  {(typeof prec.maxAcceptablePainScale0to10 === 'number' || prec.rule24hCheck) && (
                    <div className="rounded-lg border border-red-200/80 bg-white/70 px-2.5 py-1.5 text-[11px] space-y-0.5">
                      {typeof prec.maxAcceptablePainScale0to10 === 'number' && (
                        <div className="font-mono font-bold text-red-900">
                          Umbral dolor máximo: ≤{prec.maxAcceptablePainScale0to10}/10
                        </div>
                      )}
                      {prec.rule24hCheck && (
                        <p className="leading-snug">
                          <strong>Regla 24 h:</strong> {prec.rule24hCheck}
                        </p>
                      )}
                      {prec.deloadTrigger && (
                        <p className="leading-snug opacity-90">
                          <strong>Criterio de parada:</strong> {prec.deloadTrigger}
                        </p>
                      )}
                    </div>
                  )}
                  {alternatives.length > 0 && (
                    <a
                      href="#alternativas-compatibles"
                      className="inline-flex items-center gap-1 text-[11px] font-bold underline pt-0.5"
                    >
                      Revisar {alternatives.length} alternativas compatibles abajo
                      <ArrowRight className="h-3 w-3" />
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* 2. PRIORIDAD EN ENTRENO: Carga recomendada hoy + Cuándo subir / bajar / descargar */}
          <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-sky-950 uppercase tracking-wide">
                Carga Recomendada Hoy
              </span>
              {primarySource && (
                <span className="text-[10px] font-medium text-sky-800 truncate max-w-[55%]">
                  Fuente: {primarySource.title}
                </span>
              )}
            </div>

            {(() => {
              const lastLog = getLastExerciseLog(exercise.id, workoutLogs);
              const liveAdvice = computeLiveProgressionAdvice(exercise, workoutLogs, user.bodyWeightKg);
              return (
                <>
                  {lastLog && (
                    <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-2.5 py-2 flex items-center gap-2 text-xs text-indigo-950">
                      <History className="h-3.5 w-3.5 text-indigo-700 shrink-0" />
                      <span>
                        <strong>Última vez:</strong> {lastLog.summaryText}
                      </span>
                    </div>
                  )}
                  {liveAdvice.action !== 'routine' && (
                    <div
                      className={`rounded-lg border px-2.5 py-2 space-y-0.5 text-xs ${getProgressionBadgeClasses(
                        liveAdvice.action
                      )}`}
                    >
                      <div className="flex items-center justify-between gap-2 font-bold">
                        <span>
                          {liveAdvice.action === 'rotate_stimulus'
                            ? 'Rotación de estímulo'
                            : 'Progresión en vivo'}{' '}
                          · {liveAdvice.badgeLabel}
                        </span>
                        <span className="font-mono text-[11px]">{liveAdvice.deltaSummary}</span>
                      </div>
                      <p className="text-[11px] leading-snug opacity-90">{liveAdvice.rationale}</p>
                      <div className="text-[10px] font-mono opacity-75">{liveAdvice.citation}</div>
                    </div>
                  )}
                </>
              );
            })()}

            {loadGuidance.deloadBanner && (
              <div className="rounded-lg border border-indigo-300 bg-indigo-50 px-3 py-2 text-xs font-medium text-indigo-950">
                {loadGuidance.deloadBanner}
              </div>
            )}

            <div className="space-y-0.5">
              <div className="text-lg font-bold font-mono text-slate-900">{prescription.headline}</div>
              <div className="text-xs text-slate-700">{prescription.detail}</div>
              {prescription.subDetail && (
                <div className="text-xs font-medium text-sky-900">{prescription.subDetail}</div>
              )}
            </div>

            {prescription.sliderConfig && (
              <div className="pt-1 space-y-1">
                <input
                  type="range"
                  min={prescription.sliderConfig.min}
                  max={prescription.sliderConfig.max}
                  step={prescription.sliderConfig.step}
                  value={sliderPct ?? prescription.sliderConfig.defaultValue}
                  onChange={(e) => setSliderPct(Number(e.target.value))}
                  aria-label="Ajustar intensidad"
                  className="w-full accent-slate-900"
                />
                <div className="flex justify-between text-[11px] font-mono text-slate-600">
                  <span>{prescription.sliderConfig.min}%</span>
                  <span className="font-semibold text-slate-900">
                    Ajustado: {sliderPct ?? prescription.sliderConfig.defaultValue}{' '}
                    {prescription.sliderConfig.unit}
                  </span>
                  <span>{prescription.sliderConfig.max}%</span>
                </div>
              </div>
            )}

            {/* Cuándo subir, bajar o hacer descarga */}
            <div className="border-t border-sky-200/80 pt-2.5 space-y-2 text-xs">
              <div className="rounded-lg bg-emerald-50/90 border border-emerald-200 p-2.5 flex items-start gap-2">
                <ArrowUpCircle className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-emerald-950">Cuándo subir carga</div>
                  <p className="text-emerald-900 leading-relaxed mt-0.5">{loadGuidance.increaseRule}</p>
                </div>
              </div>
              <div className="rounded-lg bg-amber-50/90 border border-amber-200 p-2.5 flex items-start gap-2">
                <ArrowDownCircle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-950">Cuándo bajar carga</div>
                  <p className="text-amber-900 leading-relaxed mt-0.5">{loadGuidance.decreaseRule}</p>
                </div>
              </div>
              <div className="rounded-lg bg-indigo-50/90 border border-indigo-200 p-2.5 flex items-start gap-2">
                <RefreshCw className="h-4 w-4 text-indigo-700 shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-indigo-950">Cuándo hacer descarga</div>
                  <p className="text-indigo-900 leading-relaxed mt-0.5">{loadGuidance.deloadRule}</p>
                </div>
              </div>
              <p className="text-[11px] text-slate-700 pt-0.5">
                <strong>Ajuste de la fuente:</strong> {exercise.loadAdjustment.howToAdjust}
              </p>
            </div>
          </div>

          {/* 3. PRIORIDAD EN ENTRENO: Guía práctica para hacerlo bien */}
          <div className="rounded-xl border border-emerald-200 bg-emerald-50/35 p-3.5 space-y-3">
            <div className="text-xs font-bold text-emerald-950 uppercase tracking-wide">
              Cómo Hacerlo Paso a Paso
            </div>

            {/* Material necesario y agarre */}
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-800">
                <Package className="h-3.5 w-3.5 text-slate-500" />
                Material necesario
              </div>
              <div className="flex flex-wrap gap-1.5">
                {exercise.equipmentText.map((eq, i) => (
                  <span
                    key={i}
                    className="rounded-md bg-slate-100 border border-slate-200 text-slate-800 px-2 py-0.5 text-[11px] font-medium"
                  >
                    {eq}
                  </span>
                ))}
                {typeof exercise.edgeSizeMm === 'number' && (
                  <span className="rounded-md bg-sky-50 border border-sky-200 text-sky-900 px-2 py-0.5 text-[11px] font-mono font-semibold">
                    Regleta: {exercise.edgeSizeMm} mm
                  </span>
                )}
              </div>
              {exercise.gripTypes.length > 0 && (
                <div className="text-[11px] text-slate-600">
                  <strong className="text-slate-700">Agarre:</strong> {exercise.gripTypes.join(' · ')}
                </div>
              )}
            </div>

            {/* Posición inicial */}
            {guide.startingPosition && (
              <div className="space-y-1 text-xs">
                <div className="font-bold text-slate-900">Posición inicial</div>
                <p className="text-slate-800 leading-relaxed">{guide.startingPosition}</p>
              </div>
            )}

            {/* Pasos de ejecución */}
            {guide.executionSteps.length > 0 && (
              <div className="space-y-1.5 text-xs">
                <div className="font-bold text-slate-900">Ejecución</div>
                <ol className="space-y-1.5 text-slate-800">
                  {guide.executionSteps.map((stepText, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span className="shrink-0 w-5 h-5 rounded-full bg-emerald-700 text-white text-[10px] font-bold flex items-center justify-center mt-0.5">
                        {idx + 1}
                      </span>
                      <span className="leading-relaxed">{stepText}</span>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Ritmo, tiempos y respiración */}
            <div className="rounded-lg border border-slate-200 bg-white p-2.5 space-y-1.5 text-xs">
              <div className="font-bold text-slate-900">Ritmo, tiempos y respiración</div>
              {guide.tempoAndTimingNotes.map((line, i) => (
                <p key={i} className="text-slate-700">
                  • {line}
                </p>
              ))}
              {guide.breathingNotes.length > 0 &&
                guide.breathingNotes.map((line, i) => (
                  <p key={`b-${i}`} className="text-emerald-900">
                    • <strong>Respiración:</strong> {line}
                  </p>
                ))}
              {guide.missingDataNotes.length > 0 && (
                <div className="rounded-md bg-slate-50 border border-slate-200 p-2 space-y-1 text-[11px] text-slate-600 mt-1">
                  <div className="flex items-center gap-1 font-semibold text-slate-700">
                    <Info className="h-3.5 w-3.5 shrink-0" />
                    Datos no especificados en la fuente actual
                  </div>
                  {guide.missingDataNotes.map((note, i) => (
                    <p key={i}>• {note}</p>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* 4. Esquema biomecánico (solo si aporta valor real) + tira de tiempos */}
          <ExerciseDiagram diagramType={exercise.diagramType} timerPreset={exercise.timerPreset} />

          {/* 5. Errores frecuentes y cómo corregirlos */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            <div className="rounded-xl border border-rose-200 bg-rose-50/40 p-3.5 space-y-1.5">
              <div className="font-bold text-rose-950">Errores frecuentes</div>
              <ul className="space-y-1 text-slate-800 list-disc pl-4">
                {exercise.commonMistakes.map((m, i) => (
                  <li key={i} className="leading-relaxed">
                    {m}
                  </li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5">
              <div className="font-bold text-slate-900">Cómo corregirlo (claves técnicas)</div>
              <ul className="space-y-1 text-slate-700 list-disc pl-4">
                {exercise.coachingCues.map((c, i) => (
                  <li key={i} className="leading-relaxed">
                    {c}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 6. Qué trabaja: Ilustración corporal accesible + Músculos principales vs secundarios */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                Qué Trabaja Este Ejercicio
              </span>
              {glossary.length > 0 && (
                <button
                  type="button"
                  onClick={() => setShowGlossary((s) => !s)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100"
                >
                  <HelpCircle className="h-3.5 w-3.5" />
                  {showGlossary ? 'Ocultar términos' : `Explicar términos (${glossary.length})`}
                </button>
              )}
            </div>

            <BodyMapSvg analysis={muscleAnalysis} />

            <div className="space-y-2.5 text-xs">
              <div className="space-y-1">
                <p className="text-slate-800 leading-relaxed">{muscleAnalysis.primaryRoleSummary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {exercise.primaryMuscles.map((m) => (
                    <span
                      key={m}
                      className="rounded-md bg-amber-100 border border-amber-300 text-amber-950 px-2 py-0.5 text-[11px] font-semibold"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-1 pt-1 border-t border-slate-100">
                <p className="text-slate-600 leading-relaxed">{muscleAnalysis.secondaryRoleSummary}</p>
                <div className="flex flex-wrap gap-1.5">
                  {exercise.secondaryMuscles.map((m) => (
                    <span
                      key={m}
                      className="rounded-md bg-sky-50 border border-sky-200 text-sky-900 px-2 py-0.5 text-[11px]"
                    >
                      {m}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {showGlossary && glossary.length > 0 && (
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-xs">
                <div className="font-bold text-slate-900">Glosario técnico de esta ficha</div>
                {glossary.map((g) => (
                  <p key={g.term} className="text-slate-700 leading-relaxed">
                    <strong className="font-mono text-slate-900">{g.term}:</strong> {g.meaning}
                  </p>
                ))}
              </div>
            )}
          </div>

          {/* 7. Escalera de Progresiones más comprensible */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  Escalera de Progresiones
                </div>
                <p className="text-[11px] text-slate-500">
                  Toca tu escalón actual para guardar por dónde vas.
                </p>
              </div>
              <span className="rounded-full bg-slate-900 text-white px-2.5 py-0.5 text-[11px] font-mono font-semibold shrink-0">
                Nivel {currentStepLevel}/{exercise.progressionLadder.length}
              </span>
            </div>
            <div className="space-y-2">
              {exercise.progressionLadder.map((st) => {
                const selected = st.level === currentStepLevel;
                const completed = st.level < currentStepLevel;
                const isNext = st.level === currentStepLevel + 1;

                return (
                  <button
                    key={st.level}
                    type="button"
                    onClick={() => onSelectStepLevel(exercise.id, st.level)}
                    className={`w-full text-left rounded-xl border p-3 transition ${
                      selected
                        ? 'border-slate-900 bg-slate-900 text-white shadow-xs'
                        : completed
                          ? 'border-emerald-200 bg-emerald-50/50 text-slate-800 hover:bg-emerald-50'
                          : isNext
                            ? 'border-sky-300 bg-sky-50/40 text-slate-900 hover:bg-sky-50'
                            : 'border-slate-200 bg-white text-slate-800 hover:bg-slate-50'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs font-semibold">
                      <span className={selected ? 'text-white' : 'text-slate-900'}>
                        Nivel {st.level} · {st.name}
                      </span>
                      {selected && (
                        <span className="rounded bg-amber-400 text-slate-950 px-1.5 py-0.5 text-[10px] font-bold uppercase">
                          Tu nivel actual
                        </span>
                      )}
                      {completed && (
                        <span className="text-[10px] font-semibold text-emerald-700">✓ Superado</span>
                      )}
                      {isNext && (
                        <span className="text-[10px] font-semibold text-sky-800">Siguiente objetivo</span>
                      )}
                    </div>
                    <div
                      className={`text-xs mt-1 ${selected ? 'text-slate-200' : 'text-slate-700'}`}
                    >
                      {st.prescription}
                    </div>
                    <div
                      className={`text-[11px] mt-1 ${
                        selected ? 'text-emerald-300' : 'text-emerald-700'
                      }`}
                    >
                      <strong>Para pasar al siguiente:</strong> {st.unlockCriteria}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 8. Alternativas compatibles (revisables antes de añadir) */}
          {alternatives.length > 0 && (
            <div
              id="alternativas-compatibles"
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-2.5"
            >
              <div>
                <div className="text-xs font-bold text-slate-900 uppercase tracking-wide">
                  {precautions.length > 0
                    ? 'Alternativas Seguras y Compatibles'
                    : 'Variantes o Alternativas Parecidas'}
                </div>
                <p className="text-[11px] text-slate-600">
                  Revisa la ficha completa de cualquier alternativa antes de decidir si la añades.
                </p>
              </div>
              <div className="space-y-2">
                {alternatives.map(({ exercise: alt, whyItFits }) => {
                  const { shortTitle } = formatExerciseTitle(alt.name);
                  const altInSession = sessionIds.includes(alt.id);
                  return (
                    <div
                      key={alt.id}
                      className="rounded-xl border border-slate-200 bg-white p-2.5 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="text-xs font-bold text-slate-900 truncate">{shortTitle}</div>
                        <div className="text-[11px] text-emerald-800 font-medium">{whyItFits}</div>
                        <div className="text-[10px] text-slate-500 truncate">
                          {TIER_LABELS[alt.minTier]} · {alt.equipmentText.join(' · ')}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handlePreviewAlternative(alt)}
                        className="shrink-0 rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-2 text-[11px] font-semibold text-slate-900 hover:bg-slate-100 inline-flex items-center gap-1"
                      >
                        {altInSession ? 'Ver (en sesión)' : 'Revisar ficha'}
                        <ArrowRight className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* 9. Fases del Macrociclo y Momento de la sesión */}
          <div className="rounded-xl border border-slate-200 p-3.5 space-y-2 text-xs">
            <div>
              <strong className="text-slate-900">Cuándo hacerlo en la sesión:</strong>{' '}
              <span className="text-slate-700">{exercise.sessionTimingRule}</span>
            </div>
            <div className="flex flex-wrap gap-1.5 pt-1">
              {exercise.macrocyclePhases.map((phId) => {
                const ph = taxonomy.macrocyclePhases.find((p) => p.id === phId);
                return (
                  <span
                    key={phId}
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                      phId === exercise.primaryMacrocyclePhase
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-700'
                    }`}
                  >
                    {ph?.shortLabel || phId}
                  </span>
                );
              })}
            </div>
          </div>

          {/* 10. Evidencia y Fuentes */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-2 text-xs">
            <div className="flex items-center gap-1.5 font-bold text-slate-900">
              <BookOpen className="h-3.5 w-3.5" />
              Evidencia y Fuentes
            </div>
            {exercise.citations.map((c, idx) => {
              const src = sourcesMap[c.sourceId];
              return (
                <div key={idx} className="border-t border-slate-200 pt-1.5 first:border-t-0 first:pt-0">
                  <div className="font-semibold text-slate-800">
                    {src ? `${src.title} (${src.authors})` : c.sourceId}
                  </div>
                  <div className="text-[11px] text-slate-600 font-mono">
                    {c.chapter} · pp./ref. {c.pages}
                  </div>
                  <div className="text-[11px] text-slate-700 mt-0.5">{c.rationale}</div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Barra inferior fija con acciones claras y táctiles */}
        <div className="border-t border-slate-200 bg-white px-3.5 py-2.5 safe-bottom flex items-center gap-2">
          <button
            type="button"
            onClick={() => onToggleFavorite(exercise.id)}
            className={`min-h-[44px] rounded-xl px-3 py-2 text-xs font-semibold border inline-flex items-center justify-center gap-1.5 shrink-0 ${
              isFavorite
                ? 'border-amber-400 bg-amber-50 text-amber-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
            aria-label={isFavorite ? 'Quitar de favoritos' : 'Marcar como favorito'}
          >
            <Star className="h-4 w-4" fill={isFavorite ? 'currentColor' : 'none'} />
            <span className="hidden xs:inline">{isFavorite ? 'Favorito' : 'Guardar'}</span>
          </button>

          <button
            type="button"
            onClick={() => onOpenTimer(exercise.timerPreset, exercise.name, prescription.headline, exercise.id)}
            className="min-h-[44px] rounded-xl border border-slate-300 bg-slate-100 text-slate-900 px-3 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-200 shrink-0"
          >
            <Timer className="h-4 w-4" />
            <span>Cronómetro</span>
          </button>

          {onLogExercise && (
            <button
              type="button"
              onClick={() => onLogExercise(exercise, prescription.headline)}
              className="min-h-[44px] rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 px-2.5 py-2 text-xs font-semibold inline-flex items-center justify-center gap-1 hover:bg-emerald-100 shrink-0"
              aria-label="Registrar como hecho"
              title="Registrar entreno"
            >
              <ClipboardCheck className="h-4 w-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => onToggleSession(exercise.id)}
            className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-xs font-semibold border inline-flex items-center justify-center gap-1.5 truncate ${
              inSession
                ? 'border-emerald-600 bg-emerald-600 text-white hover:bg-emerald-700'
                : 'border-slate-900 bg-slate-900 text-white hover:bg-slate-800'
            }`}
          >
            {inSession ? <CheckCircle2 className="h-4 w-4 shrink-0" /> : <Plus className="h-4 w-4 shrink-0" />}
            <span className="truncate">
              {inSession
                ? 'Quitar de sesión'
                : activeSessionTitle
                  ? `Añadir a ${activeSessionTitle}`
                  : 'Añadir a sesión'}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}

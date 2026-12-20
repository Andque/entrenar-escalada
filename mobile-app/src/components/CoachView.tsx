import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Clock,
  Info,
  Play,
  RefreshCw,
  SlidersHorizontal,
  Sparkles,
  X,
} from 'lucide-react';
import type {
  ExerciseItem,
  SavedExerciseLoadOverride,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import {
  COACH_FEELINGS,
  COACH_LOCATIONS,
  COACH_QUALITIES,
  COACH_TIME_OPTIONS,
  parseNaturalCoachInput,
  rankCoachRoutines,
  type CoachFeelingId,
  type CoachLocationId,
  type CoachQualityId,
  type CoachTimeBucket,
} from '../lib/coachEngine.ts';
import {
  CRIMPD_ROUTINE_CATEGORIES,
  CRIMPD_SUBCATEGORY_MAP,
  EFFORT_RATING_META,
  getRoutineEffort,
  getRoutineSubcategory,
  type CrimpdRoutineDef,
} from '../lib/crimpdLibrary.ts';
import { evaluateUserAssessment } from '../lib/assessmentEngine.ts';

interface Props {
  exercisesById: Map<string, ExerciseItem>;
  user: UserBenchmarksState;
  logs: WorkoutLogEntry[];
  customRoutines: CrimpdRoutineDef[];
  loadOverrides: Record<string, SavedExerciseLoadOverride>;
  onSelectRoutine: (routine: CrimpdRoutineDef) => void;
  onStartRoutine: (routine: CrimpdRoutineDef) => void;
  onOpenAssessment: () => void;
}

function defaultLocationFromEquipment(user: UserBenchmarksState): CoachLocationId {
  if (user.equipment.includes('boulder_gym')) return 'boulder_gym';
  if (user.equipment.includes('lead_wall')) return 'lead_wall';
  if (user.equipment.includes('hangboard')) return 'hangboard_only';
  if (user.equipment.includes('weights_rings')) return 'gym_weights';
  return 'home_no_gear';
}

export function CoachView({
  exercisesById,
  user,
  logs,
  customRoutines,
  loadOverrides,
  onSelectRoutine,
  onStartRoutine,
  onOpenAssessment,
}: Props) {
  const [quality, setQuality] = useState<CoachQualityId>('fingers');
  const [location, setLocation] = useState<CoachLocationId>(() =>
    defaultLocationFromEquipment(user)
  );
  const [minutes, setMinutes] = useState<CoachTimeBucket>(60);
  const [feeling, setFeeling] = useState<CoachFeelingId>('normal');
  const [freeText, setFreeText] = useState('');
  const [cursor, setCursor] = useState(0);

  const assessmentReport = useMemo(() => evaluateUserAssessment(user), [user]);

  const handleFreeTextChange = (val: string) => {
    setFreeText(val);
    setCursor(0);
    const parsed = parseNaturalCoachInput(val);
    if (parsed.quality) setQuality(parsed.quality);
    if (parsed.location) setLocation(parsed.location);
    if (parsed.minutes) setMinutes(parsed.minutes);
    if (parsed.feeling) setFeeling(parsed.feeling);
  };

  const decision = useMemo(
    () =>
      rankCoachRoutines(
        { quality, location, minutes, feeling, freeText },
        user,
        logs,
        exercisesById,
        customRoutines,
        loadOverrides
      ),
    [quality, location, minutes, feeling, freeText, user, logs, exercisesById, customRoutines, loadOverrides]
  );

  const activeCandidate =
    decision.candidates.length > 0
      ? decision.candidates[cursor % decision.candidates.length]
      : null;

  const activeCatMeta = activeCandidate
    ? CRIMPD_ROUTINE_CATEGORIES.find((c) => c.id === activeCandidate.routine.categoryId)
    : null;
  const activeSubMeta = activeCandidate
    ? CRIMPD_SUBCATEGORY_MAP[getRoutineSubcategory(activeCandidate.routine)]
    : null;
  const activeEffMeta = activeCandidate
    ? EFFORT_RATING_META[getRoutineEffort(activeCandidate.routine)]
    : null;

  return (
    <div className="space-y-4 pb-6">
      {/* Cabecera compacta del Coach */}
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-lg font-bold text-slate-900 leading-tight">¿Qué entreno hoy?</h1>
          <p className="text-xs text-slate-500">
            Elige 4 parámetros y obtén 1 rutina cerrada y calibrada a tu nivel.
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAssessment}
          className={`rounded-full border px-2.5 py-1 text-[11px] font-bold shrink-0 transition ${
            assessmentReport.isCalibrated
              ? 'border-emerald-200 bg-emerald-50 text-emerald-900 hover:bg-emerald-100'
              : 'border-[#1d85e1] bg-[#1d85e1] text-white hover:bg-[#1772c4]'
          }`}
        >
          {assessmentReport.isCalibrated
            ? `Nivel ${assessmentReport.overallLevel} · Tests`
            : 'Calibrar Tests'}
        </button>
      </div>

      {/* Campo rápido opcional de texto natural (100% offline) */}
      <div className="relative">
        <Sparkles className="h-4 w-4 text-[#1d85e1] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={freeText}
          onChange={(e) => handleFreeTextChange(e.target.value)}
          placeholder='Opcional: ej. "45 min en casa, dedos cargados, quiero core"'
          className="w-full rounded-full border border-slate-200 bg-white pl-10 pr-9 py-2.5 text-xs text-slate-900 placeholder:text-slate-400 shadow-xs focus:border-[#1d85e1] focus:outline-none"
        />
        {freeText && (
          <button
            type="button"
            onClick={() => handleFreeTextChange('')}
            aria-label="Limpiar frase"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-full p-1 text-slate-400 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      {/* Bloque de 4 selectores rápidos en 1 pantalla */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3.5 shadow-xs">
        {/* 1. Cualidad explícita */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            1. Qué quieres entrenar hoy
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            {COACH_QUALITIES.map((q) => {
              const active = quality === q.id;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => {
                    setQuality(q.id);
                    setCursor(0);
                  }}
                  style={active ? { borderColor: q.colorHex } : undefined}
                  className={`rounded-xl border px-2.5 py-2 text-left transition ${
                    active
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'border-slate-200 bg-slate-50/70 text-slate-800 hover:border-slate-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: q.colorHex }}
                    />
                    <span className="text-xs font-bold truncate">{q.label}</span>
                  </div>
                  <div
                    className={`text-[10px] truncate mt-0.5 ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {q.shortHint}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. Dónde estás / Material */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
            2. Dónde estás hoy
          </div>
          <div className="flex flex-wrap gap-1.5">
            {COACH_LOCATIONS.map((loc) => {
              const active = location === loc.id;
              return (
                <button
                  key={loc.id}
                  type="button"
                  onClick={() => {
                    setLocation(loc.id);
                    setCursor(0);
                  }}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    active
                      ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {loc.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. Tiempo + 4. Estado hoy */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-0.5">
          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              3. Tiempo disponible
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {COACH_TIME_OPTIONS.map((m) => {
                const active = minutes === m;
                return (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setMinutes(m);
                      setCursor(0);
                    }}
                    className={`rounded-xl border py-1.5 text-xs font-mono font-bold transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {m === 90 ? '90+' : `${m}m`}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-600">
              4. Cómo te sientes
            </div>
            <div className="grid grid-cols-4 gap-1">
              {COACH_FEELINGS.map((f) => {
                const active = feeling === f.id;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => {
                      setFeeling(f.id);
                      setCursor(0);
                    }}
                    className={`rounded-xl border py-1.5 px-1 text-[11px] font-bold transition truncate ${
                      active
                        ? f.id === 'pain'
                          ? 'border-rose-600 bg-rose-600 text-white'
                          : f.id === 'tired'
                            ? 'border-amber-500 bg-amber-500 text-white'
                            : 'border-[#1d85e1] bg-[#1d85e1] text-white'
                        : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
                    }`}
                  >
                    {f.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Avisos fisiológicos no bloqueantes (tú mandas siempre) */}
      {decision.advisories.length > 0 && (
        <div className="space-y-2">
          {decision.advisories.map((adv) => (
            <div
              key={adv.id}
              className={`rounded-xl border p-3 flex items-start gap-2.5 text-xs ${
                adv.severity === 'warning'
                  ? 'border-amber-300 bg-amber-50 text-amber-950'
                  : 'border-sky-200 bg-sky-50 text-sky-950'
              }`}
            >
              {adv.severity === 'warning' ? (
                <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
              ) : (
                <Info className="h-4 w-4 text-sky-700 shrink-0 mt-0.5" />
              )}
              <div className="space-y-0.5 min-w-0">
                <div className="font-bold">{adv.title}</div>
                <p className="text-[11px] leading-relaxed opacity-90">{adv.detail}</p>
                <div className="text-[10px] font-mono opacity-75">{adv.citation}</div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* 1 sola rutina ganadora cerrada */}
      {activeCandidate && activeCatMeta && activeSubMeta && activeEffMeta ? (
        <div
          style={{ borderLeftColor: activeCatMeta.barColorHex }}
          className="rounded-2xl border border-slate-200 border-l-4 bg-white p-4 space-y-3 shadow-sm"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                <span className="rounded bg-slate-900 text-white px-2 py-0.5 font-bold uppercase">
                  Recomendación de hoy
                </span>
                <span className={`rounded border px-1.5 py-0.5 font-semibold ${activeCatMeta.badgeClass}`}>
                  {activeSubMeta.label}
                </span>
                <span className="rounded bg-[#e0effe] text-[#0e4a80] border border-[#a8d1f7] px-1.5 py-0.5 font-bold">
                  Nivel {activeCandidate.recommendation.recommendedCode}
                </span>
                <span className={`rounded border px-1.5 py-0.5 font-semibold ${activeEffMeta.pillClass}`}>
                  {activeEffMeta.label}
                </span>
              </div>
              <h2 className="text-base font-bold text-slate-900 leading-snug">
                {activeCandidate.routine.title}
              </h2>
              <p className="text-xs text-slate-600">{activeCandidate.routine.subtitle}</p>
            </div>
            <div className="shrink-0 rounded-xl bg-slate-100 px-2.5 py-1.5 text-center">
              <div className="text-xs font-mono font-bold text-slate-900 inline-flex items-center gap-1">
                <Clock className="h-3.5 w-3.5 text-slate-500" />
                {activeCandidate.estimatedMinutes}m
              </div>
            </div>
          </div>

          {/* Carga principal calculada + Por qué hoy */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-slate-500 font-medium">Carga principal:</span>
              <span className="font-mono font-bold text-amber-800">
                {activeCandidate.primaryLoadPreview}
              </span>
            </div>
            <div className="text-[11px] text-slate-600">{activeCandidate.whyToday}</div>
          </div>

          {/* Botones de acción directa */}
          <div className="grid grid-cols-12 gap-2 pt-0.5">
            <button
              type="button"
              onClick={() => onSelectRoutine(activeCandidate.routine)}
              className="col-span-5 rounded-xl border border-slate-300 bg-white px-2.5 py-2.5 text-xs font-semibold text-slate-800 hover:bg-slate-50 inline-flex items-center justify-center gap-1"
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span>Ajustar</span>
            </button>
            <button
              type="button"
              onClick={() => onStartRoutine(activeCandidate.routine)}
              className="col-span-7 rounded-xl bg-[#1d85e1] text-white px-3 py-2.5 text-xs font-bold hover:bg-[#1772c4] inline-flex items-center justify-center gap-1.5"
            >
              <Play className="h-3.5 w-3.5 fill-current shrink-0" />
              <span>Empezar Rutina</span>
            </button>
          </div>

          {decision.candidates.length > 1 && (
            <div className="flex items-center justify-between pt-1 border-t border-slate-100">
              <span className="text-[11px] text-slate-500 font-mono">
                Opción {(cursor % decision.candidates.length) + 1} de {decision.candidates.length}
              </span>
              <button
                type="button"
                onClick={() => setCursor((c) => (c + 1) % decision.candidates.length)}
                className="text-xs font-semibold text-[#1d85e1] hover:underline inline-flex items-center gap-1"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                Proponer otra
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-5 text-center space-y-2">
          <div className="text-sm font-bold text-slate-900">
            No encontramos una rutina exacta con esos filtros
          </div>
          <p className="text-xs text-slate-600">
            Prueba a cambiar el lugar o ampliar el tiempo disponible.
          </p>
        </div>
      )}
    </div>
  );
}

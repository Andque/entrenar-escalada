import { useEffect, useState } from 'react';
import { Check, CheckCircle2, Moon, X } from 'lucide-react';
import type {
  ExerciseCategoryId,
  SessionGradeId,
  WorkoutExerciseLogEntry,
  WorkoutLogEntry,
} from '../types.ts';
import { formatSignedKg, parseLoadKg } from '../lib/progressionEngine.ts';

const SESSION_GRADES: Array<{ code: SessionGradeId; label: string; hint: string }> = [
  { code: 'A', label: 'A', hint: 'Sobrado' },
  { code: 'B', label: 'B', hint: 'Bien' },
  { code: 'C', label: 'C', hint: 'Plana' },
  { code: 'D', label: 'D', hint: 'Recortada' },
  { code: 'F', label: 'F', hint: 'Fatiga' },
];

const QUICK_PAIN_CHIPS = [0, 1, 2, 3, 4, 6] as const;
const QUICK_SLEEP_HOURS = [5.5, 6, 6.5, 7, 7.5, 8, 8.5, 9] as const;

export interface LogDraftSeed {
  planId?: string;
  sessionId?: string;
  weekNumber?: number;
  exerciseId?: string;
  sessionTitle: string;
  category?: ExerciseCategoryId;
  durationMinutes: number;
  addedWeightKg?: number;
  loadUsed?: string;
  highTendonLoad?: boolean;
  sleepHoursLastNight?: number;
  exerciseEntries?: WorkoutExerciseLogEntry[];
}

export interface QuickLogDraftInput {
  title: string;
  durationMinutes: number;
  rpe: number;
  sessionGrade: SessionGradeId;
  fingerPain: number;
  elbowPain: number;
  shoulderPain: number;
  sleepHoursLastNight: number | null;
  pain24hNotBaseline: boolean;
  addedWeightKg: number | null;
  loadUsed: string;
  notes: string;
  entries: WorkoutExerciseLogEntry[];
}

/**
 * Pure builder for <30s quick session logging (preloaded blocks, effort,
 * finger/elbow/shoulder pain, sleep hours, and optional load/notes).
 */
export function buildQuickWorkoutLogEntry(
  seed: LogDraftSeed,
  draft: QuickLogDraftInput,
  nowIso: string = new Date().toISOString()
): WorkoutLogEntry {
  const cleanedEntries = draft.entries
    .map((e) => ({
      ...e,
      loadUsed: e.loadUsed?.trim() || undefined,
    }))
    .filter((e) => e.completed || Boolean(e.loadUsed));

  const validSleep =
    typeof draft.sleepHoursLastNight === 'number' &&
    Number.isFinite(draft.sleepHoursLastNight) &&
    draft.sleepHoursLastNight >= 0 &&
    draft.sleepHoursLastNight <= 16
      ? Math.round(draft.sleepHoursLastNight * 2) / 2
      : undefined;

  return {
    schemaVersion: 2,
    id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    loggedAt: nowIso,
    planId: seed.planId,
    sessionId: seed.sessionId,
    weekNumber: seed.weekNumber,
    exerciseId: seed.exerciseId,
    sessionTitle: draft.title.trim() || seed.sessionTitle,
    category: seed.category,
    durationMinutes: Math.max(5, Math.min(300, draft.durationMinutes || 20)),
    rpe: Math.max(1, Math.min(10, Math.round(draft.rpe || 7))),
    sessionGrade: draft.sessionGrade,
    fingerPain: Math.max(0, Math.min(10, Math.round(draft.fingerPain || 0))),
    elbowPain: Math.max(0, Math.min(10, Math.round(draft.elbowPain || 0))),
    shoulderPain: Math.max(0, Math.min(10, Math.round(draft.shoulderPain || 0))),
    sleepHoursLastNight: validSleep,
    painBackToBaseline24h: draft.pain24hNotBaseline ? false : undefined,
    addedWeightKg: draft.addedWeightKg !== null ? draft.addedWeightKg : undefined,
    loadUsed: draft.loadUsed.trim() || undefined,
    notes: draft.notes.trim() || undefined,
    highTendonLoad: seed.highTendonLoad,
    exerciseEntries: cleanedEntries.length > 0 ? cleanedEntries : undefined,
  };
}

interface Props {
  open: boolean;
  seed: LogDraftSeed | null;
  onSave: (entry: WorkoutLogEntry) => void;
  onClose: () => void;
}

export function WorkoutLogModal({ open, seed, onSave, onClose }: Props) {
  const [title, setTitle] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(45);
  const [rpe, setRpe] = useState(7);
  const [sessionGrade, setSessionGrade] = useState<SessionGradeId>('B');
  const [fingerPain, setFingerPain] = useState(0);
  const [elbowPain, setElbowPain] = useState(0);
  const [shoulderPain, setShoulderPain] = useState(0);
  const [sleepHoursLastNight, setSleepHoursLastNight] = useState<number>(7.5);
  const [pain24hNotBaseline, setPain24hNotBaseline] = useState(false);
  const [addedWeightKg, setAddedWeightKg] = useState<number | null>(null);
  const [loadUsed, setLoadUsed] = useState('');
  const [notes, setNotes] = useState('');
  const [entries, setEntries] = useState<WorkoutExerciseLogEntry[]>([]);

  useEffect(() => {
    if (open && seed) {
      setTitle(seed.sessionTitle);
      setDurationMinutes(seed.durationMinutes || 30);
      setLoadUsed(seed.loadUsed || '');
      const parsedKg =
        typeof seed.addedWeightKg === 'number' && Number.isFinite(seed.addedWeightKg)
          ? seed.addedWeightKg
          : parseLoadKg(seed.loadUsed);
      setAddedWeightKg(parsedKg);
      setEntries(seed.exerciseEntries ? seed.exerciseEntries.map((e) => ({ ...e })) : []);
      setRpe(7);
      setSessionGrade('B');
      setFingerPain(0);
      setElbowPain(0);
      setShoulderPain(0);
      setSleepHoursLastNight(
        typeof seed.sleepHoursLastNight === 'number' && Number.isFinite(seed.sleepHoursLastNight)
          ? seed.sleepHoursLastNight
          : 7.5
      );
      setPain24hNotBaseline(false);
      setNotes('');
    }
  }, [open, seed]);

  if (!open || !seed) return null;

  const handleStepWeight = (delta: number) => {
    const base = addedWeightKg ?? parseLoadKg(loadUsed) ?? 0;
    const next = Math.max(-40, Math.min(80, Math.round((base + delta) * 2) / 2));
    setAddedWeightKg(next);
    setLoadUsed(formatSignedKg(next));
  };

  const handleSubmit = () => {
    const entry = buildQuickWorkoutLogEntry(seed, {
      title,
      durationMinutes,
      rpe,
      sessionGrade,
      fingerPain,
      elbowPain,
      shoulderPain,
      sleepHoursLastNight,
      pain24hNotBaseline,
      addedWeightKg,
      loadUsed,
      notes,
      entries,
    });
    onSave(entry);
    onClose();
  };

  const renderPainSelector = (
    label: string,
    value: number,
    onChange: (next: number) => void
  ) => (
    <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-2">
      <div className="flex items-center justify-between text-xs">
        <span className="font-semibold text-slate-800">{label}</span>
        <span
          className={`font-mono font-bold ${
            value >= 4 ? 'text-red-700' : value >= 3 ? 'text-amber-700' : 'text-emerald-700'
          }`}
        >
          {value}/10
        </span>
      </div>
      <div className="grid grid-cols-6 gap-1">
        {QUICK_PAIN_CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            onClick={() => onChange(chip)}
            className={`min-h-[34px] rounded-lg border text-xs font-mono font-bold transition ${
              value === chip
                ? chip >= 4
                  ? 'border-red-700 bg-red-700 text-white'
                  : chip >= 3
                    ? 'border-amber-600 bg-amber-600 text-white'
                    : 'border-slate-900 bg-slate-900 text-white'
                : 'border-slate-200 bg-white text-slate-700'
            }`}
          >
            {chip}
          </button>
        ))}
      </div>
      <input
        type="range"
        min={0}
        max={10}
        step={1}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-slate-900"
      />
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Cabecera fija */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">Registro Rápido (&lt;30 s)</h2>
              <span className="rounded-md bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-emerald-800">
                Precargado
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {seed.sessionId
                ? `${seed.sessionTitle} (${seed.sessionId}${seed.weekNumber ? ` · Sem ${seed.weekNumber}` : ''})`
                : 'Bloques precargados, esfuerzo (RPE), dolor y sueño en pocos toques.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar registro"
            className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Contenido scrollable optimizado para completar en <30 s */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* 1. Bloques precargados */}
          {entries.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  1. Bloques precargados ({entries.filter((e) => e.completed).length}/{entries.length} hechos)
                </span>
                <span className="text-[11px] text-slate-500">1 toque para ajustar</span>
              </div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto">
                {entries.map((item, idx) => (
                  <div
                    key={`${item.exerciseId}-${idx}`}
                    className="flex items-center gap-2 rounded-lg bg-white border border-slate-200 px-2 py-1.5"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setEntries((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, completed: !row.completed } : row
                          )
                        )
                      }
                      aria-label={item.completed ? 'Marcar pendiente' : 'Marcar hecho'}
                      className={`h-6 w-6 rounded flex items-center justify-center border shrink-0 ${
                        item.completed
                          ? 'border-emerald-600 bg-emerald-600 text-white'
                          : 'border-slate-300 bg-white text-transparent'
                      }`}
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <span className="text-xs font-medium text-slate-800 truncate flex-1">
                      {item.title}
                    </span>
                    <input
                      type="text"
                      value={item.loadUsed || ''}
                      onChange={(e) =>
                        setEntries((prev) =>
                          prev.map((row, i) =>
                            i === idx ? { ...row, loadUsed: e.target.value } : row
                          )
                        )
                      }
                      placeholder="Ej. +12 kg"
                      aria-label={`Carga para ${item.title}`}
                      className="w-24 rounded-md border border-slate-200 px-2 py-1 text-[11px] font-mono text-slate-800"
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 2. Esfuerzo percibido (RPE) + Sensación A-F */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">2. Esfuerzo percibido (RPE)</span>
              <span className="font-mono font-bold text-slate-900">{rpe} / 10</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRpe(v)}
                  className={`min-h-[38px] rounded-lg py-1.5 text-xs font-mono font-bold border transition ${
                    rpe === v
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="font-semibold text-slate-700">Sensación (Escala A–F)</span>
              <span className="text-[10px] text-slate-500">House &amp; Johnston pp. 95–96</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {SESSION_GRADES.map((g) => (
                <button
                  key={g.code}
                  type="button"
                  onClick={() => setSessionGrade(g.code)}
                  className={`rounded-lg py-1.5 px-1 text-center border transition ${
                    sessionGrade === g.code
                      ? 'border-[#1d85e1] bg-[#1d85e1] text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  <div className="text-xs font-mono font-extrabold leading-tight">{g.label}</div>
                  <div
                    className={`text-[9px] truncate ${
                      sessionGrade === g.code ? 'text-sky-100' : 'text-slate-500'
                    }`}
                  >
                    {g.hint}
                  </div>
                </button>
              ))}
            </div>
          </div>

          {/* 3. Dolor separado por articulación: Dedos · Codo · Hombro */}
          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800">3. Dolor articular (0–10)</span>
              <span className="text-[10px] text-slate-500">
                Poleas &gt;2/10 = precaución · ≥4/10 = descarga
              </span>
            </div>
            <div className="space-y-2">
              {renderPainSelector('Dolor dedos', fingerPain, setFingerPain)}
              {renderPainSelector('Dolor codo', elbowPain, setElbowPain)}
              {renderPainSelector('Dolor hombro', shoulderPain, setShoulderPain)}
            </div>
            <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={pain24hNotBaseline}
                onChange={(e) => setPain24hNotBaseline(e.target.checked)}
                className="rounded border-slate-400"
              />
              <span>Molestia NO volvió a baseline en ≤24 h (Regla 24h · Silbernagel 2007 / book_01 p. 534)</span>
            </label>
          </div>

          {/* 4. Sueño anoche (sleepHoursLastNight) */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-800 inline-flex items-center gap-1.5">
                <Moon className="h-3.5 w-3.5 text-indigo-600" />
                4. Sueño anoche (horas)
              </span>
              <span
                className={`font-mono font-bold ${
                  sleepHoursLastNight < 6.5 ? 'text-amber-700' : 'text-emerald-700'
                }`}
              >
                {sleepHoursLastNight} h
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {QUICK_SLEEP_HOURS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setSleepHoursLastNight(h)}
                  className={`min-h-[36px] rounded-lg border text-xs font-mono font-bold transition ${
                    sleepHoursLastNight === h
                      ? h < 6.5
                        ? 'border-amber-600 bg-amber-600 text-white'
                        : 'border-indigo-700 bg-indigo-700 text-white'
                      : 'border-slate-200 bg-white text-slate-700'
                  }`}
                >
                  {h} h
                </button>
              ))}
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] text-slate-600">
              <span>
                {sleepHoursLastNight < 6.5
                  ? 'Sueño <6.5 h (umbral operativo; Walsh et al. 2021 BJSM: <7 h eleva riesgo): se propondrá suavizar la semana siguiente.'
                  : 'Recuperación de sueño adecuada (Walsh et al. 2021, BJSM).'}
              </span>
              <input
                type="number"
                min={0}
                max={16}
                step={0.5}
                aria-label="Horas de sueño anoche"
                value={sleepHoursLastNight}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) setSleepHoursLastNight(Math.max(0, Math.min(16, v)));
                }}
                className="w-16 shrink-0 rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-mono text-right"
              />
            </div>
          </div>

          {/* 5. Datos precargados opcionales (duración, carga, título, notas) */}
          <details className="rounded-xl border border-slate-200 bg-white p-3">
            <summary className="cursor-pointer text-xs font-semibold text-slate-700 select-none">
              Ajustes opcionales (título, {durationMinutes} min, lastre y notas)
            </summary>
            <div className="mt-3 space-y-3">
              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Ejercicio o sesión</span>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm text-slate-900"
                />
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Duración (min)</span>
                  <input
                    type="number"
                    min={5}
                    max={300}
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value) || 20)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-700">Carga / Grado usado</span>
                  <input
                    type="text"
                    placeholder="Ej. +12 kg, 6B+, 20mm"
                    value={loadUsed}
                    onChange={(e) => {
                      const val = e.target.value;
                      setLoadUsed(val);
                      const parsed = parseLoadKg(val);
                      setAddedWeightKg(parsed);
                    }}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono"
                  />
                </label>
              </div>

              {/* Stepper rápido de Lastre (+kg) pensado para manos con magnesio */}
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5 space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">Lastre rápido (+kg)</span>
                  <span className="font-mono font-bold text-slate-900">
                    {addedWeightKg !== null ? formatSignedKg(addedWeightKg) : 'Sin lastre'}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {([-2, -1, 1, 2] as const).map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      onClick={() => handleStepWeight(delta)}
                      className="min-h-[38px] rounded-lg border border-slate-300 bg-white text-xs font-mono font-bold text-slate-800 hover:border-slate-900 active:scale-[0.98]"
                    >
                      {delta > 0 ? `+${delta} kg` : `${delta} kg`}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-semibold text-slate-700">Notas (sensaciones, piel, agarre...)</span>
                <textarea
                  rows={2}
                  placeholder="Ej. Última serie justa pero sin abrir semiarqueo..."
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </label>
            </div>
          </details>
        </div>

        {/* Sticky footer siempre visible en 1 toque */}
        <div className="sticky bottom-0 z-10 border-t border-slate-200 bg-white px-5 py-3 safe-bottom shrink-0">
          <button
            type="button"
            onClick={handleSubmit}
            className="w-full min-h-[46px] rounded-xl bg-emerald-600 text-white py-2.5 text-sm font-bold inline-flex items-center justify-center gap-2 hover:bg-emerald-700"
          >
            <CheckCircle2 className="h-4 w-4" />
            Guardar en mi Registro
          </button>
        </div>
      </div>
    </div>
  );
}

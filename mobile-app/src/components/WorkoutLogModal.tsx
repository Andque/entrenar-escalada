import { useEffect, useState } from 'react';
import { Check, CheckCircle2, X } from 'lucide-react';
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
  exerciseEntries?: WorkoutExerciseLogEntry[];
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
    const cleanedEntries = entries
      .map((e) => ({
        ...e,
        loadUsed: e.loadUsed?.trim() || undefined,
      }))
      .filter((e) => e.completed || Boolean(e.loadUsed));

    const entry: WorkoutLogEntry = {
      schemaVersion: 2,
      id: `log_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
      loggedAt: new Date().toISOString(),
      planId: seed.planId,
      sessionId: seed.sessionId,
      weekNumber: seed.weekNumber,
      exerciseId: seed.exerciseId,
      sessionTitle: title.trim() || seed.sessionTitle,
      category: seed.category,
      durationMinutes: Math.max(5, Math.min(300, durationMinutes || 20)),
      rpe,
      sessionGrade,
      fingerPain,
      elbowPain,
      shoulderPain,
      painBackToBaseline24h: pain24hNotBaseline ? false : undefined,
      addedWeightKg: addedWeightKg !== null ? addedWeightKg : undefined,
      loadUsed: loadUsed.trim() || undefined,
      notes: notes.trim() || undefined,
      highTendonLoad: seed.highTendonLoad,
      exerciseEntries: cleanedEntries.length > 0 ? cleanedEntries : undefined,
    };
    onSave(entry);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
        {/* Cabecera fija */}
        <div className="px-5 pt-4 pb-3 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
          <div>
            <h2 className="text-base font-bold text-slate-900">Registrar Entreno Completado</h2>
            <p className="text-xs text-slate-500">
              {seed.sessionId
                ? `Plan Maestro (${seed.sessionId}${seed.weekNumber ? ` · Sem ${seed.weekNumber}` : ''}) · RPE, carga y molestias.`
                : 'Guarda esfuerzo (RPE), carga real y molestias para vigilar tu recuperación.'}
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

        {/* Contenido scrollable */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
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

          {entries.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-800">
                  Ejercicios y cargas ({entries.filter((e) => e.completed).length}/{entries.length} hechos)
                </span>
                <span className="text-[11px] text-slate-500">Se recordarán para tu próxima sesión</span>
              </div>
              <div className="space-y-1.5 max-h-44 overflow-y-auto">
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
                      className={`h-5 w-5 rounded flex items-center justify-center border shrink-0 ${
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

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Esfuerzo percibido (RPE)</span>
              <span className="font-mono font-bold text-slate-900">{rpe} / 10</span>
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setRpe(v)}
                  className={`rounded-lg py-2 text-xs font-mono font-bold border transition ${
                    rpe === v
                      ? 'border-slate-900 bg-slate-900 text-white'
                      : 'border-slate-200 bg-slate-50 text-slate-700'
                  }`}
                >
                  {v}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-700">Sensación de la sesión (Escala A–F)</span>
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

          {/* Dolor separado por articulación: Dedos · Codo · Hombro */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Dolor dedos</span>
                <span
                  className={`font-mono font-bold ${
                    fingerPain >= 3 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {fingerPain}/10
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                aria-label="Dolor dedos"
                value={fingerPain}
                onChange={(e) => setFingerPain(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Dolor codo</span>
                <span
                  className={`font-mono font-bold ${
                    elbowPain >= 3 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {elbowPain}/10
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                aria-label="Dolor codo"
                value={elbowPain}
                onChange={(e) => setElbowPain(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
            <div className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-700">Dolor hombro</span>
                <span
                  className={`font-mono font-bold ${
                    shoulderPain >= 3 ? 'text-red-700' : 'text-emerald-700'
                  }`}
                >
                  {shoulderPain}/10
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10}
                step={1}
                aria-label="Dolor hombro"
                value={shoulderPain}
                onChange={(e) => setShoulderPain(Number(e.target.value))}
                className="w-full accent-slate-900"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={pain24hNotBaseline}
              onChange={(e) => setPain24hNotBaseline(e.target.checked)}
              className="rounded border-slate-400"
            />
            <span>Molestia NO volvió a baseline en ≤24 h (Regla 24h)</span>
          </label>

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

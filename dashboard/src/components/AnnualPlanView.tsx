import { useMemo, useState, type FormEvent } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  ClipboardCheck,
  Flag,
  Lock,
  Plus,
  RefreshCw,
  ShieldCheck,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AnnualGoal,
  AnnualMacrocycle,
  AnnualPhaseKind,
  AnnualPlan,
  BenchmarkEntry,
  BenchmarkTestType,
} from '../../server/types.js';
import { api } from '../api.js';

interface Props {
  annualPlan: AnnualPlan;
  benchmarks: BenchmarkEntry[];
  onUpdated: () => Promise<void>;
}

const PHASE_STYLE: Record<AnnualPhaseKind, { label: string; bar: string; badge: string }> = {
  transition: {
    label: 'Transición / Re-test',
    bar: 'bg-slate-400',
    badge: 'border-slate-300 bg-slate-100 text-slate-800',
  },
  base_accumulation: {
    label: 'Base Aeróbica',
    bar: 'bg-sky-500',
    badge: 'border-sky-200 bg-sky-50 text-sky-900',
  },
  strength_power: {
    label: 'Fuerza / Potencia',
    bar: 'bg-indigo-600',
    badge: 'border-indigo-200 bg-indigo-50 text-indigo-900',
  },
  specific_pe: {
    label: 'PE Específica',
    bar: 'bg-amber-500',
    badge: 'border-amber-200 bg-amber-50 text-amber-900',
  },
  peak_taper: {
    label: 'Taper / Pico',
    bar: 'bg-emerald-600',
    badge: 'border-emerald-200 bg-emerald-50 text-emerald-900',
  },
};

const STATUS_BADGE: Record<AnnualMacrocycle['status'], string> = {
  active: 'border-emerald-300 bg-emerald-50 text-emerald-900',
  planned: 'border-slate-200 bg-slate-100 text-slate-700',
  completed: 'border-sky-200 bg-sky-50 text-sky-900',
};

const PRIORITY_BADGE: Record<AnnualGoal['priority'], string> = {
  A: 'border-emerald-400 bg-emerald-100 text-emerald-950',
  B: 'border-sky-300 bg-sky-100 text-sky-900',
  C: 'border-slate-300 bg-slate-100 text-slate-700',
};

export function AnnualPlanView({ annualPlan, benchmarks, onUpdated }: Props) {
  const [closingMacro, setClosingMacro] = useState<AnnualMacrocycle | null>(null);
  const [retestValues, setRetestValues] = useState<Record<string, string>>({});
  const [retestNotes, setRetestNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [goalModalOpen, setGoalModalOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [newGoalPriority, setNewGoalPriority] = useState<AnnualGoal['priority']>('B');
  const [newGoalDate, setNewGoalDate] = useState(annualPlan.startDate);
  const [newGoalGrade, setNewGoalGrade] = useState('');
  const [newGoalLocation, setNewGoalLocation] = useState('');

  const latestBenchmarkByType = useMemo(() => {
    const map = new Map<BenchmarkTestType, BenchmarkEntry>();
    for (const bm of benchmarks.slice().sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))) {
      map.set(bm.testType, bm);
    }
    return map;
  }, [benchmarks]);

  const deloadByWeek = useMemo(() => {
    const map = new Map<number, (typeof annualPlan.deloadWeeks)[number]>();
    for (const d of annualPlan.deloadWeeks) {
      map.set(d.weekNumber, d);
    }
    return map;
  }, [annualPlan.deloadWeeks]);

  const openCloseDrawer = (macro: AnnualMacrocycle) => {
    const initialVals: Record<string, string> = {};
    for (const item of macro.retestBattery) {
      const prev = latestBenchmarkByType.get(item.testType);
      initialVals[item.testType] = prev ? String(prev.value) : '';
    }
    setRetestValues(initialVals);
    setRetestNotes({});
    setClosingMacro(macro);
    setFeedback(null);
  };

  const handleCloseMacrocycle = async (e: FormEvent) => {
    e.preventDefault();
    if (!closingMacro) return;
    const results = closingMacro.retestBattery
      .map((item) => {
        const raw = (retestValues[item.testType] ?? '').trim();
        if (!raw) return null;
        const val = Number(raw.replace(',', '.'));
        if (!Number.isFinite(val)) return null;
        return {
          testType: item.testType,
          value: val,
          unit: item.unit,
          notes: retestNotes[item.testType]?.trim() || undefined,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (results.length === 0) {
      setFeedback({
        kind: 'err',
        text: 'Introduce al menos un resultado numérico de la batería de 5 ejes para cerrar el macrociclo.',
      });
      return;
    }

    setBusy(true);
    setFeedback(null);
    try {
      const res = await api.closeAnnualMacrocycle(closingMacro.id, {
        retestResults: results,
      });
      setClosingMacro(null);
      setFeedback({ kind: 'ok', text: res.closingEvaluation.summary });
      await onUpdated();
    } catch (err) {
      setFeedback({ kind: 'err', text: `Error cerrando macrociclo: ${String(err)}` });
    } finally {
      setBusy(false);
    }
  };

  const handleAddGoal = async (e: FormEvent) => {
    e.preventDefault();
    if (!newGoalTitle.trim()) return;
    setBusy(true);
    setFeedback(null);
    try {
      const nextGoal: AnnualGoal = {
        id: `goal_${Date.now().toString(36)}`,
        title: newGoalTitle.trim(),
        priority: newGoalPriority,
        discipline: 'sport_lead',
        targetDate: newGoalDate,
        targetGrade: newGoalGrade.trim() || undefined,
        location: newGoalLocation.trim() || undefined,
      };
      await api.saveAnnualPlan({
        ...annualPlan,
        goals: [...annualPlan.goals, nextGoal].sort((a, b) =>
          a.targetDate.localeCompare(b.targetDate)
        ),
      });
      setNewGoalTitle('');
      setNewGoalGrade('');
      setNewGoalLocation('');
      setGoalModalOpen(false);
      setFeedback({ kind: 'ok', text: `Objetivo "${nextGoal.title}" añadido al plan anual.` });
      await onUpdated();
    } catch (err) {
      setFeedback({ kind: 'err', text: `Error guardando objetivo: ${String(err)}` });
    } finally {
      setBusy(false);
    }
  };

  const totalWeeks = annualPlan.totalWeeks || 52;

  return (
    <div className="space-y-6">
      {/* Cabecera anual */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-mono font-semibold text-slate-800">
                <CalendarRange className="h-3.5 w-3.5" />
                {annualPlan.startDate} → {annualPlan.endDate} ({totalWeeks} sem)
              </span>
              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-900">
                <Lock className="h-3 w-3" />
                {annualPlan.macrocycles.length} macrociclos encadenados · límites protegidos
              </span>
              <span className="rounded border border-amber-200 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-900">
                {annualPlan.deloadWeeks.length} semanas de descarga / taper / re-test
              </span>
            </div>
            <h1 className="mt-2 text-xl font-semibold text-slate-900">{annualPlan.seasonName}</h1>
            <p className="mt-1 text-xs text-slate-600 max-w-4xl">{annualPlan.rationale}</p>
          </div>

          <button
            type="button"
            onClick={() => setGoalModalOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
          >
            <Plus className="h-3.5 w-3.5" />
            Añadir objetivo anual
          </button>
        </div>

        {goalModalOpen && (
          <form
            onSubmit={handleAddGoal}
            className="rounded-lg border border-slate-200 bg-slate-50 p-4 grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs"
          >
            <label className="sm:col-span-2 block space-y-1">
              <span className="font-semibold text-slate-700">Objetivo</span>
              <input
                type="text"
                required
                placeholder="Ej. Encadenar 7b en Rodellar"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Prioridad</span>
              <select
                value={newGoalPriority}
                onChange={(e) => setNewGoalPriority(e.target.value as AnnualGoal['priority'])}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
              >
                <option value="A">A (Principal)</option>
                <option value="B">B (Intermedio)</option>
                <option value="C">C (Secundario)</option>
              </select>
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Fecha objetivo</span>
              <input
                type="date"
                required
                value={newGoalDate}
                onChange={(e) => setNewGoalDate(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5 font-mono"
              />
            </label>
            <label className="block space-y-1">
              <span className="font-semibold text-slate-700">Grado / Zona</span>
              <input
                type="text"
                placeholder="Ej. 7b · Margalef"
                value={newGoalGrade}
                onChange={(e) => setNewGoalGrade(e.target.value)}
                className="w-full rounded-md border border-slate-300 bg-white px-2.5 py-1.5"
              />
            </label>
            <div className="sm:col-span-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setGoalModalOpen(false)}
                className="rounded-md border border-slate-300 bg-white px-3 py-1.5 font-medium text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={busy}
                className="rounded-md bg-slate-900 px-3 py-1.5 font-semibold text-white hover:bg-slate-800 disabled:opacity-50"
              >
                Guardar objetivo
              </button>
            </div>
          </form>
        )}

        {/* Objetivos A / B / C */}
        <div>
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2 flex items-center gap-1.5">
            <Flag className="h-3.5 w-3.5" />
            Objetivos de Temporada (A / B / C)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {annualPlan.goals.map((g) => (
              <div
                key={g.id}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`rounded border px-1.5 py-0.5 text-[10px] font-mono font-bold ${PRIORITY_BADGE[g.priority]}`}
                  >
                    Prioridad {g.priority}
                  </span>
                  <span className="text-[11px] font-mono text-slate-600">{g.targetDate}</span>
                </div>
                <div className="text-xs font-semibold text-slate-900">{g.title}</div>
                {(g.targetGrade || g.location) && (
                  <div className="text-[11px] text-slate-600">
                    {[g.targetGrade, g.location].filter(Boolean).join(' · ')}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs ${
            feedback.kind === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-red-300 bg-red-50 text-red-950'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Línea temporal visual de 52 semanas (Fases + Descargas) */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">
            Línea Temporal de 12 Meses ({totalWeeks} semanas): Fases y Descargas
          </h2>
          <div className="flex flex-wrap gap-2 text-[11px]">
            {(Object.keys(PHASE_STYLE) as AnnualPhaseKind[]).map((k) => (
              <span
                key={k}
                className={`rounded border px-2 py-0.5 font-medium ${PHASE_STYLE[k].badge}`}
              >
                {PHASE_STYLE[k].label}
              </span>
            ))}
          </div>
        </div>

        {/* Barra proporcional de fases */}
        <div className="flex w-full h-8 rounded-md overflow-hidden border border-slate-200">
          {annualPlan.phases.map((p) => {
            const span = p.endWeek - p.startWeek + 1;
            const widthPct = (span / totalWeeks) * 100;
            const st = PHASE_STYLE[p.phaseKind];
            return (
              <div
                key={p.id}
                style={{ width: `${widthPct}%` }}
                title={`Sem ${p.startWeek}-${p.endWeek} (${p.startDate} -> ${p.endDate}): ${p.name}`}
                className={`${st.bar} text-white text-[10px] font-medium px-1.5 flex items-center justify-center truncate border-r border-white/30 last:border-r-0`}
              >
                {span >= 3 ? `S${p.startWeek}-${p.endWeek}` : `S${p.startWeek}`}
              </div>
            );
          })}
        </div>

        {/* Matriz compacta de las 52 semanas destacando descargas, tapers y re-tests */}
        <div className="space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600">
            Calendario semanal de descargas (D = 3:1 · T = Taper · R = Re-test cierre macrociclo)
          </div>
          <div
            className="grid gap-1"
            style={{ gridTemplateColumns: 'repeat(13, minmax(0, 1fr))' }}
          >
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((wk) => {
              const deload = deloadByWeek.get(wk);
              const badge =
                deload?.kind === 'taper_peak'
                  ? 'T'
                  : deload?.kind === 'transition_retest'
                    ? 'R'
                    : deload
                      ? 'D'
                      : '';
              return (
                <div
                  key={wk}
                  title={
                    deload
                      ? `Sem ${wk} (${deload.startDate}): ${deload.rationale} (-${deload.volumeCutPct}% vol)`
                      : `Semana ${wk} (carga)`
                  }
                  className={`rounded border px-1 py-1 text-center font-mono text-[10px] ${
                    deload?.kind === 'taper_peak'
                      ? 'border-emerald-400 bg-emerald-100 text-emerald-950 font-bold'
                      : deload?.kind === 'transition_retest'
                        ? 'border-amber-400 bg-amber-100 text-amber-950 font-bold'
                        : deload
                          ? 'border-sky-300 bg-sky-50 text-sky-900 font-semibold'
                          : 'border-slate-200 bg-slate-50 text-slate-500'
                  }`}
                >
                  {wk}
                  {badge ? `·${badge}` : ''}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Macrociclos encadenados */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {annualPlan.macrocycles.map((macro) => {
          const macroDeloads = annualPlan.deloadWeeks.filter((d) => d.macrocycleId === macro.id);
          return (
            <div
              key={macro.id}
              className="rounded-lg border border-slate-200 bg-white p-5 flex flex-col justify-between gap-4"
            >
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded border px-2 py-0.5 text-[11px] font-mono font-semibold uppercase ${STATUS_BADGE[macro.status]}`}
                  >
                    {macro.status === 'active'
                      ? 'Activo'
                      : macro.status === 'completed'
                        ? 'Completado'
                        : 'Planificado'}
                  </span>
                  <span className="text-xs font-mono text-slate-600">
                    Sem {macro.startWeek}–{macro.endWeek} ({macro.totalWeeks} sem) · {macro.startDate} → {macro.endDate}
                  </span>
                </div>

                <div>
                  <h3 className="text-sm font-semibold text-slate-900">{macro.name}</h3>
                  <p className="mt-1 text-xs text-slate-600">{macro.focus}</p>
                  {macro.calibrationNotes && (
                    <p className="mt-1 text-[11px] font-medium text-indigo-800 bg-indigo-50 border border-indigo-200 rounded px-2 py-1">
                      {macro.calibrationNotes}
                    </p>
                  )}
                </div>

                {/* Límites inmutables del macrociclo */}
                <div className="flex flex-wrap gap-1.5 text-[10px] font-mono text-slate-600">
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                    Modelo: {macro.periodizationModelId}
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                    Descanso HTL ≥{macro.limits.minHighTendonRestHours}h
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                    Tope PE ≤{macro.limits.maxConsecutivePeakPeWeeks} sem
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                    Dedos ≤+{macro.limits.maxFingerAddedPctBw}%/{macro.limits.maxFingerAddedKg}kg
                  </span>
                  <span className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5">
                    Tracción ≤+{macro.limits.maxPullAddedPctBw}%/{macro.limits.maxPullAddedKg}kg
                  </span>
                </div>

                <div className="text-xs text-slate-700 space-y-1">
                  <div>
                    <span className="font-semibold">Limitantes foco:</span>{' '}
                    {macro.targetLimiters.join(', ') || 'General'}
                  </div>
                  <div>
                    <span className="font-semibold">Descargas programadas:</span>{' '}
                    {macroDeloads.map((d) => `Sem ${d.weekNumber} (-${d.volumeCutPct}%)`).join(' · ')}
                  </div>
                </div>

                {/* Resultados de cierre si ya fue re-testeado */}
                {macro.closingEvaluation && (
                  <div className="rounded-md border border-sky-200 bg-sky-50/70 p-3 space-y-2 text-xs">
                    <div className="font-semibold text-sky-950 flex items-center gap-1.5">
                      <CheckCircle2 className="h-3.5 w-3.5 text-sky-700" />
                      Evaluación de cierre ({macro.closingEvaluation.closedAt.slice(0, 10)}) · Límites intactos
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 font-mono text-[11px]">
                      {macro.closingEvaluation.deltas.map((d) => (
                        <div key={d.testType} className="rounded bg-white border border-sky-100 px-2 py-1">
                          <div className="text-slate-600 truncate">{d.label}</div>
                          <div className="font-bold text-slate-900">
                            {d.previousValue !== null ? `${d.previousValue} → ` : ''}
                            {d.newValue} {d.unit}
                            {d.delta !== null && (
                              <span
                                className={`ml-1 ${
                                  d.direction === 'improved'
                                    ? 'text-emerald-700'
                                    : d.direction === 'declined'
                                      ? 'text-red-700'
                                      : 'text-slate-500'
                                }`}
                              >
                                ({d.delta >= 0 ? '+' : ''}
                                {d.delta})
                              </span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                    {macro.closingEvaluation.nextMacrocycleAdjustments.length > 0 && (
                      <div className="text-[11px] text-slate-700 space-y-1">
                        <div className="font-semibold text-slate-900 flex items-center gap-1">
                          <TrendingUp className="h-3 w-3" />
                          Ajustes propagados a {macro.closingEvaluation.nextMacrocycleId}:
                        </div>
                        {macro.closingEvaluation.nextMacrocycleAdjustments.map((adj, idx) => (
                          <div key={idx} className="pl-2 border-l-2 border-sky-300">
                            <span className="font-mono font-semibold">{adj.field}:</span> {adj.after}
                            <div className="text-[10px] text-slate-500">{adj.reason}</div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500">
                  Batería de cierre: {macro.retestBattery.length} tests (5 ejes)
                </span>
                <button
                  type="button"
                  onClick={() => openCloseDrawer(macro)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <ClipboardCheck className="h-3.5 w-3.5" />
                  {macro.status === 'completed'
                    ? 'Repetir evaluación cierre'
                    : 'Cerrar y repetir tests (5 ejes)'}
                </button>
              </div>
            </div>
          );
        })}
      </div>

      {/* Modal de cierre de macrociclo y re-testeo 5 ejes */}
      {closingMacro && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 flex items-center justify-center p-4">
          <form
            onSubmit={handleCloseMacrocycle}
            className="bg-white rounded-xl max-w-2xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl"
          >
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-base font-semibold text-slate-900">
                  Cierre de {closingMacro.name}
                </h3>
                <p className="text-xs text-slate-500">
                  Repite los tests de 5 ejes para recalibrar el siguiente macrociclo sin alterar sus límites ({closingMacro.startDate} → {closingMacro.endDate}).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setClosingMacro(null)}
                className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-3">
              {closingMacro.retestBattery.map((item) => {
                const prev = latestBenchmarkByType.get(item.testType);
                return (
                  <div
                    key={item.testType}
                    className="rounded-lg border border-slate-200 bg-slate-50 p-3 space-y-1.5"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-slate-900">{item.label}</span>
                      <span className="text-[11px] font-mono text-slate-500">
                        Previo: {prev ? `${prev.value} ${prev.unit} (${prev.recordedAt})` : 'Sin baseline'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600">{item.protocolNote}</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <input
                        type="number"
                        step="any"
                        placeholder={`Nuevo valor (${item.unit})`}
                        value={retestValues[item.testType] ?? ''}
                        onChange={(e) =>
                          setRetestValues((p) => ({ ...p, [item.testType]: e.target.value }))
                        }
                        className="rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono"
                      />
                      <input
                        type="text"
                        placeholder="Notas opcionales del test..."
                        value={retestNotes[item.testType] ?? ''}
                        onChange={(e) =>
                          setRetestNotes((p) => ({ ...p, [item.testType]: e.target.value }))
                        }
                        className="sm:col-span-2 rounded-md border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="px-5 py-3 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-600 inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                Guarda en benchmarks.json y calibra el siguiente macrociclo preservando sus límites.
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setClosingMacro(null)}
                  className="rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${busy ? 'animate-spin' : ''}`} />
                  Cerrar y calibrar siguiente
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

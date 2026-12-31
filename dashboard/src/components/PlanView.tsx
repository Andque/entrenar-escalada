import { useState, type FormEvent } from 'react';
import {
  Copy,
  Download,
  Check,
  ChevronRight,
  AlertCircle,
  TrendingUp,
  ArrowDownRight,
  Minus,
  Mountain,
  X,
  ShieldCheck,
  ShieldAlert,
  RefreshCw,
} from 'lucide-react';
import type {
  ClimberProfile,
  MacrocyclePlan,
  OutdoorTripRequest,
  PlannedSession,
  ProtocolProgressionSuggestion,
  SessionLog,
  SessionType,
  WeeklyAdjustmentProposal,
} from '../../server/types.js';
import { api, type LibraryResponse } from '../api.js';
import { SessionDrawer } from './SessionDrawer.js';

interface Props {
  profile: ClimberProfile;
  plan: MacrocyclePlan;
  logs: SessionLog[];
  sources: LibraryResponse['fuentes'];
  protocols: LibraryResponse['protocolos'];
  progressionByProtocol?: Record<string, ProtocolProgressionSuggestion>;
  pendingProposal?: WeeklyAdjustmentProposal | null;
  onSelectSessionToLog: (session: PlannedSession, weekNumber: number) => void;
  onSessionUpdated: (updated: PlannedSession) => Promise<void>;
  onPlanUpdated?: () => Promise<void>;
}

const PROGRESSION_CHIP: Record<ProtocolProgressionSuggestion['action'], string> = {
  progress: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  maintain: 'border-sky-200 bg-sky-50 text-sky-800',
  deload: 'border-red-200 bg-red-50 text-red-800',
  rotate_stimulus: 'border-violet-200 bg-violet-50 text-violet-800',
  baseline: 'border-slate-200 bg-slate-50 text-slate-600',
  routine: 'border-slate-200 bg-slate-50 text-slate-600',
};

const DISCIPLINE_LABEL: Record<string, string> = {
  sport_lead: 'Deportiva (Cuerda)',
  boulder: 'Bloque (Boulder)',
  trad_multipitch: 'Clásica / Multipitch',
  alpine: 'Alpinismo',
  competition: 'Competición',
};

const SESSION_TYPE_STYLE: Record<SessionType, { label: string; badge: string }> = {
  climbing: { label: 'Escalada', badge: 'bg-sky-50 text-sky-800 border-sky-200' },
  strength_conditioning: { label: 'Fuerza General', badge: 'bg-amber-50 text-amber-800 border-amber-200' },
  mobility_recovery: { label: 'Movilidad / Elasticidad', badge: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  hybrid: { label: 'Híbrida', badge: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
};

export function PlanView({
  profile,
  plan,
  logs,
  sources,
  protocols,
  progressionByProtocol,
  pendingProposal,
  onSelectSessionToLog,
  onSessionUpdated,
  onPlanUpdated,
}: Props) {
  const [selectedWeek, setSelectedWeek] = useState(1);
  const [activeSession, setActiveSession] = useState<PlannedSession | null>(null);
  const [copiedBrief, setCopiedBrief] = useState(false);
  const [tripOpen, setTripOpen] = useState(false);
  const [tripType, setTripType] = useState<OutdoorTripRequest['tripType']>('outdoor_rock');
  const [tripStart, setTripStart] = useState(plan.startDate);
  const [tripEnd, setTripEnd] = useState(plan.startDate);
  const [tripIntensity, setTripIntensity] = useState<OutdoorTripRequest['intensity']>('moderate');
  const [tripLabel, setTripLabel] = useState('');
  const [tripBusy, setTripBusy] = useState(false);
  const [tripFeedback, setTripFeedback] = useState<string | null>(null);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [proposalFeedback, setProposalFeedback] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const handleGenerateProposal = async () => {
    setProposalBusy(true);
    setProposalFeedback(null);
    try {
      const res = await api.generateProposal();
      if (!res.proposal) {
        setProposalFeedback({ kind: 'ok', text: 'Aún no hay registros recientes suficientes para proponer ajustes.' });
      } else {
        setProposalFeedback({ kind: 'ok', text: res.proposal.summary });
      }
      if (onPlanUpdated) await onPlanUpdated();
    } catch (err) {
      setProposalFeedback({ kind: 'err', text: `Error generando propuesta: ${String(err)}` });
    } finally {
      setProposalBusy(false);
    }
  };

  const handleApproveProposal = async (id: string) => {
    setProposalBusy(true);
    setProposalFeedback(null);
    try {
      const res = await api.approveProposal(id);
      setProposalFeedback({
        kind: 'ok',
        text: `Propuesta aplicada tras superar scripts/validar_plan.py (0 errores, ${res.validation.warnings.length} avisos).`,
      });
      if (onPlanUpdated) await onPlanUpdated();
    } catch (err) {
      setProposalFeedback({
        kind: 'err',
        text: `No se aplicó la propuesta: ${String(err)}`,
      });
    } finally {
      setProposalBusy(false);
    }
  };

  const handleRejectProposal = async (id: string) => {
    setProposalBusy(true);
    setProposalFeedback(null);
    try {
      await api.rejectProposal(id);
      setProposalFeedback({ kind: 'ok', text: 'Propuesta descartada. El plan actual permanece sin cambios.' });
      if (onPlanUpdated) await onPlanUpdated();
    } catch (err) {
      setProposalFeedback({ kind: 'err', text: `Error descartando propuesta: ${String(err)}` });
    } finally {
      setProposalBusy(false);
    }
  };

  const handleApplyTrip = async (e: FormEvent) => {
    e.preventDefault();
    setTripBusy(true);
    setTripFeedback(null);
    try {
      const res = await api.applyOutdoorTrip({
        startDate: tripStart,
        endDate: tripEnd || tripStart,
        tripType,
        intensity: tripIntensity,
        label: tripLabel.trim() || undefined,
      });
      setTripFeedback(res.summary);
      setTripOpen(false);
      if (onPlanUpdated) await onPlanUpdated();
    } catch (err) {
      setTripFeedback(`Error aplicando modo salida: ${String(err)}`);
    } finally {
      setTripBusy(false);
    }
  };

  const micro = plan.microcycles.find((m) => m.weekNumber === selectedWeek) ?? plan.microcycles[0];
  const meso = plan.mesocycles.find((m) => m.id === micro?.mesocycleId);

  const handleCopyBrief = async () => {
    const text = await api.exportText('brief');
    await navigator.clipboard.writeText(text);
    setCopiedBrief(true);
    setTimeout(() => setCopiedBrief(false), 2000);
  };

  const handleDownloadMd = async () => {
    const text = await api.exportText('md');
    const blob = new Blob([text], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `plan_entrenamiento_${plan.startDate}.md`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const weekMinutes = { climbing: 0, strength: 0, mobility: 0 };
  if (micro) {
    for (const s of micro.sessions) {
      for (const b of s.blocks) {
        if (b.domain === 'strength') weekMinutes.strength += b.durationMinutes;
        else if (b.domain === 'mobility') weekMinutes.mobility += b.durationMinutes;
        else weekMinutes.climbing += b.durationMinutes;
      }
    }
  }

  return (
    <div className="space-y-6">
      {/* Propuesta semanal pendiente (requiere aprobación humana + validar_plan.py) */}
      {pendingProposal && pendingProposal.status === 'pending' && (
        <div className="rounded-lg border-2 border-amber-300 bg-amber-50/70 p-5 space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded border border-amber-400 bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-950">
                  REVISIÓN SEMANAL PENDIENTE · Sem {pendingProposal.targetWeekNumber}
                </span>
                {pendingProposal.validation && (
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-xs font-mono font-semibold ${
                      pendingProposal.validation.passed
                        ? 'border-emerald-300 bg-emerald-100 text-emerald-900'
                        : 'border-red-300 bg-red-100 text-red-900'
                    }`}
                  >
                    {pendingProposal.validation.passed ? (
                      <ShieldCheck className="h-3.5 w-3.5" />
                    ) : (
                      <ShieldAlert className="h-3.5 w-3.5" />
                    )}
                    {pendingProposal.validation.passed
                      ? `validar_plan.py PASS (0 errores)`
                      : `validar_plan.py FAIL (${pendingProposal.validation.errors.length} error(es))`}
                  </span>
                )}
              </div>
              <h2 className="mt-2 text-base font-semibold text-slate-900">
                Propuesta de ajuste para la semana {pendingProposal.targetWeekNumber} (sin aplicar aún)
              </h2>
              <p className="mt-1 text-xs text-slate-700">{pendingProposal.summary}</p>
              <div className="mt-2 flex flex-wrap gap-3 text-[11px] font-mono text-slate-600">
                <span>Logs 7d: {pendingProposal.metricsSnapshot.logsAnalyzed7d}</span>
                <span>Dedos máx: {pendingProposal.metricsSnapshot.maxFingerPain7d}/10</span>
                <span>Codo máx: {pendingProposal.metricsSnapshot.maxElbowPain7d}/10</span>
                <span>Hombro máx: {pendingProposal.metricsSnapshot.maxShoulderPain7d}/10</span>
                <span>
                  Sueño 7d:{' '}
                  {pendingProposal.metricsSnapshot.avgSleepHours7d !== null
                    ? `${pendingProposal.metricsSnapshot.avgSleepHours7d} h`
                    : 'n/d'}
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={proposalBusy || pendingProposal.changes.length === 0}
                onClick={() => handleApproveProposal(pendingProposal.id)}
                className="inline-flex items-center gap-1.5 rounded-md bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Aprobar y validar
              </button>
              <button
                type="button"
                disabled={proposalBusy}
                onClick={() => handleRejectProposal(pendingProposal.id)}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                <X className="h-3.5 w-3.5" />
                Descartar
              </button>
            </div>
          </div>

          {pendingProposal.changes.length > 0 ? (
            <div className="overflow-x-auto rounded-md border border-amber-200 bg-white">
              <table className="min-w-full divide-y divide-slate-200 text-xs">
                <thead className="bg-slate-50 text-slate-600">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Sesión</th>
                    <th className="px-3 py-2 text-left font-semibold">Cambio</th>
                    <th className="px-3 py-2 text-left font-semibold">Antes → Después</th>
                    <th className="px-3 py-2 text-left font-semibold">Por qué y referencias</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {pendingProposal.changes.map((chg) => (
                    <tr key={chg.id}>
                      <td className="px-3 py-2 font-medium text-slate-900 whitespace-nowrap">
                        Sem {chg.weekNumber} · {chg.sessionTitle}
                      </td>
                      <td className="px-3 py-2 font-mono text-slate-700">{chg.field}</td>
                      <td className="px-3 py-2 font-mono">
                        <span className="text-slate-500 line-through mr-1.5">{chg.before}</span>
                        <span className="font-semibold text-slate-900">→ {chg.after}</span>
                      </td>
                      <td className="px-3 py-2 text-slate-700">
                        <div>{chg.reason}</div>
                        {chg.citations.length > 0 && (
                          <div className="mt-1 text-[10px] text-slate-500">
                            Fuentes: {chg.citations.join(' · ')}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="rounded-md border border-slate-200 bg-white px-3 py-2 text-xs text-slate-700">
              No se requieren modificaciones para la semana {pendingProposal.targetWeekNumber}. Puedes descartar este aviso y mantener el plan tal cual.
            </div>
          )}
        </div>
      )}

      {proposalFeedback && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs ${
            proposalFeedback.kind === 'ok'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
              : 'border-red-300 bg-red-50 text-red-950'
          }`}
        >
          {proposalFeedback.text}
        </div>
      )}

      {/* Header del plan */}
      <div className="rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="rounded border border-slate-200 bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                {plan.climberTier.toUpperCase()} · {plan.totalWeeks} semanas
              </span>
              {(plan.primaryDiscipline ?? profile.primaryDiscipline) && (
                <span className="rounded border border-sky-200 bg-sky-50 px-2 py-0.5 text-xs font-medium text-sky-800">
                  {DISCIPLINE_LABEL[plan.primaryDiscipline ?? profile.primaryDiscipline] ??
                    (plan.primaryDiscipline ?? profile.primaryDiscipline)}
                </span>
              )}
              {profile.ageCategory === 'youth_under_16' && (
                <span className="rounded border border-red-200 bg-red-50 px-2 py-0.5 text-xs font-medium text-red-800">
                  Guardrail &lt;16 años
                </span>
              )}
              {plan.isDraftTemplate && (
                <span className="rounded border border-amber-300 bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Plantilla inicial — edita en Mi Perfil o pídemelo en chat
                </span>
              )}
            </div>
            <h1 className="mt-2 text-xl font-semibold text-slate-900">{plan.title}</h1>
            <p className="mt-1 text-sm text-slate-600">{plan.periodizationModelName}</p>
            <p className="mt-1 text-xs text-slate-500 max-w-3xl">{plan.periodizationRationale}</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={proposalBusy}
              onClick={handleGenerateProposal}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-950 hover:bg-amber-100 disabled:opacity-50"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Revisar semana siguiente
            </button>
            <button
              type="button"
              onClick={() => setTripOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 rounded-md border border-emerald-300 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
            >
              <Mountain className="h-3.5 w-3.5" />
              Modo Salida a Roca / Esquí
            </button>
            <button
              onClick={handleCopyBrief}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              {copiedBrief ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedBrief ? 'Resumen copiado' : 'Copiar Resumen para Coach'}
            </button>
            <button
              onClick={handleDownloadMd}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar Plan (.md)
            </button>
          </div>
        </div>

        {tripOpen && (
          <form
            onSubmit={handleApplyTrip}
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 space-y-3 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <div className="font-semibold text-emerald-950 flex items-center gap-1.5">
                <Mountain className="h-4 w-4" />
                Programar Modo Salida a Roca / Esquí (Micro-Taper ±48h + Protección de Piel/Tendones)
              </div>
              <button
                type="button"
                onClick={() => setTripOpen(false)}
                className="text-slate-500 hover:text-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              <label className="block">
                <span className="text-slate-700 font-medium">Tipo</span>
                <select
                  value={tripType}
                  onChange={(e) => setTripType(e.target.value as OutdoorTripRequest['tripType'])}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="outdoor_rock">Salida a Roca</option>
                  <option value="ski_touring">Esquí de Travesía</option>
                  <option value="travel">Viaje / Descanso</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-700 font-medium">Inicio</span>
                <input
                  type="date"
                  required
                  value={tripStart}
                  onChange={(e) => setTripStart(e.target.value)}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </label>
              <label className="block">
                <span className="text-slate-700 font-medium">Fin</span>
                <input
                  type="date"
                  required
                  value={tripEnd}
                  onChange={(e) => setTripEnd(e.target.value)}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </label>
              <label className="block">
                <span className="text-slate-700 font-medium">Intensidad</span>
                <select
                  value={tripIntensity}
                  onChange={(e) => setTripIntensity(e.target.value as OutdoorTripRequest['intensity'])}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                >
                  <option value="moderate">Moderada</option>
                  <option value="high">Alta</option>
                </select>
              </label>
              <label className="block">
                <span className="text-slate-700 font-medium">Etiqueta (opcional)</span>
                <input
                  type="text"
                  placeholder="Ej: Siurana / Pirineos"
                  value={tripLabel}
                  onChange={(e) => setTripLabel(e.target.value)}
                  className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                />
              </label>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-emerald-900">
                Aplica automáticamente recorte ~35% y protección de piel 48h antes + descarga tendinosa 48h después.
              </span>
              <button
                type="submit"
                disabled={tripBusy}
                className="rounded-md bg-emerald-800 px-3.5 py-1.5 font-medium text-white hover:bg-emerald-900 disabled:opacity-50 whitespace-nowrap"
              >
                {tripBusy ? 'Ajustando plan...' : 'Aplicar al plan'}
              </button>
            </div>
          </form>
        )}

        {tripFeedback && (
          <div className="mt-3 rounded border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
            {tripFeedback}
          </div>
        )}

        {plan.safetyConstraintsApplied.length > 0 && (
          <div className="mt-4 rounded border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold mb-1">
              <AlertCircle className="h-3.5 w-3.5" />
              Criterios de seguridad aplicados ({profile.name})
            </div>
            <ul className="list-disc pl-5 space-y-0.5">
              {plan.safetyConstraintsApplied.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>
        )}

        {plan.externalLoadNotes && plan.externalLoadNotes.length > 0 && (
          <div className="mt-3 rounded border border-slate-200 bg-slate-50 p-3 text-xs text-slate-700">
            <span className="font-semibold text-slate-900">Carga externa integrada: </span>
            {plan.externalLoadNotes.join(' · ')}
          </div>
        )}
      </div>

      {/* Línea de mesociclos */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        {plan.mesocycles.map((m) => {
          const isCurrent = meso?.id === m.id;
          return (
            <button
              key={m.id}
              onClick={() => setSelectedWeek(m.startWeek)}
              className={`text-left rounded-lg border p-3.5 transition ${
                isCurrent
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-200 bg-white text-slate-800 hover:border-slate-300'
              }`}
            >
              <div className={`text-xs font-mono tabular-nums ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                Mesociclo {m.order} · Sem {m.startWeek}–{m.endWeek}
              </div>
              <div className="mt-1 text-sm font-semibold leading-snug">{m.name}</div>
              <div className={`mt-1 text-xs ${isCurrent ? 'text-slate-300' : 'text-slate-500'}`}>
                {m.primaryFocus}
              </div>
            </button>
          );
        })}
      </div>

      {/* Selector semanal */}
      <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div className="flex flex-wrap gap-1.5">
            {plan.microcycles.map((wk) => (
              <button
                key={wk.weekNumber}
                onClick={() => setSelectedWeek(wk.weekNumber)}
                className={`rounded px-2.5 py-1.5 text-xs font-mono font-medium tabular-nums border ${
                  wk.weekNumber === selectedWeek
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : wk.isDeload
                      ? 'border-slate-200 bg-slate-100 text-slate-600 hover:bg-slate-200'
                      : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                S{wk.weekNumber}
                {wk.isDeload ? ' (D)' : ''}
              </button>
            ))}
          </div>

          {micro && (
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
              <span>Carga obj: <strong className="text-slate-900">{micro.targetLoad} u.a.</strong></span>
              <span>Escalada: <strong className="text-sky-800">{weekMinutes.climbing}m</strong></span>
              <span>Fuerza: <strong className="text-amber-800">{weekMinutes.strength}m</strong></span>
              <span>Movilidad: <strong className="text-emerald-800">{weekMinutes.mobility}m</strong></span>
            </div>
          )}
        </div>

        {micro && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {micro.sessions.map((s) => {
              const typeStyle = SESSION_TYPE_STYLE[s.sessionType];
              const logged = logs.find(
                (l) => l.sessionId === s.id && (!l.planId || l.planId === 'active_plan' || l.planId === plan.id)
              );
              return (
                <div
                  key={s.id}
                  onClick={() => setActiveSession(s)}
                  className="cursor-pointer rounded-lg border border-slate-200 bg-white p-4 hover:border-slate-400 transition flex flex-col justify-between gap-3"
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                        {s.dayLabel}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className={`rounded border px-2 py-0.5 text-[11px] font-medium ${typeStyle.badge}`}>
                          {typeStyle.label}
                        </span>
                        {logged && (
                          <span className="rounded border border-emerald-300 bg-emerald-50 px-2 py-0.5 text-[11px] font-mono text-emerald-800">
                            Reg. RPE {logged.rpe}{logged.sessionGrade ? ` · ${logged.sessionGrade}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                    <h3 className="mt-1.5 text-base font-semibold text-slate-900">{s.title}</h3>
                    <p className="mt-0.5 text-xs text-slate-600">{s.focus}</p>

                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {s.blocks.map((b, i) => {
                        const prog = progressionByProtocol?.[b.protocolId];
                        const showProg = Boolean(prog && prog.action !== 'baseline' && prog.action !== 'routine');
                        return (
                          <span
                            key={i}
                            className="inline-flex flex-wrap items-center gap-1 rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-700 max-w-full"
                          >
                            <span className="break-words">
                              {b.name} ({b.durationMinutes}m)
                            </span>
                            {showProg && prog && (
                              <span
                                title={prog.rationale}
                                className={`inline-flex items-center gap-0.5 rounded border px-1.5 py-0 text-[10px] font-semibold whitespace-nowrap ${PROGRESSION_CHIP[prog.action]}`}
                              >
                                {prog.action === 'progress' && <TrendingUp className="h-2.5 w-2.5 shrink-0" />}
                                {prog.action === 'maintain' && <Minus className="h-2.5 w-2.5 shrink-0" />}
                                {prog.action === 'deload' && <ArrowDownRight className="h-2.5 w-2.5 shrink-0" />}
                                {prog.badgeLabel}
                              </span>
                            )}
                          </span>
                        );
                      })}
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t border-slate-100 pt-2.5 text-xs text-slate-500 font-mono tabular-nums">
                    <span>{s.durationMinutes} min · RPE {s.targetRpe}/10 · {s.plannedLoad} u.a.</span>
                    <span className="inline-flex items-center text-slate-800 font-sans font-medium">
                      Ver detalle <ChevronRight className="h-3.5 w-3.5 ml-0.5" />
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <SessionDrawer
        session={activeSession}
        sources={sources}
        protocols={protocols}
        progressionByProtocol={progressionByProtocol}
        onClose={() => setActiveSession(null)}
        onLogSession={(sess) => {
          setActiveSession(null);
          onSelectSessionToLog(sess, selectedWeek);
        }}
        onSaveSession={async (updated) => {
          await onSessionUpdated(updated);
          setActiveSession(updated);
        }}
      />
    </div>
  );
}

import { useState, type FormEvent } from 'react';
import { Copy, Download, Check, ChevronRight, AlertCircle, TrendingUp, ArrowDownRight, Minus, Mountain, X } from 'lucide-react';
import type {
  ClimberProfile,
  MacrocyclePlan,
  OutdoorTripRequest,
  PlannedSession,
  ProtocolProgressionSuggestion,
  SessionLog,
  SessionType,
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

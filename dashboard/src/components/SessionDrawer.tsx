import { useEffect, useState } from 'react';
import { BookOpen, X, AlertTriangle, Clock, Activity, Pencil, Trash2, Plus, Save, TrendingUp, Minus, ArrowDownRight } from 'lucide-react';
import type { PlannedSession, ProtocolProgressionSuggestion, SessionBlock } from '../../server/types.js';
import type { LibraryResponse } from '../api.js';

interface Props {
  session: PlannedSession | null;
  sources: LibraryResponse['fuentes'];
  protocols: LibraryResponse['protocolos'];
  progressionByProtocol?: Record<string, ProtocolProgressionSuggestion>;
  onClose: () => void;
  onLogSession: (session: PlannedSession) => void;
  onSaveSession: (updated: PlannedSession) => Promise<void>;
}

const PROGRESSION_STYLE: Record<
  ProtocolProgressionSuggestion['action'],
  { box: string; pill: string }
> = {
  progress: {
    box: 'border-emerald-200 bg-emerald-50/70 text-emerald-950',
    pill: 'bg-emerald-100 text-emerald-800 border-emerald-300',
  },
  maintain: {
    box: 'border-sky-200 bg-sky-50/70 text-sky-950',
    pill: 'bg-sky-100 text-sky-800 border-sky-300',
  },
  deload: {
    box: 'border-red-200 bg-red-50/80 text-red-950',
    pill: 'bg-red-100 text-red-800 border-red-300',
  },
  rotate_stimulus: {
    box: 'border-violet-200 bg-violet-50/80 text-violet-950',
    pill: 'bg-violet-100 text-violet-800 border-violet-300',
  },
  baseline: {
    box: 'border-slate-200 bg-slate-50 text-slate-700',
    pill: 'bg-slate-100 text-slate-600 border-slate-300',
  },
  routine: {
    box: 'border-slate-200 bg-slate-50 text-slate-700',
    pill: 'bg-slate-100 text-slate-600 border-slate-300',
  },
};

const DOMAIN_BADGE: Record<string, { label: string; cls: string }> = {
  climbing: { label: 'Escalada', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
  strength: { label: 'Fuerza General', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  mobility: { label: 'Movilidad / Elasticidad', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  prehab_mental: { label: 'Prehab / Mental', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
};

export function SessionDrawer({
  session,
  sources,
  protocols,
  progressionByProtocol,
  onClose,
  onLogSession,
  onSaveSession,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState<PlannedSession | null>(session);
  const [addProtoId, setAddProtoId] = useState(protocols[0]?.id ?? '');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(session ? (JSON.parse(JSON.stringify(session)) as PlannedSession) : null);
    setEditing(false);
  }, [session]);

  if (!session || !draft) return null;

  const findSource = (id: string) => sources.find((s) => s.id === id);

  const handleSave = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      const nextDuration = draft.blocks.reduce((s, b) => s + b.durationMinutes, 0) || draft.durationMinutes;
      const toSave: PlannedSession = {
        ...draft,
        durationMinutes: nextDuration,
        plannedLoad: Math.round(nextDuration * draft.targetRpe),
      };
      await onSaveSession(toSave);
      setEditing(false);
    } finally {
      setSaving(false);
    }
  };

  const handleAddProtocol = () => {
    const proto = protocols.find((p) => p.id === addProtoId);
    if (!proto) return;
    const newBlock: SessionBlock = {
      protocolId: proto.id,
      name: proto.name,
      domain: proto.domain,
      category: proto.category,
      energySystem: proto.energySystem,
      durationMinutes: proto.durationMinutes,
      sets: proto.sets,
      reps: proto.reps,
      workSeconds: proto.workSeconds,
      restBetweenRepsSeconds: proto.restBetweenRepsSeconds,
      restBetweenSetsSeconds: proto.restBetweenSetsSeconds,
      intensityPrescription: proto.intensityPrescription,
      edgeSizeMm: proto.edgeSizeMm,
      gripTypes: proto.gripTypes,
      coachingCues: proto.coachingCues,
      citations: proto.citations,
      sessionPlacement: proto.sessionPlacement,
      stopCriterion: proto.stopCriterion || undefined,
    };
    setDraft((prev) => (prev ? { ...prev, blocks: [...prev.blocks, newBlock] } : prev));
  };

  const activeData = editing ? draft : session;

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-slate-900/40">
      <div className="h-full w-full max-w-2xl overflow-y-auto bg-white shadow-2xl border-l border-slate-200 flex flex-col">
        <div className="sticky top-0 z-10 flex items-start justify-between border-b border-slate-200 bg-white px-6 py-4 gap-3">
          <div className="flex-1">
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              {activeData.dayLabel} · Sesión {activeData.id}
            </p>
            {editing ? (
              <div className="mt-1 space-y-2">
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1 text-base font-semibold"
                />
                <input
                  type="text"
                  value={draft.focus}
                  onChange={(e) => setDraft({ ...draft, focus: e.target.value })}
                  className="w-full rounded border border-slate-300 px-2.5 py-1 text-xs text-slate-700"
                />
              </div>
            ) : (
              <>
                <h2 className="mt-1 text-lg font-semibold text-slate-900">{activeData.title}</h2>
                <p className="mt-0.5 text-sm text-slate-600">{activeData.focus}</p>
              </>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setEditing(!editing)}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-medium ${
                editing
                  ? 'border-slate-900 bg-slate-900 text-white'
                  : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              <Pencil className="h-3.5 w-3.5" />
              {editing ? 'Editando' : 'Editar'}
            </button>
            <button
              onClick={onClose}
              className="rounded-md p-1.5 text-slate-500 hover:bg-slate-100 hover:text-slate-800"
              aria-label="Cerrar detalle"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
        </div>

        <div className="space-y-5 p-6 flex-1">
          <div className="grid grid-cols-3 gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm">
            <div className="flex items-center gap-2">
              <Clock className="h-4 w-4 text-slate-500" />
              <div>
                <div className="text-xs text-slate-500">Duración</div>
                <div className="font-mono font-semibold tabular-nums">
                  {editing
                    ? draft.blocks.reduce((s, b) => s + b.durationMinutes, 0) || draft.durationMinutes
                    : activeData.durationMinutes}{' '}
                  min
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <Activity className="h-4 w-4 text-slate-500" />
              <div>
                <div className="text-xs text-slate-500">RPE objetivo</div>
                {editing ? (
                  <input
                    type="number"
                    min={1}
                    max={10}
                    step={0.5}
                    value={draft.targetRpe}
                    onChange={(e) => setDraft({ ...draft, targetRpe: Number(e.target.value) })}
                    className="w-16 rounded border border-slate-300 bg-white px-1.5 py-0.5 text-xs font-mono"
                  />
                ) : (
                  <div className="font-mono font-semibold tabular-nums">{activeData.targetRpe}/10</div>
                )}
              </div>
            </div>
            <div>
              <div className="text-xs text-slate-500">Carga planificada</div>
              <div className="font-mono font-semibold tabular-nums">
                {editing
                  ? Math.round(
                      (draft.blocks.reduce((s, b) => s + b.durationMinutes, 0) || draft.durationMinutes) *
                        draft.targetRpe
                    )
                  : activeData.plannedLoad}{' '}
                u.a.
              </div>
            </div>
          </div>

          {activeData.safetyNotes.length > 0 && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
              <div className="flex items-center gap-1.5 font-semibold text-xs uppercase tracking-wide mb-1">
                <AlertTriangle className="h-4 w-4" />
                Reglas de seguridad y recuperación
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {activeData.safetyNotes.map((n, i) => (
                  <li key={i}>{n}</li>
                ))}
              </ul>
            </div>
          )}

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500 mb-2">
              Calentamiento obligatorio
            </h3>
            <ul className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700 space-y-1 list-disc pl-6">
              {activeData.warmupCues.map((c, i) => (
                <li key={i}>{c}</li>
              ))}
            </ul>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Bloques de la sesión ({activeData.blocks.length})
            </h3>
            {activeData.blocks.map((b, idx) => {
              const badge = DOMAIN_BADGE[b.domain] ?? DOMAIN_BADGE.climbing;
              const prog = progressionByProtocol?.[b.protocolId];
              const progStyle = prog ? PROGRESSION_STYLE[prog.action] : null;
              return (
                <div key={idx} className="rounded-lg border border-slate-200 bg-white p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className={`inline-block rounded border px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <h4 className="font-semibold text-slate-900">{b.name}</h4>
                      {prog && prog.action !== 'baseline' && prog.action !== 'routine' && progStyle && (
                        <span
                          className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-semibold ${progStyle.pill}`}
                        >
                          {prog.action === 'progress' && <TrendingUp className="h-3 w-3" />}
                          {prog.action === 'maintain' && <Minus className="h-3 w-3" />}
                          {prog.action === 'deload' && <ArrowDownRight className="h-3 w-3" />}
                          {prog.badgeLabel}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      {editing ? (
                        <button
                          type="button"
                          onClick={() =>
                            setDraft({
                              ...draft,
                              blocks: draft.blocks.filter((_, bi) => bi !== idx),
                            })
                          }
                          className="rounded p-1 text-red-600 hover:bg-red-50"
                          title="Quitar bloque"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : (
                        <span className="font-mono text-xs text-slate-600 tabular-nums">
                          {b.durationMinutes} min
                        </span>
                      )}
                    </div>
                  </div>

                  {editing ? (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded bg-slate-50 p-2.5 text-xs">
                      <label>
                        <span className="text-slate-500">Minutos</span>
                        <input
                          type="number"
                          min={5}
                          max={150}
                          value={b.durationMinutes}
                          onChange={(e) => {
                            const next = [...draft.blocks];
                            next[idx] = { ...b, durationMinutes: Number(e.target.value) };
                            setDraft({ ...draft, blocks: next });
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                        />
                      </label>
                      <label>
                        <span className="text-slate-500">Series</span>
                        <input
                          type="number"
                          min={1}
                          max={20}
                          value={b.sets ?? ''}
                          onChange={(e) => {
                            const next = [...draft.blocks];
                            next[idx] = { ...b, sets: e.target.value ? Number(e.target.value) : undefined };
                            setDraft({ ...draft, blocks: next });
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                        />
                      </label>
                      <label>
                        <span className="text-slate-500">Regleta (mm)</span>
                        <input
                          type="number"
                          min={4}
                          max={60}
                          value={b.edgeSizeMm ?? ''}
                          onChange={(e) => {
                            const next = [...draft.blocks];
                            next[idx] = { ...b, edgeSizeMm: e.target.value ? Number(e.target.value) : undefined };
                            setDraft({ ...draft, blocks: next });
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono"
                        />
                      </label>
                      <label className="col-span-2 sm:col-span-4">
                        <span className="text-slate-500">Reps / Prescripción</span>
                        <input
                          type="text"
                          value={b.intensityPrescription}
                          onChange={(e) => {
                            const next = [...draft.blocks];
                            next[idx] = { ...b, intensityPrescription: e.target.value };
                            setDraft({ ...draft, blocks: next });
                          }}
                          className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1"
                        />
                      </label>
                    </div>
                  ) : (
                    <>
                      {(b.sets ||
                        b.reps ||
                        b.workSeconds ||
                        b.restBetweenSetsSeconds ||
                        b.edgeSizeMm ||
                        b.targetGradeHint) && (
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 rounded bg-slate-50 p-2.5 text-xs">
                          {b.sets && (
                            <div>
                              <span className="text-slate-500">Series: </span>
                              <span className="font-mono font-medium tabular-nums">{b.sets}</span>
                            </div>
                          )}
                          {b.reps && (
                            <div className="col-span-2">
                              <span className="text-slate-500">Reps: </span>
                              <span className="font-medium">{b.reps}</span>
                            </div>
                          )}
                          {b.workSeconds && (
                            <div>
                              <span className="text-slate-500">Trabajo: </span>
                              <span className="font-mono font-medium tabular-nums">{b.workSeconds}s</span>
                            </div>
                          )}
                          {b.restBetweenSetsSeconds && (
                            <div>
                              <span className="text-slate-500">Descanso: </span>
                              <span className="font-mono font-medium tabular-nums">{b.restBetweenSetsSeconds}s</span>
                            </div>
                          )}
                          {b.edgeSizeMm && (
                            <div>
                              <span className="text-slate-500">Regleta: </span>
                              <span className="font-mono font-medium tabular-nums">{b.edgeSizeMm} mm</span>
                            </div>
                          )}
                          {b.targetGradeHint && (
                            <div>
                              <span className="text-slate-500">Grado ref.: </span>
                              <span className="font-mono font-medium">{b.targetGradeHint}</span>
                            </div>
                          )}
                        </div>
                      )}

                      <p className="text-xs text-slate-700">
                        <span className="font-semibold">Prescripción: </span>
                        {b.intensityPrescription}
                      </p>

                      {prog && prog.action !== 'baseline' && prog.action !== 'routine' && progStyle && (
                        <div className={`rounded border px-3 py-2 text-xs space-y-1 ${progStyle.box}`}>
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="font-semibold">
                              Progresión en vivo: {prog.badgeLabel}
                            </span>
                            <span className="font-mono text-[11px] opacity-80">
                              Últ. RPE {prog.previousRpe ?? '-'} · Dolor {prog.previousMaxPain ?? 0}/10
                              {prog.previousSessionGrade ? ` · Nota ${prog.previousSessionGrade}` : ''}
                            </span>
                          </div>
                          <p>{prog.rationale}</p>
                          {prog.consolidationNote && (
                            <p className="text-[11px] opacity-85 italic">{prog.consolidationNote}</p>
                          )}
                          <div className="text-[10px] opacity-80">
                            Ref:{' '}
                            {prog.citations
                              .map((c) => {
                                const src = findSource(c.sourceId);
                                return `${src ? `${src.title} (${src.authors})` : c.sourceId} (pp. ${c.pages})`;
                              })
                              .join(' · ')}
                          </div>
                        </div>
                      )}

                      {b.stopCriterion && (
                        <p className="text-xs text-amber-900 bg-amber-50/70 rounded px-2.5 py-1.5">
                          <span className="font-semibold">Criterio de parada: </span>
                          {b.stopCriterion}
                        </p>
                      )}

                      <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1">
                        {b.coachingCues.map((cue, ci) => (
                          <li key={ci}>{cue}</li>
                        ))}
                      </ul>
                    </>
                  )}

                  <details className="border-t border-slate-100 pt-2">
                    <summary className="cursor-pointer text-xs font-medium text-slate-600 hover:text-slate-900 flex items-center gap-1.5">
                      <BookOpen className="h-3.5 w-3.5" />
                      Evidencia y citas ({b.citations.length})
                    </summary>
                    <div className="mt-2 space-y-1.5 text-xs text-slate-600 bg-slate-50 p-2.5 rounded">
                      {b.citations.map((c, ci) => {
                        const src = findSource(c.sourceId);
                        return (
                          <div key={ci}>
                            <span className="font-semibold text-slate-800">
                              {src ? `${src.title} (${src.authors})` : c.sourceId}
                            </span>{' '}
                            — {c.chapter} (pp. {c.pages}): {c.rationale}
                          </div>
                        );
                      })}
                    </div>
                  </details>
                </div>
              );
            })}

            {editing && (
              <div className="flex gap-2 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-3">
                <select
                  value={addProtoId}
                  onChange={(e) => setAddProtoId(e.target.value)}
                  className="flex-1 rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                >
                  {protocols.map((p) => (
                    <option key={p.id} value={p.id}>
                      [{p.domain}] {p.name} ({p.durationMinutes}m)
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleAddProtocol}
                  className="inline-flex items-center gap-1 rounded bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Añadir bloque
                </button>
              </div>
            )}
          </div>
        </div>

        <div className="sticky bottom-0 border-t border-slate-200 bg-slate-50 px-6 py-3 flex justify-end gap-3">
          {editing ? (
            <>
              <button
                type="button"
                onClick={() => {
                  setDraft(JSON.parse(JSON.stringify(session)) as PlannedSession);
                  setEditing(false);
                }}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={handleSave}
                className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                <Save className="h-4 w-4" />
                {saving ? 'Guardando...' : 'Guardar en plan.json'}
              </button>
            </>
          ) : (
            <>
              <button
                onClick={onClose}
                className="rounded-md border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100"
              >
                Cerrar
              </button>
              <button
                onClick={() => onLogSession(session)}
                className="rounded-md bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800"
              >
                Registrar esta sesión
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

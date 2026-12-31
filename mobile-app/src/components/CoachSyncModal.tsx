import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  Download,
  FileJson,
  Layers,
  Play,
  RefreshCw,
  ShieldCheck,
  Upload,
  Wifi,
  X,
} from 'lucide-react';
import type {
  ClimbingSendEntry,
  CoachSyncBundleV2,
  MasterPlanData,
  MasterPlanSession,
  WeeklyAdjustmentProposalSummary,
  WeeklyCheckIn,
  WorkoutLogEntry,
} from '../types.ts';
import bundledMasterPlanJson from '../data/generated/master_plan.json';
import {
  computeLiveProgressionAdvice,
  getProgressionBadgeClasses,
} from '../lib/progressionEngine.ts';
import { syncWithGitHubCloudMobile } from '../lib/githubCloudSync.ts';
import {
  approveProposalViaLan,
  detectCurrentMasterPlanWeek,
  formatBidirectionalLanSyncSummary,
  isMasterPlanSessionCompleted,
  rejectProposalViaLan,
  syncWithDashboardLanDetailed,
} from '../lib/syncEngine.ts';

interface Props {
  open: boolean;
  masterPlan: MasterPlanData | null;
  selectedWeek?: number;
  onSelectWeek?: (week: number) => void;
  bodyWeightKg?: number;
  workoutLogs: WorkoutLogEntry[];
  climbingSends: ClimbingSendEntry[];
  weeklyCheckIns: WeeklyCheckIn[];
  lanUrl: string;
  onChangeLanUrl: (url: string) => void;
  lanToken?: string;
  onChangeLanToken?: (token: string) => void;
  githubRepo?: string;
  onChangeGithubRepo?: (repo: string) => void;
  githubToken?: string;
  onChangeGithubToken?: (token: string) => void;
  onBuildOutgoingBundle: () => CoachSyncBundleV2;
  onBuildMergedBundleAfterPull?: (remoteBundle: unknown | null) => CoachSyncBundleV2;
  onApplyIncomingBundle: (incoming: unknown) => {
    addedLogs: number;
    addedSends: number;
    addedCheckins: number;
    updatedPlan: boolean;
  };
  onImportBundledMasterPlan: (plan: MasterPlanData) => void;
  onLaunchMasterSession: (session: MasterPlanSession, weekNumber: number) => void;
  onLogMasterSession: (session: MasterPlanSession, weekNumber: number) => void;
  onClose: () => void;
}

type ModalTab = 'master_plan' | 'sync';

export function CoachSyncModal({
  open,
  masterPlan,
  selectedWeek: controlledWeek,
  onSelectWeek,
  bodyWeightKg = 68,
  workoutLogs,
  climbingSends,
  weeklyCheckIns,
  lanUrl,
  onChangeLanUrl,
  lanToken = '',
  onChangeLanToken,
  githubRepo = '',
  onChangeGithubRepo,
  githubToken = '',
  onChangeGithubToken,
  onBuildOutgoingBundle,
  onBuildMergedBundleAfterPull,
  onApplyIncomingBundle,
  onImportBundledMasterPlan,
  onLaunchMasterSession,
  onLogMasterSession,
  onClose,
}: Props) {
  const [modalTab, setModalTab] = useState<ModalTab>('master_plan');
  const [localWeek, setLocalWeek] = useState<number>(() =>
    detectCurrentMasterPlanWeek(masterPlan)
  );
  const [expandedSessionId, setExpandedSessionId] = useState<string | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [cloudBusy, setCloudBusy] = useState(false);
  const [proposalBusy, setProposalBusy] = useState(false);
  const [pendingProposal, setPendingProposal] = useState<WeeklyAdjustmentProposalSummary | null>(
    null
  );
  const [statusMsg, setStatusMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const selectedWeek = controlledWeek ?? localWeek;
  const setSelectedWeek = (week: number) => {
    setLocalWeek(week);
    onSelectWeek?.(week);
  };

  useEffect(() => {
    if (controlledWeek !== undefined) {
      setLocalWeek(controlledWeek);
    }
  }, [controlledWeek]);

  const bundledMasterPlan = bundledMasterPlanJson as unknown as MasterPlanData;

  const activeMicrocycle = useMemo(() => {
    if (!masterPlan || !masterPlan.microcycles.length) return null;
    return (
      masterPlan.microcycles.find((m) => m.weekNumber === selectedWeek) ||
      masterPlan.microcycles[0]
    );
  }, [masterPlan, selectedWeek]);

  const activeMesocycle = useMemo(() => {
    if (!masterPlan || !activeMicrocycle) return null;
    return (
      masterPlan.mesocycles.find((m) => m.id === activeMicrocycle.mesocycleId) ||
      masterPlan.mesocycles[0] ||
      null
    );
  }, [masterPlan, activeMicrocycle]);

  if (!open) return null;

  const formatMergeSummary = (stats: {
    addedLogs: number;
    addedSends: number;
    addedCheckins: number;
    updatedPlan: boolean;
  }) => {
    const parts = [
      `+${stats.addedLogs} logs`,
      `+${stats.addedSends} encadenes`,
      `+${stats.addedCheckins} check-ins`,
    ];
    if (stats.updatedPlan) parts.push('Plan Maestro actualizado');
    return `Sincronización completada (${parts.join(' · ')}).`;
  };

  const handleGitHubCloudSync = async () => {
    setCloudBusy(true);
    setStatusMsg(null);
    try {
      const result = await syncWithGitHubCloudMobile({
        config: {
          repoFullName: githubRepo,
          token: githubToken,
        },
        buildOutgoingBundle: onBuildOutgoingBundle,
        applyIncomingBundle: onApplyIncomingBundle,
        buildMergedBundleAfterPull:
          onBuildMergedBundleAfterPull ?? (() => onBuildOutgoingBundle()),
      });
      const shortSha = result.commitSha ? result.commitSha.slice(0, 7) : 'ok';
      setStatusMsg({
        kind: 'ok',
        text: `Nube GitHub sincronizada (${shortSha}) · ${formatMergeSummary(result.mergeStats)}`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'Error sincronizando con tu repositorio privado en GitHub.',
      });
    } finally {
      setCloudBusy(false);
    }
  };

  const handleLanSync = async () => {
    setSyncBusy(true);
    setStatusMsg(null);
    try {
      const outgoing = onBuildOutgoingBundle();
      const uploadedCounts = {
        logs: outgoing.logs.length,
        sends: outgoing.sends.length,
        checkins: outgoing.checkins.length,
      };
      const { bundle: incoming, proposal } = await syncWithDashboardLanDetailed(
        lanUrl,
        outgoing,
        fetch,
        lanToken
      );
      const stats = onApplyIncomingBundle(incoming);
      setPendingProposal(proposal);
      setStatusMsg({
        kind: 'ok',
        text: `${formatBidirectionalLanSyncSummary(uploadedCounts, stats)}${
          proposal && proposal.changes.length > 0
            ? ` · Propuesta semanal generada (${proposal.changes.length} cambio(s), pendiente de tu aprobación).`
            : ''
        }`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error al sincronizar por LAN/Tailscale.',
      });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleApproveProposal = async () => {
    if (!pendingProposal) return;
    setProposalBusy(true);
    setStatusMsg(null);
    try {
      const res = await approveProposalViaLan(lanUrl, pendingProposal.id, fetch, lanToken);
      if (res.plan) {
        onImportBundledMasterPlan(res.plan);
      }
      setPendingProposal(null);
      setStatusMsg({
        kind: 'ok',
        text: `Propuesta aplicada tras superar scripts/validar_plan.py (Sem ${pendingProposal.targetWeekNumber} actualizada).`,
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'La propuesta no pudo aplicarse.',
      });
    } finally {
      setProposalBusy(false);
    }
  };

  const handleRejectProposal = async () => {
    if (!pendingProposal) return;
    setProposalBusy(true);
    try {
      await rejectProposalViaLan(lanUrl, pendingProposal.id, fetch, lanToken);
      setPendingProposal(null);
      setStatusMsg({
        kind: 'ok',
        text: 'Propuesta semanal descartada. Tu plan actual se mantiene intacto.',
      });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text: err instanceof Error ? err.message : 'Error descartando la propuesta.',
      });
    } finally {
      setProposalBusy(false);
    }
  };

  const handleExportJson = () => {
    setStatusMsg(null);
    const bundle = onBuildOutgoingBundle();
    const json = JSON.stringify(bundle, null, 2);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'coach-sync-bundle.json';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusMsg({
      kind: 'ok',
      text: `Exportado coach-sync-bundle.json (${bundle.logs.length} logs · ${bundle.sends.length} encadenes · ${bundle.checkins.length} check-ins).`,
    });
  };

  const handleImportJsonFile = async (file: File | undefined) => {
    if (!file) return;
    setStatusMsg(null);
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      const stats = onApplyIncomingBundle(parsed);
      setStatusMsg({ kind: 'ok', text: formatMergeSummary(stats) });
    } catch (err) {
      setStatusMsg({
        kind: 'err',
        text:
          err instanceof Error
            ? err.message
            : 'No se pudo leer el archivo coach-sync-bundle.json.',
      });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleImportBundled = () => {
    onImportBundledMasterPlan(bundledMasterPlan);
    setSelectedWeek(detectCurrentMasterPlanWeek(bundledMasterPlan));
    setStatusMsg({
      kind: 'ok',
      text: `Importado Plan Maestro empaquetado: "${bundledMasterPlan.title}" (${bundledMasterPlan.totalWeeks} semanas).`,
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/65 flex items-end sm:items-center justify-center">
      <div className="bg-white w-full max-w-2xl h-[92vh] sm:h-[88vh] rounded-t-2xl sm:rounded-2xl flex flex-col overflow-hidden shadow-2xl">
        {/* Cabecera */}
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2 bg-slate-900 text-white">
          <div className="min-w-0">
            <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              Living Coach Loop · Bundle v2.1
            </div>
            <h2 className="text-sm font-bold truncate">Plan Maestro &amp; Sincronización</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar sincronización"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Selector de pestaña */}
        <div className="px-4 pt-3 bg-white">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => setModalTab('master_plan')}
              className={`rounded-lg py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                modalTab === 'master_plan'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <Layers className="h-3.5 w-3.5" />
              Plan Maestro (Coach)
            </button>
            <button
              type="button"
              onClick={() => setModalTab('sync')}
              className={`rounded-lg py-2 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition ${
                modalTab === 'sync'
                  ? 'bg-white text-[#0e4a80] shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              <Cloud className="h-3.5 w-3.5" />
              Nube / Sync
            </button>
          </div>
        </div>

        {/* Mensaje de estado */}
        {statusMsg && (
          <div className="px-4 pt-2.5">
            <div
              className={`rounded-xl border px-3 py-2 text-xs flex items-start gap-2 ${
                statusMsg.kind === 'ok'
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
                  : 'border-rose-300 bg-rose-50 text-rose-950'
              }`}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{statusMsg.text}</span>
            </div>
          </div>
        )}

        {/* Cuerpo scrollable */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4">
          {modalTab === 'master_plan' ? (
            <div className="space-y-4">
              {/* Banner de importación / recarga del Plan Maestro empaquetado */}
              <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-[10px] font-mono uppercase font-bold text-sky-900">
                      Plan Personal Independiente (tus plantillas genéricas quedan intactas)
                    </div>
                    <div className="text-sm font-bold text-slate-900 mt-0.5">
                      {masterPlan ? masterPlan.title : 'Plan Maestro (Coach) no cargado aún'}
                    </div>
                    {masterPlan && (
                      <p className="text-[11px] text-slate-600 mt-0.5">
                        {masterPlan.periodizationModelName} · Inicio {masterPlan.startDate}
                      </p>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleImportBundled}
                  className="w-full rounded-xl bg-slate-900 text-white py-2 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800"
                >
                  <Download className="h-3.5 w-3.5" />
                  {masterPlan
                    ? 'Recargar Plan Maestro empaquetado'
                    : 'Importar Plan Maestro empaquetado'}
                </button>
              </div>

              {masterPlan && activeMicrocycle && (
                <>
                  {/* Selector de semana (1..N) */}
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-900">
                        Semanas ({masterPlan.microcycles.length})
                      </span>
                      {activeMesocycle && (
                        <span className="text-[11px] font-mono text-slate-600 truncate max-w-[65%]">
                          Meso {activeMesocycle.order}: {activeMesocycle.name}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                      {masterPlan.microcycles.map((mc) => {
                        const active = mc.weekNumber === activeMicrocycle.weekNumber;
                        const completedCount = mc.sessions.filter((s) =>
                          isMasterPlanSessionCompleted(s.id, masterPlan.id, workoutLogs)
                        ).length;
                        return (
                          <button
                            key={mc.weekNumber}
                            type="button"
                            onClick={() => setSelectedWeek(mc.weekNumber)}
                            className={`shrink-0 rounded-lg border px-2.5 py-1.5 text-xs font-mono font-bold transition ${
                              active
                                ? 'border-slate-900 bg-slate-900 text-white'
                                : mc.isDeload
                                  ? 'border-teal-300 bg-teal-50 text-teal-900'
                                  : 'border-slate-200 bg-slate-50 text-slate-700'
                            }`}
                          >
                            S{mc.weekNumber}
                            {mc.isDeload ? ' · D' : ''}
                            {completedCount > 0 ? ` ✓${completedCount}` : ''}
                          </button>
                        );
                      })}
                    </div>
                    <div className="rounded-lg bg-slate-50 border border-slate-200 px-3 py-2 text-[11px] text-slate-700 flex items-center justify-between gap-2">
                      <span>
                        <strong>Foco Sem {activeMicrocycle.weekNumber}:</strong>{' '}
                        {activeMicrocycle.intensityFocus}
                      </span>
                      {activeMicrocycle.isDeload && (
                        <span className="shrink-0 rounded bg-teal-100 text-teal-900 px-1.5 py-0.5 font-mono font-bold">
                          Descarga
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Sesiones de la semana */}
                  <div className="space-y-3">
                    {activeMicrocycle.sessions.map((session) => {
                      const isExpanded = expandedSessionId === session.id;
                      const isCompleted = isMasterPlanSessionCompleted(
                        session.id,
                        masterPlan.id,
                        workoutLogs
                      );
                      return (
                        <div
                          key={session.id}
                          className={`rounded-xl border overflow-hidden ${
                            isCompleted
                              ? 'border-emerald-300 bg-white'
                              : 'border-slate-200 bg-white'
                          }`}
                        >
                          <div
                            className={`p-3.5 border-b space-y-2 ${
                              isCompleted
                                ? 'bg-emerald-50/50 border-emerald-200'
                                : 'bg-slate-50/70 border-slate-200'
                            }`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-mono">
                                  <span className="rounded bg-slate-900 text-white px-1.5 py-0.5 font-bold">
                                    {session.dayLabel}
                                  </span>
                                  <span className="rounded bg-slate-200 text-slate-800 px-1.5 py-0.5">
                                    {session.durationMinutes} min · RPE {session.targetRpe}
                                  </span>
                                  {session.highTendonLoad && (
                                    <span className="rounded bg-amber-100 text-amber-900 px-1.5 py-0.5 font-bold">
                                      Alta carga tendinosa
                                    </span>
                                  )}
                                  {isCompleted && (
                                    <span className="rounded bg-emerald-600 text-white px-1.5 py-0.5 font-bold">
                                      ✓ Completada
                                    </span>
                                  )}
                                </div>
                                <div className="text-sm font-bold text-slate-900 mt-1">
                                  {session.title}
                                </div>
                                <p className="text-[11px] text-slate-600 mt-0.5">
                                  {session.focus}
                                </p>
                              </div>
                            </div>

                            <div className="flex items-center gap-2 pt-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onLaunchMasterSession(session, activeMicrocycle.weekNumber)
                                }
                                className="flex-1 rounded-lg bg-emerald-600 text-white py-2 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-emerald-700"
                              >
                                <Play className="h-3.5 w-3.5 fill-current" />
                                Entrenar (Cronómetro)
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  onLogMasterSession(session, activeMicrocycle.weekNumber)
                                }
                                className="rounded-lg border border-slate-300 bg-white text-slate-800 py-2 px-3 text-xs font-bold inline-flex items-center justify-center gap-1 hover:bg-slate-100"
                              >
                                <ClipboardCheck className="h-3.5 w-3.5 text-emerald-700" />
                                Registrar
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedSessionId(isExpanded ? null : session.id)
                                }
                                className="rounded-lg border border-slate-200 bg-white text-slate-600 py-2 px-2.5 text-xs font-semibold hover:bg-slate-100"
                              >
                                {isExpanded ? 'Ocultar' : `${session.blocks.length} bloques`}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="divide-y divide-slate-100">
                              {session.blocks.map((block, idx) => {
                                const advice = computeLiveProgressionAdvice(
                                  block,
                                  workoutLogs,
                                  bodyWeightKg
                                );
                                return (
                                  <div
                                    key={`${session.id}-${block.protocolId}-${idx}`}
                                    className="p-3 space-y-1.5 text-xs"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div className="font-bold text-slate-900 leading-snug">
                                        {idx + 1}. {block.name}
                                      </div>
                                      {advice.action !== 'routine' && (
                                        <span
                                          className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-bold ${getProgressionBadgeClasses(
                                            advice.action
                                          )}`}
                                          title={advice.rationale}
                                        >
                                          {advice.badgeLabel}
                                        </span>
                                      )}
                                    </div>
                                    <div className="text-[11px] font-mono text-slate-700">
                                      {block.durationMinutes} min
                                      {block.sets ? ` · ${block.sets} series` : ''}
                                      {block.reps ? ` × ${block.reps}` : ''}
                                      {typeof block.edgeSizeMm === 'number'
                                        ? ` · ${block.edgeSizeMm}mm`
                                        : ''}
                                      {advice.lastLoadUsed ? ` · Última: ${advice.lastLoadUsed}` : ''}
                                    </div>
                                    <div className="text-[11px] text-sky-900 font-medium">
                                      {block.intensityPrescription}
                                      {block.targetGradeHint ? ` · ${block.targetGradeHint}` : ''}
                                    </div>
                                    {advice.action !== 'baseline' && advice.action !== 'routine' && (
                                      <div
                                        className={`rounded-lg border px-2 py-1 text-[11px] ${getProgressionBadgeClasses(
                                          advice.action
                                        )}`}
                                      >
                                        <strong>
                                          {advice.action === 'rotate_stimulus'
                                            ? 'Rotación recomendada:'
                                            : 'Progresión hoy:'}
                                        </strong>{' '}
                                        {advice.deltaSummary} — {advice.rationale}
                                      </div>
                                    )}
                                    {block.coachingCues.length > 0 && (
                                      <ul className="list-disc pl-4 text-[11px] text-slate-600 space-y-0.5">
                                        {block.coachingCues.slice(0, 2).map((cue, cIdx) => (
                                          <li key={cIdx}>{cue}</li>
                                        ))}
                                      </ul>
                                    )}
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {masterPlan.safetyConstraintsApplied.length > 0 && (
                    <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 space-y-1.5 text-[11px] text-slate-700">
                      <div className="font-bold text-slate-900 inline-flex items-center gap-1.5">
                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-700" />
                        Reglas fisiológicas aplicadas en el Plan Maestro
                      </div>
                      <ul className="list-disc pl-4 space-y-0.5">
                        {masterPlan.safetyConstraintsApplied.slice(0, 4).map((rule, idx) => (
                          <li key={idx}>{rule}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Resumen de datos locales */}
              <div className="grid grid-cols-4 gap-2 text-center">
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-base font-mono font-bold text-slate-900">
                    {workoutLogs.length}
                  </div>
                  <div className="text-[10px] text-slate-500">Logs</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-base font-mono font-bold text-slate-900">
                    {climbingSends.length}
                  </div>
                  <div className="text-[10px] text-slate-500">Encadenes</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-base font-mono font-bold text-slate-900">
                    {weeklyCheckIns.length}
                  </div>
                  <div className="text-[10px] text-slate-500">Check-ins</div>
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                  <div className="text-base font-mono font-bold text-slate-900">
                    {masterPlan ? `${masterPlan.totalWeeks}s` : '—'}
                  </div>
                  <div className="text-[10px] text-slate-500">Plan</div>
                </div>
              </div>

              {/* Vía 1 (Nube 1 Botón): Repositorio PRIVADO en GitHub sin PC encendido */}
              <div className="rounded-2xl border-2 border-emerald-300 bg-emerald-50/60 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Cloud className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Vía 1 · Enviar y Traer de la Nube (GitHub Privado · sin PC encendido)
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Sincronización bidireccional en 1 botón usando tu propio repositorio <strong>privado</strong> de datos ($0/mes, historial git). Bloquea automáticamente cualquier repo público por privacidad.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  disabled={cloudBusy}
                  onClick={handleGitHubCloudSync}
                  className="w-full rounded-xl bg-emerald-700 text-white py-3 px-3 text-xs font-bold inline-flex items-center justify-center gap-2 hover:bg-emerald-800 disabled:opacity-60 shadow-xs"
                >
                  <Cloud className={`h-4 w-4 ${cloudBusy ? 'animate-pulse' : ''}`} />
                  {cloudBusy
                    ? 'Sincronizando con la nube GitHub...'
                    : 'Enviar y Traer de la Nube (GitHub)'}
                </button>

                <details
                  open={!githubRepo.trim() || !githubToken.trim()}
                  className="rounded-xl border border-emerald-200 bg-white/90 px-3 py-2"
                >
                  <summary className="cursor-pointer text-[11px] font-bold text-slate-800 select-none">
                    Configurar repo privado y token (solo 1 vez · guardado en este dispositivo)
                  </summary>
                  <div className="mt-2.5 space-y-2">
                    {onChangeGithubRepo && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Repositorio PRIVADO de datos (usuario/repo)
                        </span>
                        <input
                          type="text"
                          value={githubRepo}
                          onChange={(e) => onChangeGithubRepo(e.target.value)}
                          placeholder="Andque/entrenar-escalada-datos"
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-900"
                        />
                      </label>
                    )}
                    {onChangeGithubToken && (
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-700">
                          Fine-grained PAT (permiso Contents: Read &amp; Write solo en ese repo)
                        </span>
                        <input
                          type="password"
                          value={githubToken}
                          onChange={(e) => onChangeGithubToken(e.target.value)}
                          placeholder="github_pat_..."
                          className="w-full rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1.5 text-xs font-mono text-slate-900"
                        />
                      </label>
                    )}
                    <p className="text-[10px] text-slate-500">
                      El token nunca sale a terceros: solo viaja por HTTPS directo a api.github.com. Si el repo fuera público, la app aborta antes de subir nada.
                    </p>
                  </div>
                </details>
              </div>

              {/* Vía 2 (Offline-First): Exportar / Importar archivo JSON sin servidor */}
              <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <FileJson className="h-4 w-4 text-slate-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Vía 2 · Offline-First (archivo JSON sin cobertura ni nube)
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Exporta o importa el paquete v2.1 sin internet ni servidor (Syncthing, Drive, USB o Telegram). Fusión idempotente por ID.
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={handleExportJson}
                    className="rounded-xl bg-slate-900 text-white py-2.5 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Exportar coach-sync-bundle.json
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="rounded-xl border border-slate-300 bg-white text-slate-900 py-2.5 px-3 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-slate-100"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Importar coach-sync-bundle.json
                  </button>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept=".json,application/json"
                    className="hidden"
                    onChange={(e) => handleImportJsonFile(e.target.files?.[0])}
                  />
                </div>
              </div>

              {/* Vía 3: Wi-Fi LAN o Tailscale (si tienes el PC encendido) */}
              <div className="rounded-2xl border border-slate-200 bg-white p-4 space-y-3">
                <div className="flex items-start gap-2">
                  <Wifi className="h-4 w-4 text-[#1d85e1] shrink-0 mt-0.5" />
                  <div>
                    <h3 className="text-xs font-bold text-slate-900">
                      Vía 3 · Directo al PC por Wi-Fi LAN o Tailscale (opcional)
                    </h3>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Solo si tienes el Dashboard encendido en el PC (<span className="font-mono">192.168.x.x:3001</span> en casa o <span className="font-mono">100.x.y.z:3001</span> por Tailscale).
                    </p>
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-700">
                    URL del Dashboard (LAN o Tailscale)
                  </span>
                  <input
                    type="url"
                    value={lanUrl}
                    onChange={(e) => onChangeLanUrl(e.target.value)}
                    placeholder="http://100.x.y.z:3001 o http://192.168.1.50:3001"
                    className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900"
                  />
                </label>

                {onChangeLanToken && (
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-700">
                      Token remoto opcional (X-Coach-Token)
                    </span>
                    <input
                      type="password"
                      value={lanToken}
                      onChange={(e) => onChangeLanToken(e.target.value)}
                      placeholder="Solo si activaste COACH_SYNC_TOKEN en el servidor"
                      className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-xs font-mono text-slate-900"
                    />
                  </label>
                )}

                <button
                  type="button"
                  disabled={syncBusy}
                  onClick={handleLanSync}
                  className="w-full rounded-xl bg-[#1d85e1] text-white py-2.5 text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:bg-[#1772c4] disabled:opacity-60"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncBusy ? 'animate-spin' : ''}`} />
                  {syncBusy ? 'Sincronizando con el PC...' : 'Sincronizar LAN / Tailscale'}
                </button>
              </div>

              {/* Propuesta de ajuste semanal generada al sincronizar (pendiente de aprobación + validar_plan.py) */}
              {pendingProposal && pendingProposal.status === 'pending' && (
                <div className="rounded-2xl border-2 border-amber-300 bg-amber-50 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-[10px] font-mono font-bold uppercase text-amber-900">
                        Propuesta Sem {pendingProposal.targetWeekNumber} · Sin aplicar hasta tu aprobación
                      </div>
                      <p className="text-xs font-semibold text-slate-900 mt-0.5">
                        {pendingProposal.summary}
                      </p>
                      {pendingProposal.validation && (
                        <div
                          className={`mt-1 inline-flex items-center gap-1 text-[11px] font-mono font-bold ${
                            pendingProposal.validation.passed ? 'text-emerald-800' : 'text-red-700'
                          }`}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          {pendingProposal.validation.passed
                            ? 'validar_plan.py: PASS (0 errores)'
                            : `validar_plan.py: FAIL (${pendingProposal.validation.errors.length} error(es))`}
                        </div>
                      )}
                    </div>
                  </div>

                  {pendingProposal.changes.length > 0 && (
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {pendingProposal.changes.map((chg) => (
                        <div
                          key={chg.id}
                          className="rounded-lg border border-amber-200 bg-white p-2 text-[11px] space-y-0.5"
                        >
                          <div className="font-bold text-slate-900">
                            Sem {chg.weekNumber} · {chg.sessionTitle} ({chg.field})
                          </div>
                          <div className="font-mono text-slate-800">
                            <span className="line-through text-slate-500 mr-1">{chg.before}</span>
                            → <span className="font-bold">{chg.after}</span>
                          </div>
                          <div className="text-slate-600">{chg.reason}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      disabled={proposalBusy || pendingProposal.changes.length === 0}
                      onClick={handleApproveProposal}
                      className="rounded-xl bg-emerald-700 text-white py-2 text-xs font-bold hover:bg-emerald-800 disabled:opacity-50"
                    >
                      Aprobar y validar
                    </button>
                    <button
                      type="button"
                      disabled={proposalBusy}
                      onClick={handleRejectProposal}
                      className="rounded-xl border border-slate-300 bg-white text-slate-800 py-2 text-xs font-bold hover:bg-slate-50 disabled:opacity-50"
                    >
                      Descartar
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

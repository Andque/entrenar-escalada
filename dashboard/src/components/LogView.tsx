import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Trash2, Download, Upload, Smartphone, ClipboardCheck, Video, Watch, RefreshCw, Shield, Cloud } from 'lucide-react';
import type {
  CheckInVideoClip,
  MacrocyclePlan,
  PlannedSession,
  SessionGradeId,
  SessionLog,
  SessionType,
  WeeklyCheckIn,
} from '../../server/types.js';
import type { WatchImportSummary } from '../../server/watchImport.js';
import { api, type RemoteSyncInfoResponse, type SyncMergeResponse } from '../api.js';

interface Props {
  plan: MacrocyclePlan;
  logs: SessionLog[];
  checkins: WeeklyCheckIn[];
  prefillSession?: { session: PlannedSession; weekNumber: number } | null;
  onUpdated: () => Promise<void>;
}

const SESSION_TYPE_LABELS: Record<SessionType, string> = {
  climbing: 'Escalada',
  strength_conditioning: 'Fuerza General',
  mobility_recovery: 'Movilidad / Elasticidad',
  hybrid: 'Híbrida',
};

const GRADE_OPTIONS: Array<{ id: SessionGradeId; label: string }> = [
  { id: 'A', label: 'A — Excelente / fuerte' },
  { id: 'B', label: 'B — Normal / cumplida' },
  { id: 'C', label: 'C — Fatiga moderada' },
  { id: 'D', label: 'D — Muy fatigado (alerta)' },
  { id: 'F', label: 'F — Agotado / parar' },
];

export function LogView({ plan, logs, checkins, prefillSession, onUpdated }: Props) {
  const [weekNumber, setWeekNumber] = useState(prefillSession?.weekNumber ?? 1);
  const [sessionId, setSessionId] = useState(prefillSession?.session.id ?? 'free_session');
  const [sessionType, setSessionType] = useState<SessionType>(
    prefillSession?.session.sessionType ?? 'climbing'
  );
  const [loggedAt, setLoggedAt] = useState(new Date().toISOString().slice(0, 10));
  const [status, setStatus] = useState<'completed' | 'partial' | 'skipped'>('completed');
  const [duration, setDuration] = useState(prefillSession?.session.durationMinutes ?? 75);
  const [rpe, setRpe] = useState(prefillSession?.session.targetRpe ?? 7);
  const [addedWeightKg, setAddedWeightKg] = useState('');
  const [edgeSizeMm, setEdgeSizeMm] = useState('');
  const [mobilityMinutes, setMobilityMinutes] = useState('15');
  const [strengthNotes, setStrengthNotes] = useState('');
  const [fingerPain, setFingerPain] = useState(0);
  const [elbowPain, setElbowPain] = useState(0);
  const [shoulderPain, setShoulderPain] = useState(0);
  const [lowerBackKneePain, setLowerBackKneePain] = useState(0);
  const [fatigueScore, setFatigueScore] = useState(3);
  const [sessionGrade, setSessionGrade] = useState<SessionGradeId | ''>('B');
  const [pain24hFollowUp, setPain24hFollowUp] = useState('');
  const [painBackToBaseline24h, setPainBackToBaseline24h] = useState(true);
  const [morningRhrBpm, setMorningRhrBpm] = useState('');
  const [sleepHoursLastNight, setSleepHoursLastNight] = useState('');
  const [outdoorRockSession, setOutdoorRockSession] = useState(false);
  const [externalActivityNotes, setExternalActivityNotes] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!prefillSession) return;
    setWeekNumber(prefillSession.weekNumber);
    setSessionId(prefillSession.session.id);
    setSessionType(prefillSession.session.sessionType);
    setDuration(prefillSession.session.durationMinutes);
    setRpe(prefillSession.session.targetRpe);
  }, [prefillSession]);

  // Sync móvil & nube (GitHub Privado) state
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const watchFileInputRef = useRef<HTMLInputElement | null>(null);
  const [syncBusy, setSyncBusy] = useState(false);
  const [syncFeedback, setSyncFeedback] = useState<{ ok: boolean; text: string } | null>(null);
  const [remoteInfo, setRemoteInfo] = useState<RemoteSyncInfoResponse | null>(null);
  const [ghRepo, setGhRepo] = useState('');
  const [ghToken, setGhToken] = useState('');
  const [ghBusy, setGhBusy] = useState(false);

  // Importación de reloj (COROS vía Intervals.icu + archivo offline .FIT/.CSV/.JSON)
  const [intervalsAthleteId, setIntervalsAthleteId] = useState('');
  const [intervalsApiKey, setIntervalsApiKey] = useState('');
  const [intervalsDays, setIntervalsDays] = useState(14);
  const [watchBusy, setWatchBusy] = useState(false);
  const [watchSummary, setWatchSummary] = useState<WatchImportSummary | null>(null);
  const [watchError, setWatchError] = useState<string | null>(null);

  useEffect(() => {
    api
      .getRemoteSyncInfo()
      .then((info) => {
        setRemoteInfo(info);
        if (info.githubCloudRepo && !ghRepo) setGhRepo(info.githubCloudRepo);
      })
      .catch(() => setRemoteInfo(null));
  }, []);

  const handleSyncGitHubCloud = async (e: FormEvent) => {
    e.preventDefault();
    setGhBusy(true);
    setSyncFeedback(null);
    try {
      const res = await api.syncCloudGitHub({
        repoFullName: ghRepo.trim() || undefined,
        token: ghToken.trim() || undefined,
      });
      setGhToken('');
      const parts = [`Nube GitHub (${res.repoFullName}, privado) sincronizada`];
      if (res.counts) {
        parts.push(
          `logs +${res.counts.logs.added}`,
          `encadenes +${res.counts.sends.added}`,
          `check-ins +${res.counts.checkins.added}`
        );
      }
      if (res.proposal && res.proposal.changes.length > 0) {
        parts.push(`Propuesta semanal generada (${res.proposal.changes.length} cambios pendientes en Mi Plan)`);
      }
      setSyncFeedback({ ok: true, text: `${parts.join(' · ')}.` });
      await onUpdated();
    } catch (err) {
      setSyncFeedback({ ok: false, text: err instanceof Error ? err.message : String(err) });
    } finally {
      setGhBusy(false);
    }
  };

  const handleImportIntervals = async (e: FormEvent) => {
    e.preventDefault();
    setWatchBusy(true);
    setWatchError(null);
    try {
      const res = await api.importWatchIntervals({
        athleteId: intervalsAthleteId.trim() || undefined,
        apiKey: intervalsApiKey.trim() || undefined,
        days: intervalsDays,
      });
      setWatchSummary(res.summary);
      setIntervalsApiKey('');
      await onUpdated();
    } catch (err) {
      setWatchError(err instanceof Error ? err.message : String(err));
    } finally {
      setWatchBusy(false);
    }
  };

  const handleImportWatchFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setWatchBusy(true);
    setWatchError(null);
    try {
      const isFit = file.name.toLowerCase().endsWith('.fit');
      if (isFit) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
        const res = await api.importWatchFile({
          filename: file.name,
          contentBase64: btoa(binary),
        });
        setWatchSummary(res.summary);
      } else {
        const text = await file.text();
        const res = await api.importWatchFile({
          filename: file.name,
          contentText: text,
        });
        setWatchSummary(res.summary);
      }
      await onUpdated();
    } catch (err) {
      setWatchError(err instanceof Error ? err.message : String(err));
    } finally {
      setWatchBusy(false);
      if (watchFileInputRef.current) watchFileInputRef.current.value = '';
    }
  };

  // Check-In Semanal (2 min) state
  const latestLoggedWeek = logs.reduce((m, l) => Math.max(m, l.weekNumber), 1);
  const [ciWeek, setCiWeek] = useState(latestLoggedWeek);
  const [ciGrade, setCiGrade] = useState<SessionGradeId>('B');
  const [ciSleep, setCiSleep] = useState('7.5');
  const [ciStress, setCiStress] = useState(3);
  const [ciSkin, setCiSkin] = useState(4);
  const [ciPain24h, setCiPain24h] = useState(false);
  const [ciPainNotes, setCiPainNotes] = useState('');
  const [ciKeySend, setCiKeySend] = useState('');
  const [ciExternal, setCiExternal] = useState('');
  const [clipWarmupPath, setClipWarmupPath] = useState('');
  const [clipWarmupQ, setClipWarmupQ] = useState('');
  const [clipOnsightPath, setClipOnsightPath] = useState('');
  const [clipOnsightQ, setClipOnsightQ] = useState('');
  const [clipProjectPath, setClipProjectPath] = useState('');
  const [clipProjectQ, setClipProjectQ] = useState('');
  const [corosSleep, setCorosSleep] = useState('');
  const [corosHrv, setCorosHrv] = useState('');
  const [corosRhr, setCorosRhr] = useState('');
  const [corosLoad, setCorosLoad] = useState('');
  const [corosRecovery, setCorosRecovery] = useState('');
  const [corosExternal, setCorosExternal] = useState('');
  const [savingCheckIn, setSavingCheckIn] = useState(false);

  const selectedWeekObj = plan.microcycles.find((m) => m.weekNumber === weekNumber);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.addLog({
        planId: plan.id,
        sessionId,
        sessionType,
        weekNumber,
        loggedAt: `${loggedAt}T18:00:00.000Z`,
        status,
        actualDurationMinutes: Number(duration),
        rpe: Number(rpe),
        addedWeightKg: addedWeightKg ? Number(addedWeightKg) : undefined,
        edgeSizeMm: edgeSizeMm ? Number(edgeSizeMm) : undefined,
        mobilityMinutes: mobilityMinutes ? Number(mobilityMinutes) : 0,
        strengthNotes: strengthNotes || undefined,
        fingerPain: Number(fingerPain),
        elbowPain: Number(elbowPain),
        shoulderPain: Number(shoulderPain),
        lowerBackKneePain: Number(lowerBackKneePain),
        fatigueScore: Number(fatigueScore),
        sessionGrade: sessionGrade || undefined,
        pain24hFollowUp: pain24hFollowUp !== '' ? Number(pain24hFollowUp) : undefined,
        painBackToBaseline24h: pain24hFollowUp !== '' ? painBackToBaseline24h : undefined,
        morningRhrBpm: morningRhrBpm ? Number(morningRhrBpm) : undefined,
        sleepHoursLastNight: sleepHoursLastNight ? Number(sleepHoursLastNight) : undefined,
        outdoorRockSession: outdoorRockSession || undefined,
        externalActivityNotes: externalActivityNotes || undefined,
        notes: notes || undefined,
      });
      setNotes('');
      setStrengthNotes('');
      setPain24hFollowUp('');
      setExternalActivityNotes('');
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id?: string) => {
    if (!id) return;
    await api.deleteLog(id);
    await onUpdated();
  };

  const handleDownloadBundle = async () => {
    setSyncBusy(true);
    setSyncFeedback(null);
    try {
      const bundle = await api.getSyncBundle();
      const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'coach-sync-bundle.json';
      a.click();
      URL.revokeObjectURL(url);
      setSyncFeedback({
        ok: true,
        text: `Bundle v${bundle.bundleVersion} descargado (${bundle.logs.length} logs · ${bundle.sends.length} encadenes · ${bundle.checkins.length} check-ins).`,
      });
    } catch (err) {
      setSyncFeedback({ ok: false, text: `Error al exportar bundle: ${String(err)}` });
    } finally {
      setSyncBusy(false);
    }
  };

  const handleImportBundleFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSyncBusy(true);
    setSyncFeedback(null);
    try {
      const rawText = await file.text();
      const parsed = JSON.parse(rawText) as unknown;
      const result: SyncMergeResponse = await api.postSyncBundle(parsed);
      await onUpdated();
      const { logs: lc, sends: sc, checkins: cc, benchmarks: bc } = result.counts;
      setSyncFeedback({
        ok: true,
        text: `Merge idempotente completado — Logs: +${lc.added}/${lc.updated} act. · Encadenes: +${sc.added}/${sc.updated} act. · Check-ins: +${cc.added}/${cc.updated} act. · Benchmarks: +${bc.added}/${bc.updated} act.`,
      });
    } catch (err) {
      setSyncFeedback({ ok: false, text: `Error importando coach-sync-bundle.json: ${String(err)}` });
    } finally {
      setSyncBusy(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleCheckInSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCheckIn(true);
    try {
      const videoClips: CheckInVideoClip[] = [];
      if (clipWarmupPath.trim()) {
        videoClips.push({
          label: 'Clip 1 · Calentamiento / técnica base',
          clipType: 'warmup',
          pathOrUrl: clipWarmupPath.trim(),
          focusQuestion: clipWarmupQ.trim() || undefined,
        });
      }
      if (clipOnsightPath.trim()) {
        videoClips.push({
          label: 'Clip 2 · A vista / lectura y ritmo',
          clipType: 'onsight',
          pathOrUrl: clipOnsightPath.trim(),
          focusQuestion: clipOnsightQ.trim() || undefined,
        });
      }
      if (clipProjectPath.trim()) {
        videoClips.push({
          label: 'Clip 3 · Proyecto / crux límite',
          clipType: 'project',
          pathOrUrl: clipProjectPath.trim(),
          focusQuestion: clipProjectQ.trim() || undefined,
        });
      }

      const hasCoros =
        corosSleep !== '' ||
        corosHrv !== '' ||
        corosRhr !== '' ||
        corosLoad !== '' ||
        corosRecovery !== '' ||
        corosExternal.trim() !== '';

      await api.addCheckIn({
        weekNumber: Number(ciWeek),
        overallGradeAF: ciGrade,
        sleepAvgHours: ciSleep !== '' ? Number(ciSleep) : undefined,
        stressLevel1to5: Number(ciStress),
        skinCondition1to5: Number(ciSkin),
        pain24hIssues: ciPain24h,
        persistentPainNotes: ciPainNotes.trim() || undefined,
        keySendOrCrux: ciKeySend.trim() || undefined,
        outdoorOrExternalNotes: ciExternal.trim() || undefined,
        videoClips: videoClips.length > 0 ? videoClips : undefined,
        corosMetrics: hasCoros
          ? {
              avgSleepHours: corosSleep !== '' ? Number(corosSleep) : undefined,
              avgOvernightHrvMs: corosHrv !== '' ? Number(corosHrv) : undefined,
              restingHrBpm: corosRhr !== '' ? Number(corosRhr) : undefined,
              trainingLoadScore: corosLoad !== '' ? Number(corosLoad) : undefined,
              recoveryPct: corosRecovery !== '' ? Number(corosRecovery) : undefined,
              externalActivitiesSummary: corosExternal.trim() || undefined,
            }
          : undefined,
      });

      setCiPainNotes('');
      setCiKeySend('');
      setCiExternal('');
      setClipWarmupPath('');
      setClipWarmupQ('');
      setClipOnsightPath('');
      setClipOnsightQ('');
      setClipProjectPath('');
      setClipProjectQ('');
      setCorosSleep('');
      setCorosHrv('');
      setCorosRhr('');
      setCorosLoad('');
      setCorosRecovery('');
      setCorosExternal('');
      await onUpdated();
    } finally {
      setSavingCheckIn(false);
    }
  };

  const sortedLogs = [...logs].sort((a, b) => b.loggedAt.localeCompare(a.loggedAt));
  const sortedCheckIns = [...checkins].sort(
    (a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt) || b.recordedAt.localeCompare(a.recordedAt)
  );

  return (
    <div className="space-y-6">
      {/* Barra de Sincronización Móvil */}
      <div className="rounded-lg border border-slate-200 bg-white p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Smartphone className="h-5 w-5 text-slate-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Sincronización Móvil (Coach Sync v2.1)
              </h2>
              <p className="text-xs text-slate-500">
                Exporta o importa <code className="font-mono text-slate-700">coach-sync-bundle.json</code> con fusión idempotente por ID, o sincroniza por Wi-Fi LAN en{' '}
                <code className="font-mono text-slate-700">http://&lt;IP-PC&gt;:3001/api/sync/bundle</code>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncBusy}
              onClick={handleDownloadBundle}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar bundle (.json)
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportBundleFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={syncBusy}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              {syncBusy ? 'Sincronizando...' : 'Importar bundle (.json)'}
            </button>
          </div>
        </div>

        {syncFeedback && (
          <div
            className={`mt-3 rounded border px-3 py-2 text-xs ${
              syncFeedback.ok
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-red-200 bg-red-50 text-red-900'
            }`}
          >
            {syncFeedback.text}
          </div>
        )}

        {/* Nube 1 botón: GitHub Privado (funciona aunque el PC esté apagado) */}
        <form
          onSubmit={handleSyncGitHubCloud}
          className="mt-3 pt-3 border-t border-slate-100 grid grid-cols-1 sm:grid-cols-12 gap-2 items-end text-xs"
        >
          <label className="sm:col-span-4 block space-y-1">
            <span className="font-medium text-slate-700 inline-flex items-center gap-1">
              <Cloud className="h-3.5 w-3.5 text-emerald-700" />
              Repo PRIVADO GitHub (Nube 1 botón)
            </span>
            <input
              type="text"
              placeholder="Ej. Andque/entrenar-escalada-datos"
              value={ghRepo}
              onChange={(e) => setGhRepo(e.target.value)}
              className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="sm:col-span-5 block space-y-1">
            <span className="font-medium text-slate-700">
              Token GitHub PAT {remoteInfo?.githubCloudEnvConfigured ? '(activo en .env)' : '(Contents R/W, no se guarda en git)'}
            </span>
            <input
              type="password"
              placeholder={
                remoteInfo?.githubCloudEnvConfigured
                  ? 'Usando GITHUB_SYNC_TOKEN de .env'
                  : 'Fine-grained PAT solo para ese repo privado'
              }
              value={ghToken}
              onChange={(e) => setGhToken(e.target.value)}
              className="w-full rounded border border-slate-300 bg-slate-50 px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={ghBusy}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
            >
              <Cloud className="h-3.5 w-3.5" />
              {ghBusy ? 'Sincronizando nube...' : 'Sincronizar Nube (GitHub)'}
            </button>
          </div>
        </form>

        {remoteInfo && (
          <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                <Shield className="h-3.5 w-3.5" />
                Modo offline-first + LAN/Tailscale:
              </span>
              {remoteInfo.endpoints
                .filter((ep) => ep.kind !== 'loopback')
                .slice(0, 3)
                .map((ep) => (
                  <code
                    key={ep.url}
                    className={`rounded border px-1.5 py-0.5 font-mono text-[10px] ${
                      ep.kind === 'tailscale'
                        ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                        : 'border-slate-200 bg-slate-50 text-slate-700'
                    }`}
                  >
                    {ep.kind === 'tailscale' ? 'Tailscale: ' : 'LAN: '}
                    {ep.url}
                  </code>
                ))}
            </div>
            <span
              className={`rounded border px-2 py-0.5 font-mono text-[10px] ${
                remoteInfo.authTokenEnabled
                  ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                  : 'border-amber-200 bg-amber-50 text-amber-900'
              }`}
            >
              {remoteInfo.authTokenEnabled
                ? 'X-Coach-Token activo'
                : 'Sin COACH_SYNC_TOKEN (solo red de confianza)'}
            </span>
          </div>
        )}
      </div>

      {/* Importar Reloj: COROS vía Intervals.icu + Archivo Offline (.FIT / .CSV / .JSON) */}
      <div className="rounded-lg border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-2.5">
            <Watch className="h-5 w-5 text-indigo-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                Importar Reloj · COROS vía Intervals.icu o Archivo Offline (.FIT / .CSV / .JSON)
              </h2>
              <p className="text-xs text-slate-500">
                Trae duración real (sRPE, Foster 2001), sueño nocturno (Walsh 2021) y pulso basal / HRV (House &amp; Johnston pp. 94–95). Nunca modifica <code className="font-mono">plan.json</code> sin tu aprobación y <code className="font-mono">validar_plan.py</code>.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={watchFileInputRef}
              type="file"
              accept=".fit,.csv,.json,application/json,text/csv"
              onChange={handleImportWatchFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={watchBusy}
              onClick={() => watchFileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
            >
              <Upload className="h-3.5 w-3.5" />
              Importar archivo offline (.fit / .csv / .json)
            </button>
          </div>
        </div>

        <form
          onSubmit={handleImportIntervals}
          className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end rounded-md border border-slate-200 bg-slate-50 p-3 text-xs"
        >
          <label className="sm:col-span-3 block space-y-1">
            <span className="font-medium text-slate-700">
              Intervals Athlete ID {remoteInfo?.intervalsEnvConfigured ? '(opcional, .env activo)' : ''}
            </span>
            <input
              type="text"
              placeholder="Ej. i12345 o 0"
              value={intervalsAthleteId}
              onChange={(e) => setIntervalsAthleteId(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="sm:col-span-4 block space-y-1">
            <span className="font-medium text-slate-700">
              Intervals API Key {remoteInfo?.intervalsEnvConfigured ? '(en .env)' : '(no se guarda en disco)'}
            </span>
            <input
              type="password"
              placeholder={remoteInfo?.intervalsEnvConfigured ? 'Usando INTERVALS_API_KEY de .env' : 'API Key personal de Intervals.icu'}
              value={intervalsApiKey}
              onChange={(e) => setIntervalsApiKey(e.target.value)}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <label className="sm:col-span-2 block space-y-1">
            <span className="font-medium text-slate-700">Últimos días</span>
            <input
              type="number"
              min={1}
              max={60}
              value={intervalsDays}
              onChange={(e) => setIntervalsDays(Math.max(1, Math.min(60, Number(e.target.value) || 14)))}
              className="w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono text-xs"
            />
          </label>
          <div className="sm:col-span-3">
            <button
              type="submit"
              disabled={watchBusy}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-md bg-indigo-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-indigo-800 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${watchBusy ? 'animate-spin' : ''}`} />
              {watchBusy ? 'Importando...' : 'Sincronizar COROS (Intervals)'}
            </button>
          </div>
        </form>

        {watchError && (
          <div className="rounded border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-900">
            {watchError}
          </div>
        )}

        {watchSummary && (
          <div className="rounded border border-indigo-200 bg-indigo-50/60 p-3 space-y-2 text-xs">
            <div className="flex flex-wrap gap-3 font-mono text-[11px] text-indigo-950">
              <span>Fuente: {watchSummary.source}</span>
              <span>Días sueño/pulso: {watchSummary.importedWellnessDays}</span>
              <span>Actividades: {watchSummary.importedActivities}</span>
              <span>Logs actualizados: {watchSummary.updatedLogsCount}</span>
              <span>Sueño 7d: {watchSummary.avgSleepHours7d !== null ? `${watchSummary.avgSleepHours7d} h` : 'n/d'}</span>
              <span>RHR 7d: {watchSummary.avgRestingHrBpm7d !== null ? `${watchSummary.avgRestingHrBpm7d} bpm` : 'n/d'}</span>
              <span>HRV 7d: {watchSummary.avgOvernightHrvMs7d !== null ? `${watchSummary.avgOvernightHrvMs7d} ms` : 'n/d'}</span>
            </div>
            {watchSummary.alerts.map((al, i) => (
              <div
                key={i}
                className={`rounded border px-2.5 py-1.5 text-[11px] ${
                  al.severity === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-950'
                    : 'border-slate-200 bg-white text-slate-700'
                }`}
              >
                {al.message}
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-slate-900">Registrar sesión (v2)</h2>
          <p className="text-xs text-slate-500">
            Cuantifica sRPE, nota de fatiga A–F (House &amp; Johnston), regla de dolor 24h (Christophersen) y pulso matutino.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Fecha</span>
            <input
              type="date"
              value={loggedAt}
              onChange={(e) => setLoggedAt(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Semana del plan</span>
            <select
              value={weekNumber}
              onChange={(e) => setWeekNumber(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              {plan.microcycles.map((w) => (
                <option key={w.weekNumber} value={w.weekNumber}>
                  Semana {w.weekNumber} {w.isDeload ? '(Descarga)' : ''}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Sesión planificada</span>
            <select
              value={sessionId}
              onChange={(e) => {
                const val = e.target.value;
                setSessionId(val);
                const found = selectedWeekObj?.sessions.find((s) => s.id === val);
                if (found) {
                  setSessionType(found.sessionType);
                  setDuration(found.durationMinutes);
                  setRpe(found.targetRpe);
                }
              }}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              <option value="free_session">Sesión libre / extra</option>
              {selectedWeekObj?.sessions.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.dayLabel}: {s.title.slice(0, 32)}
                </option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Tipo de sesión</span>
            <select
              value={sessionType}
              onChange={(e) => setSessionType(e.target.value as SessionType)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              <option value="climbing">Escalada</option>
              <option value="strength_conditioning">Fuerza General</option>
              <option value="mobility_recovery">Movilidad / Elasticidad</option>
              <option value="hybrid">Híbrida</option>
            </select>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Estado</span>
            <select
              value={status}
              onChange={(e) => setStatus(e.target.value as 'completed' | 'partial' | 'skipped')}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm"
            >
              <option value="completed">Completada</option>
              <option value="partial">Parcial</option>
              <option value="skipped">Saltada</option>
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Duración (min)</span>
            <input
              type="number"
              min={0}
              max={300}
              value={duration}
              onChange={(e) => setDuration(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">RPE (1–10)</span>
            <input
              type="number"
              min={1}
              max={10}
              step={0.5}
              value={rpe}
              onChange={(e) => setRpe(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono tabular-nums"
            />
          </label>
        </div>

        <div className="rounded bg-slate-50 border border-slate-200 px-3 py-2 text-xs flex justify-between font-mono tabular-nums">
          <span className="text-slate-600">Carga interna calculada (sRPE):</span>
          <strong className="text-slate-900">{Math.round(duration * rpe)} u.a.</strong>
        </div>

        {/* Monitoreo v2: Escala A-F + Regla 24h + RHR / Sueño */}
        <div className="grid grid-cols-2 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Nota Fatiga (A–F)</span>
            <select
              value={sessionGrade}
              onChange={(e) => setSessionGrade(e.target.value as SessionGradeId | '')}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
            >
              <option value="">Sin calificar</option>
              {GRADE_OPTIONS.map((g) => (
                <option key={g.id} value={g.id}>{g.label}</option>
              ))}
            </select>
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Dolor 24h siguiente (0–10)</span>
            <input
              type="number"
              min={0}
              max={10}
              placeholder="Ej: 0"
              value={pain24hFollowUp}
              onChange={(e) => setPain24hFollowUp(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-3 gap-2 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">RHR matutina</span>
            <input
              type="number"
              min={30}
              max={140}
              placeholder="bpm"
              value={morningRhrBpm}
              onChange={(e) => setMorningRhrBpm(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Sueño (h)</span>
            <input
              type="number"
              step={0.5}
              min={0}
              max={16}
              placeholder="7.5"
              value={sleepHoursLastNight}
              onChange={(e) => setSleepHoursLastNight(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Fatiga (1–5)</span>
            <input
              type="number"
              min={1}
              max={5}
              value={fatigueScore}
              onChange={(e) => setFatigueScore(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
        </div>

        <div className="flex flex-wrap gap-4 text-xs text-slate-700">
          {pain24hFollowUp !== '' && (
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={painBackToBaseline24h}
                onChange={(e) => setPainBackToBaseline24h(e.target.checked)}
              />
              <span>Dolor volvió a baseline en ≤24h</span>
            </label>
          )}
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={outdoorRockSession}
              onChange={(e) => setOutdoorRockSession(e.target.checked)}
            />
            <span>Sesión en roca natural</span>
          </label>
        </div>

        <div className="grid grid-cols-3 gap-3 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Lastre dedos (kg)</span>
            <input
              type="number"
              step={0.5}
              placeholder="Ej: 12"
              value={addedWeightKg}
              onChange={(e) => setAddedWeightKg(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Regleta (mm)</span>
            <input
              type="number"
              placeholder="Ej: 18"
              value={edgeSizeMm}
              onChange={(e) => setEdgeSizeMm(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Movilidad (min)</span>
            <input
              type="number"
              min={0}
              max={180}
              value={mobilityMinutes}
              onChange={(e) => setMobilityMinutes(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
            />
          </label>
        </div>

        <div className="grid grid-cols-4 gap-2 text-sm">
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Dedos</span>
            <input
              type="number"
              min={0}
              max={10}
              value={fingerPain}
              onChange={(e) => setFingerPain(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Codo</span>
            <input
              type="number"
              min={0}
              max={10}
              value={elbowPain}
              onChange={(e) => setElbowPain(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Hombro</span>
            <input
              type="number"
              min={0}
              max={10}
              value={shoulderPain}
              onChange={(e) => setShoulderPain(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
          <label className="block">
            <span className="text-xs font-medium text-slate-600">Lumbar/Rod.</span>
            <input
              type="number"
              min={0}
              max={10}
              value={lowerBackKneePain}
              onChange={(e) => setLowerBackKneePain(Number(e.target.value))}
              className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
            />
          </label>
        </div>

        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-600">Cargas fuerza general (opcional)</span>
          <input
            type="text"
            placeholder="Ej: Peso muerto 4×4 @ 95kg, Dominadas +15kg 4×3"
            value={strengthNotes}
            onChange={(e) => setStrengthNotes(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-600">Actividad externa (bici / esquí, opcional)</span>
          <input
            type="text"
            placeholder="Ej: 45m bici commuting, salida esquí travesía +900m"
            value={externalActivityNotes}
            onChange={(e) => setExternalActivityNotes(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </label>

        <label className="block text-sm">
          <span className="text-xs font-medium text-slate-600">Notas técnicas / sensaciones</span>
          <textarea
            rows={2}
            placeholder="Ej: Pies precisos, buena recuperación en reposos, ligera rigidez en anular..."
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
          />
        </label>

        <button
          type="submit"
          disabled={saving}
          className="w-full rounded-md bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
        >
          {saving ? 'Guardando...' : 'Guardar en training/logs.json'}
        </button>
      </form>

      <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Diario de sesiones ({sortedLogs.length})</h2>
            <p className="text-xs text-slate-500">Historial longitudinal en training/logs.json</p>
          </div>
        </div>

        {sortedLogs.length === 0 ? (
          <div className="rounded border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
            Aún no hay sesiones registradas. Registra tu primera sesión de escalada, fuerza o movilidad a la izquierda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2 pr-3">Fecha</th>
                  <th className="py-2 pr-3">Sem / Tipo</th>
                  <th className="py-2 pr-3">Dur. / RPE</th>
                  <th className="py-2 pr-3">sRPE / A–F</th>
                  <th className="py-2 pr-3">Dolor (D/C/H/LR)</th>
                  <th className="py-2 pr-3">Detalles</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sortedLogs.map((l) => {
                  const maxPain = Math.max(l.fingerPain, l.elbowPain, l.shoulderPain, l.lowerBackKneePain ?? 0);
                  const bad24h = (l.pain24hFollowUp ?? 0) >= 3 || l.painBackToBaseline24h === false;
                  return (
                    <tr key={l.id} className="hover:bg-slate-50">
                      <td className="py-2.5 pr-3 font-mono tabular-nums text-slate-700">
                        {l.loggedAt.slice(0, 10)}
                      </td>
                      <td className="py-2.5 pr-3">
                        <span className="font-mono font-semibold">S{l.weekNumber}</span> ·{' '}
                        {SESSION_TYPE_LABELS[l.sessionType] ?? l.sessionType}
                        {l.outdoorRockSession && (
                          <span className="ml-1 rounded bg-emerald-50 px-1 py-0.5 text-[10px] text-emerald-700">Roca</span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        {l.actualDurationMinutes}m · {l.rpe}/10
                      </td>
                      <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">
                        {l.srpeLoad ?? l.rpe * l.actualDurationMinutes}
                        {l.sessionGrade && (
                          <span
                            className={`ml-1.5 rounded px-1.5 py-0.5 text-[10px] ${
                              l.sessionGrade === 'D' || l.sessionGrade === 'F'
                                ? 'bg-red-100 text-red-800'
                                : l.sessionGrade === 'C'
                                  ? 'bg-amber-100 text-amber-800'
                                  : 'bg-slate-100 text-slate-700'
                            }`}
                          >
                            {l.sessionGrade}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 font-mono tabular-nums">
                        <span className={maxPain >= 4 || bad24h ? 'font-semibold text-red-700' : ''}>
                          {l.fingerPain}/{l.elbowPain}/{l.shoulderPain}/{l.lowerBackKneePain ?? 0}
                        </span>
                        {l.pain24hFollowUp !== undefined && (
                          <span className={`ml-1 text-[10px] ${bad24h ? 'text-red-700 font-semibold' : 'text-slate-500'}`}>
                            (24h:{l.pain24hFollowUp})
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 pr-3 text-slate-600 max-w-xs truncate">
                        {[
                          l.addedWeightKg !== undefined ? `+${l.addedWeightKg}kg` : null,
                          l.edgeSizeMm ? `${l.edgeSizeMm}mm` : null,
                          l.mobilityMinutes ? `Mov ${l.mobilityMinutes}m` : null,
                          l.morningRhrBpm ? `RHR ${l.morningRhrBpm}` : null,
                          l.sleepHoursLastNight ? `${l.sleepHoursLastNight}h sueño` : null,
                          l.externalActivityNotes,
                          l.strengthNotes,
                          l.notes,
                        ]
                          .filter(Boolean)
                          .join(' · ') || '—'}
                      </td>
                      <td className="py-2.5 text-right">
                        <button
                          onClick={() => handleDelete(l.id)}
                          className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                          title="Eliminar registro"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
      </div>

      {/* Check-In Semanal (2 min) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleCheckInSubmit}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-4"
        >
          <div className="flex items-start gap-2">
            <ClipboardCheck className="h-5 w-5 text-slate-700 mt-0.5 shrink-0" />
            <div>
              <h2 className="text-base font-semibold text-slate-900">Check-In Semanal (2 min)</h2>
              <p className="text-xs text-slate-500">
                Cierra cada microciclo con nota global A–F, piel, sueño, estrés, regla 24h, 3 clips de vídeo y métricas COROS opcionales.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Semana</span>
              <select
                value={ciWeek}
                onChange={(e) => setCiWeek(Number(e.target.value))}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              >
                {plan.microcycles.map((w) => (
                  <option key={w.weekNumber} value={w.weekNumber}>
                    Semana {w.weekNumber} {w.isDeload ? '(Descarga)' : ''}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Nota semanal (A–F)</span>
              <select
                value={ciGrade}
                onChange={(e) => setCiGrade(e.target.value as SessionGradeId)}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-xs"
              >
                {GRADE_OPTIONS.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.label}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid grid-cols-3 gap-2 text-sm">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Sueño medio (h)</span>
              <input
                type="number"
                step={0.5}
                min={0}
                max={16}
                value={ciSleep}
                onChange={(e) => setCiSleep(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Estrés (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={ciStress}
                onChange={(e) => setCiStress(Number(e.target.value))}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Piel (1–5)</span>
              <input
                type="number"
                min={1}
                max={5}
                value={ciSkin}
                onChange={(e) => setCiSkin(Number(e.target.value))}
                className="mt-1 w-full rounded border border-slate-300 px-2 py-1.5 text-sm font-mono"
              />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
            <input
              type="checkbox"
              checked={ciPain24h}
              onChange={(e) => setCiPain24h(e.target.checked)}
            />
            <span>Hubo dolor articular/tendinoso que NO volvió a baseline en ≤24h</span>
          </label>

          {ciPain24h && (
            <label className="block text-sm">
              <span className="text-xs font-medium text-red-700">Detalle del dolor persistente</span>
              <input
                type="text"
                placeholder="Ej: A2 anular derecho 3/10 al despertar tras regletas"
                value={ciPainNotes}
                onChange={(e) => setCiPainNotes(e.target.value)}
                className="mt-1 w-full rounded border border-red-300 px-2.5 py-1.5 text-sm"
              />
            </label>
          )}

          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-600">Encadene clave o crux de la semana</span>
            <input
              type="text"
              placeholder="Ej: 7a a vista en placa, o pegue limpio en proyecto 7b"
              value={ciKeySend}
              onChange={(e) => setCiKeySend(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>

          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-600">Notas roca / carga externa</span>
            <input
              type="text"
              placeholder="Ej: Sábado en escuela, 2h bici suave"
              value={ciExternal}
              onChange={(e) => setCiExternal(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>

          {/* Helper 3 clips de vídeo */}
          <details className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-800 flex items-center gap-1.5">
              <Video className="h-3.5 w-3.5" />
              3 Clips de Vídeo para Revisión Técnica (opcional)
            </summary>
            <div className="mt-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Clip 1 (Warmup): ruta/URL"
                  value={clipWarmupPath}
                  onChange={(e) => setClipWarmupPath(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  type="text"
                  placeholder="Pregunta foco (ej. pies)"
                  value={clipWarmupQ}
                  onChange={(e) => setClipWarmupQ(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Clip 2 (Onsight): ruta/URL"
                  value={clipOnsightPath}
                  onChange={(e) => setClipOnsightPath(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  type="text"
                  placeholder="Pregunta foco (ej. ritmo)"
                  value={clipOnsightQ}
                  onChange={(e) => setClipOnsightQ(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Clip 3 (Project): ruta/URL"
                  value={clipProjectPath}
                  onChange={(e) => setClipProjectPath(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
                <input
                  type="text"
                  placeholder="Pregunta foco (ej. cadera/crux)"
                  value={clipProjectQ}
                  onChange={(e) => setClipProjectQ(e.target.value)}
                  className="rounded border border-slate-300 bg-white px-2 py-1"
                />
              </div>
            </div>
          </details>

          {/* Métricas COROS opcionales */}
          <details className="rounded border border-slate-200 bg-slate-50 p-3 text-xs">
            <summary className="cursor-pointer font-semibold text-slate-800 flex items-center gap-1.5">
              <Watch className="h-3.5 w-3.5" />
              Métricas COROS / Reloj (opcional)
            </summary>
            <div className="mt-3 grid grid-cols-2 sm:grid-cols-3 gap-2">
              <input
                type="number"
                step={0.1}
                placeholder="Sueño (h)"
                value={corosSleep}
                onChange={(e) => setCorosSleep(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
              />
              <input
                type="number"
                placeholder="HRV noche (ms)"
                value={corosHrv}
                onChange={(e) => setCorosHrv(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
              />
              <input
                type="number"
                placeholder="RHR (bpm)"
                value={corosRhr}
                onChange={(e) => setCorosRhr(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
              />
              <input
                type="number"
                placeholder="Training Load"
                value={corosLoad}
                onChange={(e) => setCorosLoad(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
              />
              <input
                type="number"
                min={0}
                max={100}
                placeholder="Recuperación %"
                value={corosRecovery}
                onChange={(e) => setCorosRecovery(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1 font-mono"
              />
              <input
                type="text"
                placeholder="Actividades ext."
                value={corosExternal}
                onChange={(e) => setCorosExternal(e.target.value)}
                className="rounded border border-slate-300 bg-white px-2 py-1"
              />
            </div>
          </details>

          <button
            type="submit"
            disabled={savingCheckIn}
            className="w-full rounded-md bg-slate-900 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
          >
            {savingCheckIn ? 'Guardando check-in...' : 'Guardar Check-In en training/checkins.json'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Historial de Check-Ins Semanales ({sortedCheckIns.length})
            </h2>
            <p className="text-xs text-slate-500">
              Alimenta alertas clínicas automáticas (piel ≤2/5, nota D/F, dolor &gt;24h y recuperación COROS &lt;50%).
            </p>
          </div>

          {sortedCheckIns.length === 0 ? (
            <div className="rounded border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
              Aún no hay check-ins semanales registrados. Completa tu primer balance de 2 minutos a la izquierda.
            </div>
          ) : (
            <div className="space-y-3">
              {sortedCheckIns.map((ci) => (
                <div
                  key={ci.id}
                  className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-semibold text-slate-900">
                        Semana {ci.weekNumber}
                      </span>
                      <span
                        className={`rounded px-2 py-0.5 font-mono font-semibold ${
                          ci.overallGradeAF === 'D' || ci.overallGradeAF === 'F'
                            ? 'bg-red-100 text-red-800'
                            : ci.overallGradeAF === 'C'
                              ? 'bg-amber-100 text-amber-800'
                              : 'bg-emerald-100 text-emerald-800'
                        }`}
                      >
                        Nota {ci.overallGradeAF}
                      </span>
                      <span className="font-mono text-slate-500">{ci.recordedAt.slice(0, 10)}</span>
                      {ci.pain24hIssues && (
                        <span className="rounded bg-red-100 px-1.5 py-0.5 text-[10px] font-semibold text-red-800">
                          Dolor &gt;24h
                        </span>
                      )}
                      {ci.skinCondition1to5 !== undefined && ci.skinCondition1to5 <= 2 && (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                          Piel {ci.skinCondition1to5}/5
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteCheckIn(ci.id);
                        await onUpdated();
                      }}
                      className="rounded p-1 text-slate-400 hover:bg-red-50 hover:text-red-700"
                      title="Eliminar check-in"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-3 font-mono text-slate-700">
                    {ci.sleepAvgHours !== undefined && <span>Sueño: {ci.sleepAvgHours}h</span>}
                    {ci.stressLevel1to5 !== undefined && <span>Estrés: {ci.stressLevel1to5}/5</span>}
                    {ci.skinCondition1to5 !== undefined && <span>Piel: {ci.skinCondition1to5}/5</span>}
                    {ci.adherencePct !== undefined && <span>Adherencia: {ci.adherencePct}%</span>}
                  </div>

                  {ci.corosMetrics && (
                    <div className="flex flex-wrap gap-2 rounded border border-sky-200 bg-sky-50 px-2.5 py-1.5 font-mono text-[11px] text-sky-900">
                      <span className="font-semibold">COROS:</span>
                      {ci.corosMetrics.recoveryPct !== undefined && (
                        <span>Rec {ci.corosMetrics.recoveryPct}%</span>
                      )}
                      {ci.corosMetrics.avgOvernightHrvMs !== undefined && (
                        <span>HRV {ci.corosMetrics.avgOvernightHrvMs}ms</span>
                      )}
                      {ci.corosMetrics.restingHrBpm !== undefined && (
                        <span>RHR {ci.corosMetrics.restingHrBpm}bpm</span>
                      )}
                      {ci.corosMetrics.avgSleepHours !== undefined && (
                        <span>Sueño {ci.corosMetrics.avgSleepHours}h</span>
                      )}
                      {ci.corosMetrics.trainingLoadScore !== undefined && (
                        <span>TL {ci.corosMetrics.trainingLoadScore}</span>
                      )}
                    </div>
                  )}

                  {ci.keySendOrCrux && (
                    <p className="text-slate-700">
                      <span className="font-semibold">Encadene / Crux:</span> {ci.keySendOrCrux}
                    </p>
                  )}
                  {ci.persistentPainNotes && (
                    <p className="text-red-800">
                      <span className="font-semibold">Dolor:</span> {ci.persistentPainNotes}
                    </p>
                  )}
                  {ci.videoClips && ci.videoClips.length > 0 && (
                    <div className="space-y-0.5 text-[11px] text-slate-600">
                      <div className="font-semibold text-slate-700">
                        Vídeos adjuntos ({ci.videoClips.length}):
                      </div>
                      {ci.videoClips.map((v, vi) => (
                        <div key={vi} className="font-mono truncate">
                          [{v.clipType}] {v.pathOrUrl}
                          {v.focusQuestion ? ` — "${v.focusQuestion}"` : ''}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

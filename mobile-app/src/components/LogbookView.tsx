import { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck2,
  CheckCircle2,
  ClipboardPlus,
  Flame,
  Play,
  Scale,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  AssessmentAreaId,
  BenchmarkHistoryEntry,
  ClimbingSendEntry,
  ExerciseItem,
  SourceItem,
  TimerPreset,
  UserBenchmarksState,
  WeeklyCheckIn,
  WorkoutLogEntry,
} from '../types.ts';
import { UNLOCKED_ASSESSMENT_TESTS } from '../lib/crimpdLibrary.ts';
import { computeLogbookSummary, getLatestBenchmarkDelta } from '../lib/logbookEngine.ts';
import { evaluateUserAssessment, levelToLabel } from '../lib/assessmentEngine.ts';
import { getCategoryVisualTheme } from '../lib/displayHelpers.ts';
import { TERRAIN_STYLE_LABELS } from '../lib/pyramidEngine.ts';
import { AnalyticsPanel } from './AnalyticsPanel.tsx';
import { GuideView } from './GuideView.tsx';
import type { LogDraftSeed } from './WorkoutLogModal.tsx';

interface Props {
  exercises: ExerciseItem[];
  sources?: SourceItem[];
  user: UserBenchmarksState;
  logs: WorkoutLogEntry[];
  benchmarkHistory: BenchmarkHistoryEntry[];
  sends?: ClimbingSendEntry[];
  weeklyCheckIns?: WeeklyCheckIn[];
  onOpenQuickLog: (seed: LogDraftSeed) => void;
  onOpenSendLog?: () => void;
  onOpenWeeklyCheckIn?: () => void;
  onDeleteCheckIn?: (id: string) => void;
  onDeleteSend?: (id: string) => void;
  onDeleteLog: (id: string) => void;
  onRecordCurrentMarks: () => void;
  onSelectExercise: (ex: ExerciseItem) => void;
  onOpenTimer: (preset: TimerPreset, title: string, loadLabel?: string) => void;
  onOpenMarks: () => void;
  onOpenAssessment?: () => void;
  onGoToCreatePlan?: () => void;
}

type LogSubTab = 'activity' | 'analytics' | 'tests' | 'guide';

function formatShortDate(iso: string): string {
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
  } catch {
    return iso.slice(0, 10);
  }
}

export function LogbookView({
  exercises,
  sources = [],
  user,
  logs,
  benchmarkHistory,
  sends = [],
  weeklyCheckIns = [],
  onOpenQuickLog,
  onOpenSendLog,
  onOpenWeeklyCheckIn,
  onDeleteCheckIn,
  onDeleteSend,
  onDeleteLog,
  onRecordCurrentMarks,
  onSelectExercise,
  onOpenTimer,
  onOpenMarks,
  onOpenAssessment,
  onGoToCreatePlan,
}: Props) {
  const [subTab, setSubTab] = useState<LogSubTab>('activity');
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const assessmentReport = useMemo(() => evaluateUserAssessment(user), [user]);

  const summary = useMemo(() => computeLogbookSummary(logs, byId), [logs, byId]);
  const hangTrend = useMemo(
    () => getLatestBenchmarkDelta(benchmarkHistory, 'max_hang_20mm_pct'),
    [benchmarkHistory]
  );
  const pullTrend = useMemo(
    () => getLatestBenchmarkDelta(benchmarkHistory, 'weighted_pullup_pct'),
    [benchmarkHistory]
  );

  const sortedLogs = useMemo(
    () => [...logs].sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt)),
    [logs]
  );

  const recentSends = useMemo(
    () => [...sends].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)).slice(0, 5),
    [sends]
  );

  const hangTotalKg = Math.round(user.bodyWeightKg * (user.maxHang20mmPctBw / 100) * 10) / 10;
  const pullTotalKg = Math.round(user.bodyWeightKg * (user.weightedPullupPctBw / 100) * 10) / 10;

  return (
    <div className="space-y-4 pb-6">
      {/* Cabecera tipo Crimpd Analytics (100% desbloqueado) */}
      <div className="rounded-2xl border border-slate-200 bg-slate-900 text-white p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400 font-bold">
              Diario y Analítica · 100% Desbloqueado
            </div>
            <h2 className="text-base font-bold mt-0.5">Tu Progreso y Recuperación</h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {onOpenSendLog && (
              <button
                type="button"
                onClick={onOpenSendLog}
                className="rounded-xl bg-white/15 text-white px-2.5 py-2 text-xs font-bold hover:bg-white/25 shrink-0"
              >
                + Encadene
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                onOpenQuickLog({
                  sessionTitle: 'Sesión libre de escalada',
                  durationMinutes: 60,
                })
              }
              className="rounded-xl bg-emerald-500 text-slate-950 px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-emerald-400 shrink-0"
            >
              <ClipboardPlus className="h-4 w-4" />
              Registrar
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-lg font-mono font-bold">{summary.last7DaysSessions}</div>
            <div className="text-[10px] text-slate-300">Sesiones (7d)</div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-lg font-mono font-bold">{summary.last7DaysMinutes}m</div>
            <div className="text-[10px] text-slate-300">Tiempo (7d)</div>
          </div>
          <div className="rounded-xl bg-white/10 p-2.5">
            <div className="text-lg font-mono font-bold">
              {summary.last7DaysAvgRpe > 0 ? `${summary.last7DaysAvgRpe}` : '—'}
            </div>
            <div className="text-[10px] text-slate-300">RPE medio</div>
          </div>
        </div>
      </div>

      {/* 4 Sub-pestañas Crimpd+: Actividad | Analítica | Tests | Guía */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-200/70 p-1">
        <button
          type="button"
          onClick={() => setSubTab('activity')}
          className={`rounded-lg py-2 px-1 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 ${
            subTab === 'activity' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Activity className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Diario</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('analytics')}
          className={`rounded-lg py-2 px-1 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 ${
            subTab === 'analytics' ? 'bg-white text-[#0e4a80] shadow-xs' : 'text-slate-600'
          }`}
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Analítica</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('tests')}
          className={`rounded-lg py-2 px-1 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 ${
            subTab === 'tests' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <Award className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Tests</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('guide')}
          className={`rounded-lg py-2 px-1 text-[11px] font-semibold transition inline-flex items-center justify-center gap-1 ${
            subTab === 'guide' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
          }`}
        >
          <BookOpen className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">Guía</span>
        </button>
      </div>

      {/* Semáforo automático de carga / descarga (visible en Diario y Analítica) */}
      {(subTab === 'activity' || subTab === 'analytics') && (
        <div
          className={`rounded-xl border p-3.5 flex items-start gap-2.5 text-xs ${
            summary.advisory.status === 'deload'
              ? 'border-red-300 bg-red-50 text-red-950'
              : summary.advisory.status === 'caution'
                ? 'border-amber-300 bg-amber-50 text-amber-950'
                : 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
          }`}
        >
          {summary.advisory.status === 'ok' ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
          ) : (
            <AlertTriangle className="h-4 w-4 text-amber-700 shrink-0 mt-0.5" />
          )}
          <div>
            <div className="font-bold">{summary.advisory.title}</div>
            <p className="mt-0.5 leading-relaxed opacity-90">{summary.advisory.detail}</p>
          </div>
        </div>
      )}

      {subTab === 'analytics' ? (
        <AnalyticsPanel
          logs={logs}
          benchmarkHistory={benchmarkHistory}
          sends={sends}
          user={user}
          exercisesById={byId}
          onOpenAssessment={onOpenAssessment}
          onOpenSendLog={onOpenSendLog}
          onDeleteSend={onDeleteSend}
        />
      ) : subTab === 'guide' ? (
        <GuideView sources={sources} onGoToCreatePlan={onGoToCreatePlan} />
      ) : subTab === 'activity' ? (
        <div className="space-y-3">
          {/* Check-In Semanal (2 min) */}
          {onOpenWeeklyCheckIn && (
            <div className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
                    <CalendarCheck2 className="h-4 w-4 text-emerald-700" />
                    Check-In Semanal (2 min)
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {weeklyCheckIns.length > 0
                      ? `Último: Sem ${weeklyCheckIns[0].weekNumber} · Nota ${weeklyCheckIns[0].overallGradeAF}${
                          weeklyCheckIns[0].sleepAvgHours
                            ? ` · Sueño ${weeklyCheckIns[0].sleepAvgHours}h`
                            : ''
                        }${
                          weeklyCheckIns[0].videoClips?.length
                            ? ` · ${weeklyCheckIns[0].videoClips.length} clips`
                            : ''
                        }`
                      : 'Cierra tu domingo (nota A–F, sueño, piel, regla 24h y 3 clips).'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onOpenWeeklyCheckIn}
                  className="shrink-0 rounded-lg bg-slate-900 text-white px-2.5 py-1.5 text-[11px] font-bold hover:bg-slate-800"
                >
                  + Check-In
                </button>
              </div>
              {weeklyCheckIns.length > 0 && (
                <div className="border-t border-slate-100 pt-1.5 space-y-1">
                  {weeklyCheckIns.slice(0, 3).map((chk) => (
                    <div
                      key={chk.id}
                      className="flex items-center justify-between gap-2 text-[11px] text-slate-700"
                    >
                      <div className="min-w-0 truncate">
                        <span className="font-mono font-bold text-slate-900 mr-1.5">
                          S{chk.weekNumber}
                        </span>
                        <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono font-bold mr-1.5">
                          Nota {chk.overallGradeAF}
                        </span>
                        {chk.pain24hIssues && (
                          <span className="rounded bg-rose-100 text-rose-900 px-1.5 py-0.5 font-semibold mr-1.5">
                            Alerta 24h
                          </span>
                        )}
                        <span className="text-slate-500">
                          {chk.keySendOrCrux || chk.outdoorOrExternalNotes || formatShortDate(chk.recordedAt)}
                        </span>
                      </div>
                      {onDeleteCheckIn && (
                        <button
                          type="button"
                          onClick={() => onDeleteCheckIn(chk.id)}
                          aria-label="Borrar check-in"
                          className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Encadenes Recientes (accesibles directamente en Diario, no solo en Analítica) */}
          {recentSends.length > 0 && (
            <div className="rounded-xl border border-sky-200 bg-white p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-bold text-slate-900">
                  Encadenes Recientes ({sends.length})
                </div>
                <div className="flex items-center gap-1.5">
                  {onOpenSendLog && (
                    <button
                      type="button"
                      onClick={onOpenSendLog}
                      className="rounded-lg bg-[#1d85e1] text-white px-2 py-1 text-[10px] font-bold hover:bg-[#1772c4]"
                    >
                      + Encadene
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSubTab('analytics')}
                    className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[10px] font-semibold text-slate-700 hover:bg-slate-100"
                  >
                    Pirámide →
                  </button>
                </div>
              </div>
              <div className="divide-y divide-slate-100">
                {recentSends.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 py-1.5 text-[11px]"
                  >
                    <div className="min-w-0 truncate text-slate-700">
                      <span className="font-mono font-bold text-slate-900 mr-1.5">{s.grade}</span>
                      <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-mono mr-1.5">
                        {s.style === 'onsight'
                          ? 'A vista'
                          : s.style === 'flash'
                            ? 'Flash'
                            : s.style === 'repeat'
                              ? 'Rep.'
                              : `RP ${s.attempts}p`}
                      </span>
                      {s.terrainStyle && (
                        <span className="rounded bg-sky-50 text-sky-900 px-1.5 py-0.5 text-[10px] font-medium mr-1.5">
                          {TERRAIN_STYLE_LABELS[s.terrainStyle]}
                        </span>
                      )}
                      <span className="text-slate-500">
                        {s.routeName || (s.environment === 'outdoor' ? 'Roca' : 'Rocódromo')}
                      </span>
                    </div>
                    {onDeleteSend && (
                      <button
                        type="button"
                        onClick={() => onDeleteSend(s.id)}
                        aria-label="Eliminar encadene"
                        className="text-slate-400 hover:text-rose-600 p-0.5 shrink-0"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {sortedLogs.length === 0 ? (
            <div className="rounded-2xl border border-slate-200 bg-white p-6 text-center space-y-2.5">
              <Flame className="h-7 w-7 text-slate-400 mx-auto" />
              <div className="text-sm font-bold text-slate-900">Aún no hay entrenos registrados</div>
              <p className="text-xs text-slate-600 max-w-sm mx-auto leading-relaxed">
                Cada vez que termines un cronómetro o una sesión en <strong>Entrenos</strong> o{' '}
                <strong>Planes</strong>, podrás guardarlo aquí en 10 segundos.
              </p>
              <button
                type="button"
                onClick={() =>
                  onOpenQuickLog({
                    sessionTitle: 'Sesión de escalada / entrenamiento',
                    durationMinutes: 60,
                  })
                }
                className="rounded-xl bg-slate-900 text-white px-4 py-2 text-xs font-semibold"
              >
                Registrar mi primer entreno
              </button>
            </div>
          ) : (
            <div className="space-y-2.5">
              {sortedLogs.map((log) => {
                const ex = log.exerciseId ? byId.get(log.exerciseId) : undefined;
                const theme = log.category ? getCategoryVisualTheme(log.category) : null;
                return (
                  <div
                    key={log.id}
                    className={`rounded-xl border border-slate-200 bg-white p-3.5 space-y-1.5 ${
                      theme ? `border-l-4 ${theme.borderClass}` : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-[11px] font-mono text-slate-500">
                          {formatShortDate(log.loggedAt)}
                        </div>
                        <button
                          type="button"
                          onClick={() => ex && onSelectExercise(ex)}
                          className={`text-sm font-bold text-left ${
                            ex ? 'text-slate-900 hover:underline' : 'text-slate-900 cursor-default'
                          }`}
                        >
                          {log.sessionTitle}
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => onDeleteLog(log.id)}
                        aria-label="Borrar registro"
                        className="rounded-lg p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5 text-[11px] font-mono">
                      <span className="rounded bg-slate-100 text-slate-800 px-2 py-0.5 font-semibold">
                        {log.durationMinutes} min
                      </span>
                      <span className="rounded bg-slate-900 text-white px-2 py-0.5 font-semibold">
                        RPE {log.rpe}/10
                      </span>
                      {log.sessionGrade && (
                        <span
                          className={`rounded px-2 py-0.5 font-bold border ${
                            log.sessionGrade === 'A' || log.sessionGrade === 'B'
                              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                              : log.sessionGrade === 'C'
                                ? 'bg-amber-50 border-amber-200 text-amber-900'
                                : 'bg-rose-50 border-rose-200 text-rose-900'
                          }`}
                        >
                          Nota {log.sessionGrade}
                        </span>
                      )}
                      {log.loadUsed && (
                        <span className="rounded bg-sky-50 border border-sky-200 text-sky-900 px-2 py-0.5 font-semibold">
                          {log.loadUsed}
                        </span>
                      )}
                      {(log.fingerPain > 0 || log.elbowPain > 0 || (log.shoulderPain || 0) > 0) && (
                        <span
                          className={`rounded px-2 py-0.5 font-semibold ${
                            Math.max(log.fingerPain, log.elbowPain, log.shoulderPain || 0) >= 3
                              ? 'bg-red-100 text-red-900'
                              : 'bg-amber-100 text-amber-900'
                          }`}
                        >
                          Dolor dedos {log.fingerPain} · codo {log.elbowPain}
                          {(log.shoulderPain || 0) > 0 ? ` · hombro ${log.shoulderPain}` : ''}
                        </span>
                      )}
                    </div>

                    {log.exerciseEntries && log.exerciseEntries.length > 0 && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200/80 px-2.5 py-2 space-y-1">
                        {log.exerciseEntries.map((item, idx) => {
                          const entryEx = byId.get(item.exerciseId);
                          return (
                            <div
                              key={`${log.id}-${item.exerciseId}-${idx}`}
                              className="flex items-center justify-between gap-2 text-[11px]"
                            >
                              <button
                                type="button"
                                onClick={() => entryEx && onSelectExercise(entryEx)}
                                className={`text-left truncate ${
                                  entryEx ? 'text-slate-800 hover:underline font-medium' : 'text-slate-700'
                                }`}
                              >
                                {item.completed ? '✓ ' : '• '}
                                {item.title}
                              </button>
                              {item.loadUsed && (
                                <span className="font-mono font-semibold text-sky-900 shrink-0">
                                  {item.loadUsed}
                                </span>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {log.notes && (
                      <p className="text-xs text-slate-600 leading-relaxed pt-0.5">{log.notes}</p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Perfil de Nivelación Científica (A / B / C por área) */}
          <div className="rounded-2xl border border-[#bedcf7] bg-[#f0f7ff]/70 p-3.5 space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[10px] font-mono uppercase tracking-wider text-[#0e4a80] font-bold">
                  {assessmentReport.isCalibrated
                    ? `Perfil Calibrado · Global ${assessmentReport.overallLevel}`
                    : 'Nivelación Pendiente (usando estimación)'}
                </div>
                <div className="text-sm font-bold text-slate-900 mt-0.5">
                  Nivel Predeterminado por Área (A / B / C)
                </div>
              </div>
              {onOpenAssessment && (
                <button
                  type="button"
                  onClick={onOpenAssessment}
                  className="rounded-xl bg-[#1d85e1] text-white px-3 py-1.5 text-xs font-bold hover:bg-[#1772c4] shrink-0"
                >
                  {assessmentReport.isCalibrated ? 'Repetir Tests' : 'Hacer Tests'}
                </button>
              )}
            </div>

            <div className="grid grid-cols-5 gap-1.5 text-center">
              {(['fingers', 'pull', 'endurance', 'core', 'mobility'] as AssessmentAreaId[]).map((k) => {
                const info = assessmentReport.areas[k];
                const isWeak = assessmentReport.weakestArea === k;
                return (
                  <div
                    key={k}
                    className={`rounded-xl border p-2 ${
                      isWeak
                        ? 'border-amber-300 bg-amber-50'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <div className="text-[10px] font-semibold text-slate-600 truncate">
                      {info.label}
                    </div>
                    <div className="text-base font-mono font-extrabold text-slate-900 mt-0.5">
                      {info.level}
                    </div>
                    <div className="text-[9px] text-slate-500 truncate">
                      {isWeak ? 'Prioridad' : levelToLabel(info.level).split(' ')[0]}
                    </div>
                  </div>
                );
              })}
            </div>

            <p className="text-xs text-slate-700 leading-relaxed">
              {assessmentReport.diagnosticNote}
            </p>
            <div className="text-[11px] font-mono text-slate-600 space-y-0.5 border-t border-[#bedcf7] pt-2">
              <div>• Fuerza: {assessmentReport.strengthZonesSummary}</div>
              <div>• Aeróbico: {assessmentReport.aerobicVolumeSummary}</div>
            </div>

            {assessmentReport.prerequisites.warnings.length > 0 && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 p-2.5 space-y-1">
                {assessmentReport.prerequisites.warnings.map((w) => (
                  <div key={w.id} className="text-[11px] text-amber-950 flex items-start gap-1.5">
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-700 shrink-0 mt-0.5" />
                    <span>
                      <strong>{w.title}:</strong> {w.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Resumen de Marcas Actuales + Guardar instantánea */}
          <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-bold text-slate-900 uppercase tracking-wide flex items-center gap-1.5">
                <TrendingUp className="h-4 w-4 text-emerald-700" />
                Tus Marcas Actuales
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenMarks}
                  className="rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1"
                >
                  <Scale className="h-3 w-3" />
                  Editar
                </button>
                <button
                  type="button"
                  onClick={onRecordCurrentMarks}
                  className="rounded-lg bg-slate-900 text-white px-2.5 py-1 text-[11px] font-semibold"
                >
                  Guardar foto hoy
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">Máx 20 mm (7s)</div>
                <div className="text-base font-mono font-bold text-slate-900">
                  {user.maxHang20mmPctBw}% PC
                </div>
                <div className="text-[11px] font-mono text-slate-600">
                  {hangTotalKg} kg total
                  {typeof hangTrend.deltaNumeric === 'number' && (
                    <span
                      className={`ml-1 font-bold ${
                        hangTrend.deltaNumeric >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      ({hangTrend.deltaNumeric >= 0 ? '+' : ''}
                      {hangTrend.deltaNumeric}%)
                    </span>
                  )}
                </div>
              </div>
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-2.5">
                <div className="text-[11px] text-slate-500">1RM Dominada</div>
                <div className="text-base font-mono font-bold text-slate-900">
                  {user.weightedPullupPctBw}% PC
                </div>
                <div className="text-[11px] font-mono text-slate-600">
                  {pullTotalKg} kg total
                  {typeof pullTrend.deltaNumeric === 'number' && (
                    <span
                      className={`ml-1 font-bold ${
                        pullTrend.deltaNumeric >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      ({pullTrend.deltaNumeric >= 0 ? '+' : ''}
                      {pullTrend.deltaNumeric}%)
                    </span>
                  )}
                </div>
              </div>
            </div>

            {benchmarkHistory.length > 0 && (
              <div className="border-t border-slate-100 pt-2 space-y-1">
                <div className="text-[11px] font-semibold text-slate-600">Últimas marcas guardadas</div>
                {benchmarkHistory.slice(0, 6).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-[11px] font-mono text-slate-700"
                  >
                    <span>{formatShortDate(b.recordedAt)}</span>
                    <span className="font-semibold text-slate-900">{b.valueLabel}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tests Estandarizados 100% Desbloqueados */}
          <div className="space-y-2">
            <div className="text-xs font-bold text-slate-900 uppercase tracking-wide px-0.5">
              Tests Estandarizados (100% Desbloqueados)
            </div>
            {UNLOCKED_ASSESSMENT_TESTS.map((test) => {
              const ex = byId.get(test.exerciseId);
              if (!ex) return null;
              return (
                <div
                  key={test.id}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2"
                >
                  <div>
                    <div className="text-sm font-bold text-slate-900">{test.title}</div>
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{test.shortGoal}</p>
                    <div className="text-[10px] font-mono text-slate-500 mt-1">
                      Fuentes: {test.sourceLabel}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => onSelectExercise(ex)}
                      className="flex-1 rounded-lg border border-slate-300 bg-slate-50 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100"
                    >
                      Ver protocolo
                    </button>
                    <button
                      type="button"
                      onClick={() => onOpenTimer(ex.timerPreset, ex.name)}
                      className="flex-1 rounded-lg bg-slate-900 text-white py-2 text-xs font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-slate-800"
                    >
                      <Play className="h-3.5 w-3.5" />
                      Iniciar Test
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

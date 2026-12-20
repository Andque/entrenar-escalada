import { useMemo, useState } from 'react';
import {
  Activity,
  BarChart3,
  Download,
  Mountain,
  Plus,
  Target,
  Trash2,
  TrendingUp,
} from 'lucide-react';
import type {
  BenchmarkHistoryEntry,
  ClimbingSendEntry,
  ExerciseItem,
  SendDiscipline,
  SendEnvironment,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import {
  buildWorkoutLogsCsv,
  computeAcwrMetrics,
  computeBenchmarkSeries,
  computeCategoryBreakdown,
  computePeerInsights,
  computeWeeklyLoadSeries,
} from '../lib/analyticsEngine.ts';
import {
  computeSendPyramid,
  diagnosePyramid,
  TERRAIN_STYLE_LABELS,
} from '../lib/pyramidEngine.ts';

interface Props {
  logs: WorkoutLogEntry[];
  benchmarkHistory: BenchmarkHistoryEntry[];
  sends?: ClimbingSendEntry[];
  user: UserBenchmarksState;
  exercisesById: Map<string, ExerciseItem>;
  onOpenAssessment?: () => void;
  onOpenSendLog?: () => void;
  onDeleteSend?: (id: string) => void;
}

function SparklineChart({
  title,
  unit,
  colorHex,
  points,
  fallbackValue,
}: {
  title: string;
  unit: string;
  colorHex: string;
  points: Array<{ dateLabel: string; value: number }>;
  fallbackValue: number;
}) {
  const safePoints =
    points.length >= 2
      ? points
      : [
          { dateLabel: 'Base', value: fallbackValue },
          { dateLabel: 'Hoy', value: fallbackValue },
        ];

  const vals = safePoints.map((p) => p.value);
  const minVal = Math.min(...vals) - 4;
  const maxVal = Math.max(...vals) + 4;
  const span = Math.max(1, maxVal - minVal);
  const W = 260;
  const H = 68;
  const padX = 12;
  const padY = 10;

  const coords = safePoints.map((p, idx) => {
    const x =
      padX +
      (safePoints.length === 1 ? 0 : (idx / (safePoints.length - 1)) * (W - padX * 2));
    const y = H - padY - ((p.value - minVal) / span) * (H - padY * 2);
    return { x, y, ...p };
  });

  const polyPoints = coords.map((c) => `${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ');
  const latest = safePoints[safePoints.length - 1];

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-bold text-slate-800">{title}</span>
        <span className="text-xs font-mono font-extrabold text-slate-900">
          {latest.value}
          {unit}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-16 overflow-visible">
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#e2e8f0" strokeWidth="1" />
        <polyline
          fill="none"
          stroke={colorHex}
          strokeWidth="2.5"
          strokeLinecap="round"
          strokeLinejoin="round"
          points={polyPoints}
        />
        {coords.map((c, idx) => (
          <circle
            key={`${c.dateLabel}-${idx}`}
            cx={c.x}
            cy={c.y}
            r="3.2"
            fill="#ffffff"
            stroke={colorHex}
            strokeWidth="2"
          />
        ))}
      </svg>
      <div className="flex items-center justify-between text-[10px] font-mono text-slate-500">
        <span>{safePoints[0].dateLabel}</span>
        <span>
          {points.length >= 2
            ? `${points.length} registros`
            : 'Guarda fotos de tests para ver tendencia'}
        </span>
        <span>{latest.dateLabel}</span>
      </div>
    </div>
  );
}

export function AnalyticsPanel({
  logs,
  benchmarkHistory,
  sends = [],
  user,
  exercisesById,
  onOpenAssessment,
  onOpenSendLog,
  onDeleteSend,
}: Props) {
  const [pyrDiscipline, setPyrDiscipline] = useState<SendDiscipline>('route');
  const [pyrEnv, setPyrEnv] = useState<'all' | SendEnvironment>('all');

  const weeklySeries = useMemo(() => computeWeeklyLoadSeries(logs, 8), [logs]);
  const acwr = useMemo(() => computeAcwrMetrics(logs), [logs]);
  const breakdown = useMemo(
    () => computeCategoryBreakdown(logs, exercisesById),
    [logs, exercisesById]
  );
  const hangSeries = useMemo(
    () => computeBenchmarkSeries(benchmarkHistory, 'max_hang_20mm_pct'),
    [benchmarkHistory]
  );
  const pullSeries = useMemo(
    () => computeBenchmarkSeries(benchmarkHistory, 'weighted_pullup_pct'),
    [benchmarkHistory]
  );
  const peerInsights = useMemo(() => computePeerInsights(user), [user]);
  const pyramid = useMemo(
    () => computeSendPyramid(sends, pyrDiscipline, pyrEnv),
    [sends, pyrDiscipline, pyrEnv]
  );
  const pyramidDiagnostic = useMemo(
    () =>
      diagnosePyramid(
        pyrEnv === 'all' ? sends : sends.filter((s) => s.environment === pyrEnv),
        pyrDiscipline
      ),
    [sends, pyrDiscipline, pyrEnv]
  );
  const recentSends = useMemo(
    () =>
      [...sends]
        .filter((s) => s.discipline === pyrDiscipline && (pyrEnv === 'all' || s.environment === pyrEnv))
        .sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))
        .slice(0, 6),
    [sends, pyrDiscipline, pyrEnv]
  );

  const maxWeeklyLoad = Math.max(100, ...weeklySeries.map((w) => w.sRpeLoad));
  const totalLoggedSessions = logs.length;

  const handleExportCsv = () => {
    const csv = buildWorkoutLogsCsv(logs, benchmarkHistory, sends);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `atlas-escalada-diario-${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const acwrColor =
    acwr.status === 'high_risk'
      ? 'border-rose-300 bg-rose-50 text-rose-950'
      : acwr.status === 'caution'
        ? 'border-amber-300 bg-amber-50 text-amber-950'
        : acwr.status === 'optimal'
          ? 'border-emerald-300 bg-emerald-50 text-emerald-950'
          : 'border-slate-200 bg-slate-50 text-slate-800';

  return (
    <div className="space-y-4">
      {/* Cabecera Analítica Crimpd+ + Exportar CSV */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-[10px] font-mono uppercase tracking-wider text-[#1d85e1] font-bold">
            Crimpd+ Analytics · 100% Offline
          </div>
          <div className="text-sm font-bold text-slate-900">
            Carga sRPE, ACWR y Progreso
          </div>
        </div>
        <button
          type="button"
          onClick={handleExportCsv}
          className="rounded-xl border border-slate-300 bg-slate-900 text-white px-3 py-2 text-xs font-bold inline-flex items-center gap-1.5 hover:bg-slate-800 shrink-0"
        >
          <Download className="h-3.5 w-3.5" />
          Exportar CSV
        </button>
      </div>

      {/* 1. Gráfica SVG de Carga Semanal sRPE (8 semanas) + ACWR */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
            <BarChart3 className="h-4 w-4 text-[#1d85e1]" />
            Carga Semanal sRPE (Últimas 8 semanas)
          </div>
          <span className="text-[10px] font-mono text-slate-500">Foster (2001): min × RPE</span>
        </div>

        <div className="grid grid-cols-8 gap-1.5 items-end h-28 pt-2">
          {weeklySeries.map((pt) => {
            const pctH = pt.sRpeLoad > 0 ? Math.max(10, Math.round((pt.sRpeLoad / maxWeeklyLoad) * 100)) : 4;
            const isCurrent = pt.weekIndex === weeklySeries.length - 1;
            return (
              <div key={pt.weekIndex} className="flex flex-col items-center gap-1 h-full justify-end">
                <span className="text-[9px] font-mono text-slate-500">
                  {pt.sRpeLoad > 0 ? pt.sRpeLoad : ''}
                </span>
                <div className="w-full flex-1 flex items-end">
                  <div
                    style={{ height: `${pctH}%` }}
                    className={`w-full rounded-t-md transition-all ${
                      isCurrent
                        ? 'bg-[#1d85e1]'
                        : pt.sRpeLoad > 0
                          ? 'bg-slate-700'
                          : 'bg-slate-200'
                    }`}
                    title={`${pt.label}: ${pt.sessionCount} sesiones · ${pt.totalMinutes} min · sRPE ${pt.sRpeLoad}`}
                  />
                </div>
                <span
                  className={`text-[9px] font-mono truncate max-w-full ${
                    isCurrent ? 'font-bold text-[#1d85e1]' : 'text-slate-500'
                  }`}
                >
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>

        <div className={`rounded-xl border p-2.5 text-xs space-y-0.5 ${acwrColor}`}>
          <div className="flex items-center justify-between gap-2 font-bold">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5" />
              ACWR (Gabbett 2016): {acwr.label}
            </span>
            <span className="font-mono text-[11px]">
              7d: {acwr.acute7dLoad} · 28d/sem: {acwr.chronicWeeklyAvg}
            </span>
          </div>
          <p className="text-[11px] leading-relaxed opacity-90">{acwr.detail}</p>
        </div>
      </div>

      {/* 2. Reparto por Cualidad */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="flex items-center justify-between">
          <div className="text-xs font-bold text-slate-900">
            Distribución por Cualidad ({totalLoggedSessions} sesiones)
          </div>
          <span className="text-[10px] font-mono text-slate-500">Equilibrio del plan</span>
        </div>

        {totalLoggedSessions === 0 ? (
          <p className="text-xs text-slate-500 py-2">
            Aún no hay sesiones registradas. Al completar entrenos verás aquí el reparto real entre Dedos, Potencia, Resistencia, Gym y Movilidad.
          </p>
        ) : (
          <div className="space-y-2">
            {breakdown.map((b) => (
              <div key={b.id} className="space-y-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: b.colorHex }}
                    />
                    {b.label}
                  </span>
                  <span className="font-mono text-slate-600">
                    {b.count} ses · {b.minutes} min ({b.pct}%)
                  </span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${Math.max(b.pct, b.count > 0 ? 4 : 0)}%`, backgroundColor: b.colorHex }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 3. Evolución de Marcas de Tests (Sparklines SVG) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2.5">
        <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
          <TrendingUp className="h-4 w-4 text-emerald-700" />
          Evolución de Marcas de Fuerza
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          <SparklineChart
            title="Máx Dedos 20 mm (7 s)"
            unit="% PC"
            colorHex="#ff9500"
            points={hangSeries}
            fallbackValue={user.maxHang20mmPctBw}
          />
          <SparklineChart
            title="1RM Dominada Lastrada"
            unit="% PC"
            colorHex="#1d85e1"
            points={pullSeries}
            fallbackValue={user.weightedPullupPctBw}
          />
        </div>
      </div>

      {/* 4. Peer Insights: Tus Marcas vs. tu Grado (Baremos de los 8 libros) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Target className="h-4 w-4 text-[#1d85e1]" />
              Tus Marcas vs. tu Grado ({user.currentRouteGrade} / {user.currentBoulderGrade})
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Comparativa normativa basada en Consuegra, Hörst, Hague &amp; Hunter y Feehally.
            </p>
          </div>
          {onOpenAssessment && (
            <button
              type="button"
              onClick={onOpenAssessment}
              className="rounded-lg border border-slate-300 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-800 hover:bg-slate-100 shrink-0"
            >
              Actualizar
            </button>
          )}
        </div>

        <div className="space-y-2.5">
          {peerInsights.map((row) => {
            const barColor =
              row.status === 'above'
                ? '#10b981'
                : row.status === 'on_target'
                  ? '#1d85e1'
                  : '#f59e0b';
            const badgeClass =
              row.status === 'above'
                ? 'bg-emerald-50 text-emerald-900 border-emerald-200'
                : row.status === 'on_target'
                  ? 'bg-sky-50 text-sky-900 border-sky-200'
                  : 'bg-amber-50 text-amber-900 border-amber-200';
            return (
              <div
                key={row.id}
                className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-2.5 space-y-1.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 leading-snug">{row.label}</span>
                  <span className={`rounded border px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${badgeClass}`}>
                    {row.statusLabel}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] font-mono text-slate-600">
                  <span>
                    Tú: <strong className="text-slate-900">{row.userValueLabel}</strong>
                  </span>
                  <span>Objetivo: {row.targetRangeLabel}</span>
                </div>
                <div className="h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${row.scorePct}%`, backgroundColor: barColor }}
                  />
                </div>
                <div className="text-[10px] font-mono text-slate-500">{row.citation}</div>
              </div>
            );
          })}
        </div>
      </div>

      {/* 5. Pirámide de Encadenes 1-2-4-8 (Hague & Hunter, Cap. 12) */}
      <div className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-bold text-slate-900 inline-flex items-center gap-1.5">
              <Mountain className="h-4 w-4 text-[#1d85e1]" />
              Pirámide de Encadenes 1-2-4-8 (12 meses)
            </div>
            <p className="text-[11px] text-slate-500 mt-0.5">
              Transferencia real a roca/plafón (Self-Coached Climber Cap. 12).
            </p>
          </div>
          {onOpenSendLog && (
            <button
              type="button"
              onClick={onOpenSendLog}
              className="rounded-xl bg-[#1d85e1] text-white px-2.5 py-1.5 text-[11px] font-bold inline-flex items-center gap-1 hover:bg-[#1772c4] shrink-0"
            >
              <Plus className="h-3.5 w-3.5" />
              Encadene
            </button>
          )}
        </div>

        {/* Filtros Vía/Bloque + Todo/Roca/Roco */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
            {(
              [
                ['route', 'Vías'],
                ['boulder', 'Bloques'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPyrDiscipline(id)}
                className={`rounded-md px-2.5 py-1 font-bold ${
                  pyrDiscipline === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-[11px]">
            {(
              [
                ['all', 'Todo'],
                ['outdoor', 'Roca'],
                ['indoor', 'Roco'],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                type="button"
                onClick={() => setPyrEnv(id)}
                className={`rounded-md px-2 py-1 font-semibold ${
                  pyrEnv === id ? 'bg-white text-slate-900 shadow-2xs' : 'text-slate-600'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {pyramid.tiers.length > 0 ? (
          <>
            <div className="space-y-2">
              {pyramid.tiers.map((tier) => (
                <div key={tier.grade} className="space-y-1">
                  <div className="flex items-center justify-between text-xs font-mono">
                    <span className="font-bold text-slate-900">{tier.grade}</span>
                    <span className="text-slate-600">
                      <strong className="text-slate-900">{tier.actualCount}</strong> / {tier.targetCount}
                      {tier.onsightOrFlashCount > 0 ? ` (${tier.onsightOrFlashCount} OS/FL)` : ''}
                    </span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all"
                      style={{
                        width: `${Math.max(tier.fillPct, tier.actualCount > 0 ? 8 : 0)}%`,
                        backgroundColor: tier.actualCount >= tier.targetCount ? '#10b981' : '#1d85e1',
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>

            <div
              className={`rounded-xl border p-2.5 text-xs space-y-1.5 ${
                pyramidDiagnostic.bottleneck === 'balanced'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-amber-200 bg-amber-50 text-amber-950'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="font-bold">{pyramidDiagnostic.bottleneckTitle}</div>
                {pyramidDiagnostic.onsightVsRedpointGap !== null && (
                  <span className="shrink-0 rounded bg-white/80 border border-current/20 px-1.5 py-0.5 text-[10px] font-mono font-bold">
                    Brecha OS/RP: {pyramidDiagnostic.onsightVsRedpointGap} subg.
                  </span>
                )}
              </div>
              <p className="text-[11px] leading-relaxed opacity-90">
                {pyramidDiagnostic.coachingInsight}
              </p>
              <p className="text-[11px] font-semibold leading-relaxed">
                Foco recomendado: {pyramidDiagnostic.recommendedFocus}
              </p>
              {Object.values(pyramidDiagnostic.terrainStyleCounts).some((c) => c > 0) && (
                <div className="flex flex-wrap gap-1 pt-1">
                  {(
                    Object.entries(pyramidDiagnostic.terrainStyleCounts) as Array<
                      [keyof typeof TERRAIN_STYLE_LABELS, number]
                    >
                  )
                    .filter(([, count]) => count > 0)
                    .map(([st, count]) => (
                      <span
                        key={st}
                        className="rounded bg-white/85 px-1.5 py-0.5 text-[10px] font-mono font-semibold text-slate-800"
                      >
                        {TERRAIN_STYLE_LABELS[st]}: {count}
                      </span>
                    ))}
                </div>
              )}
            </div>

            {recentSends.length > 0 && (
              <div className="border-t border-slate-100 pt-2 space-y-1">
                <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                  Últimos encadenes ({pyramid.totalSends12m} en 12 meses)
                </div>
                {recentSends.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between gap-2 text-[11px] py-0.5"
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
            )}
          </>
        ) : (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-4 text-center space-y-1.5">
            <div className="text-xs font-bold text-slate-800">{pyramid.diagnosisTitle}</div>
            <p className="text-[11px] text-slate-600">{pyramid.diagnosisDetail}</p>
          </div>
        )}
      </div>
    </div>
  );
}

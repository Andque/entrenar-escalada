import { useState, type FormEvent } from 'react';
import {
  Radar,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  ComposedChart,
  Line,
  LineChart,
  ReferenceArea,
} from 'recharts';
import { AlertTriangle, Trash2, Calculator, Mountain, Plus } from 'lucide-react';
import { convertGrade, getGradeOptions } from '../../server/grades.js';
import type {
  BenchmarkEntry,
  BenchmarkTestType,
  ClimberProfile,
  ClimbingSendEntry,
  GradeScale,
  PyramidBottleneck,
  PyramidDiagnostics,
  SendDiscipline,
  SendStyle,
  TerrainStyle,
  TrainingAnalytics,
} from '../../server/types.js';
import { api, type LibraryResponse } from '../api.js';

interface Props {
  profile: ClimberProfile;
  analytics: TrainingAnalytics;
  benchmarks: BenchmarkEntry[];
  sends: ClimbingSendEntry[];
  sources?: LibraryResponse['fuentes'];
  pyramidDiagnostics?: PyramidDiagnostics;
  onUpdated: () => Promise<void>;
}

const BOTTLENECK_META: Record<PyramidBottleneck, { label: string; cls: string }> = {
  narrow_base: { label: 'Base estrecha (aguja)', cls: 'border-amber-300 bg-amber-50 text-amber-900' },
  flat_ceiling: { label: 'Techo plano (listo para +1 grado)', cls: 'border-sky-300 bg-sky-50 text-sky-900' },
  onsight_mental_gap: { label: 'Brecha mental / táctica a vista', cls: 'border-red-300 bg-red-50 text-red-900' },
  style_asymmetry: { label: 'Asimetría de estilo de terreno', cls: 'border-amber-300 bg-amber-50 text-amber-900' },
  balanced: { label: 'Pirámide 1-2-4-8 equilibrada', cls: 'border-emerald-300 bg-emerald-50 text-emerald-900' },
  insufficient_data: { label: 'Datos insuficientes (<3 encadenes)', cls: 'border-slate-300 bg-slate-100 text-slate-700' },
};

const TERRAIN_LABELS: Record<TerrainStyle, string> = {
  slab: 'Placa',
  vertical: 'Vertical',
  overhang: 'Desplome',
  dynamic: 'Dinámico',
  mixed: 'Mixto',
};

const SEND_STYLE_LABELS: Record<SendStyle, string> = {
  onsight: 'A vista',
  flash: 'Flash',
  redpoint: 'Ensayado (RP)',
  repeat: 'Repetición',
};

const TEST_OPTIONS: Array<{ type: BenchmarkTestType; label: string; unit: string; hint: string }> = [
  { type: 'max_hang_20mm_7s_pct_bw', label: 'Suspensión máx. 20mm (7s)', unit: '%PC', hint: 'Ej: 130 (PC +30%)' },
  { type: 'max_hang_10mm_5s_pct_bw', label: 'Suspensión máx. 10mm (5s, Hörst)', unit: '%PC', hint: 'Ej: 115 (élite ≥133%)' },
  { type: 'hang_14mm_bw_seconds', label: 'Suspensión 14mm peso corporal', unit: 's', hint: 'Ej: 45 (alto >50s)' },
  { type: 'hang_20mm_continuous_seconds', label: 'Suspensión continua 20mm (anaeróbica)', unit: 's', hint: 'Ej: 60 (5.13: 60-90s)' },
  { type: 'intermittent_10_3_hang_seconds', label: 'Test intermitente dedos 10:3', unit: 's', hint: 'Ej: 90' },
  { type: 'repeater_7_3_sets', label: 'Repeaters 7:3 completados', unit: 'series', hint: 'Ej: 6' },
  { type: 'weighted_pullup_pct_bw', label: 'Dominada lastrada (1RM est.)', unit: '%PC', hint: 'Ej: 135 (PC +35%)' },
  { type: 'max_bw_pullups', label: 'Dominadas estrictas máx. (PC)', unit: 'reps', hint: 'Ej: 15 (≥10 campus)' },
  { type: 'deadlift_pct_bw', label: 'Peso muerto (1RM est.)', unit: '%PC', hint: 'Ej: 150 (1.5x PC)' },
  { type: 'front_lever_seconds', label: 'Front Lever mantenido', unit: 's', hint: 'Ej: 10 (≥15s avanza)' },
  { type: 'hip_mobility_score_1_5', label: 'Movilidad cadera (1–5)', unit: '1-5', hint: '1 muy rígido · 5 completo' },
  { type: 'shoulder_mobility_score_1_5', label: 'Movilidad hombro/torácica (1–5)', unit: '1-5', hint: 'Test supino suelo 1–5' },
  { type: 'max_route_grade', label: 'Grado máx. vía (índice)', unit: 'idx', hint: 'Ej: 12 (7a)' },
  { type: 'max_boulder_grade', label: 'Grado máx. bloque (índice)', unit: 'idx', hint: 'Ej: 10 (6B+)' },
  { type: 'continuous_20min_route_grade', label: 'Vía continua 20 min (índice)', unit: 'idx', hint: 'Ej: 8 (6b)' },
  { type: 'four_by_four_boulder_grade', label: '4×4 bloque homogéneo (índice)', unit: 'idx', hint: 'Ej: 7 (6A+)' },
  { type: 'aet_nasal_hr_bpm', label: 'Umbral aeróbico nasal (AeT)', unit: 'bpm', hint: 'Ej: 145' },
  { type: 'alpine_1000ft_step_minutes', label: 'Alpine Combine 1000ft (20% PC)', unit: 'min', hint: 'Ej: 28 (<20m exc.)' },
  { type: 'horst_self_assessment_mental', label: 'Autoevaluación Mental (Hörst)', unit: 'pts', hint: '0–50 pts' },
  { type: 'horst_self_assessment_technique', label: 'Autoevaluación Técnica (Hörst)', unit: 'pts', hint: '0–50 pts' },
  { type: 'horst_self_assessment_physical', label: 'Autoevaluación Física (Hörst)', unit: 'pts', hint: '0–50 pts' },
];

const STATUS_BADGE = {
  strong: { label: 'Punto fuerte', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  balanced: { label: 'Equilibrada', cls: 'bg-slate-100 text-slate-700 border-slate-300' },
  limiter: { label: 'Limitante', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
};

const ACWR_LABELS = {
  underload: { text: 'Subcarga (<0.8)', cls: 'text-slate-600' },
  optimal: { text: 'Óptima (0.8–1.3)', cls: 'text-emerald-700' },
  caution: { text: 'Precaución (1.3–1.5)', cls: 'text-amber-700' },
  high_risk: { text: 'Alto riesgo (>1.5)', cls: 'text-red-700' },
};

export function ProgressAreasView({
  profile,
  analytics,
  benchmarks,
  sends,
  sources = [],
  pyramidDiagnostics,
  onUpdated,
}: Props) {
  const sourceById = new Map(sources.map((s) => [s.id, s]));
  const formatSource = (id: string) => {
    const src = sourceById.get(id);
    return src ? `${src.title} (${src.authors})` : id;
  };
  const normalizeUnit = (u: string) => (u === '%BW' || u === '% PC' ? '%PC' : u);
  const [testType, setTestType] = useState<BenchmarkTestType>('max_hang_20mm_7s_pct_bw');
  const [value, setValue] = useState('');
  const [recordedAt, setRecordedAt] = useState(new Date().toISOString().slice(0, 10));
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [adaptingId, setAdaptingId] = useState<string | null>(null);
  const [chartTestType, setChartTestType] = useState<BenchmarkTestType>('max_hang_20mm_7s_pct_bw');

  // Pirámide 1-2-4-8 & Registro rápido de encadene
  const [pyramidTab, setPyramidTab] = useState<SendDiscipline>(
    pyramidDiagnostics?.primaryDiscipline ?? (profile.primaryDiscipline === 'boulder' ? 'boulder' : 'route')
  );
  const [sendDate, setSendDate] = useState(new Date().toISOString().slice(0, 10));
  const [sendDiscipline, setSendDiscipline] = useState<SendDiscipline>(
    profile.primaryDiscipline === 'boulder' ? 'boulder' : 'route'
  );
  const [sendGrade, setSendGrade] = useState(
    profile.primaryDiscipline === 'boulder' ? profile.currentBoulderGrade : profile.currentRouteGrade
  );
  const [sendStyle, setSendStyle] = useState<SendStyle>('redpoint');
  const [sendTerrain, setSendTerrain] = useState<TerrainStyle>('vertical');
  const [sendName, setSendName] = useState('');
  const [sendCrag, setSendCrag] = useState('');
  const [sendAttempts, setSendAttempts] = useState('1');
  const [savingSend, setSavingSend] = useState(false);

  // Calculadoras técnicas
  const [bwKg, setBwKg] = useState(profile.bodyWeightKg ?? 70);
  const [brzyckiAddedKg, setBrzyckiAddedKg] = useState(15);
  const [brzyckiReps, setBrzyckiReps] = useState(5);
  const [maxHangAddedKg, setMaxHangAddedKg] = useState(18);
  const [convFromScale, setConvFromScale] = useState<GradeScale>('french');
  const [convGrade, setConvGrade] = useState('7a');

  const selectedMeta = TEST_OPTIONS.find((t) => t.type === testType) ?? TEST_OPTIONS[0];

  const handleAddBenchmark = async (e: FormEvent) => {
    e.preventDefault();
    if (!value) return;
    setSaving(true);
    try {
      await api.addBenchmark({
        profileId: profile.id,
        recordedAt,
        testType,
        value: Number(value),
        unit: selectedMeta.unit,
        notes: notes || undefined,
      });
      setValue('');
      setNotes('');
      await onUpdated();
    } finally {
      setSaving(false);
    }
  };

  const handleApplyFlag = async (flagId: string) => {
    setAdaptingId(flagId);
    try {
      await api.applyAdaptation(flagId);
      await onUpdated();
    } finally {
      setAdaptingId(null);
    }
  };

  const handleAddSend = async (e: FormEvent) => {
    e.preventDefault();
    if (!sendGrade) return;
    setSavingSend(true);
    try {
      await api.addSend({
        date: sendDate,
        discipline: sendDiscipline,
        grade: sendGrade,
        style: sendStyle,
        terrainStyle: sendTerrain,
        routeName: sendName.trim() || undefined,
        cragOrGym: sendCrag.trim() || undefined,
        attempts: sendAttempts ? Number(sendAttempts) : undefined,
      });
      setSendName('');
      setSendCrag('');
      setSendAttempts('1');
      setPyramidTab(sendDiscipline);
      await onUpdated();
    } finally {
      setSavingSend(false);
    }
  };

  const activePyramid = pyramidDiagnostics
    ? pyramidTab === 'boulder'
      ? pyramidDiagnostics.boulder
      : pyramidDiagnostics.route
    : null;
  const sendGradeOptions = getGradeOptions(
    sendDiscipline === 'boulder' ? profile.boulderScale : profile.routeScale
  );
  const recentSends = [...sends].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12);

  const radarData = analytics.areaProfile.map((a) => ({
    area: a.label.replace(' y ', ' / '),
    puntuacion: a.score,
  }));

  const acwrInfo = ACWR_LABELS[analytics.acwrZone];

  // Cálculos Brzycki (Consuegra p. 133, 224)
  const totalPulled = bwKg + brzyckiAddedKg;
  const est1RmTotal = totalPulled / Math.max(0.5, 1.0278 - 0.0278 * brzyckiReps);
  const est1RmPctBw = Math.round((est1RmTotal / Math.max(1, bwKg)) * 100);

  // Cálculos multipresa (Feehally pp. 231-233, Consuegra p. 124)
  const totalMaxHang = bwKg + maxHangAddedKg;
  const hangAero35 = Math.round((totalMaxHang * 0.35 - bwKg) * 10) / 10;
  const hangRep75 = Math.round((totalMaxHang * 0.75 - bwKg) * 10) / 10;
  const hangMax90 = Math.round((totalMaxHang * 0.9 - bwKg) * 10) / 10;

  const availableChartTypes = Object.keys(analytics.benchmarkHistoryByType) as BenchmarkTestType[];
  const activeChartType = availableChartTypes.includes(chartTestType)
    ? chartTestType
    : availableChartTypes[0] ?? 'max_hang_20mm_7s_pct_bw';
  const testHistorySeries = analytics.benchmarkHistoryByType[activeChartType] ?? [];

  return (
    <div className="space-y-6">
      {/* KPIs de carga y distribución */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">ACWR (Carga 7d / 28d)</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {analytics.acwr}
          </div>
          <div className={`mt-0.5 text-xs font-medium ${acwrInfo.cls}`}>{acwrInfo.text}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Carga Aguda / Crónica</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {analytics.acuteLoad7d} <span className="text-sm text-slate-400">/ {analytics.chronicLoad28d}</span>
          </div>
          <div className="mt-0.5 text-xs text-slate-500">Unidades sRPE (Foster 2001)</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Adherencia acumulada</div>
          <div className="mt-1 text-2xl font-mono font-semibold tabular-nums text-slate-900">
            {analytics.adherencePct}%
          </div>
          <div className="mt-0.5 text-xs text-slate-500 font-mono tabular-nums">
            {analytics.completedSessions} / {analytics.plannedSessionsToDate} sesiones
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-xs text-slate-500">Reparto real de tiempo</div>
          <div className="mt-1 text-sm font-mono font-semibold tabular-nums text-slate-900">
            Esc {analytics.domainMinutes.climbingPct}% · Fue {analytics.domainMinutes.strengthPct}% · Mov {analytics.domainMinutes.mobilityPct}%
          </div>
          <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
            Total registrado: {analytics.domainMinutes.total} min
          </div>
        </div>
      </div>

      {/* Carga deportiva externa integrada */}
      {analytics.externalLoadSummary && analytics.externalLoadSummary.totalHoursPerWeek > 0 && (
        <div
          className={`rounded-lg border px-4 py-3 text-xs flex flex-wrap items-center justify-between gap-2 ${
            analytics.externalLoadSummary.loadLevel === 'high'
              ? 'border-amber-200 bg-amber-50/70 text-amber-950'
              : 'border-slate-200 bg-white text-slate-700'
          }`}
        >
          <div>
            <span className="font-semibold">
              Carga deportiva externa ({analytics.externalLoadSummary.totalHoursPerWeek}h/sem):{' '}
            </span>
            {analytics.externalLoadSummary.sports
              .map((s) => `${s.name} ${s.hoursPerWeek}h (${s.intensity})`)
              .join(' · ')}
          </div>
          <div className="text-[11px] opacity-90">{analytics.externalLoadSummary.advice}</div>
        </div>
      )}

      {/* Alertas clínicas con acción directa */}
      {analytics.clinicalFlags.length > 0 && (
        <div className="space-y-2">
          {analytics.clinicalFlags.map((flag) => (
            <div
              key={flag.id}
              className={`rounded-lg border p-4 text-sm flex flex-wrap items-center justify-between gap-3 ${
                flag.severity === 'critical'
                  ? 'border-red-300 bg-red-50 text-red-900'
                  : flag.severity === 'warning'
                    ? 'border-amber-300 bg-amber-50 text-amber-900'
                    : 'border-slate-300 bg-slate-100 text-slate-800'
              }`}
            >
              <div>
                <div className="flex items-center gap-2 font-semibold">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  {flag.title}
                </div>
                <p className="mt-1 text-xs">{flag.detail}</p>
                <p className="mt-1 text-xs font-medium">Acción sugerida: {flag.action}</p>
              </div>
              <button
                type="button"
                disabled={adaptingId === flag.id}
                onClick={() => handleApplyFlag(flag.id)}
                className="rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                {adaptingId === flag.id ? 'Aplicando...' : 'Aplicar ajuste al plan'}
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Diagnóstico por 6 áreas */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Perfil por 6 áreas</h2>
          <p className="text-xs text-slate-500 mb-3">
            Comparación frente a referencias de Consuegra, Hörst, Feehally y Mobråten.
          </p>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={radarData}>
                <PolarGrid stroke="#e2e8f0" />
                <PolarAngleAxis dataKey="area" tick={{ fontSize: 11, fill: '#334155' }} />
                <PolarRadiusAxis domain={[0, 100]} tick={{ fontSize: 10 }} />
                <Radar
                  name="Nivel"
                  dataKey="puntuacion"
                  stroke="#0f172a"
                  fill="#0f172a"
                  fillOpacity={0.18}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 text-xs text-slate-600 space-y-1">
            <div>
              <strong>Puntos fuertes:</strong>{' '}
              {analytics.strongAreas.length ? analytics.strongAreas.join(', ') : 'Registra tests para afinar'}
            </div>
            <div>
              <strong>Limitantes detectados:</strong>{' '}
              {analytics.limiterAreas.length ? analytics.limiterAreas.join(', ') : 'Sin limitantes críticos marcados'}
            </div>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 overflow-x-auto">
          <h2 className="text-base font-semibold text-slate-900 mb-3">Detalle diagnóstico por área</h2>
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 text-slate-500 uppercase">
              <tr>
                <th className="py-2 pr-3">Área</th>
                <th className="py-2 pr-3">Índice</th>
                <th className="py-2 pr-3">Estado</th>
                <th className="py-2 pr-3">Medición / Referencia</th>
                <th className="py-2">Acción</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {analytics.areaProfile.map((a) => {
                const st = STATUS_BADGE[a.status];
                return (
                  <tr key={a.id} className="align-top">
                    <td className="py-2.5 pr-3 font-semibold text-slate-900">{a.label}</td>
                    <td className="py-2.5 pr-3 font-mono font-semibold tabular-nums">{a.score}/100</td>
                    <td className="py-2.5 pr-3">
                      <span className={`inline-block rounded border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${st.cls}`}>
                        {st.label}
                      </span>
                    </td>
                    <td className="py-2.5 pr-3 text-slate-600">
                      <div className="font-medium text-slate-800">{a.measuredValue}</div>
                      <div className="text-[11px] text-slate-500">{a.referenceTarget}</div>
                    </td>
                    <td className="py-2.5 text-slate-600 max-w-xs">{a.recommendation}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Pirámide 1-2-4-8 y Diagnóstico de Encadenes */}
      {activePyramid && (
        <div className="rounded-lg border border-slate-200 bg-white p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-start gap-2">
              <Mountain className="h-5 w-5 text-slate-700 mt-0.5 shrink-0" />
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Pirámide 1-2-4-8 y Diagnóstico de Encadenes
                </h2>
                <p className="text-xs text-slate-500">
                  Analiza tu pirámide de encadenes (Hague &amp; Hunter pp. 304–306), brecha a vista vs ensayado (Ilgner) y equilibrio por estilo de terreno.
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 p-1 text-xs">
              <button
                type="button"
                onClick={() => setPyramidTab('route')}
                className={`rounded px-2.5 py-1 font-medium transition ${
                  pyramidTab === 'route'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Vías ({pyramidDiagnostics?.route.totalSends ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setPyramidTab('boulder')}
                className={`rounded px-2.5 py-1 font-medium transition ${
                  pyramidTab === 'boulder'
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Bloque ({pyramidDiagnostics?.boulder.totalSends ?? 0})
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Diagnóstico visual + pirámide 1-2-4-8 */}
            <div className="lg:col-span-7 space-y-4">
              <div
                className={`rounded-lg border p-3.5 text-xs space-y-1.5 ${
                  BOTTLENECK_META[activePyramid.bottleneck].cls
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold uppercase tracking-wide">
                    Diagnóstico: {BOTTLENECK_META[activePyramid.bottleneck].label}
                  </span>
                  {activePyramid.topGrade && (
                    <span className="font-mono font-semibold">
                      Tope {activePyramid.topGrade} · Base {activePyramid.baseCompletionPct}%
                    </span>
                  )}
                </div>
                <p>{activePyramid.summary}</p>
              </div>

              {/* 4 niveles pirámide 1-2-4-8 */}
              {activePyramid.tiers.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Escalones 1-2-4-8 (real vs objetivo)
                  </div>
                  <div className="space-y-2">
                    {activePyramid.tiers.map((tier) => {
                      const pct = Math.min(100, Math.round((tier.actualCount / tier.targetCount) * 100));
                      return (
                        <div key={tier.tierOffset} className="grid grid-cols-12 items-center gap-2 text-xs">
                          <div className="col-span-3 font-mono font-semibold text-slate-800">
                            {tier.gradeLabel}{' '}
                            <span className="text-[10px] font-normal text-slate-500">
                              ({tier.tierOffset === 0 ? 'tope' : tier.tierOffset})
                            </span>
                          </div>
                          <div className="col-span-6 h-3 rounded bg-slate-100 overflow-hidden">
                            <div
                              className={`h-full rounded transition-all ${
                                tier.deficit === 0 ? 'bg-emerald-600' : 'bg-slate-800'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                          <div className="col-span-3 text-right font-mono tabular-nums text-slate-700">
                            <strong>{tier.actualCount}</strong> / {tier.targetCount}
                            {tier.deficit > 0 && (
                              <span className="ml-1 text-[10px] text-amber-700">(-{tier.deficit})</span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Onsight vs Redpoint + Estilo de terreno */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div
                  className={`rounded border p-3 space-y-1 ${
                    activePyramid.onsightMentalFlag
                      ? 'border-red-200 bg-red-50/70 text-red-950'
                      : 'border-slate-200 bg-slate-50 text-slate-800'
                  }`}
                >
                  <div className="font-semibold">Brecha A Vista vs Ensayado</div>
                  <div className="font-mono text-sm font-semibold">
                    {activePyramid.onsightVsRedpointGap !== null
                      ? `${activePyramid.onsightVsRedpointGap} grado(s)`
                      : 'Sin a vista / flash'}
                  </div>
                  <div className="text-[11px] opacity-80 font-mono">
                    RP/Tope: {activePyramid.topGrade ?? '—'} · OS/FL: {activePyramid.bestOnsightOrFlashGrade ?? '—'}
                  </div>
                  {activePyramid.onsightMentalFlag && (
                    <div className="text-[11px] font-medium text-red-800">
                      Brecha ≥3 grados: foco en lectura, ritmo y caída (Ilgner).
                    </div>
                  )}
                </div>

                <div className="rounded border border-slate-200 bg-slate-50 p-3 space-y-1.5">
                  <div className="font-semibold text-slate-800">Distribución por terreno</div>
                  <div className="flex flex-wrap gap-1.5 font-mono text-[11px]">
                    {(Object.keys(TERRAIN_LABELS) as TerrainStyle[]).map((st) => {
                      const count = activePyramid.terrainStyleDistribution[st] ?? 0;
                      const isUnder = activePyramid.underrepresentedStyles.includes(st);
                      return (
                        <span
                          key={st}
                          className={`rounded border px-1.5 py-0.5 ${
                            isUnder
                              ? 'border-amber-300 bg-amber-50 text-amber-900 font-semibold'
                              : 'border-slate-200 bg-white text-slate-700'
                          }`}
                        >
                          {TERRAIN_LABELS[st]}: {count}
                        </span>
                      );
                    })}
                  </div>
                  {activePyramid.underrepresentedStyles.length > 0 && (
                    <div className="text-[11px] text-amber-800">
                      Infrarrepresentado:{' '}
                      {activePyramid.underrepresentedStyles.map((s) => TERRAIN_LABELS[s]).join(', ')}
                    </div>
                  )}
                </div>
              </div>

              {/* Recomendaciones accionables */}
              {activePyramid.recommendations.length > 0 && (
                <div className="space-y-2">
                  {activePyramid.recommendations.map((rec, ri) => (
                    <div key={ri} className="rounded border border-slate-200 bg-slate-50 p-3 text-xs space-y-1">
                      <div className="font-semibold text-slate-900">{rec.title}</div>
                      <p className="text-slate-600">{rec.detail}</p>
                      <div className="text-[10px] text-slate-500">
                        Ref: {rec.citations.map((c) => `${formatSource(c.sourceId)} (pp. ${c.pages})`).join(' · ')}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Formulario rápido para registrar encadene + lista reciente */}
            <div className="lg:col-span-5 space-y-4">
              <form
                onSubmit={handleAddSend}
                className="rounded-lg border border-slate-200 bg-slate-50 p-4 space-y-3"
              >
                <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900">
                  <Plus className="h-4 w-4" />
                  Registrar encadene rápido
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="block">
                    <span className="text-slate-600">Disciplina</span>
                    <select
                      value={sendDiscipline}
                      onChange={(e) => {
                        const d = e.target.value as SendDiscipline;
                        setSendDiscipline(d);
                        setSendGrade(d === 'boulder' ? profile.currentBoulderGrade : profile.currentRouteGrade);
                      }}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    >
                      <option value="route">Vía (Cuerda)</option>
                      <option value="boulder">Bloque (Boulder)</option>
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-600">Grado</span>
                    <select
                      value={sendGrade}
                      onChange={(e) => setSendGrade(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    >
                      {sendGradeOptions.map((g) => (
                        <option key={g} value={g}>
                          {g}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="block">
                    <span className="text-slate-600">Estilo</span>
                    <select
                      value={sendStyle}
                      onChange={(e) => setSendStyle(e.target.value as SendStyle)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    >
                      {(Object.keys(SEND_STYLE_LABELS) as SendStyle[]).map((st) => (
                        <option key={st} value={st}>
                          {SEND_STYLE_LABELS[st]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block">
                    <span className="text-slate-600">Terreno</span>
                    <select
                      value={sendTerrain}
                      onChange={(e) => setSendTerrain(e.target.value as TerrainStyle)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    >
                      {(Object.keys(TERRAIN_LABELS) as TerrainStyle[]).map((tr) => (
                        <option key={tr} value={tr}>
                          {TERRAIN_LABELS[tr]}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <label className="block">
                    <span className="text-slate-600">Fecha</span>
                    <input
                      type="date"
                      value={sendDate}
                      onChange={(e) => setSendDate(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5"
                    />
                  </label>
                  <label className="block">
                    <span className="text-slate-600">Intentos</span>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={sendAttempts}
                      onChange={(e) => setSendAttempts(e.target.value)}
                      className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1.5 font-mono"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-2 gap-2 text-xs">
                  <input
                    type="text"
                    placeholder="Nombre vía / bloque"
                    value={sendName}
                    onChange={(e) => setSendName(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                  <input
                    type="text"
                    placeholder="Escuela / rocódromo"
                    value={sendCrag}
                    onChange={(e) => setSendCrag(e.target.value)}
                    className="rounded border border-slate-300 bg-white px-2 py-1.5"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingSend}
                  className="w-full rounded-md bg-slate-900 py-2 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                >
                  {savingSend ? 'Guardando...' : 'Guardar en training/sends.json'}
                </button>
              </form>

              {recentSends.length > 0 && (
                <div className="space-y-1.5 max-h-48 overflow-y-auto text-xs">
                  <div className="font-semibold uppercase text-slate-500">
                    Últimos encadenes ({sends.length})
                  </div>
                  {recentSends.map((s) => (
                    <div
                      key={s.id}
                      className="flex items-center justify-between rounded border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <div className="truncate pr-2">
                        <span className="font-mono font-semibold text-slate-900">{s.grade}</span>{' '}
                        <span className="text-slate-500">
                          ({s.discipline === 'boulder' ? 'B' : 'V'} · {SEND_STYLE_LABELS[s.style]}
                          {s.terrainStyle ? ` · ${TERRAIN_LABELS[s.terrainStyle]}` : ''})
                        </span>
                        {s.routeName && <span className="ml-1 text-slate-700">— {s.routeName}</span>}
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          await api.deleteSend(s.id);
                          await onUpdated();
                        }}
                        className="text-slate-400 hover:text-red-700 shrink-0"
                        title="Eliminar encadene"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Gráficas: Carga semanal + ACWR/Dolor */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Carga semanal planificada vs. real (sRPE)</h2>
          <p className="text-xs text-slate-500 mb-4">Unidades arbitrarias (RPE × minutos)</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={analytics.weeklyLoadSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="weekNumber" tickFormatter={(v) => `S${v}`} tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} />
                <Tooltip />
                <Bar dataKey="plannedLoad" name="Planificada" fill="#cbd5e1" radius={[3, 3, 0, 0]} />
                <Bar dataKey="actualLoad" name="Real (sRPE)" fill="#0f172a" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-slate-200 bg-white p-5">
          <h2 className="text-base font-semibold text-slate-900">Evolución ACWR y dolor tendinoso</h2>
          <p className="text-xs text-slate-500 mb-4">Zona sombreada = rango óptimo ACWR 0.8–1.3 (Gabbett 2016)</p>
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={analytics.acwrSeries}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="weekNumber" tickFormatter={(v) => `S${v}`} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="left" domain={[0, 2]} tick={{ fontSize: 11 }} />
                <YAxis yAxisId="right" orientation="right" domain={[0, 10]} tick={{ fontSize: 11 }} />
                <Tooltip />
                <ReferenceArea yAxisId="left" y1={0.8} y2={1.3} fill="#10b981" fillOpacity={0.1} />
                <Line yAxisId="left" type="monotone" dataKey="acwr" name="ACWR" stroke="#0f172a" strokeWidth={2} />
                <Line yAxisId="right" type="monotone" dataKey="maxFingerPain" name="Dolor dedos (0-10)" stroke="#b91c1c" strokeDasharray="4 4" />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Benchmarks y evolución */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <form
          onSubmit={handleAddBenchmark}
          className="lg:col-span-5 rounded-lg border border-slate-200 bg-white p-5 space-y-3"
        >
          <h2 className="text-base font-semibold text-slate-900">Registrar evaluación / test</h2>
          <p className="text-xs text-slate-500">
            Alimenta el diagnóstico de 6 áreas y mide evolución real en kg, %PC, segundos o rango articular.
          </p>
          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-600">Test</span>
            <select
              value={testType}
              onChange={(e) => setTestType(e.target.value as BenchmarkTestType)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            >
              {TEST_OPTIONS.map((t) => (
                <option key={t.type} value={t.type}>
                  {t.label} ({t.unit})
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Valor ({selectedMeta.unit})</span>
              <input
                type="number"
                step="0.5"
                required
                placeholder={selectedMeta.hint}
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm font-mono"
              />
            </label>
            <label className="block">
              <span className="text-xs font-medium text-slate-600">Fecha</span>
              <input
                type="date"
                value={recordedAt}
                onChange={(e) => setRecordedAt(e.target.value)}
                className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
              />
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-xs font-medium text-slate-600">Condiciones / notas</span>
            <input
              type="text"
              placeholder="Ej: Semiarqueo sin pulgar, 70kg PC"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 w-full rounded border border-slate-300 px-2.5 py-1.5 text-sm"
            />
          </label>
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-md bg-slate-900 py-2 text-sm font-medium text-white hover:bg-slate-800"
          >
            {saving ? 'Guardando...' : 'Guardar test'}
          </button>
        </form>

        <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-white p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-base font-semibold text-slate-900">Evolución de tests</h2>
            {availableChartTypes.length > 0 && (
              <select
                value={activeChartType}
                onChange={(e) => setChartTestType(e.target.value as BenchmarkTestType)}
                className="rounded border border-slate-300 px-2 py-1 text-xs"
              >
                {availableChartTypes.map((t) => (
                  <option key={t} value={t}>
                    {TEST_OPTIONS.find((o) => o.type === t)?.label ?? t}
                  </option>
                ))}
              </select>
            )}
          </div>

          {testHistorySeries.length > 1 && (
            <div className="h-40 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={testHistorySeries}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} domain={['auto', 'auto']} />
                  <Tooltip />
                  <Line type="monotone" dataKey="value" stroke="#0f172a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}

          {analytics.benchmarkDeltas.length === 0 ? (
            <p className="text-sm text-slate-500">
              Aún no hay tests registrados. Añade tus primeras mediciones (ej. 20mm %PC, dominada, peso muerto, movilidad 1–5) para ver tu progreso objetivo.
            </p>
          ) : (
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-slate-500 uppercase">
                <tr>
                  <th className="py-2">Test</th>
                  <th className="py-2">Inicial</th>
                  <th className="py-2">Actual</th>
                  <th className="py-2">Variación</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 font-mono tabular-nums">
                {analytics.benchmarkDeltas.map((b) => (
                  <tr key={b.testType}>
                    <td className="py-2 font-sans font-medium text-slate-900">{b.label}</td>
                    <td className="py-2">{b.initialValue} {b.unit}</td>
                    <td className="py-2 font-semibold">{b.latestValue} {b.unit}</td>
                    <td className={`py-2 font-semibold ${b.delta > 0 ? 'text-emerald-700' : b.delta < 0 ? 'text-red-700' : 'text-slate-500'}`}>
                      {b.delta > 0 ? '+' : ''}{b.delta} {b.unit}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {benchmarks.length > 0 && (
            <div className="border-t border-slate-100 pt-3">
              <div className="text-xs font-semibold text-slate-500 uppercase mb-2">Últimos registros</div>
              <div className="space-y-1.5 max-h-40 overflow-y-auto text-xs">
                {[...benchmarks].reverse().map((bm) => {
                  const testMeta = TEST_OPTIONS.find((t) => t.type === bm.testType);
                  const cleanDate = bm.recordedAt.slice(0, 10);
                  const cleanUnit = normalizeUnit(bm.unit);
                  return (
                    <div key={bm.id} className="flex items-center justify-between rounded bg-slate-50 px-2.5 py-1.5">
                      <span>
                        <span className="font-mono text-slate-500">{cleanDate}</span> ·{' '}
                        <strong>{testMeta?.label ?? bm.testType}</strong>:{' '}
                        <span className="font-mono">{bm.value} {cleanUnit}</span>
                      </span>
                      <button
                        onClick={async () => {
                          if (!bm.id) return;
                          await api.deleteBenchmark(bm.id);
                          await onUpdated();
                        }}
                        className="text-slate-400 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Calculadoras técnicas plegables */}
      <details className="rounded-lg border border-slate-200 bg-white p-5">
        <summary className="cursor-pointer text-sm font-semibold text-slate-900 flex items-center gap-2">
          <Calculator className="h-4 w-4 text-slate-600" />
          Calculadoras Técnicas (1RM Brzycki · Zonas de Carga en Multipresa · Conversor de Grados)
        </summary>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="rounded border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="font-semibold text-slate-900">1RM Dominada Lastrada (Brzycki)</div>
            <div className="grid grid-cols-3 gap-2">
              <label>
                <span className="text-slate-500">PC (kg)</span>
                <input type="number" value={bwKg} onChange={(e) => setBwKg(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono" />
              </label>
              <label>
                <span className="text-slate-500">Lastre (kg)</span>
                <input type="number" value={brzyckiAddedKg} onChange={(e) => setBrzyckiAddedKg(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono" />
              </label>
              <label>
                <span className="text-slate-500">Reps</span>
                <input type="number" min={1} max={12} value={brzyckiReps} onChange={(e) => setBrzyckiReps(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono" />
              </label>
            </div>
            <div className="font-mono text-slate-800 pt-1">
              1RM est.: <strong>{Math.round(est1RmTotal)} kg total ({est1RmPctBw}% PC)</strong>
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="font-semibold text-slate-900">Zonas de Carga Multipresa (20mm)</div>
            <label className="block">
              <span className="text-slate-500">Lastre máx. 7–10s actual (kg)</span>
              <input type="number" value={maxHangAddedKg} onChange={(e) => setMaxHangAddedKg(Number(e.target.value))} className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2 py-1 font-mono" />
            </label>
            <div className="font-mono space-y-0.5 text-slate-700">
              <div>Aeróbico 35%: <strong>{hangAero35 >= 0 ? `+${hangAero35}` : hangAero35} kg</strong></div>
              <div>Repeaters 75%: <strong>{hangRep75 >= 0 ? `+${hangRep75}` : hangRep75} kg</strong></div>
              <div>Max Hangs 90%: <strong>{hangMax90 >= 0 ? `+${hangMax90}` : hangMax90} kg</strong></div>
            </div>
          </div>

          <div className="rounded border border-slate-200 bg-slate-50 p-3.5 space-y-2">
            <div className="font-semibold text-slate-900">Conversor Rápido de Grados</div>
            <div className="grid grid-cols-2 gap-2">
              <select value={convFromScale} onChange={(e) => { const s = e.target.value as GradeScale; setConvFromScale(s); setConvGrade(getGradeOptions(s)[8]); }} className="rounded border border-slate-300 bg-white px-2 py-1">
                <option value="french">Francesa</option>
                <option value="font">Font</option>
                <option value="vscale">V-Scale</option>
                <option value="yds">YDS</option>
              </select>
              <select value={convGrade} onChange={(e) => setConvGrade(e.target.value)} className="rounded border border-slate-300 bg-white px-2 py-1 font-mono">
                {getGradeOptions(convFromScale).map((g) => (
                  <option key={g} value={g}>{g}</option>
                ))}
              </select>
            </div>
            <div className="font-mono text-slate-700 pt-1">
              FR <strong>{convertGrade(convGrade, convFromScale, 'french')}</strong> · Font <strong>{convertGrade(convGrade, convFromScale, 'font')}</strong> · <strong>{convertGrade(convGrade, convFromScale, 'vscale')}</strong> · <strong>{convertGrade(convGrade, convFromScale, 'yds')}</strong>
            </div>
          </div>
        </div>
      </details>
    </div>
  );
}

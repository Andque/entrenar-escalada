import type {
  BenchmarkHistoryEntry,
  ClimbingSendEntry,
  ExerciseCategoryId,
  ExerciseItem,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import { FRENCH_GRADES } from './loadCalculator.ts';

export interface WeeklyLoadPoint {
  weekIndex: number; // 0 = más antigua, 7 = semana actual
  label: string;
  totalMinutes: number;
  sessionCount: number;
  sRpeLoad: number; // Foster (2001): durationMinutes * RPE
  highTendonSessions: number;
}

export interface AcwrMetrics {
  acute7dLoad: number;
  chronicWeeklyAvg: number;
  ratio: number | null;
  status: 'insufficient' | 'underload' | 'optimal' | 'caution' | 'high_risk';
  label: string;
  detail: string;
}

export interface CategoryBreakdownItem {
  id: string;
  label: string;
  colorHex: string;
  count: number;
  minutes: number;
  pct: number;
}

export interface PeerInsightRow {
  id: string;
  label: string;
  userValueLabel: string;
  targetRangeLabel: string;
  scorePct: number; // 0–100 bar fill
  status: 'below' | 'on_target' | 'above';
  statusLabel: string;
  citation: string;
}

export function computeWeeklyLoadSeries(
  logs: WorkoutLogEntry[],
  weeksCount: number = 8,
  nowMs: number = Date.now()
): WeeklyLoadPoint[] {
  const now = new Date(nowMs);
  const jsDay = now.getDay();
  const dow = jsDay === 0 ? 7 : jsDay;
  const currentMonday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (dow - 1));
  const currentMondayMs = currentMonday.getTime();
  const weekMs = 7 * 24 * 60 * 60 * 1000;

  const buckets: WeeklyLoadPoint[] = [];
  for (let i = weeksCount - 1; i >= 0; i--) {
    const startMs = currentMondayMs - i * weekMs;
    const endMs = startMs + weekMs;
    const d = new Date(startMs);
    const label = i === 0 ? 'Esta sem' : `${d.getDate()}/${d.getMonth() + 1}`;
    let totalMinutes = 0;
    let sessionCount = 0;
    let sRpeLoad = 0;
    let highTendonSessions = 0;

    for (const log of logs) {
      const t = Date.parse(log.loggedAt);
      if (!Number.isFinite(t) || t < startMs || t >= endMs) continue;
      const mins = Math.max(0, log.durationMinutes || 0);
      totalMinutes += mins;
      sessionCount += 1;
      sRpeLoad += Math.round(mins * (log.rpe || 6));
      if (log.highTendonLoad) highTendonSessions += 1;
    }

    buckets.push({
      weekIndex: weeksCount - 1 - i,
      label,
      totalMinutes,
      sessionCount,
      sRpeLoad,
      highTendonSessions,
    });
  }
  return buckets;
}

export function computeAcwrMetrics(
  logs: WorkoutLogEntry[],
  nowMs: number = Date.now()
): AcwrMetrics {
  const dayMs = 24 * 60 * 60 * 1000;

  let acute7dLoad = 0;
  let total28dLoad = 0;
  let count28d = 0;
  let earliestAnyLogMs = Infinity;

  for (const log of logs) {
    const t = Date.parse(log.loggedAt);
    if (!Number.isFinite(t) || t > nowMs) continue;
    if (t < earliestAnyLogMs) earliestAnyLogMs = t;

    const diffDays = (nowMs - t) / dayMs;
    // Strict calendar windows: < 28 days for chronic, < 7 days for acute
    if (diffDays >= 28) continue;

    const load = Math.round((log.durationMinutes || 0) * (log.rpe || 6));
    total28dLoad += load;
    count28d += 1;
    if (diffDays < 7) {
      acute7dLoad += load;
    }
  }

  // Cold-start dampening: during the first <21 days of total history, divide chronic load
  // by exact elapsed active weeks (W1 -> 1, W2 -> 2, W3 -> 3; never 4 in W3!) so Week 1-3
  // at 100% adherence never triggers false-positive 4.00 / 2.00 / 1.38 ACWR spikes.
  const historySpanDays =
    Number.isFinite(earliestAnyLogMs) ? Math.max(0, (nowMs - earliestAnyLogMs) / dayMs) : 0;
  const effectiveWeeks =
    historySpanDays < 21
      ? Math.max(1, Math.min(3, Math.floor(historySpanDays / 7) + 1))
      : 4;

  const chronicWeeklyAvg = Math.round(total28dLoad / effectiveWeeks);
  if (count28d < 2 || chronicWeeklyAvg <= 0) {
    return {
      acute7dLoad,
      chronicWeeklyAvg,
      ratio: null,
      status: 'insufficient',
      label: 'Sin historial suficiente',
      detail: 'Registra al menos 2–3 semanas de sesiones para calcular tu ratio Aguda/Crónica (Gabbett 2016).',
    };
  }

  const ratio = Math.round((acute7dLoad / chronicWeeklyAvg) * 100) / 100;
  if (ratio > 1.35) {
    return {
      acute7dLoad,
      chronicWeeklyAvg,
      ratio,
      status: 'high_risk',
      label: `Pico de carga (${ratio.toFixed(2)})`,
      detail:
        'ACWR > 1,35: riesgo elevado de sobrecarga tendinosa (Gabbett 2016). Recorta volumen 30–40% o mete descarga.',
    };
  }
  if (ratio >= 0.8 && ratio <= 1.3) {
    return {
      acute7dLoad,
      chronicWeeklyAvg,
      ratio,
      status: 'optimal',
      label: `Zona óptima (${ratio.toFixed(2)})`,
      detail: 'ACWR entre 0,80 y 1,30: carga aguda bien tolerada respecto a tu base crónica de 28 días.',
    };
  }
  if (ratio > 1.3) {
    return {
      acute7dLoad,
      chronicWeeklyAvg,
      ratio,
      status: 'caution',
      label: `Vigilar carga (${ratio.toFixed(2)})`,
      detail: 'Rozando 1,35: evita encadenar sesiones duras sin 48 h de recuperación.',
    };
  }
  return {
    acute7dLoad,
    chronicWeeklyAvg,
    ratio,
    status: 'underload',
    label: `Carga baja / descarga (${ratio.toFixed(2)})`,
    detail: 'ACWR < 0,80: ideal en semana de descarga/tapering; si llevas >2 sem así, retoma carga progresiva.',
  };
}

export function computeCategoryBreakdown(
  logs: WorkoutLogEntry[],
  exercisesById: Map<string, ExerciseItem>
): CategoryBreakdownItem[] {
  const buckets: Record<string, { label: string; colorHex: string; count: number; minutes: number }> = {
    fingers: { label: 'Dedos', colorHex: '#ff9500', count: 0, minutes: 0 },
    power: { label: 'Potencia / Bloque', colorHex: '#eb5757', count: 0, minutes: 0 },
    endurance: { label: 'Resistencia / PE', colorHex: '#1d85e1', count: 0, minutes: 0 },
    gym_core: { label: 'Gym / Core', colorHex: '#ea580c', count: 0, minutes: 0 },
    mobility_tech: { label: 'Movilidad / Técnica', colorHex: '#7c3aed', count: 0, minutes: 0 },
  };

  for (const log of logs) {
    const resolvedEx = log.exerciseId ? exercisesById.get(log.exerciseId) : undefined;
    const cat: ExerciseCategoryId | undefined = log.category || resolvedEx?.category;
    let key = 'mobility_tech';
    if (cat === 'finger_strength') key = 'fingers';
    else if (cat === 'power_rfd') key = 'power';
    else if (cat === 'endurance') key = 'endurance';
    else if (cat === 'gym_pull_push' || cat === 'gym_legs_posterior' || cat === 'core_tension') {
      key = 'gym_core';
    }
    buckets[key].count += 1;
    buckets[key].minutes += log.durationMinutes || 0;
  }

  const total = Object.values(buckets).reduce((acc, b) => acc + b.count, 0);
  return Object.entries(buckets)
    .map(([id, b]) => ({
      id,
      label: b.label,
      colorHex: b.colorHex,
      count: b.count,
      minutes: b.minutes,
      pct: total > 0 ? Math.round((b.count / total) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);
}

export function computeBenchmarkSeries(
  history: BenchmarkHistoryEntry[],
  metric: BenchmarkHistoryEntry['metric']
): Array<{ dateLabel: string; value: number }> {
  return history
    .filter((h) => h.metric === metric && typeof h.numericValue === 'number')
    .sort((a, b) => Date.parse(a.recordedAt) - Date.parse(b.recordedAt))
    .slice(-10)
    .map((h) => {
      const d = new Date(h.recordedAt);
      const dateLabel = Number.isFinite(d.getTime())
        ? `${d.getDate()}/${d.getMonth() + 1}`
        : h.recordedAt.slice(5, 10);
      return {
        dateLabel,
        value: h.numericValue as number,
      };
    });
}

/**
 * Comparativa "Tus Marcas vs. tu Grado" (estilo Crimpd+ Peer Insights)
 * grounded exclusivamente en los baremos de los 8 libros (Consuegra, Hörst, Hague, Feehally).
 */
export function computePeerInsights(user: UserBenchmarksState): PeerInsightRow[] {
  const routeIdx = FRENCH_GRADES.indexOf(user.currentRouteGrade.trim().toLowerCase());
  const normIdx = routeIdx >= 0 ? routeIdx : 10; // default ~7a

  // Bandas de referencia por nivel de vía (Consuegra / Hörst / Crimpd):
  // 6a-6b+ (idx 4-7) -> Dedos 112-125%, Tracción 118-130%
  // 6c-7a+ (idx 8-11) -> Dedos 125-140%, Tracción 130-145%
  // 7b-7c+ (idx 12-15) -> Dedos 140-155%, Tracción 145-160%
  // 8a+ (idx 16+) -> Dedos 155-175%, Tracción 160-175%
  const fingerMin = normIdx <= 7 ? 112 : normIdx <= 11 ? 125 : normIdx <= 15 ? 140 : 155;
  const fingerMax = fingerMin + 15;
  const pullMin = normIdx <= 7 ? 118 : normIdx <= 11 ? 130 : normIdx <= 15 ? 145 : 160;
  const pullMax = pullMin + 15;

  const evalBand = (
    val: number,
    minT: number,
    maxT: number
  ): { status: PeerInsightRow['status']; statusLabel: string; scorePct: number } => {
    const pct = Math.max(8, Math.min(100, Math.round(((val - (minT - 25)) / (maxT + 15 - (minT - 25))) * 100)));
    if (val < minT) return { status: 'below', statusLabel: 'Por debajo (prioridad)', scorePct: pct };
    if (val > maxT) return { status: 'above', statusLabel: 'Fortaleza relativa', scorePct: pct };
    return { status: 'on_target', statusLabel: 'En rango objetivo', scorePct: pct };
  };

  const rows: PeerInsightRow[] = [];

  const fEval = evalBand(user.maxHang20mmPctBw, fingerMin, fingerMax);
  rows.push({
    id: 'fingers_20mm',
    label: `Fuerza Dedos 20 mm (7 s) para ${user.currentRouteGrade}`,
    userValueLabel: `${user.maxHang20mmPctBw}% PC`,
    targetRangeLabel: `${fingerMin}–${fingerMax}% PC`,
    ...fEval,
    citation: 'Consuegra pp. 93, 123 · Hörst p. 351 · Crimpd',
  });

  const pEval = evalBand(user.weightedPullupPctBw, pullMin, pullMax);
  rows.push({
    id: 'pull_1rm',
    label: `Tracción 1RM Dominada para ${user.currentRouteGrade}`,
    userValueLabel: `${user.weightedPullupPctBw}% PC`,
    targetRangeLabel: `${pullMin}–${pullMax}% PC`,
    ...pEval,
    citation: 'Consuegra pp. 133–134 · Hörst pp. 410–415',
  });

  const a = user.assessment || {};

  if (typeof a.maxHang20mmContinuousSec === 'number') {
    const targetMin = normIdx <= 9 ? 35 : normIdx <= 14 ? 45 : 65;
    const targetMax = targetMin + 25;
    const e = evalBand(a.maxHang20mmContinuousSec, targetMin, targetMax);
    rows.push({
      id: 'hang_20mm_cont',
      label: 'Resistencia 20 mm continuo (Zlagboard)',
      userValueLabel: `${a.maxHang20mmContinuousSec} s`,
      targetRangeLabel: `${targetMin}–${targetMax} s`,
      ...e,
      citation: 'Hörst pp. 351–352 (45s med · 60–90s 5.13)',
    });
  } else if (typeof a.maxHang14mmContinuousSec === 'number') {
    const e = evalBand(a.maxHang14mmContinuousSec, 30, 50);
    rows.push({
      id: 'hang_14mm_cont',
      label: 'Test 14 mm continuo (López-Rivera)',
      userValueLabel: `${a.maxHang14mmContinuousSec} s`,
      targetRangeLabel: '30–50 s (Medio) · >50 s (Alto)',
      ...e,
      citation: 'Consuegra p. 123 (López-Rivera 2014d)',
    });
  }

  if (a.continuous20MinRouteGrade) {
    const contIdx = FRENCH_GRADES.indexOf(a.continuous20MinRouteGrade.trim().toLowerCase());
    if (contIdx >= 0) {
      const gap = Math.max(0, normIdx - contIdx);
      const status: PeerInsightRow['status'] =
        gap > 8 ? 'below' : gap <= 5 ? 'above' : 'on_target';
      const statusLabel =
        status === 'below'
          ? 'Debilidad aeróbica (>2,5 grados)'
          : status === 'above'
            ? 'Fortaleza aeróbica (<2,5 grados)'
            : 'Equilibrado (~2,5 grados)';
      const scorePct = Math.max(15, Math.min(100, Math.round(100 - gap * 7)));
      rows.push({
        id: 'aerobic_20min',
        label: 'Test 20 min continuo vs. techo en vía',
        userValueLabel: `${a.continuous20MinRouteGrade} (brecha ${gap})`,
        targetRangeLabel: '~2,5 grados bajo techo',
        scorePct,
        status,
        statusLabel,
        citation: 'Hague & Hunter pp. 297, 318',
      });
    }
  }

  if (typeof a.hollowBodySec === 'number') {
    const e = evalBand(a.hollowBodySec, 60, 105);
    rows.push({
      id: 'core_hollow',
      label: 'Core Hollow Body (Estándar 120 s)',
      userValueLabel: `${a.hollowBodySec} s`,
      targetRangeLabel: '60–105 s (120 s oro)',
      ...e,
      citation: 'Crimpd Hollow Body Test · CB3 p. 184',
    });
  }

  return rows;
}

function escapeCsvCell(val: string | number | undefined): string {
  const s = val === undefined || val === null ? '' : String(val);
  if (/[",\n\r;]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildWorkoutLogsCsv(
  logs: WorkoutLogEntry[],
  benchmarkHistory: BenchmarkHistoryEntry[] = [],
  sends: ClimbingSendEntry[] = []
): string {
  const header = [
    'Fecha',
    'Sesión',
    'Categoría',
    'Duración (min)',
    'RPE (1-10)',
    'Carga sRPE',
    'Nota A-F',
    'Dolor Dedos (0-10)',
    'Dolor Codo (0-10)',
    'Alta Carga Tendón',
    'Carga / Grado Usado',
    'Notas',
  ];

  const lines = [header.map(escapeCsvCell).join(',')];

  const sorted = [...logs].sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));
  for (const l of sorted) {
    const sRpe = Math.round((l.durationMinutes || 0) * (l.rpe || 0));
    lines.push(
      [
        l.loggedAt.slice(0, 16).replace('T', ' '),
        l.sessionTitle,
        l.category || '',
        l.durationMinutes,
        l.rpe,
        sRpe,
        l.sessionGrade || '',
        l.fingerPain,
        l.elbowPain,
        l.highTendonLoad ? 'Si' : 'No',
        l.loadUsed || '',
        l.notes || '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  if (benchmarkHistory.length > 0) {
    lines.push('');
    lines.push(['HISTORIAL DE TESTS Y MARCAS', 'Métrica', 'Valor', 'Numérico'].map(escapeCsvCell).join(','));
    for (const b of benchmarkHistory) {
      lines.push(
        [
          b.recordedAt.slice(0, 16).replace('T', ' '),
          b.metric,
          b.valueLabel,
          b.numericValue ?? '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  if (sends.length > 0) {
    lines.push('');
    lines.push(
      ['ENCADENES (PIRÁMIDE 1-2-4-8)', 'Modalidad', 'Grado', 'Estilo', 'Intentos', 'Entorno', 'Nombre']
        .map(escapeCsvCell)
        .join(',')
    );
    for (const s of sends) {
      lines.push(
        [
          s.sentAt.slice(0, 10),
          s.discipline === 'route' ? 'Vía' : 'Bloque',
          s.grade,
          s.style,
          s.attempts,
          s.environment === 'outdoor' ? 'Roca' : 'Roco',
          s.routeName || '',
        ]
          .map(escapeCsvCell)
          .join(',')
      );
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

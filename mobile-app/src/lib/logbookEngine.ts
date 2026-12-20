import type {
  BenchmarkHistoryEntry,
  ExerciseCategoryId,
  ExerciseItem,
  WorkoutLogEntry,
} from '../types.ts';

export interface LogbookSummary {
  totalSessions: number;
  last7DaysSessions: number;
  last7DaysMinutes: number;
  last7DaysAvgRpe: number;
  last7DaysHighTendonCount: number;
  maxRecentPain: number;
  categoryCounts: Partial<Record<ExerciseCategoryId, number>>;
  advisory: {
    status: 'ok' | 'caution' | 'deload';
    title: string;
    detail: string;
  };
}

export function computeLogbookSummary(
  logs: WorkoutLogEntry[],
  exercisesById: Map<string, ExerciseItem>,
  nowMs: number = Date.now()
): LogbookSummary {
  const sevenDaysAgo = nowMs - 7 * 24 * 60 * 60 * 1000;
  const recent = logs.filter((l) => {
    const t = Date.parse(l.loggedAt);
    return Number.isFinite(t) && t >= sevenDaysAgo;
  });

  const last7DaysMinutes = recent.reduce((acc, l) => acc + (l.durationMinutes || 0), 0);
  const last7DaysAvgRpe =
    recent.length > 0
      ? Math.round((recent.reduce((acc, l) => acc + l.rpe, 0) / recent.length) * 10) / 10
      : 0;

  let last7DaysHighTendonCount = 0;
  let maxRecentPain = 0;
  let failed24hBaselineCheck = false;
  const categoryCounts: Partial<Record<ExerciseCategoryId, number>> = {};

  for (const log of recent) {
    const resolvedEx = log.exerciseId ? exercisesById.get(log.exerciseId) : undefined;
    const cat = log.category || resolvedEx?.category;
    if (cat) {
      categoryCounts[cat] = (categoryCounts[cat] || 0) + 1;
    }
    if (log.highTendonLoad || resolvedEx?.highTendonLoad) {
      last7DaysHighTendonCount += 1;
    }
    maxRecentPain = Math.max(
      maxRecentPain,
      log.fingerPain || 0,
      log.elbowPain || 0,
      log.shoulderPain || 0,
      log.lowerBackKneePain || 0,
      log.pain24hFollowUp || 0
    );
    if (log.painBackToBaseline24h === false) {
      failed24hBaselineCheck = true;
    }
  }

  // Regla House & Johnston (Training for the New Alpinism, pp. 95–96):
  // >2 sesiones "C" consecutivas, o "C" + "D" dentro de 2 días, o alguna "F" reciente → alerta de fatiga/descarga.
  const recentGraded = [...recent]
    .filter((l) => Boolean(l.sessionGrade))
    .sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));

  let consecutiveC = 0;
  for (const g of recentGraded) {
    if (g.sessionGrade === 'C') consecutiveC += 1;
    else break;
  }
  const hasRecentF = recentGraded.some(
    (g) => g.sessionGrade === 'F' && nowMs - Date.parse(g.loggedAt) <= 3 * 24 * 60 * 60 * 1000
  );
  let hasCDWithin2Days = false;
  for (let i = 0; i < recentGraded.length; i++) {
    for (let j = i + 1; j < recentGraded.length; j++) {
      const pair = new Set([recentGraded[i].sessionGrade, recentGraded[j].sessionGrade]);
      const diffMs = Math.abs(Date.parse(recentGraded[i].loggedAt) - Date.parse(recentGraded[j].loggedAt));
      if (pair.has('C') && pair.has('D') && diffMs <= 2 * 24 * 60 * 60 * 1000) {
        hasCDWithin2Days = true;
      }
    }
  }
  const gradeFatigueAlert = hasRecentF || consecutiveC >= 3 || hasCDWithin2Days;

  let advisory: LogbookSummary['advisory'];
  if (maxRecentPain >= 4 || failed24hBaselineCheck) {
    advisory = {
      status: 'deload',
      title: failed24hBaselineCheck
        ? 'Alerta Regla 24 h / descarga tendinosa'
        : 'Aviso de descarga / protección tendinosa',
      detail: failed24hBaselineCheck
        ? 'El dolor no volvió a su nivel baseline en ≤24 h (Climbing Bible p. 534). Reduce la carga 40–50% y evita alta carga tendinosa hasta recuperar baseline.'
        : `Has registrado dolor ${maxRecentPain}/10 en dedos, codo, hombro o lumbar/rodilla en los últimos 7 días. Pausa multipresa máxima, board duro y campus; reduce volumen 40–50% y revisa protocolos de descarga/rehab.`,
    };
  } else if (gradeFatigueAlert) {
    advisory = {
      status: 'deload',
      title: 'Señal de fatiga acumulada (Escala A–F)',
      detail: hasRecentF
        ? 'Registraste una sesión "F" reciente (fatiga/enfermedad). Prioriza 1–2 días de recuperación o rodaje muy suave (House & Johnston pp. 95–99).'
        : consecutiveC >= 3
          ? `Llevas ${consecutiveC} sesiones seguidas en nota "C" (sensación plana). Detente a evaluar sueño/carga y recorta volumen 40–50% (House & Johnston p. 96).`
          : 'Acumulaste nota "C" y "D" en ≤48 h. Señal de fatiga excesiva: descarga 1–2 días antes de volver a alta intensidad (House & Johnston p. 96).',
    };
  } else if (maxRecentPain === 3 || last7DaysHighTendonCount >= 4 || (recent.length >= 4 && last7DaysAvgRpe >= 8.8)) {
    advisory = {
      status: 'caution',
      title: 'Carga semanal exigente · vigila recuperación',
      detail: `Llevas ${recent.length} sesiones (${last7DaysHighTendonCount} de alta carga tendinosa, RPE medio ${last7DaysAvgRpe}/10). Deja ≥48h de margen o planifica una semana de descarga si persiste la fatiga.`,
    };
  } else if (recent.length === 0) {
    advisory = {
      status: 'ok',
      title: 'Empieza a registrar tus entrenamientos',
      detail:
        'Pulsa "Registrar" al acabar un ejercicio o sesión para seguir tu volumen semanal, esfuerzo (RPE), dolor tendinoso y evolución de marcas.',
    };
  } else {
    advisory = {
      status: 'ok',
      title: 'Carga semanal equilibrada',
      detail: `${recent.length} sesiones registradas en los últimos 7 días (${last7DaysMinutes} min · RPE medio ${last7DaysAvgRpe}/10 · dolor máx ${maxRecentPain}/10). Puedes progresar carga si mantienes técnica limpia.`,
    };
  }

  return {
    totalSessions: logs.length,
    last7DaysSessions: recent.length,
    last7DaysMinutes,
    last7DaysAvgRpe,
    last7DaysHighTendonCount,
    maxRecentPain,
    categoryCounts,
    advisory,
  };
}

export function getLatestBenchmarkDelta(
  history: BenchmarkHistoryEntry[],
  metric: BenchmarkHistoryEntry['metric']
): { latest?: BenchmarkHistoryEntry; deltaNumeric?: number } {
  const matching = history
    .filter((h) => h.metric === metric)
    .sort((a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt));

  if (matching.length === 0) return {};
  const latest = matching[0];
  const prev = matching[1];
  if (
    prev &&
    typeof latest.numericValue === 'number' &&
    typeof prev.numericValue === 'number'
  ) {
    return {
      latest,
      deltaNumeric: Math.round((latest.numericValue - prev.numericValue) * 10) / 10,
    };
  }
  return { latest };
}

export interface LastExerciseLogInfo {
  loggedAt: string;
  rpe: number;
  loadUsed?: string;
  relativeLabel: string;
  summaryText: string;
}

export function formatRelativeDaysEs(isoDate: string, nowMs: number = Date.now()): string {
  const t = Date.parse(isoDate);
  if (!Number.isFinite(t)) return '';
  const nowDate = new Date(nowMs);
  const logDate = new Date(t);
  const startOfNow = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate()).getTime();
  const startOfLog = new Date(logDate.getFullYear(), logDate.getMonth(), logDate.getDate()).getTime();
  const diffDays = Math.round((startOfNow - startOfLog) / (24 * 60 * 60 * 1000));
  if (diffDays <= 0) return 'hoy';
  if (diffDays === 1) return 'ayer';
  if (diffDays < 30) return `hace ${diffDays} días`;
  const months = Math.floor(diffDays / 30);
  return months === 1 ? 'hace 1 mes' : `hace ${months} meses`;
}

export function getLastExerciseLog(
  exerciseId: string | undefined,
  logs: WorkoutLogEntry[],
  nowMs: number = Date.now()
): LastExerciseLogInfo | null {
  if (!exerciseId || logs.length === 0) return null;

  const sorted = [...logs].sort((a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt));

  for (const log of sorted) {
    // 1. Buscar primero en exerciseEntries detallados
    if (log.exerciseEntries && log.exerciseEntries.length > 0) {
      const hit = log.exerciseEntries.find(
        (e) => e.exerciseId === exerciseId && (e.completed || Boolean(e.loadUsed?.trim()))
      );
      if (hit) {
        const rel = formatRelativeDaysEs(log.loggedAt, nowMs);
        const load = hit.loadUsed?.trim() || undefined;
        const summaryText = load
          ? `${load} (RPE ${log.rpe} · ${rel})`
          : `Completado (RPE ${log.rpe} · ${rel})`;
        return {
          loggedAt: log.loggedAt,
          rpe: log.rpe,
          loadUsed: load,
          relativeLabel: rel,
          summaryText,
        };
      }
    }
    // 2. Retrocompatible con registros de un solo ejercicio
    if (log.exerciseId === exerciseId) {
      const rel = formatRelativeDaysEs(log.loggedAt, nowMs);
      const load = log.loadUsed?.trim() || undefined;
      const summaryText = load
        ? `${load} (RPE ${log.rpe} · ${rel})`
        : `Completado (RPE ${log.rpe} · ${rel})`;
      return {
        loggedAt: log.loggedAt,
        rpe: log.rpe,
        loadUsed: load,
        relativeLabel: rel,
        summaryText,
      };
    }
  }
  return null;
}

export function getTodayDayOfWeek(now: Date = new Date()): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const jsDay = now.getDay(); // 0=Dom, 1=Lun, ..., 6=Sab
  return (jsDay === 0 ? 7 : jsDay) as 1 | 2 | 3 | 4 | 5 | 6 | 7;
}

export function getCurrentWeekCompletedDays(
  logs: WorkoutLogEntry[],
  nowMs: number = Date.now()
): Set<number> {
  const now = new Date(nowMs);
  const todayDow = getTodayDayOfWeek(now);
  const monday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (todayDow - 1));
  const mondayMs = monday.getTime();
  const nextMondayMs = mondayMs + 7 * 24 * 60 * 60 * 1000;

  const doneDays = new Set<number>();
  for (const log of logs) {
    const t = Date.parse(log.loggedAt);
    if (!Number.isFinite(t) || t < mondayMs || t >= nextMondayMs) continue;
    const dow = getTodayDayOfWeek(new Date(t));
    doneDays.add(dow);
  }
  return doneDays;
}

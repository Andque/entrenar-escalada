import { parseGradeToIndex } from './grades.js';
import { computeProgressionReport } from './progression.js';
import { computePyramidDiagnostics } from './pyramidDiagnostics.js';
import type {
  AreaScore,
  BenchmarkEntry,
  BenchmarkTestType,
  ClinicalFlag,
  ClimberProfile,
  ClimbingSendEntry,
  MacrocyclePlan,
  ProtocolV2,
  SessionLog,
  TrainingAnalytics,
  WeeklyCheckIn,
} from './types.js';

export const BENCHMARK_META: Record<BenchmarkTestType, { label: string; unit: string }> = {
  max_hang_20mm_7s_pct_bw: { label: 'Suspensión máx. 20mm (7s)', unit: '%PC' },
  hang_14mm_bw_seconds: { label: 'Suspensión 14mm peso corporal', unit: 's' },
  max_hang_10mm_5s_pct_bw: { label: 'Suspensión máx. 10mm (5s, Hörst)', unit: '%PC' },
  hang_20mm_continuous_seconds: { label: 'Suspensión continua 20mm (anaeróbica)', unit: 's' },
  intermittent_10_3_hang_seconds: { label: 'Test intermitente dedos 10:3', unit: 's' },
  repeater_7_3_sets: { label: 'Repeaters 7:3 completados', unit: 'series' },
  weighted_pullup_pct_bw: { label: 'Dominada lastrada (1RM est.)', unit: '%PC' },
  max_bw_pullups: { label: 'Dominadas estrictas máx. (PC)', unit: 'reps' },
  deadlift_pct_bw: { label: 'Peso muerto (1RM est.)', unit: '%PC' },
  front_lever_seconds: { label: 'Front Lever mantenido', unit: 's' },
  hip_mobility_score_1_5: { label: 'Movilidad de cadera (test)', unit: '1-5' },
  shoulder_mobility_score_1_5: { label: 'Movilidad hombro/torácica', unit: '1-5' },
  max_boulder_grade: { label: 'Grado máx. bloque (índice)', unit: 'idx' },
  max_route_grade: { label: 'Grado máx. vía (índice)', unit: 'idx' },
  continuous_20min_route_grade: { label: 'Vía continua 20 min (índice)', unit: 'idx' },
  four_by_four_boulder_grade: { label: '4×4 bloque homogéneo (índice)', unit: 'idx' },
  aet_nasal_hr_bpm: { label: 'Umbral aeróbico nasal (AeT)', unit: 'bpm' },
  alpine_1000ft_step_minutes: { label: 'Alpine Combine 1000ft (20% PC)', unit: 'min' },
  horst_self_assessment_mental: { label: 'Autoevaluación Mental (Hörst)', unit: 'pts' },
  horst_self_assessment_technique: { label: 'Autoevaluación Técnica (Hörst)', unit: 'pts' },
  horst_self_assessment_physical: { label: 'Autoevaluación Física (Hörst)', unit: 'pts' },
};

function clampScore(v: number): number {
  return Math.max(5, Math.min(100, Math.round(v)));
}

function latestBenchmark(benchmarks: BenchmarkEntry[], type: BenchmarkTestType): BenchmarkEntry | undefined {
  const list = benchmarks
    .filter((b) => b.testType === type)
    .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
  return list[list.length - 1];
}

export function computeSixAreaProfile(
  profile: ClimberProfile,
  logs: SessionLog[],
  benchmarks: BenchmarkEntry[]
): AreaScore[] {
  const routeIdx = parseGradeToIndex(profile.currentRouteGrade, profile.routeScale);
  const boulderIdx = parseGradeToIndex(profile.currentBoulderGrade, profile.boulderScale);
  const maxGradeIdx = Math.max(routeIdx, boulderIdx);

  // Expectativa aproximada según grado (Consuegra pp. 93-94, 123, 133-134; Hörst p. 351)
  const expectedHang20Pct = 105 + Math.max(0, maxGradeIdx - 6) * 4.5; // ~105% en 6a, ~159% en 8a
  const expectedHang10Pct = 95 + Math.max(0, maxGradeIdx - 6) * 3.2; // >=133% élite en 10mm 5s (Hörst p. 351)
  const expectedPullPct = 110 + Math.max(0, maxGradeIdx - 6) * 3.8; // ~110% en 6a, ~155% en 8a
  const expectedDeadliftPct = 135; // Base funcional sólida 1.35x PC (Mobråten pp. 508-509)

  // 1. Fuerza de Dedos
  const hang20 = latestBenchmark(benchmarks, 'max_hang_20mm_7s_pct_bw');
  const hang10 = latestBenchmark(benchmarks, 'max_hang_10mm_5s_pct_bw');
  const hang14 = latestBenchmark(benchmarks, 'hang_14mm_bw_seconds');
  let fingerScore = 55;
  let fingerMeasured = 'Sin test registrado';
  if (hang20) {
    fingerScore = clampScore(65 + ((hang20.value - expectedHang20Pct) / expectedHang20Pct) * 140);
    fingerMeasured = `${hang20.value}%PC (20mm 7s)`;
  } else if (hang10) {
    fingerScore = clampScore(65 + ((hang10.value - expectedHang10Pct) / expectedHang10Pct) * 140);
    fingerMeasured = `${hang10.value}%PC (10mm 5s)`;
  } else if (hang14) {
    // 0-30s bajo, 30-50s medio, >50s alto (Consuegra p. 123)
    fingerScore = clampScore((hang14.value / 55) * 85);
    fingerMeasured = `${hang14.value}s (14mm PC)`;
  } else if (profile.limiters.includes('finger_strength')) {
    fingerScore = 38;
    fingerMeasured = 'Marcado como limitante';
  }

  // 2. Tracción y Tren Superior
  const pull = latestBenchmark(benchmarks, 'weighted_pullup_pct_bw');
  const maxBwPullups = latestBenchmark(benchmarks, 'max_bw_pullups');
  let pullScore = 58;
  let pullMeasured = 'Sin test registrado';
  if (pull) {
    pullScore = clampScore(65 + ((pull.value - expectedPullPct) / expectedPullPct) * 140);
    pullMeasured = `${pull.value}%PC (1RM est.)`;
  } else if (maxBwPullups) {
    // <5 novato, 10 prerrequisito campus (Feehally p. 242), 20 nivel alto (Consuegra p. 134)
    pullScore = clampScore((maxBwPullups.value / 18) * 82);
    pullMeasured = `${maxBwPullups.value} dominadas estrictas PC`;
  } else if (profile.limiters.includes('pull_power')) {
    pullScore = 40;
    pullMeasured = 'Marcado como limitante';
  }

  // 3. Resistencia y Capacidad Aeróbica Local
  const rep = latestBenchmark(benchmarks, 'repeater_7_3_sets');
  const inter10_3 = latestBenchmark(benchmarks, 'intermittent_10_3_hang_seconds');
  const cont20m = latestBenchmark(benchmarks, 'continuous_20min_route_grade');
  const alpineStep = latestBenchmark(benchmarks, 'alpine_1000ft_step_minutes');
  const aerobicLogs = logs.filter(
    (l) => l.status !== 'skipped' && (l.sessionType === 'climbing' || l.sessionType === 'hybrid') && l.rpe <= 7
  );
  let aeroScore = 55;
  let aeroMeasured = `${aerobicLogs.length} sesiones aeróbicas reg.`;
  if (rep) {
    aeroScore = clampScore((rep.value / 8) * 85);
    aeroMeasured = `${rep.value} series Repeaters 7:3`;
  } else if (inter10_3) {
    aeroScore = clampScore((inter10_3.value / 120) * 85);
    aeroMeasured = `${inter10_3.value}s intermitente 10:3`;
  } else if (cont20m) {
    // Brecha esperada ~4-5 pasos bajo grado máx de vía (book_08 p. 297)
    const gap = routeIdx - cont20m.value;
    aeroScore = clampScore(75 - Math.max(0, gap - 5) * 10);
    aeroMeasured = `Continuo 20m idx ${cont20m.value} (vía ${profile.currentRouteGrade})`;
  } else if (alpineStep) {
    // <20m excelente, 20-40 bueno, >40 pobre (book_07 p. 212)
    aeroScore = clampScore(100 - Math.max(0, alpineStep.value - 15) * 1.8);
    aeroMeasured = `Alpine 1000ft: ${alpineStep.value} min`;
  } else {
    const gap = boulderIdx - routeIdx;
    if (gap >= 2) aeroScore = 42;
    else if (gap <= -1) aeroScore = 76;
    if (profile.limiters.includes('aerobic_endurance')) aeroScore = Math.min(aeroScore, 40);
    aeroMeasured = `Vía ${profile.currentRouteGrade} vs Bloque ${profile.currentBoulderGrade}`;
  }

  // 4. Potencia y Fuerza-Resistencia
  const hang20Cont = latestBenchmark(benchmarks, 'hang_20mm_continuous_seconds');
  const fourByFour = latestBenchmark(benchmarks, 'four_by_four_boulder_grade');
  const hardLogs = logs.filter((l) => l.status !== 'skipped' && l.rpe >= 8);
  let powerScore = 58;
  let powerMeasured = `Bloque ${profile.currentBoulderGrade} (${hardLogs.length} ses. RPE ≥8)`;
  if (hang20Cont) {
    // ~45s intermedio, 60-90s 5.13, >90s 5.14 (Hörst pp. 351-352)
    powerScore = clampScore((hang20Cont.value / 75) * 82);
    powerMeasured = `${hang20Cont.value}s continuo 20mm`;
  } else if (fourByFour) {
    const gap = boulderIdx - fourByFour.value;
    powerScore = clampScore(76 - Math.max(0, gap - 4) * 10);
    powerMeasured = `4×4 bloque idx ${fourByFour.value}`;
  } else {
    const gradeGap = routeIdx - boulderIdx;
    if (gradeGap >= 2) powerScore = 43;
    else if (gradeGap <= -1) powerScore = 78;
    if (hardLogs.length >= 4) powerScore = Math.min(100, powerScore + 8);
  }
  if (profile.limiters.includes('power_endurance')) powerScore = Math.min(powerScore, 42);

  // 5. Fuerza General y Core
  const deadlift = latestBenchmark(benchmarks, 'deadlift_pct_bw');
  const frontLever = latestBenchmark(benchmarks, 'front_lever_seconds');
  const horstPhys = latestBenchmark(benchmarks, 'horst_self_assessment_physical');
  const strengthLogs = logs.filter(
    (l) => l.status !== 'skipped' && (l.sessionType === 'strength_conditioning' || Boolean(l.strengthNotes))
  );
  let genScore = 50;
  let genMeasured = `${strengthLogs.length} sesiones de fuerza reg.`;
  if (deadlift || frontLever) {
    const dlPart = deadlift ? clampScore((deadlift.value / expectedDeadliftPct) * 70) : 55;
    const flPart = frontLever ? clampScore((frontLever.value / 15) * 85) : 55;
    genScore = clampScore((dlPart + flPart) / 2);
    genMeasured = [
      deadlift ? `PM ${deadlift.value}%PC` : null,
      frontLever ? `FL ${frontLever.value}s` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (horstPhys) {
    genScore = clampScore((horstPhys.value / 50) * 100);
    genMeasured = `Perfil Hörst Físico: ${horstPhys.value} pts`;
  } else if (profile.limiters.includes('general_strength')) {
    genScore = 38;
    genMeasured = 'Marcado como limitante';
  } else if (strengthLogs.length >= 2) {
    genScore = 66;
  }

  // 6. Movilidad y Elasticidad
  const hipMob = latestBenchmark(benchmarks, 'hip_mobility_score_1_5');
  const shMob = latestBenchmark(benchmarks, 'shoulder_mobility_score_1_5');
  const mobMinutesTotal = logs.reduce(
    (acc, l) => acc + (l.mobilityMinutes ?? (l.sessionType === 'mobility_recovery' ? l.actualDurationMinutes : 0)),
    0
  );
  let mobScore = 50;
  let mobMeasured = `${mobMinutesTotal} min acumulados`;
  if (hipMob || shMob) {
    const avg = ((hipMob?.value ?? 3) + (shMob?.value ?? 3)) / 2;
    mobScore = clampScore((avg / 5) * 95);
    mobMeasured = `Cadera ${hipMob?.value ?? '-'}/5 · Hombro ${shMob?.value ?? '-'}/5`;
  } else if (profile.limiters.includes('mobility_flexibility')) {
    mobScore = 38;
    mobMeasured = 'Marcado como limitante';
  } else if (mobMinutesTotal >= 60) {
    mobScore = 68;
  }

  const classify = (score: number): AreaScore['status'] => {
    if (score >= 70) return 'strong';
    if (score >= 48) return 'balanced';
    return 'limiter';
  };

  return [
    {
      id: 'finger_strength',
      label: 'Fuerza de dedos',
      score: fingerScore,
      status: classify(fingerScore),
      measuredValue: fingerMeasured,
      referenceTarget: `Objetivo ref. ~${Math.round(expectedHang20Pct)}%PC en 20mm (7s) / >50s en 14mm`,
      recommendation:
        fingerScore < 50
          ? 'Priorizar bloque de MAW 10s en 18-20mm (4-5 series, 3 min descanso, 2×/sem).'
          : 'Mantener estímulo de fuerza máxima sin descuidar recuperación tendinosa ≥48h.',
      citation: {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 7 & 8: MVC & Deadhang Benchmarks',
        pages: '93-94, 123-126',
        rationale: 'Fuerza máxima de flexores de dedos correlaciona directamente con el grado máximo.',
      },
    },
    {
      id: 'pull_strength',
      label: 'Tracción y tren superior',
      score: pullScore,
      status: classify(pullScore),
      measuredValue: pullMeasured,
      referenceTarget: `Objetivo ref. ~${Math.round(expectedPullPct)}%PC (1RM dominada)`,
      recommendation:
        pullScore < 50
          ? 'Incluir dominadas lastradas VL20 (85-90% 1RM, 3-5 reps sin fallo) y bloqueos a 90°/120°.'
          : 'Nivel sólido de tracción: mantener 1×/10-14 días para no gastar energía en exceso.',
      citation: {
        sourceId: 'book_04_science_of_climbing',
        chapter: 'Ch. 8: Pulling Strength & VBT',
        pages: '128-136',
        rationale: 'Parar al 20% de pérdida de velocidad maximiza fuerza relativa sin hipertrofia.',
      },
    },
    {
      id: 'aerobic_endurance',
      label: 'Resistencia aeróbica local',
      score: aeroScore,
      status: classify(aeroScore),
      measuredValue: aeroMeasured,
      referenceTarget: 'Capilarización <25% MVC (ARC 30m) y ≥6 series Repeaters 7:3',
      recommendation:
        aeroScore < 50
          ? 'Añadir 1-2 sesiones/sem de ARC (RPE 4-6/10) o Threshold Intervals (3-5m, 1:1).'
          : 'Buena base oxidativa para resíntesis de PCr entre movimientos.',
      citation: {
        sourceId: 'book_05_training_for_climbing',
        chapter: 'Ch. 8: ARC & Local Aerobic',
        pages: '399-406',
        rationale: 'La capacidad aeróbica local regenera fosfocreatina durante los reposos en pared.',
      },
    },
    {
      id: 'power_pe',
      label: 'Potencia y fuerza-resistencia',
      score: powerScore,
      status: classify(powerScore),
      measuredValue: powerMeasured,
      referenceTarget: 'Bloque consistente parejo al grado en vía + 4×4 limpios',
      recommendation:
        powerScore < 50
          ? 'Trabajar bloque al límite (3-5 movs) o 4×4 en fases específicas acotadas a 2-3 semanas.'
          : 'Potencia específica en buen nivel respecto al grado en vía.',
      citation: {
        sourceId: 'book_02_beastmaking',
        chapter: 'Ch. 10 & 11: Board & 4x4s',
        pages: '207-214, 230-231',
        rationale: '1-5 movimientos desarrollan fuerza máxima; 5-15 movimientos fuerza-resistencia.',
      },
    },
    {
      id: 'general_strength',
      label: 'Fuerza general y core',
      score: genScore,
      status: classify(genScore),
      measuredValue: genMeasured,
      referenceTarget: 'Peso muerto ≥135%PC · Front Lever ≥15s · Antagonistas 2×/sem',
      recommendation:
        genScore < 50
          ? 'Dedicar 1-2 sesiones/sem a cadena posterior (peso muerto/Nordic), empujes (≤90°) y core sin crunches.'
          : 'Base estructural equilibrada que reduce el riesgo de lesión por sobreuso.',
      citation: {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 5: General & Weight Training',
        pages: '481-515',
        rationale: 'Fuerza general y antagonistas reducen las lesiones totales ~30% y sobreuso ~50%.',
      },
    },
    {
      id: 'mobility_flexibility',
      label: 'Movilidad y elasticidad',
      score: mobScore,
      status: classify(mobScore),
      measuredValue: mobMeasured,
      referenceTarget: 'Test cadera & hombro ≥4/5 · ≥10-15 min diarios post-sesión/aparte',
      recommendation:
        mobScore < 50
          ? 'Integrar Cossack/Frog/Splits (40-60s post-sesión), los 10 estiramientos diarios de Feehally y PNF torácico en días sin escalada.'
          : 'Buen rango articular para pies altos, taloneos y prevención de pinzamientos.',
      citation: {
        sourceId: 'book_01_climbing_bible_technical',
        chapter: 'Ch. 2: Mobility',
        pages: '319-340',
        rationale: 'Movilidad dinámica pre-escalada y estática/PNF post-sesión o en día aparte.',
      },
    },
  ];
}

export function computeTrainingAnalytics(
  plan: MacrocyclePlan,
  profile: ClimberProfile,
  logs: SessionLog[],
  benchmarks: BenchmarkEntry[],
  options?: {
    sends?: ClimbingSendEntry[];
    checkins?: WeeklyCheckIn[];
    protocolos?: ProtocolV2[];
    referenceDate?: string | number;
  }
): TrainingAnalytics {
  const sends = options?.sends ?? [];
  const checkins = options?.checkins ?? [];
  const protocolos = options?.protocolos ?? [];
  const sortedLogs = [...logs].sort((a, b) => a.loggedAt.localeCompare(b.loggedAt));

  // Scope plan-relative metrics (weeklyLoadSeries & adherencePct) strictly to the active plan!
  const planLogs = sortedLogs.filter(
    (l) => !l.planId || l.planId === 'active_plan' || l.planId === plan.id
  );
  const completedPlanLogs = planLogs.filter((l) => l.status !== 'skipped');

  // Weekly load series (strictly scoped to active plan.id)
  const weeklyLoadSeries = plan.microcycles.map((wk) => {
    const wkLogs = completedPlanLogs.filter((l) => l.weekNumber === wk.weekNumber);
    const actualLoad = wkLogs.reduce(
      (sum, l) => sum + (l.srpeLoad ?? l.rpe * l.actualDurationMinutes),
      0
    );
    const maxFingerPain = wkLogs.reduce((m, l) => Math.max(m, l.fingerPain ?? 0), 0);
    const maxJointPain = wkLogs.reduce(
      (m, l) => Math.max(m, l.elbowPain ?? 0, l.shoulderPain ?? 0, l.lowerBackKneePain ?? 0),
      0
    );
    return {
      weekNumber: wk.weekNumber,
      plannedLoad: wk.targetLoad,
      actualLoad: Math.round(actualLoad),
      maxFingerPain,
      maxJointPain,
    };
  });

  // Acute 7d vs Chronic 28d (Foster 2001 & Gabbett 2016) — calendar-based across macrocycles
  const completedLogs = sortedLogs.filter((l) => l.status !== 'skipped');
  const latestLogTime = completedLogs.length
    ? Date.parse(completedLogs[completedLogs.length - 1].loggedAt)
    : Date.now();
  const earliestLogTime = completedLogs.length
    ? Date.parse(completedLogs[0].loggedAt)
    : latestLogTime;
  const explicitRef =
    options?.referenceDate !== undefined
      ? typeof options.referenceDate === 'number'
        ? options.referenceDate
        : Date.parse(options.referenceDate)
      : NaN;
  const anchorTime = Number.isFinite(explicitRef) ? explicitRef : latestLogTime;
  const dayMs = 86_400_000;

  let acuteLoad7d = 0;
  let chronicSum28d = 0;
  for (const l of completedLogs) {
    const t = Date.parse(l.loggedAt);
    if (!Number.isFinite(t)) continue;
    const diffDays = (anchorTime - t) / dayMs;
    if (diffDays < 0) continue;
    const load = l.srpeLoad ?? l.rpe * l.actualDurationMinutes;
    // Strict 7-day (< 7) and 28-day (< 28) windows to prevent 8-day double-counting!
    if (diffDays < 7) acuteLoad7d += load;
    if (diffDays < 28) chronicSum28d += load;
  }

  // Non-deload planned baseline for cold-start dampening (Weeks 1-3)
  const firstFour = plan.microcycles.slice(0, 4);
  const nonDeloadFirstFour = firstFour.filter((w) => !w.isDeload);
  const baselinePool = nonDeloadFirstFour.length > 0 ? nonDeloadFirstFour : firstFour;
  const avgPlannedWeek =
    baselinePool.length > 0
      ? baselinePool.reduce((s, w) => s + w.targetLoad, 0) / baselinePool.length
      : 1000;

  let chronicLoad28d: number;
  if (completedLogs.length === 0) {
    chronicLoad28d = avgPlannedWeek;
  } else {
    const spanDays = Math.max(0, (anchorTime - earliestLogTime) / dayMs);
    if (spanDays < 21) {
      // Cold-start dampening (Weeks 1-3): strictly 1..3 active weeks so W3 (spanDays 14..20.9)
      // never divides 3 weeks of logs by 4 and triggers a false ACWR ~1.38 spike.
      const activeWeeksInWindow = Math.max(1, Math.min(3, Math.floor(spanDays / 7) + 1));
      const missingWeeks = Math.max(0, 4 - activeWeeksInWindow);
      chronicLoad28d = (chronicSum28d + missingWeeks * avgPlannedWeek) / 4;
    } else {
      chronicLoad28d = chronicSum28d > 0 ? chronicSum28d / 4 : avgPlannedWeek * 0.5;
    }
  }
  const acwr = chronicLoad28d > 0 ? Number((acuteLoad7d / chronicLoad28d).toFixed(2)) : 0;

  let acwrZone: TrainingAnalytics['acwrZone'] = 'optimal';
  if (completedLogs.length === 0 || acwr < 0.8) acwrZone = 'underload';
  else if (acwr <= 1.3) acwrZone = 'optimal';
  else if (acwr <= 1.5) acwrZone = 'caution';
  else acwrZone = 'high_risk';

  // External Load sRPE equivalent (hours * 60 min * RPE: low=4, moderate=6.5, high=8; book_01 pp. 517-519)
  const otherSports = profile.externalLoad?.otherSports ?? [];
  const estimatedExternalWeeklyLoad = Math.round(
    otherSports.reduce((sum, s) => {
      const rpeEquiv = s.intensity === 'high' ? 8.0 : s.intensity === 'moderate' ? 6.5 : 4.0;
      return sum + (s.hoursPerWeek || 0) * 60 * rpeEquiv;
    }, 0)
  );
  const systemicAcute7d = acuteLoad7d + estimatedExternalWeeklyLoad;
  const systemicChronic28d = chronicLoad28d + estimatedExternalWeeklyLoad;
  const systemicAcwr =
    completedLogs.length === 0
      ? 0
      : systemicChronic28d > 0
        ? Number((systemicAcute7d / systemicChronic28d).toFixed(2))
        : 0;
  let systemicAcwrZone: NonNullable<TrainingAnalytics['systemicAcwrZone']> = 'optimal';
  if (completedLogs.length === 0 || systemicAcwr < 0.8) systemicAcwrZone = 'underload';
  else if (systemicAcwr <= 1.3) systemicAcwrZone = 'optimal';
  else if (systemicAcwr <= 1.5) systemicAcwrZone = 'caution';
  else systemicAcwrZone = 'high_risk';

  // Adherencia (strictly scoped to active plan!)
  const maxLoggedWeek = completedPlanLogs.reduce((m, l) => Math.max(m, l.weekNumber), 1);
  const activeWeeks = Math.min(plan.microcycles.length, Math.max(1, maxLoggedWeek));
  const plannedSessionsToDate = plan.microcycles
    .slice(0, activeWeeks)
    .reduce((s, w) => s + w.sessions.length, 0);
  const adherencePct =
    plannedSessionsToDate > 0
      ? Math.min(100, Math.round((completedPlanLogs.length / plannedSessionsToDate) * 100))
      : 0;

  // Distribución por dominio (Escalada / Fuerza / Movilidad)
  let climbingMin = 0;
  let strengthMin = 0;
  let mobilityMin = 0;
  for (const l of completedLogs) {
    const mob = l.mobilityMinutes ?? (l.sessionType === 'mobility_recovery' ? l.actualDurationMinutes : 0);
    mobilityMin += mob;
    const rem = Math.max(0, l.actualDurationMinutes - mob);
    if (l.sessionType === 'strength_conditioning') {
      strengthMin += rem;
    } else if (l.sessionType === 'hybrid') {
      climbingMin += Math.round(rem * 0.65);
      strengthMin += Math.round(rem * 0.35);
    } else if (l.sessionType !== 'mobility_recovery') {
      climbingMin += rem;
    }
  }
  const totalMin = climbingMin + strengthMin + mobilityMin;
  const domainMinutes = {
    climbing: climbingMin,
    strength: strengthMin,
    mobility: mobilityMin,
    total: totalMin,
    climbingPct: totalMin > 0 ? Math.round((climbingMin / totalMin) * 100) : 0,
    strengthPct: totalMin > 0 ? Math.round((strengthMin / totalMin) * 100) : 0,
    mobilityPct: totalMin > 0 ? Math.round((mobilityMin / totalMin) * 100) : 0,
  };

  // Perfil de 6 áreas
  const areaProfile = computeSixAreaProfile(profile, sortedLogs, benchmarks);
  const strongAreas = areaProfile.filter((a) => a.status === 'strong').map((a) => a.label);
  const limiterAreas = areaProfile.filter((a) => a.status === 'limiter').map((a) => a.label);

  // Alertas clínicas v2 (8 libros)
  const clinicalFlags: ClinicalFlag[] = [];
  const recentLogs = completedLogs.slice(-4);
  const highPainLogs = recentLogs.filter(
    (l) =>
      l.fingerPain >= 4 ||
      l.elbowPain >= 4 ||
      l.shoulderPain >= 4 ||
      (l.lowerBackKneePain ?? 0) >= 4
  );
  const persistentPainLogs = recentLogs.filter(
    (l) =>
      l.fingerPain >= 3 ||
      l.elbowPain >= 3 ||
      l.shoulderPain >= 3 ||
      (l.lowerBackKneePain ?? 0) >= 3
  );

  // 1. Alerta tendinosa / articular inmediata
  if (highPainLogs.length >= 1 || persistentPainLogs.length >= 2) {
    clinicalFlags.push({
      id: 'tendon_pain_alert',
      severity: 'critical',
      title: 'Alerta tendinosa / articular activa',
      detail: `Se ha registrado dolor ≥3-4/10 en sesiones recientes (dedos/codo/hombro/lumbar-rodilla).`,
      action:
        'Suprimir campus y suspensiones máximas esta semana; sustituir por carga submáxima sin dolor (≤2/10) y técnica.',
      citations: [
        {
          sourceId: 'book_01_climbing_bible_technical',
          chapter: 'Ch. 5: Pain Monitoring',
          pages: '533-534',
          rationale: 'Si el dolor supera línea base a las 24h o va al alza, reducir carga inmediatamente.',
        },
        {
          sourceId: 'ehiogu_2023',
          chapter: 'Pulley Rehab',
          pages: 'DOI 10.1249/JSR.0000000000001107',
          rationale: 'Carga mecánica dosificada sin picos de dolor agudo.',
        },
      ],
    });
  }

  // 2. Regla 24h de Christophersen (Climbing Bible p. 534)
  const failed24hLogs = recentLogs.filter(
    (l) =>
      (l.pain24hFollowUp !== undefined && l.pain24hFollowUp >= 3) ||
      l.painBackToBaseline24h === false
  );
  if (failed24hLogs.length >= 1) {
    const worst24h = failed24hLogs.reduce((m, l) => Math.max(m, l.pain24hFollowUp ?? 0), 0);
    clinicalFlags.push({
      id: 'pain_24h_baseline_alert',
      severity: 'critical',
      title: 'Regla 24h incumplida (dolor no volvió a baseline)',
      detail: `Dolor residual al día siguiente (${worst24h}/10) o sin retorno al baseline en ≤24h en ${failed24hLogs.length} sesión(es) reciente(s).`,
      action:
        'Aplicar descarga inmediata: eliminar alta carga tendinosa (campus/multipresa/bloque límite) y revisar biblioteca/reglas_lesiones.json.',
      citations: [
        {
          sourceId: 'book_01_climbing_bible_technical',
          chapter: 'Ch. 5: Load Management & 24h Pain Rule',
          pages: '523-524, 534',
          rationale: 'El dolor tras entrenar debe regresar a su valor baseline en ≤24h sin tendencia creciente.',
        },
      ],
    });
  }

  // 3. Escala de fatiga A–F (House & Johnston, New Alpinism pp. 95-96)
  const gradedLogs = sortedLogs.filter((l) => l.sessionGrade !== undefined);
  const recentGraded = gradedLogs.slice(-3);
  const hasDF = recentGraded.some((l) => l.sessionGrade === 'D' || l.sessionGrade === 'F');
  const lastTwoGrades = recentGraded.slice(-2).map((l) => l.sessionGrade);
  const hasCPlusD = lastTwoGrades.includes('C') && (lastTwoGrades.includes('D') || lastTwoGrades.includes('F'));
  const threeConsecutiveC =
    recentGraded.length === 3 && recentGraded.every((l) => l.sessionGrade === 'C');

  if (hasDF || hasCPlusD || threeConsecutiveC) {
    const latestGrade = recentGraded[recentGraded.length - 1]?.sessionGrade ?? 'C';
    clinicalFlags.push({
      id: 'fatigue_grade_af_alert',
      severity: hasDF ? 'critical' : 'warning',
      title: `Alerta de fatiga acumulada (Escala A–F: ${recentGraded.map((l) => l.sessionGrade).join(' → ')})`,
      detail: hasDF
        ? `Registrada calificación ${latestGrade} (fatiga alta / sobreentrenamiento temprano).`
        : '3 sesiones consecutivas calificadas como "C" (fatiga persistente).',
      action:
        'PARAR y evaluar inmediatamente: cancelar sesiones al límite, adelantar semana de descarga o tomar 1–3 días de descanso completo.',
      citations: [
        {
          sourceId: 'book_07_new_alpinism',
          chapter: 'Ch. 3: Monitoring Fatigue (A-F Scale)',
          pages: '95-96, 108',
          rationale: '>2 sesiones C seguidas o calificación D/F exigen descarga inmediata antes de sobreentrenamiento.',
        },
      ],
    });
  }

  // 4. Frecuencia cardíaca basal matutina >+10% (House & Johnston pp. 94-95)
  const rhrLogs = sortedLogs.filter((l) => l.morningRhrBpm !== undefined);
  if (rhrLogs.length >= 4) {
    const baselineSamples = rhrLogs.slice(0, -2).map((l) => l.morningRhrBpm!);
    const baselineRhr = baselineSamples.reduce((a, b) => a + b, 0) / baselineSamples.length;
    const lastTwoRhr = rhrLogs.slice(-2).map((l) => l.morningRhrBpm!);
    if (baselineRhr > 0 && lastTwoRhr.every((v) => v > baselineRhr * 1.1)) {
      clinicalFlags.push({
        id: 'morning_rhr_spike_alert',
        severity: 'warning',
        title: `Pulso matutino elevado (+10% sobre baseline ${Math.round(baselineRhr)} bpm)`,
        detail: `Últimas 2 lecturas (${lastTwoRhr.join(' y ')} bpm) superan en >10% tu media basal.`,
        action:
          'Descartar inicio de enfermedad/estrés autonómico; sustituir intensidad por descanso o Z1 suave hasta normalizar RHR.',
        citations: [
          {
            sourceId: 'book_07_new_alpinism',
            chapter: 'Ch. 3: Resting Heart Rate Monitoring',
            pages: '94-95, 97-99',
            rationale: 'RHR matutina >10% sobre baseline durante 2+ días alerta de fatiga simpática o enfermedad.',
          },
        ],
      });
    }
  }

  // 5. Guardrail juvenil <16 años (placas epifisarias)
  const isYouthU16 =
    profile.ageCategory === 'youth_under_16' ||
    (profile.ageYears !== null && profile.ageYears !== undefined && profile.ageYears < 16);
  if (isYouthU16) {
    const anyYouthFingerPain = recentLogs.some((l) => l.fingerPain >= 1);
    clinicalFlags.push({
      id: 'youth_u16_guardrail',
      severity: anyYouthFingerPain ? 'critical' : 'info',
      title: anyYouthFingerPain
        ? 'ALERTA EPIFISARIA (<16 años): dolor digital registrado'
        : 'Protección de placas epifisarias (<16 años activa)',
      detail: anyYouthFingerPain
        ? 'Tolerancia CERO a dolor/inflamación PIP en menores de 16–18 años por riesgo de fractura epifisaria.'
        : 'Bloqueados campus board, double dynos, multipresa lastrada (MAW/MED), full crimp y déficit calórico.',
      action: anyYouthFingerPain
        ? 'CESE ABSOLUTO inmediato de escalada y carga de dedos + derivación médica (radiografía/RMN).'
        : 'Mantener máximo 3–4 días/sem alternando cuerda/bloque, técnica lúdica y 9–10h de sueño.',
      citations: [
        {
          sourceId: 'book_01_climbing_bible_technical',
          chapter: 'Ch. 5: Young Climbers & Epiphyseal Plate Injuries',
          pages: '58, 219-220, 568-571',
          rationale: 'Epífisis abierta hasta ~18 años; dolor PIP exige parón y valoración médica inmediata.',
        },
        {
          sourceId: 'book_03_climbing_bible_practical',
          chapter: 'Ch. 3: Youth Strength & Safety',
          pages: '183, 231-241',
          rationale: 'Campus estrictamente prohibido antes del cierre epifisario.',
        },
        {
          sourceId: 'book_05_training_for_climbing',
          chapter: 'Ch. 10 & 13: Youth Training & Growth Plates',
          pages: '481-492, 574-575, 593-594',
          rationale: 'Prohibir campus, double dynos y multipresa lastrada; sueño 9–10h.',
        },
      ],
    });
  }

  // 6. ACWR spike alert
  if (acwr > 1.35 && completedLogs.length >= 3) {
    clinicalFlags.push({
      id: 'acwr_spike_alert',
      severity: acwr > 1.5 ? 'critical' : 'warning',
      title: `Pico de carga aguda/crónica (ACWR ${acwr})`,
      detail: `La carga de los últimos 7 días (${Math.round(acuteLoad7d)} u.a.) supera el rango óptimo 0.8–1.3 respecto a tu base crónica.`,
      action: 'Recortar volumen un 20–30% o adelantar semana de descarga manteniendo intensidad breve.',
      citations: [
        {
          sourceId: 'gabbett_2016',
          chapter: 'Training-Injury Prevention Paradox',
          pages: 'PMID 26755866 | DOI 10.1136/bjsports-2015-095788',
          rationale: 'ACWR >1.3-1.5 multiplica el riesgo de lesión por sobreuso.',
        },
      ],
    });
  }

  // 7. Mobility deficit flag
  if (completedLogs.length >= 4 && domainMinutes.mobilityPct < 8 && profile.includeMobilityWork) {
    clinicalFlags.push({
      id: 'mobility_deficit_flag',
      severity: 'info',
      title: 'Bajo volumen registrado en movilidad y elasticidad',
      detail: `Solo el ${domainMinutes.mobilityPct}% del tiempo registrado corresponde a movilidad/elasticidad.`,
      action: 'Añadir 10–15 min post-sesión (10 estiramientos Feehally) o 1 sesión semanal de PNF torácico.',
      citations: [
        {
          sourceId: 'book_02_beastmaking',
          chapter: 'Ch. 15: Daily Habit',
          pages: '285-288',
          rationale: '≥10-15 min diarios sostienen rango articular sin interferir en recuperación.',
        },
      ],
    });
  }

  // 8. Check-in semanal v2.1 flags (piel, fatiga A-F, dolor 24h, COROS recuperación/sueño)
  // Sort strictly by recordedAt DESC/ASC (Date.parse) — NEVER weekNumber before recordedAt!
  const sortedCheckIns = [...checkins].sort((a, b) => {
    const am = Date.parse(a.recordedAt);
    const bm = Date.parse(b.recordedAt);
    if (Number.isFinite(am) && Number.isFinite(bm) && am !== bm) return am - bm;
    return a.recordedAt.localeCompare(b.recordedAt) || a.id.localeCompare(b.id);
  });
  const latestCheckIn = sortedCheckIns.length > 0 ? sortedCheckIns[sortedCheckIns.length - 1] : null;

  if (latestCheckIn) {
    if (latestCheckIn.skinCondition1to5 !== undefined && latestCheckIn.skinCondition1to5 <= 2) {
      clinicalFlags.push({
        id: 'checkin_skin_alert',
        severity: 'warning',
        title: `Piel comprometida en Check-In Sem ${latestCheckIn.weekNumber} (${latestCheckIn.skinCondition1to5}/5)`,
        detail:
          'Piel fina o dañada reduce la capacidad de reclutamiento y eleva el riesgo de desgarros/splits en regletas afiladas.',
        action:
          'Priorizar madera/romos/agarre abierto o trabajo de fuerza general/movilidad 48h y cuidado nocturno de piel.',
        citations: [
          {
            sourceId: 'book_02_beastmaking',
            chapter: 'Ch. 4: Skin Care & Board Friction',
            pages: '68-72',
            rationale: 'La piel limita la calidad de las sesiones de fuerza máxima; protegerla antes de abrir grietas.',
          },
        ],
      });
    }

    if (latestCheckIn.overallGradeAF === 'D' || latestCheckIn.overallGradeAF === 'F') {
      clinicalFlags.push({
        id: 'checkin_fatigue_af_alert',
        severity: 'critical',
        title: `Fatiga semanal crítica en Check-In Sem ${latestCheckIn.weekNumber} (Nota ${latestCheckIn.overallGradeAF})`,
        detail: `El balance semanal fue calificado como ${latestCheckIn.overallGradeAF}${latestCheckIn.stressLevel1to5 ? ` (estrés ${latestCheckIn.stressLevel1to5}/5)` : ''}.`,
        action:
          'Adelantar semana de descarga o insertar 2–3 días de descanso completo antes de retomar sesiones al límite.',
        citations: [
          {
            sourceId: 'book_07_new_alpinism',
            chapter: 'Ch. 3: Monitoring Fatigue (A-F Scale)',
            pages: '95-96, 267',
            rationale: 'Calificación D/F en revisión semanal indica sobreentrenamiento temprano o recuperación insuficiente.',
          },
        ],
      });
    }

    if (latestCheckIn.pain24hIssues === true) {
      clinicalFlags.push({
        id: 'checkin_pain_24h_alert',
        severity: 'critical',
        title: `Dolor persistente >24h reportado en Check-In Sem ${latestCheckIn.weekNumber}`,
        detail:
          latestCheckIn.persistentPainNotes ||
          'Se marcaron molestias que no volvieron al baseline en 24h durante la semana.',
        action:
          'Aplicar descarga tendinosa inmediata (suprimir campus, multipresa máxima y bloque límite) hasta 24h sin dolor.',
        citations: [
          {
            sourceId: 'book_01_climbing_bible_technical',
            chapter: 'Ch. 5: Pain Monitoring & 24h Rule',
            pages: '533-534',
            rationale: 'El dolor tras sesión debe volver al baseline en ≤24h sin tendencia creciente.',
          },
        ],
      });
    }

    const corosRecoveryLow =
      latestCheckIn.corosMetrics?.recoveryPct !== undefined &&
      latestCheckIn.corosMetrics.recoveryPct < 50;
    const sleepLow =
      (latestCheckIn.corosMetrics?.avgSleepHours !== undefined &&
        latestCheckIn.corosMetrics.avgSleepHours < 6.5) ||
      (latestCheckIn.sleepAvgHours !== undefined && latestCheckIn.sleepAvgHours < 6.5);

    if (corosRecoveryLow || sleepLow) {
      const details: string[] = [];
      if (corosRecoveryLow) {
        details.push(`recuperación COROS ${latestCheckIn.corosMetrics!.recoveryPct}% (<50%)`);
      }
      if (latestCheckIn.corosMetrics?.avgSleepHours !== undefined && latestCheckIn.corosMetrics.avgSleepHours < 6.5) {
        details.push(`sueño COROS ${latestCheckIn.corosMetrics.avgSleepHours}h`);
      } else if (latestCheckIn.sleepAvgHours !== undefined && latestCheckIn.sleepAvgHours < 6.5) {
        details.push(`sueño medio ${latestCheckIn.sleepAvgHours}h (<6.5h)`);
      }
      clinicalFlags.push({
        id: 'checkin_coros_recovery_alert',
        severity: 'warning',
        title: `Recuperación autonómica baja en Check-In Sem ${latestCheckIn.weekNumber}`,
        detail: `Métricas de recuperación comprometidas: ${details.join(' · ')}.`,
        action:
          'Recortar 1–2 series de los bloques más exigentes, priorizar ≥7.5–8h de sueño y mantener intensidad aeróbica suave.',
        citations: [
          {
            sourceId: 'book_07_new_alpinism',
            chapter: 'Ch. 3: Sleep, HRV & Recovery Monitoring',
            pages: '94-99',
            rationale: 'Recuperación baja o déficit de sueño elevan la carga interna real y el riesgo de sobreuso.',
          },
        ],
      });
    }
  }

  const pyramidRefDate =
    options?.referenceDate !== undefined
      ? typeof options.referenceDate === 'string'
        ? options.referenceDate
        : new Date(options.referenceDate).toISOString().slice(0, 10)
      : undefined;
  const pyramidDiagnostics = computePyramidDiagnostics(sends, profile, {
    windowMonths: 12,
    referenceDate: pyramidRefDate,
  });
  const progressionReport = computeProgressionReport(
    plan,
    sortedLogs,
    protocolos,
    profile.bodyWeightKg ?? 70,
    options?.referenceDate ?? anchorTime
  );

  // External Load Summary (bike commuting, ski touring, other sports)
  const totalHoursPerWeek = Number(
    otherSports.reduce((sum, s) => sum + (s.hoursPerWeek || 0), 0).toFixed(1)
  );
  const weightedLoadHours = Number(
    otherSports
      .reduce(
        (sum, s) =>
          sum + (s.hoursPerWeek || 0) * (s.intensity === 'high' ? 1.5 : s.intensity === 'moderate' ? 1.0 : 0.5),
        0
      )
      .toFixed(1)
  );
  const loadLevel: 'low' | 'moderate' | 'high' =
    totalHoursPerWeek >= 6 || weightedLoadHours >= 5
      ? 'high'
      : totalHoursPerWeek >= 3 || weightedLoadHours >= 2.5
        ? 'moderate'
        : 'low';
  const externalLoadSummary = {
    totalHoursPerWeek,
    weightedLoadHours,
    estimatedWeeklyLoadUa: estimatedExternalWeeklyLoad,
    loadLevel,
    sports: otherSports.map((s) => ({
      name: s.name,
      hoursPerWeek: s.hoursPerWeek,
      intensity: s.intensity,
    })),
    advice:
      loadLevel === 'high'
        ? `Carga externa elevada (${totalHoursPerWeek}h/sem en otros deportes): evita fuerza de pierna al fallo, prioriza sueño ≥7.5–8h y recorta 15–20% el volumen de piernas tras salidas largas.`
        : loadLevel === 'moderate'
          ? `Carga externa moderada (${totalHoursPerWeek}h/sem): mantén fuerza general sin fallo (RIR 2–3) y vigila fatiga acumulada semanal.`
          : otherSports.length > 0
            ? `Carga externa baja (${totalHoursPerWeek}h/sem): compatible sin ajustes adicionales.`
            : 'Sin carga deportiva externa registrada.',
  };

  // Evolución de benchmarks (todos los 21 tipos v2)
  const benchmarkDeltas: TrainingAnalytics['benchmarkDeltas'] = [];
  const benchmarkHistoryByType: TrainingAnalytics['benchmarkHistoryByType'] = {};
  for (const type of Object.keys(BENCHMARK_META) as BenchmarkTestType[]) {
    const entries = benchmarks
      .filter((b) => b.testType === type)
      .sort((a, b) => a.recordedAt.localeCompare(b.recordedAt));
    if (entries.length > 0) {
      benchmarkHistoryByType[type] = entries.map((e) => ({
        date: e.recordedAt.slice(0, 10),
        value: e.value,
      }));
      const initialValue = entries[0].value;
      const latestValue = entries[entries.length - 1].value;
      benchmarkDeltas.push({
        testType: type,
        label: BENCHMARK_META[type].label,
        unit: BENCHMARK_META[type].unit,
        initialValue,
        latestValue,
        delta: Number((latestValue - initialValue).toFixed(2)),
        count: entries.length,
      });
    }
  }

  // Serie ACWR semanal + dolor tendinoso
  const acwrSeries = weeklyLoadSeries.map((wk, idx) => {
    const window4 = weeklyLoadSeries.slice(Math.max(0, idx - 3), idx + 1);
    const chronic =
      window4.reduce((s, w) => s + (w.actualLoad > 0 ? w.actualLoad : w.plannedLoad), 0) /
      Math.max(1, window4.length);
    const acwrVal = chronic > 0 && wk.actualLoad > 0 ? Number((wk.actualLoad / chronic).toFixed(2)) : 0;
    return {
      weekNumber: wk.weekNumber,
      acwr: acwrVal,
      acuteLoad: wk.actualLoad,
      chronicLoad: Math.round(chronic),
      maxFingerPain: wk.maxFingerPain,
      maxJointPain: wk.maxJointPain,
    };
  });

  // Serie de cargas en multipresa
  const fingerLoadSeries = completedLogs
    .filter((l) => l.addedWeightKg !== undefined || l.edgeSizeMm !== undefined)
    .map((l) => ({
      date: l.loggedAt.slice(0, 10),
      addedWeightKg: l.addedWeightKg ?? 0,
      edgeSizeMm: l.edgeSizeMm ?? 20,
      rpe: l.rpe,
    }));

  return {
    acuteLoad7d: Math.round(acuteLoad7d),
    chronicLoad28d: Math.round(chronicLoad28d),
    acwr,
    acwrZone,
    systemicAcwr,
    systemicAcwrZone,
    estimatedExternalWeeklyLoad,
    adherencePct,
    completedSessions: completedPlanLogs.length,
    plannedSessionsToDate,
    domainMinutes,
    weeklyLoadSeries,
    acwrSeries,
    fingerLoadSeries,
    benchmarkHistoryByType,
    areaProfile,
    strongAreas,
    limiterAreas,
    clinicalFlags,
    benchmarkDeltas,
    pyramidDiagnostics,
    progressionByProtocol: progressionReport.byProtocol,
    latestCheckIn,
    externalLoadSummary,
  };
}

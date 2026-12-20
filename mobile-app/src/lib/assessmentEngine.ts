import type {
  AssessmentAreaId,
  ExerciseItem,
  ProgressionLevelCode,
  UserBenchmarksState,
} from '../types.ts';
import { getRoutineSubcategory, type CrimpdRoutineDef } from './crimpdLibrary.ts';
import { FONT_GRADES, FRENCH_GRADES } from './loadCalculator.ts';

export interface AreaAssessmentDetail {
  area: AssessmentAreaId;
  label: string;
  level: ProgressionLevelCode;
  tested: boolean;
  metricSummary: string;
  rationale: string;
  citation: string;
}

export interface SafetyPrerequisites {
  allowMaxWeightedHangs: boolean;
  allowWeightedPullups: boolean;
  allowCampusBoard: boolean;
  allowOneArmProgressions: boolean;
  isYouthUnder16: boolean;
  isMasterOver50: boolean;
  warnings: Array<{
    id: string;
    title: string;
    detail: string;
    citation: string;
  }>;
}

export interface AssessmentReport {
  isCalibrated: boolean;
  completedAt?: string;
  overallLevel: ProgressionLevelCode;
  areas: Record<AssessmentAreaId, AreaAssessmentDetail>;
  prerequisites: SafetyPrerequisites;
  weakestArea: AssessmentAreaId;
  strongestArea: AssessmentAreaId;
  diagnosticNote: string;
  strengthZonesSummary: string; // González-Badillo VL/%1RM summary (Consuegra p. 173)
  aerobicVolumeSummary: string; // Consuegra p. 163
}

const LEVEL_SCORE: Record<ProgressionLevelCode, number> = { A: 1, B: 2, C: 3 };

export function levelToLabel(level: ProgressionLevelCode): string {
  if (level === 'A') return 'Base (A)';
  if (level === 'B') return 'Intermedio (B)';
  return 'Avanzado (C)';
}

/**
 * Estima % PC en suspensión 20 mm (7 s) cuando el usuario realiza un test sin lastre
 * (López-Rivera 2014d en Consuegra p. 123; Hörst pp. 351-352).
 */
export function estimateFingerPctFromContinuous(
  method: 'continuous_20mm' | 'continuous_14mm',
  seconds: number
): number {
  const s = Math.max(5, Math.min(180, seconds));
  if (method === 'continuous_14mm') {
    // 0-30s Bajo (~108-124%), 30-50s Medio (~125-144%), 50+s Alto (~145-165%)
    if (s <= 30) return Math.round(104 + (s / 30) * 20);
    if (s <= 50) return Math.round(124 + ((s - 30) / 20) * 21);
    return Math.min(170, Math.round(145 + ((s - 50) / 40) * 20));
  }
  // 20mm continuo (Hörst Zlagboard: <35s puerta López-Rivera, ~45s medio, 60-90s avanzado, >90s élite)
  if (s < 35) return Math.round(102 + (s / 35) * 18);
  if (s <= 60) return Math.round(120 + ((s - 35) / 25) * 24);
  if (s <= 90) return Math.round(144 + ((s - 60) / 30) * 16);
  return Math.min(175, Math.round(160 + ((s - 90) / 40) * 15));
}

/**
 * Estima 1RM de dominada lastrada (% PC) desde repeticiones máximas con peso corporal
 * (Brzycki + referencias Consuegra p. 133-134 y Hörst p. 411).
 */
export function estimatePullPctFromBwPullups(reps: number): number {
  const r = Math.max(0, Math.min(40, reps));
  if (r === 0) return 92; // Protocolo excéntrico (Consuegra p. 133)
  if (r <= 10) return Math.round(100 + r * 2.8); // 10 reps ≈ 128%
  if (r <= 20) return Math.round(128 + (r - 10) * 2.7); // 20 reps ≈ 155%
  return Math.min(185, Math.round(155 + (r - 20) * 1.5));
}

function getGradeIndex(grade: string | undefined, scale: 'french' | 'font'): number {
  if (!grade) return -1;
  const list = scale === 'french' ? FRENCH_GRADES : FONT_GRADES;
  const norm = scale === 'french' ? grade.trim().toLowerCase() : grade.trim().toUpperCase();
  return list.indexOf(norm);
}

export function evaluateUserAssessment(user: UserBenchmarksState): AssessmentReport {
  const a = user.assessment || {};
  const isCalibrated = Boolean(a.completedAt);
  const age =
    typeof a.ageYears === 'number'
      ? a.ageYears
      : typeof user.ageYears === 'number'
        ? user.ageYears
        : undefined;
  const years = a.yearsClimbing;

  const isYouthUnder16 =
    (typeof age === 'number' && age < 16) ||
    (typeof age !== 'number' && user.ageCategory === 'youth_under_16') ||
    user.activeInjuries.includes('youth_epiphysis_growth_plate');
  const isMasterOver50 =
    (typeof age === 'number' && age >= 50) ||
    (typeof age !== 'number' && user.ageCategory === 'masters_50_plus');

  // --- 1. DEDOS ---
  let fingerLevel: ProgressionLevelCode = 'B';
  let fingerMetric = `${user.maxHang20mmPctBw}% PC (20 mm · 7 s)`;
  let fingerRationale = '';
  let fingerCitation = 'Consuegra pp. 123–126 · Hörst pp. 351–352 · Crimpd/Lattice';
  const fingerTested = Boolean(
    a.completedAt &&
      (a.fingerTestMethod ||
        typeof a.maxHang20mmContinuousSec === 'number' ||
        typeof a.maxHang14mmContinuousSec === 'number')
  );

  if (a.fingerTestMethod === 'continuous_14mm' && typeof a.maxHang14mmContinuousSec === 'number') {
    const sec = a.maxHang14mmContinuousSec;
    fingerMetric = `${sec} s en 14 mm PC (est. ${user.maxHang20mmPctBw}% PC)`;
    if (sec < 30) {
      fingerLevel = 'A';
      fingerRationale = '0–30 s en 14 mm: nivel Bajo según baremo López-Rivera (2014d).';
    } else if (sec <= 50) {
      fingerLevel = 'B';
      fingerRationale = '30–50 s en 14 mm: nivel Medio según baremo López-Rivera (2014d).';
    } else {
      fingerLevel = 'C';
      fingerRationale = '>50 s en 14 mm: nivel Alto según baremo López-Rivera (2014d).';
    }
    fingerCitation = 'Consuegra p. 123 (López-Rivera 2014d)';
  } else if (
    a.fingerTestMethod === 'continuous_20mm' &&
    typeof a.maxHang20mmContinuousSec === 'number'
  ) {
    const sec = a.maxHang20mmContinuousSec;
    fingerMetric = `${sec} s en 20 mm PC (est. ${user.maxHang20mmPctBw}% PC)`;
    if (sec < 45) {
      fingerLevel = 'A';
      fingerRationale =
        sec < 35
          ? '<35 s en 20 mm: por debajo de la puerta de seguridad para Max Hangs lastrados.'
          : '35–44 s en 20 mm: base en consolidación (referencia Hörst: ~45 s nivel intermedio).';
    } else if (sec <= 60) {
      fingerLevel = 'B';
      fingerRationale = '45–60 s en 20 mm: nivel Intermedio / Consolidado (Hörst Zlagboard).';
    } else {
      fingerLevel = 'C';
      fingerRationale =
        sec > 90
          ? '>90 s en 20 mm: rendimiento Élite (Hörst p. 352).'
          : '60–90 s en 20 mm: nivel Avanzado (Hörst p. 352).';
    }
    fingerCitation = 'Hörst pp. 351–352 · Consuegra p. 126';
  } else {
    const pct = user.maxHang20mmPctBw;
    if (pct < 125) {
      fingerLevel = 'A';
      fingerRationale = '<125% PC en 20 mm (7 s): priorizar adaptación tendinosa y 80–85%.';
    } else if (pct <= 145) {
      fingerLevel = 'B';
      fingerRationale = '125–145% PC en 20 mm (7 s): rango óptimo para Max Hangs 85–90% y Repeaters.';
    } else {
      fingerLevel = 'C';
      fingerRationale = '>145% PC en 20 mm (7 s): apto para 90–95%, regletas mínimas y 1 brazo.';
    }
  }

  // Puerta de seguridad López-Rivera (Consuegra p. 126)
  const failsExperienceGate = typeof years === 'number' && years < 2;
  const fails20mmGate =
    typeof a.maxHang20mmContinuousSec === 'number' && a.maxHang20mmContinuousSec < 35;
  const allowMaxWeightedHangs = !isYouthUnder16 && !failsExperienceGate && !fails20mmGate;
  if (!allowMaxWeightedHangs) {
    fingerLevel = 'A';
    fingerRationale = isYouthUnder16
      ? 'Menor de 16 años: protección de placas epifisarias (deadhangs suaves 15–20 s con 3–5 s margen, sin lastre pesado).'
      : failsExperienceGate
        ? '<2 años de entrenamiento sistemático: puerta de seguridad López-Rivera activa → Nivel A (regleta ≥20–24 mm sin lastre).'
        : '<35 s en 20 mm PC: consolidar base tendinosa en Nivel A antes de Max Hangs lastrados.';
  }

  // --- 2. TRACCIÓN ---
  let pullLevel: ProgressionLevelCode = 'B';
  let pullMetric = `${user.weightedPullupPctBw}% PC (1RM)`;
  let pullRationale = '';
  const pullCitation = 'Consuegra pp. 128–134, 173 · Hörst pp. 410–415 · Feehally p. 242';
  const pullTested = Boolean(a.completedAt && (a.pullTestMethod || typeof a.maxBwPullups === 'number'));
  const estBwPullups =
    typeof a.maxBwPullups === 'number'
      ? a.maxBwPullups
      : user.weightedPullupPctBw < 105
        ? 2
        : user.weightedPullupPctBw < 125
          ? 7
          : user.weightedPullupPctBw <= 148
            ? 14
            : 20;

  if (typeof a.maxBwPullups === 'number' && a.pullTestMethod === 'max_bw_pullups') {
    pullMetric = `${a.maxBwPullups} dominadas PC (est. ${user.weightedPullupPctBw}% 1RM)`;
  }

  if (user.weightedPullupPctBw < 125 || estBwPullups < 10) {
    pullLevel = 'A';
    pullRationale =
      estBwPullups < 1
        ? 'Sin dominada estricta: usar excéntricas controladas de 3–9 s sin gomas (Consuegra p. 133).'
        : '<125% PC o <10 dominadas: construir base de tracción (55–70% 1RM, VL 10–20%) antes de campus o lastre alto.';
  } else if (user.weightedPullupPctBw <= 150 && estBwPullups < 20) {
    pullLevel = 'B';
    pullRationale = '125–150% PC (10–18 dominadas): apto para lastradas 85–90% VL20 y bloqueos.';
  } else {
    pullLevel = 'C';
    pullRationale = '>150% PC (o ≥20 dominadas): apto para 90–100% 1–2 reps, campus y progresiones a 1 brazo.';
  }

  const allowWeightedPullups = estBwPullups >= 8 || user.weightedPullupPctBw >= 122;
  const allowCampusBoard = !isYouthUnder16 && !failsExperienceGate && estBwPullups >= 10;
  const allowOneArmProgressions =
    !isYouthUnder16 &&
    !isMasterOver50 &&
    (user.weightedPullupPctBw >= 150 ||
      (typeof a.maxBwPullups === 'number' && a.maxBwPullups >= 20) ||
      (typeof a.twoHandLockoffSec === 'number' && a.twoHandLockoffSec >= 30));

  // --- 3. RESISTENCIA ---
  let enduranceLevel: ProgressionLevelCode = 'B';
  let enduranceMetric = `Vía ${user.currentRouteGrade} · Bloque ${user.currentBoulderGrade}`;
  let enduranceRationale = '';
  let enduranceCitation = 'Hague & Hunter pp. 243–258, 297–298 · Consuegra pp. 161–163';
  const enduranceTested = Boolean(
    a.completedAt &&
      (a.continuous20MinRouteGrade ||
        a.fourByFourBoulderGrade ||
        typeof a.peTestReps60Pct === 'number' ||
        typeof a.maxHang20mmContinuousSec === 'number')
  );

  const routeIdx = getGradeIndex(user.currentRouteGrade, 'french');
  const contIdx = getGradeIndex(a.continuous20MinRouteGrade, 'french');
  const boulderIdx = getGradeIndex(user.currentBoulderGrade, 'font');
  const fourByFourIdx = getGradeIndex(a.fourByFourBoulderGrade, 'font');

  let aerobicWeaknessFlag = false;
  let anaerobicWeaknessFlag = false;

  if (routeIdx >= 0 && contIdx >= 0) {
    const gap = Math.max(0, routeIdx - contIdx);
    enduranceMetric = `20 min continuo en ${a.continuous20MinRouteGrade} (brecha ${gap} subgrados vs ${user.currentRouteGrade})`;
    // 2.5 grados numéricos ≈ 6-7 pasos en escala francesa
    if (gap > 8) {
      enduranceLevel = 'A';
      aerobicWeaknessFlag = true;
      enduranceRationale =
        'Brecha >2,5 grados respecto a tu techo en vía: debilidad aeróbica. Prioriza ARC hasta 45 min antes de subir grado (Hague p. 246).';
    } else if (gap >= 6) {
      enduranceLevel = 'B';
      enduranceRationale =
        'Brecha aeróbica en rango normal (~2,5 grados): volumen objetivo 15–30 min (Consuegra p. 163).';
    } else {
      enduranceLevel = 'C';
      enduranceRationale =
        'Brecha <2,5 grados: fortaleza aeróbica relativa; apto para intervalos de umbral y AeroPow avanzado.';
    }
  } else if (typeof a.peTestReps60Pct === 'number') {
    const reps = a.peTestReps60Pct;
    enduranceMetric = `${reps} reps en Test PE 60% (7:3)`;
    if (reps < 12) {
      enduranceLevel = 'A';
      enduranceRationale = '<12 reps al 60% (7:3): construir capacidad aeróbica/anaeróbica en Nivel A (repeaters 10:5).';
    } else if (reps <= 20) {
      enduranceLevel = 'B';
      enduranceRationale = '12–20 reps al 60% (7:3): nivel Intermedio en fuerza-resistencia.';
    } else {
      enduranceLevel = 'C';
      enduranceRationale = '>20 reps al 60% (7:3): alta tolerancia láctica → Nivel C (7:3 avanzado).';
    }
    enduranceCitation = 'Crimpd PE 60% · Consuegra p. 171 · Feehally pp. 228–232';
  } else if (boulderIdx >= 0 && fourByFourIdx >= 0) {
    const gap = Math.max(0, boulderIdx - fourByFourIdx);
    enduranceMetric = `4×4 en ${a.fourByFourBoulderGrade} (brecha ${gap} subgrados vs ${user.currentBoulderGrade})`;
    if (gap > 7) {
      enduranceLevel = 'A';
      anaerobicWeaknessFlag = true;
      enduranceRationale =
        'Test 4×4 más de 4 grados por debajo de tu bloque máx.: prioriza base anaeróbica en Nivel A.';
    } else if (gap >= 4) {
      enduranceLevel = 'B';
      enduranceRationale = 'Test 4×4 en rango esperado (3–4 grados bajo bloque máx.): Nivel B.';
    } else {
      enduranceLevel = 'C';
      enduranceRationale = 'Excelente tolerancia 4×4 (<3 grados bajo máx.): apto para Nivel C y 6×8.';
    }
  } else if (typeof a.maxHang20mmContinuousSec === 'number') {
    const sec = a.maxHang20mmContinuousSec;
    enduranceMetric = `${sec} s continuo en 20 mm`;
    enduranceLevel = sec < 45 ? 'A' : sec <= 60 ? 'B' : 'C';
    enduranceRationale =
      sec < 45
        ? '<45 s en 20 mm continuo: construir base local (8–12 min aeróbico, Consuegra p. 163).'
        : sec <= 60
          ? '45–60 s en 20 mm continuo: resistencia local intermedia (15–30 min).'
          : '>60 s en 20 mm continuo: alta resistencia local (>40 min / 7:3 avanzado).';
    enduranceCitation = 'Hörst pp. 351–352 · Consuegra p. 163';
  } else {
    // Estimación inicial por grado de vía
    enduranceLevel = routeIdx >= 0 && routeIdx <= 7 ? 'A' : routeIdx >= 13 ? 'C' : 'B';
    enduranceRationale =
      'Estimado por tu grado actual de vía. Haz el test de 20 min continuo o PE 60% para calibrarlo con precisión.';
  }

  if (boulderIdx >= 0 && fourByFourIdx >= 0 && boulderIdx - fourByFourIdx > 7) {
    anaerobicWeaknessFlag = true;
  }

  // --- 4. CORE ---
  let coreLevel: ProgressionLevelCode = 'B';
  let coreMetric = 'Sin testar (estimado)';
  let coreRationale = 'Haz el test Hollow Body o tu etapa de Front Lever para calibrar el nivel exacto.';
  const coreCitation = 'CB3 pp. 184–185 · Crimpd Hollow Body · House & Johnston pp. 232–245';
  const coreTested = Boolean(
    a.completedAt && (typeof a.hollowBodySec === 'number' || Boolean(a.frontLeverStage))
  );

  if (typeof a.hollowBodySec === 'number') {
    const sec = a.hollowBodySec;
    coreMetric = `${sec} s en Hollow Body`;
    if (sec < 60) {
      coreLevel = 'A';
      coreRationale = '<60 s en Hollow Body: priorizar control pélvico y tensión básica (Nivel A).';
    } else if (sec <= 105) {
      coreLevel = 'B';
      coreRationale = '60–105 s en Hollow Body: base sólida para Extended Core y wipers (Nivel B).';
    } else {
      coreLevel = 'C';
      coreRationale = '>105 s (cerca del estándar 120 s): apto para Front Lever y core avanzado (Nivel C).';
    }
  }
  if (a.frontLeverStage) {
    const flScore: Record<NonNullable<typeof a.frontLeverStage>, ProgressionLevelCode> = {
      none: 'A',
      quarter: 'A',
      tuck: 'B',
      one_leg: 'C',
      full: 'C',
    };
    const flLevel = flScore[a.frontLeverStage];
    const flLabels: Record<NonNullable<typeof a.frontLeverStage>, string> = {
      none: 'Sin Front Lever',
      quarter: 'Quarter Front Lever',
      tuck: 'Tuck / Half Front Lever',
      one_leg: 'One-Leg Front Lever',
      full: 'Full Front Lever',
    };
    if (typeof a.hollowBodySec === 'number') {
      coreMetric = `${a.hollowBodySec} s Hollow · ${flLabels[a.frontLeverStage]}`;
      // Tomar el promedio redondeado hacia el más exigente si ya controla Tuck/One-Leg
      const avg = (LEVEL_SCORE[coreLevel] + LEVEL_SCORE[flLevel]) / 2;
      coreLevel = avg < 1.5 ? 'A' : avg < 2.5 ? 'B' : 'C';
    } else {
      coreMetric = flLabels[a.frontLeverStage];
      coreLevel = flLevel;
      coreRationale =
        flLevel === 'A'
          ? 'Regla CB3 p. 184: consolida 15 s limpios en Quarter/Tuck antes de subir nivel.'
          : flLevel === 'B'
            ? 'Tuck Front Lever: al aguantar 15 s limpios, pasa a One-Leg (CB3 p. 184).'
            : 'Control avanzado en barra: apto para progresiones Nivel C.';
    }
  } else if (!coreTested) {
    coreLevel = pullLevel === 'A' ? 'A' : 'B';
  }

  // --- 5. MOVILIDAD ---
  let mobLevel: ProgressionLevelCode = 'B';
  let mobMetric = 'Sin testar (estimado)';
  let mobRationale = 'Comprueba hombro supino (CB1 p. 334), sentadilla profunda (BM p. 292) y apertura de cadera.';
  const mobCitation = 'CB1 p. 334 · Feehally pp. 281–292 · Consuegra p. 198';
  const mobTested = Boolean(
    a.completedAt &&
      (typeof a.shoulderOverheadPass === 'boolean' ||
        typeof a.deepSquatPass === 'boolean' ||
        Boolean(a.hipMobilityLevel))
  );

  if (mobTested) {
    const checks: number[] = [];
    const parts: string[] = [];
    if (typeof a.shoulderOverheadPass === 'boolean') {
      checks.push(a.shoulderOverheadPass ? 3 : 1);
      parts.push(a.shoulderOverheadPass ? 'Hombro OK' : 'Hombro limitado');
    }
    if (typeof a.deepSquatPass === 'boolean') {
      checks.push(a.deepSquatPass ? 3 : 1);
      parts.push(a.deepSquatPass ? 'Sentadilla OK' : 'Sentadilla limitada');
    }
    if (a.hipMobilityLevel) {
      checks.push(LEVEL_SCORE[a.hipMobilityLevel]);
      parts.push(`Cadera ${a.hipMobilityLevel}`);
    }
    mobMetric = parts.join(' · ');
    const avg = checks.reduce((s, v) => s + v, 0) / Math.max(1, checks.length);
    if (avg < 1.7) {
      mobLevel = 'A';
      mobRationale = 'Restricción en cadera/hombro/tobillo: priorizar movilidad básica y 10–15 min diarios (Nivel A).';
    } else if (avg < 2.6) {
      mobLevel = 'B';
      mobRationale = 'Movilidad funcional intermedia: combinar movilidad dinámica pre-sesión y estática/PNF post (Nivel B).';
    } else {
      mobLevel = 'C';
      mobRationale = 'Buen rango activo y pasivo: apto para PNF CRAC y rangos extremos (Nivel C).';
    }
  }

  const areas: Record<AssessmentAreaId, AreaAssessmentDetail> = {
    fingers: {
      area: 'fingers',
      label: 'Dedos',
      level: fingerLevel,
      tested: fingerTested,
      metricSummary: fingerMetric,
      rationale: fingerRationale,
      citation: fingerCitation,
    },
    pull: {
      area: 'pull',
      label: 'Tracción',
      level: pullLevel,
      tested: pullTested,
      metricSummary: pullMetric,
      rationale: pullRationale,
      citation: pullCitation,
    },
    endurance: {
      area: 'endurance',
      label: 'Resistencia',
      level: enduranceLevel,
      tested: enduranceTested,
      metricSummary: enduranceMetric,
      rationale: enduranceRationale,
      citation: enduranceCitation,
    },
    core: {
      area: 'core',
      label: 'Core',
      level: coreLevel,
      tested: coreTested,
      metricSummary: coreMetric,
      rationale: coreRationale,
      citation: coreCitation,
    },
    mobility: {
      area: 'mobility',
      label: 'Movilidad',
      level: mobLevel,
      tested: mobTested,
      metricSummary: mobMetric,
      rationale: mobRationale,
      citation: mobCitation,
    },
  };

  // Nivel global (promedio ponderado: dedos y tracción pesan más en escalada)
  const weightedAvg =
    (LEVEL_SCORE[fingerLevel] * 2 +
      LEVEL_SCORE[pullLevel] * 1.5 +
      LEVEL_SCORE[enduranceLevel] * 1.5 +
      LEVEL_SCORE[coreLevel] +
      LEVEL_SCORE[mobLevel]) /
    7;
  const overallLevel: ProgressionLevelCode =
    weightedAvg < 1.6 ? 'A' : weightedAvg < 2.45 ? 'B' : 'C';

  // Área más débil y más fuerte
  const areaOrder: AssessmentAreaId[] = ['fingers', 'pull', 'endurance', 'core', 'mobility'];
  let weakestArea: AssessmentAreaId = 'fingers';
  let strongestArea: AssessmentAreaId = 'fingers';
  for (const id of areaOrder) {
    if (LEVEL_SCORE[areas[id].level] < LEVEL_SCORE[areas[weakestArea].level]) {
      weakestArea = id;
    }
    if (LEVEL_SCORE[areas[id].level] > LEVEL_SCORE[areas[strongestArea].level]) {
      strongestArea = id;
    }
  }
  if (aerobicWeaknessFlag || anaerobicWeaknessFlag) {
    weakestArea = 'endurance';
  }

  // Avisos de prerrequisitos de seguridad
  const warnings: SafetyPrerequisites['warnings'] = [];
  if (isYouthUnder16) {
    warnings.push({
      id: 'youth_epiphyseal',
      title: 'Protección juvenil (<16 años)',
      detail:
        'Evita Campus Board, double dynos y lastres máximos por cierre epifisario. Si usas multipresa, haz suspensiones controladas de 15–20 s con 3–5 s de margen en cantos cómodos.',
      citation: 'CB3 pp. 241–243 · Hörst pp. 592–595',
    });
  }
  if (isMasterOver50) {
    warnings.push({
      id: 'master_over_50',
      title: 'Criterio +50 años (Hörst)',
      detail:
        'Calentamiento obligatorio de ≥30 min. Prioriza fuerza controlada sobre campus muy dinámico, lanzamientos extremos o bloqueos a 1 brazo.',
      citation: 'Hörst pp. 479–481',
    });
  }
  if (!allowMaxWeightedHangs && !isYouthUnder16) {
    warnings.push({
      id: 'lopez_rivera_finger_gate',
      title: 'Puerta de seguridad en Dedos (Nivel A)',
      detail:
        'Con <2 años entrenando o <35 s en 20 mm, evita Max Hangs lastrados y Min-Edge. Construye fuerza en muro o regleta ≥20–24 mm sin lastre.',
      citation: 'Consuegra p. 126 (López-Rivera 2011/2018)',
    });
  }
  if (!allowCampusBoard && !isYouthUnder16) {
    warnings.push({
      id: 'campus_pull_gate',
      title: 'Prerrequisito de Campus Board pendiente',
      detail:
        'Se recomienda dominar ≥10 dominadas estrictas y ≥2 años de base antes de entrenar en Campus sin pies.',
      citation: 'Feehally p. 242 · Hörst p. 379',
    });
  }

  let diagnosticNote = '';
  if (!isCalibrated) {
    diagnosticNote =
      'Niveles estimados con valores de ejemplo. Completa los 5 pasos del Test de Nivel para calibrar automáticamente tus niveles A / B / C y tus kg reales.';
  } else if (aerobicWeaknessFlag) {
    diagnosticNote =
      'Cuello de botella principal: Resistencia aeróbica (brecha >2,5 grados en 20 min). Prioriza 2×/sem de ARC hasta completar 45 min antes de subir grado.';
  } else if (anaerobicWeaknessFlag) {
    diagnosticNote =
      'Cuello de botella principal: Capacidad anaeróbica (4×4 muy por debajo de tu bloque máx.). Prioriza rutinas de Power Endurance Nivel A/B (máx. 2×/sem).';
  } else if (LEVEL_SCORE[areas[weakestArea].level] < LEVEL_SCORE[areas[strongestArea].level]) {
    diagnosticNote = `Prioridad recomendada (regla 70/30): reforzar ${areas[weakestArea].label} (${levelToLabel(areas[weakestArea].level)}) manteniendo tu fortaleza en ${areas[strongestArea].label} (${levelToLabel(areas[strongestArea].level)}).`;
  } else {
    diagnosticNote = `Perfil equilibrado en ${levelToLabel(overallLevel)} en las 5 áreas. Puedes alternar ciclos de fuerza y resistencia según tu objetivo.`;
  }

  const strengthZonesSummary =
    overallLevel === 'A'
      ? '55–70% 1RM · Pérdida velocidad 10–20% (González-Badillo / Consuegra p. 173)'
      : overallLevel === 'B'
        ? '57–80% 1RM (85–90% tracción) · VL 10–25% (Consuegra p. 173)'
        : '60–90% 1RM (90–100% tracción máx) · VL 15–25% (Consuegra p. 173)';

  const aerobicVolumeSummary =
    enduranceLevel === 'A'
      ? '8–12 min continuos/intermitentes en bomba 1–2/5 (Consuegra p. 163)'
      : enduranceLevel === 'B'
        ? '15–30 min continuos en bomba 1–2/5 (Consuegra p. 163)'
        : '>40 min continuos (hasta 60 min multi-largo) en bomba 1–2/5 (Consuegra p. 163)';

  return {
    isCalibrated,
    completedAt: a.completedAt,
    overallLevel,
    areas,
    prerequisites: {
      allowMaxWeightedHangs,
      allowWeightedPullups,
      allowCampusBoard,
      allowOneArmProgressions,
      isYouthUnder16,
      isMasterOver50,
      warnings,
    },
    weakestArea,
    strongestArea,
    diagnosticNote,
    strengthZonesSummary,
    aerobicVolumeSummary,
  };
}

export function inferRoutineAssessmentArea(
  routine: CrimpdRoutineDef,
  exercisesById?: Map<string, ExerciseItem>
): AssessmentAreaId {
  const sub = getRoutineSubcategory(routine);
  if (sub === 'finger_strength') return 'fingers';
  if (sub === 'core') return 'core';
  if (sub === 'flexibility') return 'mobility';
  if (sub === 'upper_body' || sub === 'antagonist_lower') return 'pull';
  if (
    sub === 'aerobic_capacity' ||
    sub === 'aerobic_power' ||
    sub === 'anaerobic_capacity' ||
    sub === 'regeneration'
  ) {
    return 'endurance';
  }
  if (routine.categoryId === 'finger_health' || routine.categoryId === 'strength_power') {
    const mainStep = routine.steps.find((s) => s.roleLabel === 'Principal') || routine.steps[0];
    const mainEx = mainStep && exercisesById ? exercisesById.get(mainStep.exerciseId) : undefined;
    if (mainEx?.category === 'gym_pull_push' || mainEx?.category === 'gym_legs_posterior') {
      return 'pull';
    }
    if (mainEx?.category === 'core_tension') return 'core';
    return 'fingers';
  }
  if (routine.categoryId === 'power_endurance' || routine.categoryId === 'endurance') {
    return 'endurance';
  }
  if (routine.categoryId === 'conditioning') {
    const text = `${routine.id} ${routine.title}`.toLowerCase();
    if (text.includes('core') || text.includes('lever') || text.includes('bar')) return 'core';
    return 'pull';
  }
  return 'mobility';
}

export interface RoutineRecommendation {
  area: AssessmentAreaId;
  areaLabel: string;
  recommendedCode: ProgressionLevelCode;
  isCalibrated: boolean;
  reason: string;
  safetyCaution?: string;
}

export function getRecommendedProgressionForRoutine(
  routine: CrimpdRoutineDef,
  user: UserBenchmarksState,
  exercisesById?: Map<string, ExerciseItem>
): RoutineRecommendation {
  const report = evaluateUserAssessment(user);
  const area = inferRoutineAssessmentArea(routine, exercisesById);
  const areaInfo = report.areas[area];

  let recommendedCode: ProgressionLevelCode = areaInfo.level;
  let safetyCaution: string | undefined;

  const text = `${routine.id} ${routine.title} ${routine.steps.map((s) => s.exerciseId).join(' ')}`.toLowerCase();
  const isCampusRoutine = text.includes('campus') || text.includes('double_dyno');
  const isOneArmRoutine = text.includes('one_arm') || text.includes('1_brazo') || text.includes('unilateral');
  const isMaxHangRoutine =
    text.includes('max_hang') || text.includes('min_edge') || text.includes('10mm') || text.includes('small_edge');

  if (isCampusRoutine && !report.prerequisites.allowCampusBoard) {
    recommendedCode = 'A';
    safetyCaution = report.prerequisites.isYouthUnder16
      ? 'Campus Board contraindicado en <16 años (placas epifisarias · CB3 p. 241).'
      : 'Prerrequisito pendiente: ≥10 dominadas estrictas y ≥2 años escalando antes de Campus sin pies (Feehally p. 242 / Hörst p. 379).';
  } else if (isOneArmRoutine && !report.prerequisites.allowOneArmProgressions) {
    recommendedCode = 'A';
    safetyCaution =
      'Progresión a 1 brazo: asegúrate de dominar bloqueo a 1 brazo en barra durante la misma duración o ≥150% PC en dominada (Feehally p. 105 / Consuegra p. 134).';
  } else if (isMaxHangRoutine && !report.prerequisites.allowMaxWeightedHangs) {
    recommendedCode = 'A';
    safetyCaution =
      'Puerta de seguridad López-Rivera (Consuegra p. 126): usa Nivel A en regleta cómoda sin lastre máximo hasta consolidar ≥2 años y ≥35 s en 20 mm.';
  } else if (report.prerequisites.isMasterOver50 && (isCampusRoutine || isOneArmRoutine)) {
    recommendedCode = 'A';
    safetyCaution =
      'Criterio +50 años (Hörst p. 480): prioriza control progresivo y evita picos balísticos extremos.';
  }

  // Asegurar que el código recomendado exista dentro de routine.progressions
  if (routine.progressions && routine.progressions.length > 0) {
    const exists = routine.progressions.some((p) => p.code === recommendedCode);
    if (!exists) {
      recommendedCode = routine.progressions[0].code;
    }
  }

  return {
    area,
    areaLabel: areaInfo.label,
    recommendedCode,
    isCalibrated: report.isCalibrated,
    reason: `${areaInfo.label}: ${areaInfo.metricSummary} → Nivel ${recommendedCode}`,
    safetyCaution,
  };
}

/**
 * Devuelve una guía de autorregulación de 1 línea extraída de los 8 libros para cada ejercicio.
 */
export function getAutoregulationCueForExercise(exercise: ExerciseItem): string {
  const model = exercise.loadAdjustment.model;
  const id = exercise.id.toLowerCase();

  if (model === 'pct_total_hang' || model === 'pct_one_arm_hang') {
    if (exercise.timerPreset.mode === 'hang_repeaters') {
      return 'Objetivo bomba 4/5 al final. Si no completas la última rep o abres los dedos >15°, resta −2 kg (CB1 p. 295 · Feehally p. 105).';
    }
    return 'Deja 1–3 s de margen: si aguantas >13 s sube +1–2 kg; si se abre el agarre >15°, resta −2 kg (López-Rivera p. 125 · Feehally p. 105).';
  }
  if (model === 'pct_1rm_pull' || model === 'pct_one_arm_pull') {
    return 'Corta serie al perder 15–20% de velocidad (VL20 · RIR 1–2). Al superar 6 reps limpias sube +2.5 kg (Consuegra p. 130 · CB1 p. 240).';
  }
  if (model === 'pct_total_dip' || model === 'pct_bw_external') {
    if (id.includes('shoulder') || id.includes('press') || id.includes('overhead') || id.includes('arnold')) {
      return 'Techo seguro antagonistas: Press hombro ≤40% PC, Banca ≤75% PC, Sentadilla ≤100% PC; parar a 2 RIR (Hörst pp. 297–303, 332).';
    }
    if (id.includes('bench') || id.includes('push') || id.includes('dip')) {
      return 'Baja solo hasta 90° en codo (dips); techo press banca ≤75% PC; si <8 reps usa asistencia (Hörst pp. 301–303).';
    }
    if (id.includes('squat') || id.includes('deadlift') || id.includes('rdl') || id.includes('lunge')) {
      return 'Técnica neutra sin fatiga excesiva (RIR 2–3); techo sentadilla ≤100% PC en escalada (Hörst p. 332 · Consuegra p. 198).';
    }
    return 'Ajusta ±2.5 kg para mantener velocidad limpia y 1–3 RIR sin llegar al fallo (Consuegra p. 173).';
  }
  if (model === 'relative_route_grade') {
    if (exercise.category === 'endurance' && exercise.energySystem.toLowerCase().includes('aerob')) {
      return 'Bomba máxima 1–2/5 (ardor muy leve). Consolida 45 min continuos antes de subir grado (Consuegra p. 163 · Hague p. 246).';
    }
    return 'Si caes antes de completar la serie baja 1 subgrado; si sobra margen sube +1 subgrado (Hague p. 319).';
  }
  if (model === 'relative_boulder_grade') {
    if (exercise.category === 'endurance') {
      return 'Completa las 4 series "por los pelos": al dominarlo sube 1 solo bloque un grado (Hague p. 256).';
    }
    return 'Ratio objetivo 50:50 en sesión dura (75:25 suave). Termina el bloque si pierdes potencia o caes antes del paso 3 (Feehally p. 213 · Consuegra p. 231).';
  }
  if (exercise.category === 'core_tension') {
    return 'Corta en cuanto pierdas alineación o aparezca temblor. Al aguantar 15 s limpios en isometría sube progresión (House p. 232 · CB3 p. 184).';
  }
  if (exercise.category === 'mobility_prehab') {
    return 'Dolor aceptable ≤2/10 que vuelva a línea base en <24 h. Sin estiramientos estáticos >8 s antes de escalar duro (CB1 p. 534 · Consuegra p. 54).';
  }
  return 'Autoregula por calidad técnica y velocidad: si la velocidad cae >15–20% (VL20), corta la serie (Consuegra p. 31).';
}

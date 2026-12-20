import profileData from '../data/generated/profile.json';
import benchmarksData from '../data/generated/benchmarks.json';
import type {
  AgeCategory,
  BenchmarkAxis,
  BenchmarkEntryV2,
  BenchmarkTestType,
  BiologicalSex,
  CalculatedPrescription,
  Discipline,
  EquipmentId,
  ExerciseItem,
  ExternalLoadProfile,
  InjuryId,
  MentalProfile,
  OutdoorCalendarProfile,
  SavedExerciseLoadOverride,
  UserBenchmarksState,
} from '../types.ts';

const TEST_TYPE_TO_AXIS: Record<BenchmarkTestType, BenchmarkAxis> = {
  max_hang_20mm_7s_pct_bw: 'fingers',
  hang_14mm_bw_seconds: 'fingers',
  max_hang_10mm_5s_pct_bw: 'fingers',
  hang_20mm_continuous_seconds: 'fingers',
  intermittent_10_3_hang_seconds: 'fingers',
  weighted_pullup_pct_bw: 'pull_strength',
  max_bw_pullups: 'pull_strength',
  repeater_7_3_sets: 'endurance_pyramid',
  max_boulder_grade: 'endurance_pyramid',
  max_route_grade: 'endurance_pyramid',
  continuous_20min_route_grade: 'endurance_pyramid',
  four_by_four_boulder_grade: 'endurance_pyramid',
  aet_nasal_hr_bpm: 'endurance_pyramid',
  alpine_1000ft_step_minutes: 'endurance_pyramid',
  deadlift_pct_bw: 'general_strength_core',
  front_lever_seconds: 'general_strength_core',
  hip_mobility_score_1_5: 'mobility_posture',
  shoulder_mobility_score_1_5: 'mobility_posture',
  horst_self_assessment_mental: 'mental_tactics',
  horst_self_assessment_technique: 'mental_tactics',
  horst_self_assessment_physical: 'general_strength_core',
};

export function inferBenchmarkAxis(testType: BenchmarkTestType): BenchmarkAxis {
  return TEST_TYPE_TO_AXIS[testType] || 'fingers';
}

export function groupBenchmarksByAxis(
  entries: BenchmarkEntryV2[]
): Partial<Record<BenchmarkAxis, BenchmarkEntryV2[]>> {
  const grouped: Partial<Record<BenchmarkAxis, BenchmarkEntryV2[]>> = {};
  for (const entry of entries) {
    const axis = entry.axis || inferBenchmarkAxis(entry.testType);
    const list = grouped[axis] || [];
    list.push({ ...entry, axis });
    grouped[axis] = list;
  }
  return grouped;
}

export const FRENCH_GRADES = [
  '4', '4+', '5', '5+', '6a', '6a+', '6b', '6b+', '6c', '6c+',
  '7a', '7a+', '7b', '7b+', '7c', '7c+', '8a', '8a+', '8b', '8b+', '8c', '8c+', '9a',
];

export const FONT_GRADES = [
  '4', '4+', '5', '5+', '6A', '6A+', '6B', '6B+', '6C', '6C+',
  '7A', '7A+', '7B', '7B+', '7C', '7C+', '8A', '8A+', '8B', '8B+', '8C',
];

export function getDefaultBenchmarks(): UserBenchmarksState {
  const rawProfile = profileData as Record<string, unknown>;
  const rawBenchmarks = (Array.isArray(benchmarksData) ? benchmarksData : []) as BenchmarkEntryV2[];

  const bw = typeof rawProfile.bodyWeightKg === 'number' ? rawProfile.bodyWeightKg : 68;
  const hangBm = rawBenchmarks.find((b) => b.testType === 'max_hang_20mm_7s_pct_bw');
  const pullBm = rawBenchmarks.find((b) => b.testType === 'weighted_pullup_pct_bw');

  const rawInjuries = Array.isArray(rawProfile.injuries)
    ? (rawProfile.injuries as Array<{ type?: InjuryId; status?: string }>)
    : [];
  const activeInjuries = rawInjuries
    .filter((i) => i.type && (i.status === 'active' || i.status === 'recovering'))
    .map((i) => i.type as InjuryId);

  return {
    schemaVersion: 2,
    bodyWeightKg: bw,
    maxHang20mmPctBw: hangBm ? hangBm.value : 128,
    weightedPullupPctBw: pullBm ? pullBm.value : 138,
    currentRouteGrade: (rawProfile.currentRouteGrade as string) || '7a',
    currentBoulderGrade: (rawProfile.currentBoulderGrade as string) || '6B+',
    equipment: (rawProfile.equipment as EquipmentId[]) || [
      'boulder_gym',
      'lead_wall',
      'system_board',
      'hangboard',
      'campus_board',
      'weights_rings',
    ],
    activeInjuries,
    ageCategory: (rawProfile.ageCategory as AgeCategory) || 'adult',
    ageYears:
      typeof rawProfile.ageYears === 'number' || rawProfile.ageYears === null
        ? (rawProfile.ageYears as number | null)
        : null,
    sex: (rawProfile.sex as BiologicalSex) || 'unspecified',
    primaryDiscipline: (rawProfile.primaryDiscipline as Discipline) || 'sport_lead',
    preferredDaysOfWeek: Array.isArray(rawProfile.preferredDaysOfWeek)
      ? (rawProfile.preferredDaysOfWeek as number[])
      : [1, 2, 3, 4],
    externalLoad: rawProfile.externalLoad as ExternalLoadProfile | undefined,
    mentalProfile: rawProfile.mentalProfile as MentalProfile | undefined,
    outdoorCalendar: rawProfile.outdoorCalendar as OutdoorCalendarProfile | undefined,
    benchmarksByAxis: groupBenchmarksByAxis(rawBenchmarks),
  };
}

export function estimateBrzycki1RM(totalWeightKg: number, reps: number): number {
  if (reps <= 1) return Math.round(totalWeightKg * 10) / 10;
  const clampedReps = Math.min(reps, 15);
  const rm = totalWeightKg / (1.0278 - 0.0278 * clampedReps);
  return Math.round(rm * 10) / 10;
}

export function shiftGradeInScale(current: string, offset: number, scale: 'french' | 'font'): string {
  const list = scale === 'french' ? FRENCH_GRADES : FONT_GRADES;
  const norm = scale === 'french' ? current.trim().toLowerCase() : current.trim().toUpperCase();
  const idx = list.indexOf(norm);
  const baseIdx = idx >= 0 ? idx : Math.floor(list.length / 2);
  const targetIdx = Math.max(0, Math.min(list.length - 1, baseIdx + offset));
  return list[targetIdx];
}

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function formatDeltaKg(deltaKg: number): string {
  const rounded = round1(deltaKg);
  if (Math.abs(rounded) < 0.2) return 'Peso corporal exacto (0 kg)';
  if (rounded > 0) return `+${rounded.toFixed(1)} kg en cinturón`;
  return `${rounded.toFixed(1)} kg asistencia (polea o pies en báscula)`;
}

const TOTAL_LOAD_OVERRIDE_IDS = new Set([
  'gym_db_pullover_overhead_eccentric',
  'gym_bulgarian_split_squat',
  'gym_high_box_stepup',
  'gym_single_leg_glute_bridge',
  'gym_farmers_walk_heavy',
]);

function isUnilateralOrHandLoad(id: string): boolean {
  if (TOTAL_LOAD_OVERRIDE_IDS.has(id)) return false;
  return (
    id.includes('single_leg') ||
    id.includes('one_arm') ||
    id.includes('db_') ||
    id.includes('dumbbell') ||
    id.includes('standing_calf') ||
    id.includes('pallof') ||
    id.includes('turkish') ||
    id.includes('nohang') ||
    id.includes('portable') ||
    id.includes('pinch')
  );
}

function getAntagonistCeilingNote(exerciseId: string, pctOfBw: number): string | undefined {
  const id = exerciseId.toLowerCase();
  if (
    (id.includes('overhead_press') || id.includes('shoulder_press') || id.includes('arnold')) &&
    pctOfBw > 40
  ) {
    return 'Techo recomendado Hörst (p. 299): ≤40% PC en press de hombro para evitar hipertrofia innecesaria.';
  }
  if (id.includes('bench_press') && pctOfBw > 75) {
    return 'Techo recomendado Hörst (p. 301): ≤75% PC en press de banca en escaladores.';
  }
  if ((id.includes('back_squat') || id.includes('barbell_squat')) && pctOfBw > 100) {
    return 'Techo recomendado Hörst (p. 332): ≤100% PC en sentadilla con barra para escalada.';
  }
  return undefined;
}

export function computeExerciseLoad(
  exercise: ExerciseItem,
  user: UserBenchmarksState,
  overridePct?: number,
  loadOverride?: SavedExerciseLoadOverride,
  lowDayFactor: number = 1
): CalculatedPrescription {
  const { loadAdjustment } = exercise;
  const pc = user.bodyWeightKg;
  const kgOffset = loadOverride?.kgDeltaOffset ?? 0;
  const gradeDelta = loadOverride?.gradeOffsetDelta ?? 0;
  const isLowDay = lowDayFactor < 0.99;
  const lowDayNote = isLowDay ? ' · Día bajo (−10% autorregulado, BM p. 216)' : '';

  if (loadAdjustment.model === 'pct_total_hang') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [85, 90];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    const maxTotalKg = pc * (user.maxHang20mmPctBw / 100);
    const targetTotalKg = round1(maxTotalKg * (pct / 100) + kgOffset);
    const deltaKg = round1(targetTotalKg - pc);
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;

    return {
      headline: formatDeltaKg(deltaKg),
      detail: `${targetTotalKg.toFixed(1)} kg de Carga Total (${pct}% de tu máx ${round1(maxTotalKg).toFixed(1)} kg en 20mm${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg ajuste` : ''})${lowDayNote}`,
      subDetail: exercise.edgeSizeMm ? `Regleta objetivo: ${exercise.edgeSizeMm} mm` : undefined,
      adjustKind: 'kg',
      stepKg: 1,
      baseDeltaKg: deltaKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 1, unit: '% Máx Dedos', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'pct_one_arm_hang') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [86, 92];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    // Déficit bilateral estándar en suspensión a 1 brazo (~54% de la fuerza bilateral en 20mm)
    const estOneArmMaxKg = pc * (user.maxHang20mmPctBw / 100) * 0.54;
    const targetOneArmKg = round1(estOneArmMaxKg * (pct / 100) + kgOffset);
    const deltaKg = round1(targetOneArmKg - pc);
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;

    return {
      headline: formatDeltaKg(deltaKg),
      detail: `${targetOneArmKg.toFixed(1)} kg en 1 mano (${pct}% de tu máx unilateral est. ${round1(estOneArmMaxKg).toFixed(1)} kg${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg` : ''})${lowDayNote}`,
      subDetail: 'Estimación con déficit bilateral (0.54× tu marca en 20mm a 2 manos). Ajusta polea en ±2 kg.',
      adjustKind: 'kg',
      stepKg: 1,
      baseDeltaKg: deltaKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 1, unit: '% Máx 1 Mano', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'pct_1rm_pull') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [85, 90];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    const maxPullTotalKg = pc * (user.weightedPullupPctBw / 100);
    const targetTotalKg = round1(maxPullTotalKg * (pct / 100) + kgOffset);
    const deltaKg = round1(targetTotalKg - pc);
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;

    return {
      headline: formatDeltaKg(deltaKg),
      detail: `${targetTotalKg.toFixed(1)} kg totales (${pct}% de tu 1RM ${round1(maxPullTotalKg).toFixed(1)} kg${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg ajuste` : ''})${lowDayNote}`,
      subDetail: 'Cortar serie al perder ~15–20% de velocidad (VL20 / RIR 2–3).',
      adjustKind: 'kg',
      stepKg: 2.5,
      baseDeltaKg: deltaKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 1, unit: '% 1RM Tracción', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'pct_one_arm_pull') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [88, 95];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    const estOneArmPullMaxKg = pc * (user.weightedPullupPctBw / 100) * 0.54;
    const targetOneArmKg = round1(estOneArmPullMaxKg * (pct / 100) + kgOffset);
    const deltaKg = round1(targetOneArmKg - pc);
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;

    return {
      headline: formatDeltaKg(deltaKg),
      detail: `${targetOneArmKg.toFixed(1)} kg por brazo (${pct}% de tu 1RM unilateral est. ${round1(estOneArmPullMaxKg).toFixed(1)} kg${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg` : ''})${lowDayNote}`,
      subDetail: 'Usa polea al arnés o goma calibrada; nunca encoger el hombro.',
      adjustKind: 'kg',
      stepKg: 2.5,
      baseDeltaKg: deltaKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 1, unit: '% Máx 1 Brazo', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'pct_total_dip') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [100, 125];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    const targetTotalKg = round1(pc * (pct / 100) + kgOffset);
    const deltaKg = round1(targetTotalKg - pc);
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;

    return {
      headline: formatDeltaKg(deltaKg),
      detail: `${targetTotalKg.toFixed(1)} kg totales (${pct}% de tu peso corporal ${pc} kg${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg` : ''})${lowDayNote}`,
      subDetail: 'Bajar estrictamente hasta 90° en codo.',
      adjustKind: 'kg',
      stepKg: 2.5,
      baseDeltaKg: deltaKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 2, unit: '% Peso Total', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'pct_bw_external') {
    const [minPct, maxPct] = loadAdjustment.targetPctRange ?? [50, 80];
    const basePct = loadOverride?.pctOverride ?? overridePct ?? round1((minPct + maxPct) / 2);
    const pct = round1(basePct * lowDayFactor);
    const externalKg = Math.max(0, round1(pc * (pct / 100) + kgOffset));
    const effectivePct = pc > 0 ? Math.round((externalKg / pc) * 100) : pct;
    const unitLabel = isUnilateralOrHandLoad(exercise.id) ? 'por mano/lado' : 'en barra/lastre';
    const isModified = kgOffset !== 0 || loadOverride?.pctOverride !== undefined || isLowDay;
    const ceilingNote = getAntagonistCeilingNote(exercise.id, effectivePct);

    return {
      headline: `${externalKg.toFixed(1)} kg ${unitLabel} (${effectivePct}% PC)`,
      detail: `Carga calculada sobre tu peso corporal (${pc} kg${kgOffset !== 0 ? ` ${kgOffset > 0 ? '+' : ''}${kgOffset} kg ajuste` : ''})${lowDayNote}`,
      subDetail: ceilingNote ? `${loadAdjustment.targetRpe} · ${ceilingNote}` : loadAdjustment.targetRpe,
      adjustKind: 'kg',
      stepKg: isUnilateralOrHandLoad(exercise.id) ? 1 : 2.5,
      baseDeltaKg: externalKg,
      isModified,
      sliderConfig:
        minPct < maxPct
          ? { min: minPct, max: maxPct, step: 2, unit: '% Peso Corporal', defaultValue: basePct }
          : undefined,
    };
  }

  if (loadAdjustment.model === 'relative_route_grade') {
    const [offMin, offMax] = loadAdjustment.gradeOffsetRange ?? [-3, -1];
    const extraShift = gradeDelta + (isLowDay ? -1 : 0);
    const low = shiftGradeInScale(user.currentRouteGrade, offMin + extraShift, 'french');
    const high = shiftGradeInScale(user.currentRouteGrade, offMax + extraShift, 'french');
    const rangeLabel = low === high ? low : `${low} – ${high}`;
    return {
      headline: `Vía ${rangeLabel}`,
      detail: `Calculado desde tu grado actual de vía (${user.currentRouteGrade} francesa)${lowDayNote}`,
      subDetail: loadAdjustment.targetRpe,
      adjustKind: 'grade',
      isModified: extraShift !== 0,
    };
  }

  if (loadAdjustment.model === 'relative_boulder_grade') {
    const [offMin, offMax] = loadAdjustment.gradeOffsetRange ?? [-2, 0];
    const extraShift = gradeDelta + (isLowDay ? -1 : 0);
    const low = shiftGradeInScale(user.currentBoulderGrade, offMin + extraShift, 'font');
    const high = shiftGradeInScale(user.currentBoulderGrade, offMax + extraShift, 'font');
    const rangeLabel = low === high ? low : `${low} – ${high}`;
    return {
      headline: `Bloque ${rangeLabel}`,
      detail: `Calculado desde tu grado actual de bloque (${user.currentBoulderGrade} Font)${lowDayNote}`,
      subDetail: loadAdjustment.targetRpe,
      adjustKind: 'grade',
      isModified: extraShift !== 0,
    };
  }

  if (loadAdjustment.model === 'pain_rom_threshold') {
    return {
      headline: loadAdjustment.targetRpe,
      detail: 'Guiado por rango activo y tolerancia tendinosa',
      subDetail: 'Dolor aceptable en rehab/prehab: ≤2/10 volviendo a 0 en <24h.',
      adjustKind: 'none',
    };
  }

  return {
    headline: loadAdjustment.targetRpe,
    detail: 'Autoregulación por calidad técnica y pérdida de velocidad (VL20)',
    adjustKind: 'none',
  };
}

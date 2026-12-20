import type {
  CrimpdSubcategoryId,
  EffortRatingId,
  ExerciseItem,
  TimerPreset,
} from '../types.ts';
import type {
  CrimpdRoutineCategoryId,
  CrimpdRoutineDef,
  CrimpdRoutineStepRole,
} from './crimpdLibrary.ts';

export interface CrimpdSubcategoryMeta {
  id: CrimpdSubcategoryId;
  label: string;
  englishTag: string;
  parentCategoryId: CrimpdRoutineCategoryId;
  colorHex: string;
}

export const CRIMPD_SUBCATEGORIES: CrimpdSubcategoryMeta[] = [
  {
    id: 'aerobic_capacity',
    label: 'Capacidad Aeróbica',
    englishTag: 'Aerobic Capacity',
    parentCategoryId: 'endurance',
    colorHex: '#1d85e1',
  },
  {
    id: 'regeneration',
    label: 'Regeneración',
    englishTag: 'Regeneration',
    parentCategoryId: 'endurance',
    colorHex: '#38bdf8',
  },
  {
    id: 'aerobic_power',
    label: 'Potencia Aeróbica',
    englishTag: 'Aerobic Power',
    parentCategoryId: 'power_endurance',
    colorHex: '#334155',
  },
  {
    id: 'anaerobic_capacity',
    label: 'Capacidad Anaeróbica',
    englishTag: 'Anaerobic Capacity',
    parentCategoryId: 'power_endurance',
    colorHex: '#212b46',
  },
  {
    id: 'bouldering',
    label: 'Bloque',
    englishTag: 'Bouldering',
    parentCategoryId: 'strength_power',
    colorHex: '#eb5757',
  },
  {
    id: 'finger_strength',
    label: 'Fuerza de Dedos',
    englishTag: 'Finger Strength',
    parentCategoryId: 'finger_health',
    colorHex: '#ea580c',
  },
  {
    id: 'power',
    label: 'Potencia / Campus',
    englishTag: 'Power',
    parentCategoryId: 'strength_power',
    colorHex: '#dc2626',
  },
  {
    id: 'antagonist_lower',
    label: 'Antagonistas y Pierna',
    englishTag: 'Antagonist & Lower Body',
    parentCategoryId: 'conditioning',
    colorHex: '#f59e0b',
  },
  {
    id: 'core',
    label: 'Core',
    englishTag: 'Core',
    parentCategoryId: 'conditioning',
    colorHex: '#ff9500',
  },
  {
    id: 'flexibility',
    label: 'Flexibilidad y Movilidad',
    englishTag: 'Flexibility',
    parentCategoryId: 'mobility_skill',
    colorHex: '#8b5cf6',
  },
  {
    id: 'upper_body',
    label: 'Tren Superior',
    englishTag: 'Upper Body',
    parentCategoryId: 'conditioning',
    colorHex: '#d97706',
  },
  {
    id: 'technique',
    label: 'Técnica',
    englishTag: 'Technique',
    parentCategoryId: 'mobility_skill',
    colorHex: '#7c3aed',
  },
  {
    id: 'assessment_test',
    label: 'Tests de Evaluación',
    englishTag: 'Assessment Tests',
    parentCategoryId: 'mobility_skill',
    colorHex: '#0f766e',
  },
  {
    id: 'open_crosstraining',
    label: 'Libre y Cross-Training',
    englishTag: 'Open & Cross-Training',
    parentCategoryId: 'mobility_skill',
    colorHex: '#059669',
  },
];

export const CRIMPD_SUBCATEGORY_MAP: Record<CrimpdSubcategoryId, CrimpdSubcategoryMeta> =
  Object.fromEntries(CRIMPD_SUBCATEGORIES.map((s) => [s.id, s])) as Record<
    CrimpdSubcategoryId,
    CrimpdSubcategoryMeta
  >;

export interface EffortRatingMeta {
  id: EffortRatingId;
  label: string;
  englishLabel: string;
  bars: 1 | 2 | 3 | 4 | 5;
  colorHex: string;
  pillClass: string;
}

export const EFFORT_RATING_META: Record<EffortRatingId, EffortRatingMeta> = {
  easy: {
    id: 'easy',
    label: 'Suave',
    englishLabel: 'Easy',
    bars: 1,
    colorHex: '#10b981',
    pillClass: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  },
  moderate: {
    id: 'moderate',
    label: 'Moderado',
    englishLabel: 'Moderate',
    bars: 2,
    colorHex: '#0ea5e9',
    pillClass: 'bg-sky-50 text-sky-800 border-sky-200',
  },
  hard: {
    id: 'hard',
    label: 'Duro',
    englishLabel: 'Hard',
    bars: 3,
    colorHex: '#f59e0b',
    pillClass: 'bg-amber-50 text-amber-900 border-amber-200',
  },
  very_hard: {
    id: 'very_hard',
    label: 'Muy Duro',
    englishLabel: 'Very Hard',
    bars: 4,
    colorHex: '#ea580c',
    pillClass: 'bg-orange-50 text-orange-900 border-orange-200',
  },
  max_effort: {
    id: 'max_effort',
    label: 'Máximo',
    englishLabel: 'Max Effort',
    bars: 5,
    colorHex: '#dc2626',
    pillClass: 'bg-rose-50 text-rose-900 border-rose-200',
  },
};

export interface RoutineProgressionVariant {
  code: 'A' | 'B' | 'C';
  label: string;
  effort: EffortRatingId;
  prescriptionNote: string;
  durationDeltaMin?: number;
  targetPctOverride?: number;
  primaryPrescriptionOverride?: string;
  stepsOverride?: CrimpdRoutineStepRole[];
  primaryTimerOverride?: Partial<TimerPreset>;
}

export function getExerciseCrimpdSubcategory(ex: ExerciseItem): CrimpdSubcategoryId {
  if (ex.crimpdSubcategory) return ex.crimpdSubcategory;
  if (ex.id.includes('test') || ex.id.includes('benchmark') || ex.id.includes('assessment')) {
    return 'assessment_test';
  }
  if (ex.category === 'finger_strength') return 'finger_strength';
  if (ex.category === 'power_rfd') {
    if (
      ex.id.startsWith('campus_') ||
      ex.id.includes('campus') ||
      ex.id.includes('ballistic') ||
      ex.id.includes('pap') ||
      ex.id.includes('pogo') ||
      ex.id.includes('jump') ||
      ex.id.includes('lunging')
    ) {
      return 'power';
    }
    return 'bouldering';
  }
  if (ex.category === 'endurance') {
    if (ex.id.includes('restoration') || ex.id.includes('arc') || ex.id.includes('gtox')) {
      return 'regeneration';
    }
    if (ex.energySystem === 'aerobic_capacity_aerocap') return 'aerobic_capacity';
    if (ex.energySystem === 'aerobic_power_aeropow') return 'aerobic_power';
    return 'anaerobic_capacity';
  }
  if (ex.category === 'core_tension') return 'core';
  if (ex.category === 'gym_legs_posterior') return 'antagonist_lower';
  if (ex.category === 'gym_pull_push') {
    if (
      ex.id.includes('pushup') ||
      ex.id.includes('dip') ||
      ex.id.includes('face_pull') ||
      ex.id.includes('reverse_arm') ||
      ex.id.includes('lunge') ||
      ex.id.includes('squat')
    ) {
      return 'antagonist_lower';
    }
    return 'upper_body';
  }
  if (ex.category === 'footwork' || ex.category === 'movement_tactics') return 'technique';
  if (ex.id.startsWith('rehab_') || ex.id.startsWith('prehab_')) return 'antagonist_lower';
  return 'flexibility';
}

export function getExerciseEffortRating(ex: ExerciseItem): EffortRatingId {
  if (ex.effortRating) return ex.effortRating;
  if (ex.id.includes('test') || ex.id.includes('benchmark') || ex.id.includes('assessment')) {
    return 'max_effort';
  }
  if (ex.id.includes('restoration') || ex.id.includes('warmup') || ex.id.includes('smr') || ex.id.includes('tendon_glides')) {
    return 'easy';
  }
  if (ex.category === 'mobility_prehab') {
    return ex.id.includes('pnf') ? 'moderate' : 'easy';
  }
  if (ex.category === 'footwork' || ex.category === 'movement_tactics') return 'moderate';
  if (ex.energySystem === 'power_rfd' || ex.id.includes('limit') || ex.id.includes('campus')) {
    return 'max_effort';
  }
  if (
    ex.energySystem === 'max_strength_neural' ||
    ex.energySystem === 'anaerobic_capacity_ancap' ||
    ex.highTendonLoad
  ) {
    return 'very_hard';
  }
  if (ex.energySystem === 'aerobic_capacity_aerocap') return 'moderate';
  return 'hard';
}

export const EXISTING_ROUTINE_METADATA: Record<
  string,
  {
    subcategoryId: CrimpdSubcategoryId;
    effort: EffortRatingId;
    progressions?: RoutineProgressionVariant[];
  }
> = {
  rt_max_hangs_7s_pull_vl20: {
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: '85% Máx',
        effort: 'hard',
        targetPctOverride: 85,
        primaryPrescriptionOverride: '6 × 7s @ 85% Carga Total · 2 min pausa',
        prescriptionNote: '6 × 7s @ 85% Carga Total en 20 mm · 2 min pausa (volumen técnico)',
        primaryTimerOverride: { sets: 6, workSeconds: 7, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'B',
        label: '90% Máx',
        effort: 'very_hard',
        targetPctOverride: 90,
        primaryPrescriptionOverride: '6 × 7s @ 90% Carga Total · 2m30s pausa',
        prescriptionNote: '6 × 7s @ 90% Carga Total en 20 mm · 2–3 min pausa (estándar Crimpd)',
        primaryTimerOverride: { sets: 6, workSeconds: 7, restBetweenSetsSeconds: 150 },
      },
      {
        code: 'C',
        label: '95% Máx',
        effort: 'max_effort',
        targetPctOverride: 95,
        primaryPrescriptionOverride: '5 × 7s @ 95% Carga Total · 3 min pausa',
        prescriptionNote: '5 × 7s @ 95% Carga Total en 20 mm · 3 min pausa (pico neural)',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 5, workSeconds: 7, restBetweenSetsSeconds: 180 },
      },
    ],
  },
  rt_maw_10s_pinch_front_lever: {
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: 'MAW 85%',
        effort: 'hard',
        targetPctOverride: 85,
        primaryPrescriptionOverride: '4 × 10s @ 85% Carga Total · 3 min pausa',
        prescriptionNote: '4 × 10s @ 85% en 18–20 mm · 3 min pausa + Pinza 80%',
        primaryTimerOverride: { sets: 4, workSeconds: 10, restBetweenSetsSeconds: 180 },
      },
      {
        code: 'B',
        label: 'MAW 90%',
        effort: 'very_hard',
        targetPctOverride: 90,
        primaryPrescriptionOverride: '5 × 10s @ 90% Carga Total · 3 min pausa',
        prescriptionNote: '5 × 10s @ 90% en 18–20 mm · 3 min pausa + Pinza 85%',
        primaryTimerOverride: { sets: 5, workSeconds: 10, restBetweenSetsSeconds: 180 },
      },
      {
        code: 'C',
        label: 'MAW 95%',
        effort: 'max_effort',
        targetPctOverride: 94,
        primaryPrescriptionOverride: '5 × 10s @ 94% Carga Total · 3m30s pausa',
        prescriptionNote: '5 × 10s @ 92–95% en 18–20 mm · 3m30s pausa + Pinza 90%',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 5, workSeconds: 10, restBetweenSetsSeconds: 210 },
      },
    ],
  },
  rt_limit_bouldering_power_pulls: {
    subcategoryId: 'bouldering',
    effort: 'max_effort',
    progressions: [
      {
        code: 'A',
        label: 'Power Pulls A',
        effort: 'hard',
        primaryPrescriptionOverride: 'Bloques 1 grado bajo límite + 3×3 Power Pulls asistidos',
        prescriptionNote: 'Bloques 1 grado bajo límite + 3×3 Power Pulls asistidos',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'power_crimpd_strength_intervals', roleLabel: 'Principal' },
          { exerciseId: 'gym_crimpd_power_pulls', roleLabel: 'Complemento' },
          { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Power Pulls B',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Limit Bouldering 40m + 4×3 Power Pulls peso corporal',
        prescriptionNote: 'Limit Bouldering 40m + 4×3 Power Pulls explosivos peso corporal',
      },
      {
        code: 'C',
        label: 'Power Pulls C',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Limit Bouldering 45m + 5×3 Power Pulls al esternón (3m)',
        prescriptionNote: 'Limit Bouldering 45m + 5×3 Power Pulls al esternón (3m pausa)',
        durationDeltaMin: 5,
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'power_limit_bouldering_anpow', roleLabel: 'Principal' },
          { exerciseId: 'gym_crimpd_power_pulls', roleLabel: 'Complemento' },
          { exerciseId: 'core_hanging_lsit', roleLabel: 'Core' },
          { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
  },
  rt_max_board_tension_45: { subcategoryId: 'bouldering', effort: 'max_effort' },
  rt_campus_contact_strength: {
    subcategoryId: 'power',
    effort: 'max_effort',
    progressions: [
      {
        code: 'A',
        label: 'Intermedio',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Campus 1-2-3 (4×1) · 1-3-5 (4×1) · 1-4-5 (4×1) · 2m',
        prescriptionNote: 'Campus 1-2-3 (4×1) · 1-3-5 (4×1) · 1-4-5 (4×1) · 2m pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'campus_lvl3_standard_ladders', roleLabel: 'Principal' },
          { exerciseId: 'power_one_arm_lunging_feeton', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Avanzado',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Campus 1-3-5-7-9 (4×1) · 1-4-7 (4×1) · 1-5-7 (4×1) · 2m',
        prescriptionNote: 'Campus 1-3-5-7-9 (4×1) · 1-4-7 (4×1) · 1-5-7 (4×1) · 2m pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'campus_lvl4_skipping_rungs_135', roleLabel: 'Principal' },
          { exerciseId: 'campus_crimpd_latches', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Élite',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Campus 1-4-7 (6×1) · 1-5-8 (6×1) + Latches · 2m',
        prescriptionNote: 'Campus 1-4-7 (6×1) · 1-5-8 (6×1) · 2m pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'campus_crimpd_wide_boy_ladders', roleLabel: 'Principal' },
          { exerciseId: 'campus_crimpd_latches', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
  },
  rt_crimpd_6_10_15_contrast_row: { subcategoryId: 'finger_strength', effort: 'very_hard' },
  rt_crimpd_max_hangs_10s_85pct: {
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: '85% · 10s',
        effort: 'hard',
        targetPctOverride: 85,
        primaryPrescriptionOverride: '6 × 10s @ 85% Carga Total (20 mm) · 2m pausa',
        prescriptionNote: '6 × 10s @ 85% Carga Total (20 mm) · 2 min pausa',
        primaryTimerOverride: { sets: 6, workSeconds: 10, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'B',
        label: '90% · 10s',
        effort: 'very_hard',
        targetPctOverride: 90,
        primaryPrescriptionOverride: '6 × 10s @ 90% Carga Total (20 mm) · 2m pausa',
        prescriptionNote: '6 × 10s @ 90% Carga Total (20 mm) · 2 min pausa',
        primaryTimerOverride: { sets: 6, workSeconds: 10, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'C',
        label: '95% · 10s',
        effort: 'max_effort',
        targetPctOverride: 95,
        primaryPrescriptionOverride: '5 × 10s @ 95% Carga Total (20 mm) · 3m pausa',
        prescriptionNote: '5 × 10s @ 95% Carga Total (20 mm) · 3 min pausa',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 5, workSeconds: 10, restBetweenSetsSeconds: 180 },
      },
    ],
  },
  rt_crimpd_6_in_6_ancap: { subcategoryId: 'anaerobic_capacity', effort: 'very_hard' },
  rt_crimpd_boulder_triples: { subcategoryId: 'anaerobic_capacity', effort: 'very_hard' },
  rt_classic_4x4_gtox: { subcategoryId: 'anaerobic_capacity', effort: 'very_hard' },
  rt_route_intervals_1x4: {
    subcategoryId: 'anaerobic_capacity',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: '7:3s · 70%',
        effort: 'hard',
        targetPctOverride: 70,
        primaryPrescriptionOverride: '6 × 6 reps (7s:3s) @ 70% Carga Total · 3m pausa',
        prescriptionNote: '6 × 6 reps (7s:3s) @ 70% Carga Total · 3 min pausa + Vías 1×4',
      },
      {
        code: 'B',
        label: '7:3s · 72.5%',
        effort: 'very_hard',
        targetPctOverride: 72.5,
        primaryPrescriptionOverride: '6 × 6 reps (7s:3s) @ 72.5% Carga Total · 3m pausa',
        prescriptionNote: '6 × 6 reps (7s:3s) @ 72.5% Carga Total · 3 min pausa + Vías 1×4',
      },
      {
        code: 'C',
        label: '7:3s · 75%',
        effort: 'max_effort',
        targetPctOverride: 75,
        primaryPrescriptionOverride: '6 × 6 reps (7s:3s) @ 75% Carga Total · 3m pausa',
        prescriptionNote: '6 × 6 reps (7s:3s) @ 75% Carga Total · 3 min pausa + Vías 1×4',
      },
    ],
  },
  rt_crimpd_linked_boulders_core: { subcategoryId: 'anaerobic_capacity', effort: 'very_hard' },
  rt_crimpd_1to2_hard_intervals: { subcategoryId: 'anaerobic_capacity', effort: 'very_hard' },
  rt_crimpd_5_on_3_off_feet: { subcategoryId: 'regeneration', effort: 'moderate' },
  rt_arc_continuous_economy: { subcategoryId: 'regeneration', effort: 'moderate' },
  rt_aerocap_hangs_volume: {
    subcategoryId: 'aerobic_capacity',
    effort: 'moderate',
    progressions: [
      {
        code: 'A',
        label: '7:3s · 40%',
        effort: 'moderate',
        targetPctOverride: 40,
        primaryPrescriptionOverride: '10 × 6 reps (7s:3s) @ 40% Carga Total · 1m pausa',
        prescriptionNote: '10 × 6 reps (7s:3s) @ 40% Carga Total · 1 min pausa (Half/Open)',
        primaryTimerOverride: { sets: 10, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'B',
        label: '7:3s · 42.5%',
        effort: 'hard',
        targetPctOverride: 42.5,
        primaryPrescriptionOverride: '10 × 6 reps (7s:3s) @ 42.5% Carga Total · 1m pausa',
        prescriptionNote: '10 × 6 reps (7s:3s) @ 42.5% Carga Total · 1 min pausa',
        primaryTimerOverride: { sets: 10, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'C',
        label: '7:3s · 45%',
        effort: 'hard',
        targetPctOverride: 45,
        primaryPrescriptionOverride: '10 × 6 reps (7s:3s) @ 45% Carga Total · 1m pausa',
        prescriptionNote: '10 × 6 reps (7s:3s) @ 45% Carga Total · 1 min pausa',
        primaryTimerOverride: { sets: 10, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
    ],
  },
  rt_aeropow_broken_circuits: { subcategoryId: 'aerobic_power', effort: 'very_hard' },
  rt_crimpd_aeropow_intervals: {
    subcategoryId: 'aerobic_power',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: 'AeroPow 50%',
        effort: 'hard',
        primaryPrescriptionOverride: '3 × 4 min AeroPow (o 6×12 7:3 @ 50%) · 4m pausa',
        prescriptionNote: 'Intervalos AeroPow 3×4m o 6×12 (7:3) @ 50% Carga Total · 4m pausa',
        primaryTimerOverride: { sets: 3, workSeconds: 240, restBetweenSetsSeconds: 240 },
      },
      {
        code: 'B',
        label: 'AeroPow 55%',
        effort: 'very_hard',
        primaryPrescriptionOverride: '4 × 5 min AeroPow (o 6×12 7:3 @ 55%) · 4m pausa',
        prescriptionNote: 'Intervalos AeroPow más sostenidos o 6×12 (7:3) @ 55% · 4m pausa',
        primaryTimerOverride: { sets: 4, workSeconds: 300, restBetweenSetsSeconds: 240 },
      },
      {
        code: 'C',
        label: 'Broken / 60%',
        effort: 'very_hard',
        primaryPrescriptionOverride: '4 × 3 tramos Broken Circuits (o 6×12 7:3 @ 60%)',
        prescriptionNote: 'Broken Circuits al umbral o 6×12 (7:3) @ 60% · 4m pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'end_crimpd_broken_circuits', roleLabel: 'Principal' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
  },
  rt_crimpd_up_down_up_routes: { subcategoryId: 'aerobic_capacity', effort: 'moderate' },
  rt_crimpd_tempo_boulders_hips: { subcategoryId: 'aerobic_capacity', effort: 'moderate' },
  rt_density_nohang_home: {
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: 'Density 65%',
        effort: 'hard',
        targetPctOverride: 65,
        primaryPrescriptionOverride: '3 × 30s @ 65% Carga Total (20 mm) · 4 min pausa',
        prescriptionNote: '3 × 30s @ 65% Carga Total (20 mm, Half o Open) · 4 min pausa',
        primaryTimerOverride: { sets: 3, workSeconds: 30, restBetweenSetsSeconds: 240 },
      },
      {
        code: 'B',
        label: 'Density 70%',
        effort: 'very_hard',
        targetPctOverride: 70,
        primaryPrescriptionOverride: '3 × 30s @ 70% Carga Total (20 mm) · 4 min pausa',
        prescriptionNote: '3 × 30s @ 70% Carga Total (20 mm, estándar Crimpd) · 4 min pausa',
        primaryTimerOverride: { sets: 3, workSeconds: 30, restBetweenSetsSeconds: 240 },
      },
      {
        code: 'C',
        label: 'Density 75%',
        effort: 'max_effort',
        targetPctOverride: 75,
        primaryPrescriptionOverride: '3 × 30s @ 75% Carga Total (20 mm) · 4 min pausa',
        prescriptionNote: '3 × 30s @ 75% Carga Total (20 mm) · 4 min pausa',
        primaryTimerOverride: { sets: 3, workSeconds: 30, restBetweenSetsSeconds: 240 },
      },
    ],
  },
  rt_c4hp_recruitment_repeaters: {
    subcategoryId: 'anaerobic_capacity',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: '7:3s · 80%',
        effort: 'very_hard',
        targetPctOverride: 80,
        primaryPrescriptionOverride: '6 × 5 reps (7s:3s) @ 80% Carga Total · 3m pausa',
        prescriptionNote: '6 × 5 reps (7s:3s) @ 80% Carga Total (Half o Open) · 3 min pausa',
      },
      {
        code: 'B',
        label: '7:3s · 82.5%',
        effort: 'very_hard',
        targetPctOverride: 82.5,
        primaryPrescriptionOverride: '6 × 5 reps (7s:3s) @ 82.5% Carga Total · 3m pausa',
        prescriptionNote: '6 × 5 reps (7s:3s) @ 82.5% Carga Total · 3 min pausa',
      },
      {
        code: 'C',
        label: '7:3s · 85%',
        effort: 'max_effort',
        targetPctOverride: 85,
        primaryPrescriptionOverride: '6 × 5 reps (7s:3s) @ 85% Carga Total · 3m pausa',
        prescriptionNote: '6 × 5 reps (7s:3s) @ 85% Carga Total · 3 min pausa',
      },
    ],
  },
  rt_finger_recovery_deload: {
    subcategoryId: 'regeneration',
    effort: 'easy',
    progressions: [
      {
        code: 'A',
        label: '7:3s · 30%',
        effort: 'easy',
        targetPctOverride: 30,
        primaryPrescriptionOverride: '15 × 6 reps (7s:3s) @ 30% Carga Total · 1m pausa',
        prescriptionNote: '15 × 6 reps (7s:3s) @ 30% Carga Total · 1 min pausa (Regeneración)',
        primaryTimerOverride: { sets: 15, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'B',
        label: '7:3s · 32.5%',
        effort: 'easy',
        targetPctOverride: 32.5,
        primaryPrescriptionOverride: '15 × 6 reps (7s:3s) @ 32.5% Carga Total · 1m pausa',
        prescriptionNote: '15 × 6 reps (7s:3s) @ 32.5% Carga Total · 1 min pausa',
        primaryTimerOverride: { sets: 15, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'C',
        label: '7:3s · 35%',
        effort: 'moderate',
        targetPctOverride: 35,
        primaryPrescriptionOverride: '15 × 6 reps (7s:3s) @ 35% Carga Total · 1m pausa',
        prescriptionNote: '15 × 6 reps (7s:3s) @ 35% Carga Total · 1 min pausa',
        primaryTimerOverride: { sets: 15, repsPerSet: 6, workSeconds: 7, restBetweenRepsSeconds: 3, restBetweenSetsSeconds: 60 },
      },
    ],
  },
  rt_crimpd_pinch_repeaters_wrist: {
    subcategoryId: 'finger_strength',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: 'Pinza 80%',
        effort: 'hard',
        primaryPrescriptionOverride: 'Pinch Repeaters 7:3 @ 80% RPE 7.5 · 90s pausa',
        prescriptionNote: 'Pinch Repeaters 7:3 @ 80% 1RM Pinza · 90s pausa',
      },
      {
        code: 'B',
        label: 'Pinza 85%',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Pinch Repeaters 7:3 @ 85% RPE 8.5 · 90s pausa',
        prescriptionNote: 'Pinch Repeaters 7:3 @ 85% 1RM Pinza · 90s pausa',
      },
      {
        code: 'C',
        label: 'Pinch Max 90%',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Pinch Block Max 6×10s/lado @ 90% 1RM · 30s/90s',
        prescriptionNote: 'Pinch Block Max 6×10s/lado @ 90% 1RM Pinza · 30s lados / 90s series',
        stepsOverride: [
          { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'finger_wide_pinch_block_max', roleLabel: 'Principal' },
          { exerciseId: 'prehab_hoopers_wrist_stability_band_ext', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
  },
  rt_gym_climber_upper_core: {
    subcategoryId: 'upper_body',
    effort: 'very_hard',
    progressions: [
      {
        code: 'A',
        label: 'Dominadas 85%',
        effort: 'hard',
        targetPctOverride: 85,
        primaryPrescriptionOverride: 'Weighted Pull-ups 5×3 @ 85% 1RM/2RM · 3m pausa',
        prescriptionNote: 'Weighted Pull-ups 5×3 @ 85% de 2RM · 3 min pausa',
        primaryTimerOverride: { sets: 5, workSeconds: 20, restBetweenSetsSeconds: 180 },
      },
      {
        code: 'B',
        label: 'Dominadas 90%',
        effort: 'very_hard',
        targetPctOverride: 90,
        primaryPrescriptionOverride: 'Weighted Pull-ups 5×3 @ 90% 1RM/2RM · 3m pausa',
        prescriptionNote: 'Weighted Pull-ups 5×3 @ 90% de 2RM · 3 min pausa',
        primaryTimerOverride: { sets: 5, workSeconds: 20, restBetweenSetsSeconds: 180 },
      },
      {
        code: 'C',
        label: 'Dominadas 95%',
        effort: 'max_effort',
        targetPctOverride: 95,
        primaryPrescriptionOverride: 'Weighted Pull-ups 4×3 @ 95% 1RM/2RM · 3m pausa',
        prescriptionNote: 'Weighted Pull-ups 4×3 @ 95% de 2RM · 3 min pausa',
        primaryTimerOverride: { sets: 4, workSeconds: 18, restBetweenSetsSeconds: 180 },
      },
    ],
  },
  rt_gym_legs_heelhooks: { subcategoryId: 'antagonist_lower', effort: 'hard' },
  rt_core_overhang_tension: { subcategoryId: 'core', effort: 'very_hard' },
  rt_prehab_antagonist_armor: { subcategoryId: 'antagonist_lower', effort: 'moderate' },
  rt_mobility_hips_highsteps: { subcategoryId: 'flexibility', effort: 'moderate' },
  rt_mobility_thoracic_shoulders: { subcategoryId: 'flexibility', effort: 'easy' },
  rt_technique_feet_hips_reading: { subcategoryId: 'technique', effort: 'moderate' },
  rt_assessment_battery_full: {
    subcategoryId: 'assessment_test',
    effort: 'max_effort',
    progressions: [
      {
        code: 'A',
        label: 'Half Crimp',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Test 20 mm 7s Semiarqueo + Dominada 2RM + Core',
        prescriptionNote: 'Test 20 mm 7s en Semiarqueo estricto + Dominada 2RM + Core',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'finger_benchmark_battery_20mm_14mm', roleLabel: 'Principal' },
          { exerciseId: 'prehab_9c_lattice_full_assessment', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Open Crimp',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Test 20 mm 7s Mano Abierta 4F + Dominada 2RM',
        prescriptionNote: 'Test 20 mm 7s en Mano Abierta 4 dedos + Dominada 2RM + Core',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'finger_crimpd_open_grip_f3_test', roleLabel: 'Principal' },
          { exerciseId: 'prehab_9c_lattice_full_assessment', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Front 3 Drag',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Test 20 mm 7s 3 Dedos Frontales (3FD) + Pinch 1RM',
        prescriptionNote: 'Test 20 mm 7s en 3 Dedos Frontales (3FD) + Pinch 1RM + Core',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'finger_crimpd_open_grip_f3_test', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_pinch_strength_test', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
  },
  rt_quick_climbing_bible_warmup: { subcategoryId: 'flexibility', effort: 'easy' },
  rt_quick_beastmaking_daily_stretch: { subcategoryId: 'flexibility', effort: 'easy' },
  rt_quick_beastmaking_hand_care: { subcategoryId: 'flexibility', effort: 'easy' },
  rt_quick_c4hp_home_recruitment: {
    subcategoryId: 'finger_strength',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: 'Edge Lift A',
        effort: 'hard',
        primaryPrescriptionOverride: '4 × 10s/mano en bloque 20 mm @ RPE 7/10 · 60s',
        prescriptionNote: '4×10s/mano en bloque 20 mm a RPE 7/10 · 60s pausa',
        primaryTimerOverride: { sets: 4, workSeconds: 10, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'B',
        label: 'Edge Lift B',
        effort: 'very_hard',
        primaryPrescriptionOverride: '6 × 10s/mano en bloque 20 mm @ RPE 8.5/10 · 60s',
        prescriptionNote: '6×10s/mano en bloque 20 mm a RPE 8.5/10 · 60s lados/series',
        primaryTimerOverride: { sets: 6, workSeconds: 10, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'C',
        label: 'Edge Lift C',
        effort: 'max_effort',
        primaryPrescriptionOverride: '6 × 7s/mano en bloque 20 mm @ RPE 9/10 · 90s',
        prescriptionNote: '6×7s/mano en bloque 20 mm a RPE 9/10 · 90s pausa',
        primaryTimerOverride: { sets: 6, workSeconds: 7, restBetweenSetsSeconds: 90 },
      },
    ],
  },
  rt_quick_beastmaking_emom_bar: {
    subcategoryId: 'upper_body',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: 'On Min · 3 reps',
        effort: 'moderate',
        primaryPrescriptionOverride: 'EMOM 5 × 3 dominadas (cada minuto · Nivel A)',
        prescriptionNote: '5 × 3 dominadas cada minuto (On the Minute A)',
        primaryTimerOverride: { mode: 'emom', sets: 5, workSeconds: 60, restBetweenSetsSeconds: 0 },
      },
      {
        code: 'B',
        label: 'On Min · 5 reps',
        effort: 'hard',
        primaryPrescriptionOverride: 'EMOM 5 × 5 dominadas (cada minuto · Nivel B)',
        prescriptionNote: '5 × 5 dominadas cada minuto (On the Minute B)',
        primaryTimerOverride: { mode: 'emom', sets: 5, workSeconds: 60, restBetweenSetsSeconds: 0 },
      },
      {
        code: 'C',
        label: 'On Min · 10 reps',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'EMOM 5 × 10 dominadas (cada minuto · Nivel C)',
        prescriptionNote: '5 × 10 dominadas cada minuto (On the Minute C)',
        primaryTimerOverride: { mode: 'emom', sets: 5, workSeconds: 60, restBetweenSetsSeconds: 0 },
      },
    ],
  },
  rt_quick_minute_on_off_wall: {
    subcategoryId: 'aerobic_capacity',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: '1 On / 1 Off',
        effort: 'hard',
        primaryPrescriptionOverride: '10 × (1 min escalando : 1 min pausa)',
        prescriptionNote: '10 × (1 min escalando : 1 min pausa) 2 grados bajo flash',
        primaryTimerOverride: { sets: 1, repsPerSet: 10, workSeconds: 60, restBetweenRepsSeconds: 60 },
      },
      {
        code: 'B',
        label: '1 On / 2 Off',
        effort: 'hard',
        primaryPrescriptionOverride: '10 × (1 min intenso : 2 min pausa)',
        prescriptionNote: '10 × (1 min más intenso : 2 min pausa) 1 grado bajo flash',
        durationDeltaMin: 10,
        primaryTimerOverride: { sets: 1, repsPerSet: 10, workSeconds: 60, restBetweenRepsSeconds: 120 },
      },
      {
        code: 'C',
        label: '16 × 1m:1m',
        effort: 'very_hard',
        primaryPrescriptionOverride: '16 × (1 min escalando : 1 min pausa)',
        prescriptionNote: '16 × (1 min escalando : 1 min pausa) volumen extendido',
        durationDeltaMin: 12,
        primaryTimerOverride: { sets: 1, repsPerSet: 16, workSeconds: 60, restBetweenRepsSeconds: 60 },
      },
    ],
  },
  rt_quick_climbing_bible_bodyweight: { subcategoryId: 'antagonist_lower', effort: 'moderate' },
  rt_quick_climbing_bible_rings: { subcategoryId: 'upper_body', effort: 'hard' },
  rt_quick_climbing_bible_4_weights: {
    subcategoryId: 'antagonist_lower',
    effort: 'hard',
    progressions: [
      {
        code: 'A',
        label: 'Deadlift RPE 5',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Peso Muerto 3×5 @ RPE 5/10 · 2m30s pausa',
        prescriptionNote: 'Peso Muerto 3×5 @ RPE 5/10 · 2m30s pausa (técnica/base)',
      },
      {
        code: 'B',
        label: 'Deadlift RPE 7',
        effort: 'hard',
        primaryPrescriptionOverride: 'Peso Muerto 3×5 @ RPE 7/10 · 2m30s pausa',
        prescriptionNote: 'Peso Muerto 3×5 @ RPE 7/10 · 2m30s pausa (estándar Crimpd)',
      },
      {
        code: 'C',
        label: 'Deadlift RPE 8',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Peso Muerto 4×5 @ RPE 8/10 · 3m pausa',
        prescriptionNote: 'Peso Muerto 4×5 @ RPE 8/10 · 3m pausa (fuerza máxima)',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 4, workSeconds: 30, restBetweenSetsSeconds: 180 },
      },
    ],
  },
  rt_quick_horst_antagonists_2x: { subcategoryId: 'antagonist_lower', effort: 'moderate' },
  rt_quick_horst_smr_cooldown: { subcategoryId: 'flexibility', effort: 'easy' },
  rt_quick_new_alpinism_core: { subcategoryId: 'core', effort: 'hard' },
  rt_quick_self_coached_drills: { subcategoryId: 'technique', effort: 'moderate' },
  rt_quick_rock_warriors_mental: { subcategoryId: 'technique', effort: 'moderate' },
};

// === 42 NUEVAS RUTINAS CRIMPD PARA CUBRIR EL 100% DEL CATÁLOGO DE 242 WORKOUTS ===
export const CRIMPD_EXTRA_ROUTINES: CrimpdRoutineDef[] = [
  // --- ENDURANCE: AEROBIC CAPACITY & REGENERATION ---
  {
    id: 'rt_crimpd_50_50_routes',
    categoryId: 'endurance',
    subcategoryId: 'aerobic_capacity',
    effort: 'hard',
    title: 'Crimpd "50-50" en Vías (Fácil + Moderado)',
    subtitle: '3×4 largos mezclando 2 vías fáciles y 2 moderadas para aclarar lactato escalando',
    levelLabel: 'Intermedio',
    energyTag: 'AeroCap · Cuerda',
    whyItWorks:
      'Alterna largos moderados con largos fáciles en la misma serie (10 min de descanso entre series) para entrenar la recuperación activa real en pared.',
    sourcesLabel: 'Crimpd (50-50), Hörst, Giles (2021)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_50_50_routes', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_aero_4s',
    categoryId: 'endurance',
    subcategoryId: 'aerobic_capacity',
    effort: 'moderate',
    title: 'Crimpd "Aero 4s" (4×4 Aeróbico en Vías)',
    subtitle: '4 series de 4 largos seguidos 4 grados bajo tu flash con 10 min de pausa',
    levelLabel: 'Todos los niveles',
    energyTag: 'AeroCap · 4×4',
    whyItWorks:
      'A diferencia del 4×4 láctico, aquí mantienes un ritmo continuo y respirable durante 4 largos completos para expandir la red capilar del antebrazo.',
    sourcesLabel: 'Crimpd (Aero 4s), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_aero_4s_routes', roleLabel: 'Principal' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_drop_intervals',
    categoryId: 'endurance',
    subcategoryId: 'aerobic_capacity',
    effort: 'moderate',
    title: 'Crimpd "Drop Intervals" (Bloques Descendentes)',
    subtitle: '6 series de 6 bloques de mayor a menor dificultad para deshinchar en pared',
    levelLabel: 'Todos los niveles',
    energyTag: 'AeroCap · Bloque',
    whyItWorks:
      'Genera congestión moderada en los dos primeros bloques y fuerza a tu antebrazo a aclarar metabolitos mientras sigues escalando los 4 bloques fáciles.',
    sourcesLabel: 'Crimpd (Drop Intervals), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_drop_intervals', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_lattice_board_1_2s',
    categoryId: 'endurance',
    subcategoryId: 'aerobic_capacity',
    effort: 'hard',
    title: 'Crimpd "Lattice Board 1-2s" (10 × 1m:2m)',
    subtitle: '10 series de 1 min continuo en plafón/circuito con 2 min de pausa',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'AeroCap · Board',
    whyItWorks:
      'Intervalos 1:2 en tablero o travesía que construyen capacidad aeróbica específica de regleta y romo con recuperación controlada.',
    sourcesLabel: 'Crimpd (Lattice Board 1-2s), Giles (2021)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_lattice_board_1_2s', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_continuity_10x10',
    categoryId: 'endurance',
    subcategoryId: 'regeneration',
    effort: 'moderate',
    title: 'Crimpd "Continuity 10×10" + Varied ARC',
    subtitle: 'Bloques largos de 8–10 min continuos muy fáciles para capilarización y soltura',
    levelLabel: 'Todos los niveles',
    energyTag: 'Regeneración · ARC',
    whyItWorks:
      'Mantiene flujo sanguíneo elevado sin generar bomba láctica ni fatiga neural, ideal en fase base o semanas de descarga.',
    sourcesLabel: 'Crimpd (Continuity 10x10 & Varied ARC), Hörst',
    progressions: [
      {
        code: 'A',
        label: 'Continuity 5×3',
        effort: 'easy',
        primaryPrescriptionOverride: '3 × 5 min escalada fácil : 3 min pausa (~25m)',
        prescriptionNote: '3 × 5 min escalada fácil : 3 min pausa (~25 min)',
        primaryTimerOverride: { sets: 3, workSeconds: 300, restBetweenSetsSeconds: 180 },
        stepsOverride: [
          { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
          { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
          { exerciseId: 'end_crimpd_5_on_3_off', roleLabel: 'Principal' },
          { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Varied ARC 3×8',
        effort: 'moderate',
        primaryPrescriptionOverride: '3 × 8 min variando ángulos : 3 min pausa (~35m)',
        prescriptionNote: '3 × 8 min variando inclinaciones : 3 min pausa (~35 min)',
        primaryTimerOverride: { sets: 3, workSeconds: 480, restBetweenSetsSeconds: 180 },
        stepsOverride: [
          { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
          { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
          { exerciseId: 'end_crimpd_varied_arc', roleLabel: 'Principal' },
          { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Continuity 10×10',
        effort: 'moderate',
        primaryPrescriptionOverride: '3 × 10 min continuo muy fácil : 10 min pausa (~60m)',
        prescriptionNote: '3 × 10 min continuo muy fácil : 10 min pausa (~60 min)',
        primaryTimerOverride: { sets: 3, workSeconds: 600, restBetweenSetsSeconds: 600 },
        stepsOverride: [
          { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
          { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
          { exerciseId: 'end_crimpd_continuity_10x10', roleLabel: 'Principal' },
          { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_continuity_10x10', roleLabel: 'Principal' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_varied_arc_regen',
    categoryId: 'endurance',
    subcategoryId: 'regeneration',
    effort: 'moderate',
    title: 'Crimpd "Varied ARC Session" (3 × 8 min Ángulos Variados)',
    subtitle: 'Escalada aeróbica continua cambiando placa, vertical y desplome suave (3 min pausa)',
    levelLabel: 'Todos los niveles',
    energyTag: 'Regeneración · ARC',
    whyItWorks:
      'Varia ángulos y presas durante 3 bloques de 8 minutos sin subir de congestión suave para mejorar técnica y recuperación local.',
    sourcesLabel: 'Crimpd (Varied ARC Session), Hörst',
    isQuick: true,
    bookBadge: 'Crimpd ARC',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_varied_arc', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- POWER ENDURANCE: AEROBIC POWER & ANAEROBIC CAPACITY ---
  {
    id: 'rt_crimpd_boulder_intervals_20',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'hard',
    title: 'Crimpd "Boulder Intervals" (20 Bloques en 20 Min)',
    subtitle: '20 bloques moderados seguidos con 30s de pausa para potencia aeróbica en bloque',
    levelLabel: 'Intermedio',
    energyTag: 'AeroPow · 20 en 20',
    whyItWorks:
      'Densidad altísima de escalada en 20 minutos efectivos que entrena la resíntesis rápida de fosfocreatina entre bloques seguidos.',
    sourcesLabel: 'Crimpd (Boulder Intervals), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_boulder_intervals_20', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_broken_quarters',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'very_hard',
    title: 'Crimpd "Broken Quarters" (4×4 Tramos de 10 Movs)',
    subtitle: 'Vías 1–2 grados sobre flash partidas en 4 cuartos con 15s de pausa y 10m entre series',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AeroPow · Cuerda',
    whyItWorks:
      'Te permite acumular gran volumen en movimientos por encima de tu grado a vista gestionando micro-reposos de 15s.',
    sourcesLabel: 'Crimpd (Broken Quarters), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_broken_quarters', roleLabel: 'Principal' },
      { exerciseId: 'end_active_wall_recovery_gtox', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_campus_laddering_pe',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'max_effort',
    title: 'Crimpd "Campus Laddering" (Con Pies · Pausa 1:1)',
    subtitle: '6 series al fallo en campus con pies apoyados descansando el mismo tiempo trabajado',
    levelLabel: 'Avanzado',
    energyTag: 'AeroPow · Campus',
    whyItWorks:
      'Aísla la resistencia local de flexores y tracción superior sin depender de vías largas, protegiendo las poleas al mantener pies en listón.',
    sourcesLabel: 'Crimpd (Campus Laddering), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_campus_laddering_feeton', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_capacity_power_routes',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'very_hard',
    title: 'Crimpd "Capacity Power" (5×2 Dobles Largos)',
    subtitle: '5 series de 2 largos seguidos 1–2 grados bajo flash con 10 min de pausa',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AeroPow · Vías Largas',
    whyItWorks:
      'Construye resistencia específica para vías deportivas largas (25–40 m) obligándote a escalar fino el segundo largo bajo bomba alta.',
    sourcesLabel: 'Crimpd (Capacity Power), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_capacity_power_double_laps', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_lb_broken_sets',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'very_hard',
    title: 'Crimpd "LB Broken Sets" (4×4 Tramos en Tablero)',
    subtitle: '4 series × 4 bloques de 90s en circuito de tablero (30s pausa / 10m series)',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AeroPow · Circuito',
    whyItWorks:
      'Divide tu circuito límite en 4 tramos repetibles con 30s de descarga para acumular mucho más tiempo efectivo en zona de congestión alta.',
    sourcesLabel: 'Crimpd (LB Broken Sets), Giles (2021)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_lb_broken_sets', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_route_pyramid',
    categoryId: 'power_endurance',
    subcategoryId: 'aerobic_power',
    effort: 'very_hard',
    title: 'Crimpd "Route Pyramid" (Pirámide de 8 Vías)',
    subtitle: 'Sube progresivamente hasta tu grado límite y baja escalando limpio con 10m de pausa',
    levelLabel: 'Todos los niveles',
    energyTag: 'Pirámide · Cuerda',
    whyItWorks:
      'Combina calentamiento progresivo, pegues al límite y volumen de consolidación en bajada en una sola sesión redonda de cuerda.',
    sourcesLabel: 'Crimpd (Route Pyramid), Hörst',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mental_breath_soft_eyes_ilgner', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_route_pyramid', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_broken_redpoint',
    categoryId: 'power_endurance',
    subcategoryId: 'anaerobic_capacity',
    effort: 'very_hard',
    title: 'Crimpd "Broken Redpoint" (3×3 Cruxes de Proyecto)',
    subtitle: 'Repite 3 veces seguidas (1m pausa) la sección dura de tu proyecto × 3 series',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AnCap · Proyecto',
    whyItWorks:
      'Simula llegar al crux final de tu vía proyecto con los antebrazos ya cargados para automatizar pies y agarres bajo estrés láctico.',
    sourcesLabel: 'Crimpd (Broken Redpoint), Ilgner',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_broken_redpoint', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- STRENGTH & POWER: BOULDERING, POWER & FINGER STRENGTH ---
  {
    id: 'rt_crimpd_board_10',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'very_hard',
    title: 'Crimpd "Board 10" (10 Bloques en Board · 3m Pausa)',
    subtitle: '10 problemas exigentes en Moon/Kilter/Tension Board manteniendo descansos completos',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Fuerza · Board',
    whyItWorks:
      'Volumen controlado de 10 problemas de alta intensidad en board con pausas estrictas de 3 min para maximizar fuerza de dedos y tensión.',
    sourcesLabel: 'Crimpd (Board 10), Feehally',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'power_crimpd_board_10', roleLabel: 'Principal' },
      { exerciseId: 'core_hanging_lsit', roleLabel: 'Core' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_circuit_boulder_repeats',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'very_hard',
    title: 'Crimpd "Circuit Boulder Repeats" (4×4 de 30s)',
    subtitle: '4 bloques sostenidos (~30s) repetidos 4 veces con 2 min de pausa real',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Bloque Sostenido',
    whyItWorks:
      'Desarrolla fuerza específica en bloques de 8–12 movimientos atacando tus debilidades con descanso suficiente para repetir con calidad.',
    sourcesLabel: 'Crimpd (Circuit Boulder Repeats), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'power_crimpd_circuit_boulder_repeats', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_competition_boulder_sets',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'max_effort',
    title: 'Crimpd "Competition Boulder Sets" (6×4 min Formato Comp)',
    subtitle: '6 bloques a vista en ventanas de 4–5 min con 4 min de pausa simulando competición',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Competición · Bloque',
    whyItWorks:
      'Entrena lectura ultrarrápida, adaptación al primer pegue y gestión emocional bajo reloj igual que una ronda oficial de bloque.',
    sourcesLabel: 'Crimpd (Competition Boulder Sets), Mobråten & Christophersen',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_route_reading_making_map', roleLabel: 'Activación' },
      { exerciseId: 'power_comp_5_in_5_minutes', roleLabel: 'Principal' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_pyramids_volume',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'very_hard',
    title: 'Crimpd "Pyramids" & Volume Bouldering',
    subtitle: 'Elige entre Pirámide de 15 bloques (A) o Volumen de 20 bloques bajo flash (B)',
    levelLabel: 'Todos los niveles',
    energyTag: 'Bloque · Pirámide/Vol',
    whyItWorks:
      'Permite escalar mucho volumen técnico o construir una pirámide progresiva hasta tu máximo con descansos ordenados de 2–3 minutos.',
    sourcesLabel: 'Crimpd (Pyramids & Volume Bouldering)',
    progressions: [
      {
        code: 'A',
        label: 'Volume (20 blq)',
        effort: 'moderate',
        primaryPrescriptionOverride: '20 bloques 1–2 grados bajo flash · 2 min pausa',
        prescriptionNote: '20 bloques 1–2 grados bajo flash · 2 min pausa (~50 min)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'end_volume_mileage_boulders_75pct', roleLabel: 'Principal' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Pyramids (15 blq)',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Pirámide de 15 bloques (subida y bajada) · 3m pausa',
        prescriptionNote: 'Pirámide de 15 bloques subiendo a límite y bajando · 3 min pausa (~60 min)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'power_boulder_pyramids_32123', roleLabel: 'Principal' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Hard Projecting',
        effort: 'max_effort',
        primaryPrescriptionOverride: '4 proyectos de 3–5 pasos al límite · 3m pausa',
        prescriptionNote: '4 proyectos de 3–5 pasos al límite · 2–3 min pausa (~60 min)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
          { exerciseId: 'power_limit_bouldering_anpow', roleLabel: 'Principal' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'power_boulder_pyramids_32123', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_strength_intervals',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'very_hard',
    title: 'Crimpd "Strength Intervals" (6×3 Bloques Duros)',
    subtitle: '6 bloques exigentes (1–2 grados bajo máximo) × 3 repeticiones con 3 min de pausa',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Fuerza · 6×3 Bloque',
    whyItWorks:
      'Prioriza reclutamiento neuromuscular en 18 pegues de calidad manteniendo pausas estrictas de 3 minutos para evitar fatiga láctica.',
    sourcesLabel: 'Crimpd (Strength Intervals), Feehally',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'power_crimpd_strength_intervals', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_style_triad',
    categoryId: 'strength_power',
    subcategoryId: 'bouldering',
    effort: 'max_effort',
    title: 'Crimpd "Style Triad" (3×5 Bloques al Límite en 3 Estilos)',
    subtitle: '3 estilos distintos al límite (regleta, romo/compresión, coordinación) × 5 pegues',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Límite · 3 Estilos',
    whyItWorks:
      'Entrena fuerza máxima en tu grado límite obligándote a alternar 3 estilos distintos con pausas completas de 3–5 minutos.',
    sourcesLabel: 'Crimpd (Style Triad), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'power_crimpd_style_triad', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_boulder_campus_latches',
    categoryId: 'strength_power',
    subcategoryId: 'power',
    effort: 'max_effort',
    title: 'Crimpd "Boulder Campus" + Latches & Wide Boy Ladders',
    subtitle: 'Potencia explosiva de tren superior y fuerza de contacto en campus y bloques sin pies',
    levelLabel: 'Avanzado – Élite',
    energyTag: 'Potencia · Campus',
    whyItWorks:
      'Combina cierres explosivos (Latches), escaleras anchas (Wide Boy Ladders) y bloques cortos sin pies respetando descansos largos para máxima velocidad.',
    sourcesLabel: 'Crimpd (Boulder Campus, Campus Latches & Wide Boy Ladders)',
    progressions: [
      {
        code: 'A',
        label: 'Boulder Campus',
        effort: 'very_hard',
        primaryPrescriptionOverride: '4×3 bloques cortos en cazos sin pies · 3m pausa',
        prescriptionNote: '4×3 bloques cortos en cazos sin pies · 3 min pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'power_crimpd_boulder_campus', roleLabel: 'Principal' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Campus Latches',
        effort: 'very_hard',
        primaryPrescriptionOverride: '3×6 Campus Latches (10s/2m) + Lanzamientos con pies',
        prescriptionNote: '3×6 Campus Latches (10s entre reps · 2 min series) + One-Arm Lunging',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'campus_crimpd_latches', roleLabel: 'Principal' },
          { exerciseId: 'power_one_arm_lunging_feeton', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Wide Boy Ladders',
        effort: 'max_effort',
        primaryPrescriptionOverride: '2× Wide 1-2-3 + 6× Wide 1-3-5 + Latches · 2m pausa',
        prescriptionNote: '2× Wide 1-2-3 + 6× Wide 1-3-5 · 2 min pausa (Élite)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'campus_crimpd_wide_boy_ladders', roleLabel: 'Principal' },
          { exerciseId: 'campus_crimpd_latches', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'power_crimpd_boulder_campus', roleLabel: 'Principal' },
      { exerciseId: 'campus_crimpd_latches', roleLabel: 'Complemento' },
      { exerciseId: 'campus_crimpd_wide_boy_ladders', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- FINGER STRENGTH (ALL CRIMPD FAMILIES WITH A/B/C) ---
  {
    id: 'rt_crimpd_emil_submax_daily',
    categoryId: 'finger_health',
    subcategoryId: 'finger_strength',
    effort: 'easy',
    title: 'Crimpd "Emil’s Sub-max Daily" (6 Agarres · 10 min)',
    subtitle: 'Rutina diaria sin fatiga (pies en suelo, RPE 2/10) + cuidado articular de manos',
    levelLabel: 'Todos los niveles',
    energyTag: 'Diaria · Tendón',
    whyItWorks:
      'Estimula la remodelación tendinosa a muy baja carga (RPE 2/10, 10s:20s en 6 posiciones de agarre) sin interferir con tus sesiones de escalada.',
    sourcesLabel: 'Crimpd (Emil Sub-max Daily & Finger Care), Dr. Keith Baar',
    isQuick: true,
    bookBadge: 'Crimpd / Emil',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_emil_submax_daily', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_finger_care_3', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_horst_finger_isolation_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_varied_grips_abc',
    categoryId: 'finger_health',
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    title: 'Crimpd "Varied Grips" (4 Agarres · Progresión A/B/C)',
    subtitle: 'Half Crimp, Front 3 HC, Back 3 HC y Front 3 Open Drag en 20 mm (5s @ RPE 8)',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: '4 Agarres · 20 mm',
    whyItWorks:
      'Construye fuerza equilibrada en los 4 agarres principales de roca (incluyendo bidedos/tridedos traseros y drag) evitando puntos débiles por agarre.',
    sourcesLabel: 'Crimpd (Varied Grips A/B/C), Feehally',
    progressions: [
      {
        code: 'A',
        label: 'Varied A (RPE 7)',
        effort: 'hard',
        primaryPrescriptionOverride: '8 series (2/agarre) × 5s @ RPE 7/10 · 2m pausa',
        prescriptionNote: '2 series por agarre × 5s @ RPE 7/10 · 2 min pausa (15 min)',
        durationDeltaMin: -5,
        primaryTimerOverride: { sets: 8, workSeconds: 5, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'B',
        label: 'Varied B (RPE 8)',
        effort: 'very_hard',
        primaryPrescriptionOverride: '9 series (3/2/2/2) × 5s @ RPE 8/10 · 2m pausa',
        prescriptionNote: '3×HC + 2×F3 HC + 2×B3 HC + 2×F3 Drag × 5s @ RPE 8/10 · 2 min',
        primaryTimerOverride: { sets: 9, workSeconds: 5, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'C',
        label: 'Varied C (RPE 9)',
        effort: 'max_effort',
        primaryPrescriptionOverride: '12 series (3/agarre) × 5s @ RPE 9/10 · 2m30s pausa',
        prescriptionNote: '3 series por agarre × 5s @ RPE 9/10 · 2m30s pausa (25 min)',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 12, workSeconds: 5, restBetweenSetsSeconds: 150 },
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_varied_grips_4', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_small_edges_abc',
    categoryId: 'strength_power',
    subcategoryId: 'finger_strength',
    effort: 'very_hard',
    title: 'Crimpd "Small Edges" (12 mm / 10 mm / 8 mm / 6 mm)',
    subtitle: 'Fuerza máxima en micro-regletas con progresión A/B/C (70–90% o RPE 7–9)',
    levelLabel: 'Avanzado – Élite',
    energyTag: 'Micro-Regletas',
    whyItWorks:
      'Entrena específicamente la fuerza de la falange distal y la rigidez tendinosa en cantos de 6 a 12 mm manteniendo pausas de 2 minutos.',
    sourcesLabel: 'Crimpd (Small Edges 12mm / 10mm / 8mm / 6mm), López-Rivera',
    progressions: [
      {
        code: 'A',
        label: '10–12mm · 70%',
        effort: 'hard',
        primaryPrescriptionOverride: '6 × 7s en 10–12 mm @ 70% o RPE 7/10 · 2m pausa',
        prescriptionNote: '5–6 × 7s en 10–12 mm @ 70% o RPE 7/10 · 2 min pausa',
        primaryTimerOverride: { sets: 6, workSeconds: 7, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'B',
        label: '8–10mm · 80%',
        effort: 'very_hard',
        primaryPrescriptionOverride: '5 × 7s en 8–10 mm @ 80% o RPE 8/10 · 2m pausa',
        prescriptionNote: '5 × 5–7s en 8–10 mm @ 80% o RPE 8/10 · 2 min pausa',
        primaryTimerOverride: { sets: 5, workSeconds: 7, restBetweenSetsSeconds: 120 },
      },
      {
        code: 'C',
        label: '6–8mm · 90%',
        effort: 'max_effort',
        primaryPrescriptionOverride: '4 × 5s en 6–8 mm @ 90% o RPE 9/10 · 2m30s pausa',
        prescriptionNote: '4 × 5s en 6–8 mm @ 90% o RPE 9/10 · 2m30s pausa',
        primaryTimerOverride: { sets: 4, workSeconds: 5, restBetweenSetsSeconds: 150 },
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_small_edges_6_12mm', roleLabel: 'Principal' },
      { exerciseId: 'core_hanging_lsit', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_one_arm_max_hangs_abc',
    categoryId: 'strength_power',
    subcategoryId: 'finger_strength',
    effort: 'max_effort',
    title: 'Crimpd "Max Hangs — One Arm" (85% / 90% / 95%)',
    subtitle: 'Suspensiones unilaterales de 10s en 20 mm con polea de descarga + estabilidad escapular',
    levelLabel: 'Avanzado – Élite',
    energyTag: 'Dedos a 1 Mano',
    whyItWorks:
      'Elimina asimetrías izquierda/derecha y entrena estabilidad rotacional del hombro bajo alta carga unilateral sin necesidad de cinturón pesado.',
    sourcesLabel: 'Crimpd (Max Hangs One Arm 85/90/95%), Consuegra',
    progressions: [
      {
        code: 'A',
        label: '1-Arm · 85%',
        effort: 'hard',
        primaryPrescriptionOverride: '6 × 10s/mano @ 85% máx unilateral · 30s / 90s',
        prescriptionNote: '6 × 10s/lado @ 85% máx unilateral · 30s lados / 90s series',
        primaryTimerOverride: { sets: 6, repsPerSet: 2, workSeconds: 10, restBetweenRepsSeconds: 30, restBetweenSetsSeconds: 90 },
      },
      {
        code: 'B',
        label: '1-Arm · 90%',
        effort: 'very_hard',
        primaryPrescriptionOverride: '6 × 10s/mano @ 90% máx unilateral · 30s / 90s',
        prescriptionNote: '6 × 10s/lado @ 90% máx unilateral · 30s lados / 90s series',
        primaryTimerOverride: { sets: 6, repsPerSet: 2, workSeconds: 10, restBetweenRepsSeconds: 30, restBetweenSetsSeconds: 90 },
      },
      {
        code: 'C',
        label: '1-Arm · 95%',
        effort: 'max_effort',
        primaryPrescriptionOverride: '5 × 8s/mano @ 95% máx unilateral · 30s / 2m',
        prescriptionNote: '5 × 7–10s/lado @ 95% máx unilateral · 30s lados / 2m series',
        primaryTimerOverride: { sets: 5, repsPerSet: 2, workSeconds: 8, restBetweenRepsSeconds: 30, restBetweenSetsSeconds: 120 },
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'finger_crimpd_one_arm_max_hang', roleLabel: 'Principal' },
      { exerciseId: 'gym_crimpd_one_arm_hang_prep', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_bodyweight_repeaters_curls',
    categoryId: 'finger_health',
    subcategoryId: 'finger_strength',
    effort: 'hard',
    title: 'Crimpd "Bodyweight Repeaters" + Wrist/Finger Hypertrophy',
    subtitle: 'Repeaters 7:3 a peso corporal (A/B/C) + hipertrofia directa de flexores sin fatigar poleas',
    levelLabel: 'Todos los niveles',
    energyTag: 'Hipertrofia Dedos',
    whyItWorks:
      'Ideal para escaladores que aún no usan lastre o buscan añadir volumen seguro de hipertrofia de antebrazo combinando repeaters suaves y curls.',
    sourcesLabel: 'Crimpd (Bodyweight Repeaters A/B/C, Finger/Wrist Curl Hypertrophy)',
    progressions: [
      {
        code: 'A',
        label: 'BW Rep · A (4×3)',
        effort: 'moderate',
        primaryPrescriptionOverride: '4 × 3 reps (7s:3s) peso corporal · 1 min pausa',
        prescriptionNote: '4 × 3 reps (7s:3s) peso corporal en 20 mm · 1 min pausa',
        stepsOverride: [
          { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_portable_finger_curls', roleLabel: 'Principal' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
          { exerciseId: 'mob_horst_finger_isolation_stretch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'BW Rep · B (5×4)',
        effort: 'hard',
        primaryPrescriptionOverride: '5 × 4 reps (7s:3s) + Wrist Curl Hypertrophy',
        prescriptionNote: '5 × 4 reps (7s:3s) peso corporal en 20 mm · 1m30s pausa',
        stepsOverride: [
          { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_portable_finger_curls', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_wrist_curl_hypertrophy', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'BW Rep · C (6×6)',
        effort: 'very_hard',
        primaryPrescriptionOverride: '6 × 6 reps (7s:3s) Repeaters + Wrist Hypertrophy',
        prescriptionNote: '6 × 6 reps (7s:3s) peso corporal en 20 mm · 2 min pausa',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_crimpd_repeaters_7_3_70pct', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_wrist_curl_hypertrophy', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_portable_finger_curls', roleLabel: 'Principal' },
      { exerciseId: 'finger_crimpd_wrist_curl_hypertrophy', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- CONDITIONING: ANTAGONIST, UPPER BODY & CORE (ALL CRIMPD FAMILIES) ---
  {
    id: 'rt_crimpd_scapular_stabilizer_conditioning',
    categoryId: 'conditioning',
    subcategoryId: 'antagonist_lower',
    effort: 'hard',
    title: 'Crimpd "Scapular & Stabilizer Conditioning"',
    subtitle: 'Remo isométrico, press unilateral, dominada ancha, I-Y-T, rotación externa y tríceps',
    levelLabel: 'Todos los niveles',
    energyTag: 'Escápulas · Prehab',
    whyItWorks:
      'Reúne los circuitos reales de Crimpd Scapular Conditioning (4 ej) y Stabilizer Conditioning (3 ej) para blindar hombros y escápulas.',
    sourcesLabel: 'Crimpd (Scapular Conditioning & Stabilizer Conditioning)',
    progressions: [
      {
        code: 'A',
        label: 'Stabilizer (20m)',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Rotaciones externas + I-Y-T + Tricep Extension (3×10)',
        prescriptionNote: 'Rotaciones externas + Standing Y + Tricep Extension (3×10 · 1m)',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'prehab_db_external_shoulder_rotation', roleLabel: 'Principal' },
          { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Complemento' },
          { exerciseId: 'gym_crimpd_tricep_extensions', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Scapular (40m)',
        effort: 'hard',
        primaryPrescriptionOverride: 'Iso DB Row + 1-Arm Press + Dominadas + I-Y-T',
        prescriptionNote: 'Iso DB Row + 1-Arm Press + Wide Pull-up + Standing Y',
        stepsOverride: [
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_crimpd_isometric_db_row', roleLabel: 'Principal' },
          { exerciseId: 'gym_one_arm_arnold_press', roleLabel: 'Complemento' },
          { exerciseId: 'gym_regular_pullups_strict', roleLabel: 'Complemento' },
          { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Combo Completo',
        effort: 'hard',
        primaryPrescriptionOverride: 'Bloque Scapular + Stabilizer + Tricep Extension',
        prescriptionNote: 'Bloque completo Scapular + Stabilizer + Tricep Extension',
      },
    ],
    steps: [
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_crimpd_isometric_db_row', roleLabel: 'Principal' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_db_external_shoulder_rotation', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'gym_crimpd_tricep_extensions', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_forearm_shoulder_antagonists',
    categoryId: 'conditioning',
    subcategoryId: 'antagonist_lower',
    effort: 'hard',
    title: 'Crimpd "Forearm Conditioning" + Shoulder Press & Press Ups',
    subtitle: 'Sesión rápida de 20–25 min de empujes antagonistas y flexo-extensión de antebrazo',
    levelLabel: 'Todos los niveles',
    energyTag: 'Antagonistas Rápidos',
    whyItWorks:
      'Agrupa dos clásicos cortos de Crimpd (Shoulder Press & Press Ups + Forearm Conditioning) para compensar sesiones intensas de tracción.',
    sourcesLabel: 'Crimpd (Forearm Conditioning & Shoulder Press & Press Ups)',
    isQuick: true,
    bookBadge: 'Crimpd Conditioning',
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_strict_pushups', roleLabel: 'Principal' },
      { exerciseId: 'gym_one_arm_arnold_press', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_bench_bicep_press_row',
    categoryId: 'conditioning',
    subcategoryId: 'upper_body',
    effort: 'hard',
    title: 'Crimpd "Bench Press" + Press & Row + Curls (A/B/C)',
    subtitle: 'Tren superior con pesas: Press Banca (RPE 5/7/8), Press & Row (8×6) y Bicep/Hammer Curls',
    levelLabel: 'Intermedio',
    energyTag: 'Upper Body · Pesas',
    whyItWorks:
      'Cubre el bloque de pesas de Upper Body de Crimpd con empuje horizontal, empuje/tracción unilateral y salud de bíceps/braquial.',
    sourcesLabel: 'Crimpd (Bench Press, Press and Row, Bicep & Hammer Curls A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'RPE 5 · Base',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Bench 3×5 @ RPE 5 + Press & Row 6×6 + Curls 4×10',
        prescriptionNote: 'Bench 3×5 @ RPE 5 + Press & Row 6×6 + Curls 4×10',
      },
      {
        code: 'B',
        label: 'RPE 7 · Estándar',
        effort: 'hard',
        primaryPrescriptionOverride: 'Bench 3×5 @ RPE 7 + Press & Row 8×6 + Curls 6×10',
        prescriptionNote: 'Bench 3×5 @ RPE 7 + Press & Row 8×6 + Curls 6×10',
      },
      {
        code: 'C',
        label: 'RPE 8 · Intenso',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Bench 3×5 @ RPE 8 + Press & Row 8×8 + Curls pesados',
        prescriptionNote: 'Bench 3×5 @ RPE 8 + Press & Row 8×8 + Curls pesados 6×10',
        durationDeltaMin: 10,
      },
    ],
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_crimpd_bench_press', roleLabel: 'Principal' },
      { exerciseId: 'gym_crimpd_press_and_row', roleLabel: 'Complemento' },
      { exerciseId: 'gym_crimpd_bicep_hammer_curls', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_db_external_shoulder_rotation', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_rings_compression_tension',
    categoryId: 'conditioning',
    subcategoryId: 'upper_body',
    effort: 'hard',
    title: 'Crimpd "Compression & Tension" en Anillas (A/B/C)',
    subtitle: 'Prone T/Y, Low Row, Reverse Fly, Supermans y Archer Rows en anillas o TRX',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Anillas · Tensión',
    whyItWorks:
      'Fusiona las dos rutinas estrella en anillas de Crimpd (Compression A/B/C y Tension A/B/C) para construir fuerza real en desplomes y compresiones.',
    sourcesLabel: 'Crimpd (Compression A/B/C & Tension A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'Compression (A)',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Prone T + Prone Y + Low Row (3×4 a ~60° · 2m)',
        prescriptionNote: '3×4 Compression en anillas con cuerpo a ~60° · 2 min pausa (~20 min)',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_crimpd_rings_compression_triad', roleLabel: 'Principal' },
          { exerciseId: 'gym_ring_pushups', roleLabel: 'Complemento' },
          { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Tension (B)',
        effort: 'hard',
        primaryPrescriptionOverride: 'Reverse Fly + Supermans + Archer Rows (4×4 a 45°)',
        prescriptionNote: '4×4 Tension en anillas con cuerpo a ~45° · 2 min pausa (~30 min)',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_crimpd_rings_tension_triad', roleLabel: 'Principal' },
          { exerciseId: 'core_rings_superman_fallout', roleLabel: 'Core' },
          { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Combo Anillas (C)',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Compression + Tension 5×5 casi horizontal · 2m pausa',
        prescriptionNote: '5×5 casi horizontal combinando Compression + Tension (~45 min)',
      },
    ],
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_crimpd_rings_compression_triad', roleLabel: 'Principal' },
      { exerciseId: 'gym_crimpd_rings_tension_triad', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_one_arm_pullup_pathway',
    categoryId: 'conditioning',
    subcategoryId: 'upper_body',
    effort: 'very_hard',
    title: 'Crimpd "Camino a la Dominada a 1 Mano" (A/B/C)',
    subtitle: 'One-Arm Hang Prep, Pull-Up Negatives y One-Arm Assisted Pull-Ups progresivos',
    levelLabel: 'Avanzado – Élite',
    energyTag: '1-Arm Pull-Up',
    whyItWorks:
      'Reproduce la progresión completa del plan Conquer One-Arm Pull-ups de Crimpd: preparación escapular → asistidas con banda → excéntricas lentas.',
    sourcesLabel: 'Crimpd (One-arm Hang Prep, Assisted Pull-ups & Pull-up Negatives A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'Fase A (Negativas)',
        effort: 'hard',
        primaryPrescriptionOverride: 'Hang Prep + 5×3 Negativas lentas (5–8s) · 2m30s',
        prescriptionNote: 'Hang Prep + 5×3 Dominadas Negativas lentas + Pronación',
        stepsOverride: [
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_crimpd_one_arm_hang_prep', roleLabel: 'Activación' },
          { exerciseId: 'gym_crimpd_pullup_negatives', roleLabel: 'Principal' },
          { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Fase B (Asistidas)',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Hang Prep + 8×1/lado Asistidas goma media · 90s',
        prescriptionNote: 'Hang Prep + 8×1/lado Asistidas goma media (90s) + Pronación',
        stepsOverride: [
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_crimpd_one_arm_hang_prep', roleLabel: 'Activación' },
          { exerciseId: 'gym_one_arm_pullup_assisted', roleLabel: 'Principal' },
          { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Fase C (1-Arm)',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Asistidas mínimas + Negativas lentas a 1 mano',
        prescriptionNote: 'Hang Prep + 8×1/lado Asistidas mínimas + Negativas lentas a 1 mano',
      },
    ],
    steps: [
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_crimpd_one_arm_hang_prep', roleLabel: 'Activación' },
      { exerciseId: 'gym_one_arm_pullup_assisted', roleLabel: 'Principal' },
      { exerciseId: 'gym_crimpd_pullup_negatives', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_bar_extended_core',
    categoryId: 'conditioning',
    subcategoryId: 'core',
    effort: 'hard',
    title: 'Crimpd "Bar Core & Extended Core" (A/B/C)',
    subtitle: 'Hanging Leg/Knee Raises, Wipers en barra, Jack Knives en anillas y Dish Tuck',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Core · Barra/Anillas',
    whyItWorks:
      'Agrupa los dos circuitos colgados de Core de Crimpd (Bar Core y Extended Core A/B/C) para máxima transferencia a techos y desplomes.',
    sourcesLabel: 'Crimpd (Bar Core A/B/C & Extended Core A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'Bar Core (A)',
        effort: 'moderate',
        primaryPrescriptionOverride: '3×10 Hanging Knee/L-Sit + 3×10 Bent Leg Wipers · 3m',
        prescriptionNote: '3×10 Hanging Knee Raises + 3×10 Bent Leg Wipers · 2–3 min pausa',
        stepsOverride: [
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'core_hanging_lsit', roleLabel: 'Principal' },
          { exerciseId: 'core_windshield_wipers_bar', roleLabel: 'Core' },
          { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Extended (B)',
        effort: 'hard',
        primaryPrescriptionOverride: '3×10 Leg Raises + 3×10 Jack Knives + 3×10 Dish Tuck',
        prescriptionNote: '3×10 Hanging Leg Raises + 3×10 Jack Knives + 3×10 Dish Tuck · 2m',
      },
      {
        code: 'C',
        label: 'Front Lever (C)',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Front Lever + Extended Core lastrado + Wipers rectos',
        prescriptionNote: 'Front Lever + 4×10 Toes-to-Bar / Jack Knives pica + Wipers',
        stepsOverride: [
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'core_front_lever_static_prog', roleLabel: 'Principal' },
          { exerciseId: 'core_crimpd_extended_bar_dish', roleLabel: 'Core' },
          { exerciseId: 'core_windshield_wipers_bar', roleLabel: 'Core' },
          { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'core_crimpd_extended_bar_dish', roleLabel: 'Principal' },
      { exerciseId: 'core_windshield_wipers_bar', roleLabel: 'Core' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_floor_hcore_static',
    categoryId: 'conditioning',
    subcategoryId: 'core',
    effort: 'hard',
    title: 'Crimpd "Floor Core, H-Core & Static Holds" (A/B/C)',
    subtitle: 'Core completo en suelo sin barra: 6 Min Core, H-Core con peso y Static Holds',
    levelLabel: 'Todos los niveles',
    energyTag: 'Core · Suelo / Casa',
    whyItWorks:
      'Cubre todas las sesiones de core en suelo de Crimpd (6 Minute Core, Floor Core, H-Core, Partner Core y Static Holds) para hacer en casa.',
    sourcesLabel: 'Crimpd (6 Min Core, Floor Core, H-Core, Static Holds & Partner Core)',
    progressions: [
      {
        code: 'A',
        label: '6 Min / Floor A',
        effort: 'moderate',
        primaryPrescriptionOverride: '6 Min Core continuo + Hollow Body + Superman',
        prescriptionNote: '6 Min Core continuo + Hollow Body + Superman (~20 min)',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'core_crimpd_6min_core', roleLabel: 'Principal' },
          { exerciseId: 'core_hollow_body_hold_rocks', roleLabel: 'Core' },
          { exerciseId: 'core_posterior_superman_reverse_plank', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'H-Core B',
        effort: 'hard',
        primaryPrescriptionOverride: '4×10 Weighted Crunches + 4×20 Back Arches + 4×30 KB Twists',
        prescriptionNote: '4×10 Weighted Crunches + 4×20 Back Arches + 4×30 KB Twists (60s)',
      },
      {
        code: 'C',
        label: 'H-Core + Static C',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'H-Core pesado + RKC Plank + Copenhagen + Partner Core',
        prescriptionNote: 'H-Core pesado + Static Holds (Plank/Copenhagen) + Partner Core',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'core_crimpd_h_core_weighted', roleLabel: 'Principal' },
          { exerciseId: 'core_rkc_max_tension_plank', roleLabel: 'Core' },
          { exerciseId: 'core_copenhagen_adductor_plank', roleLabel: 'Core' },
          { exerciseId: 'core_crimpd_partner_core_session', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'core_crimpd_h_core_weighted', roleLabel: 'Principal' },
      { exerciseId: 'core_crimpd_6min_core', roleLabel: 'Core' },
      { exerciseId: 'core_crimpd_partner_core_session', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- FLEXIBILITY & MOBILITY (ALL CRIMPD FAMILIES) ---
  {
    id: 'rt_crimpd_active_hip_posterior',
    categoryId: 'mobility_skill',
    subcategoryId: 'flexibility',
    effort: 'moderate',
    title: 'Crimpd "Active Hip & Posterior Chain Mobility" (A/B/C)',
    subtitle: 'Movilidad activa con fuerza en rango final: Side Lunges, Horse Squats, RDLs y Pancake',
    levelLabel: 'Todos los niveles',
    energyTag: 'Movilidad Activa',
    whyItWorks:
      'Combina Active Hip Mobility y Active Posterior Chain de Crimpd para ganar fuerza real en pies altos y aperturas, no solo flexibilidad pasiva.',
    sourcesLabel: 'Crimpd (Active Hip Mobility A/B/C & Active Posterior Chain A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'Activa A (PC)',
        effort: 'moderate',
        primaryPrescriptionOverride: '3×10 Side Lunges + 3×5 Horse Squats + 6×5 Split Pulses (PC)',
        prescriptionNote: 'Sin peso externo: 3×10 Side Lunges, 3×5 Horse Squats, 3×5 RDLs y Pancake',
      },
      {
        code: 'B',
        label: 'Activa B (Pausa)',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Volumen B con pausa isométrica de 3s en rango final',
        prescriptionNote: 'Mayor volumen y pausa isométrica 3s abajo en cada repetición (~25 min)',
        durationDeltaMin: 5,
      },
      {
        code: 'C',
        label: 'Activa C (Carga)',
        effort: 'hard',
        primaryPrescriptionOverride: 'Carga ligera (mancuerna/KB) en Horse Squats, RDLs y PNF',
        prescriptionNote: 'Añade mancuerna/kettlebell ligera en Horse Squats, RDLs y PNF (~30m)',
        stepsOverride: [
          { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Calentamiento' },
          { exerciseId: 'mob_crimpd_active_hip_mobility', roleLabel: 'Principal' },
          { exerciseId: 'mob_crimpd_active_posterior_chain', roleLabel: 'Complemento' },
          { exerciseId: 'mob_pnf_pancake_adductors_crac', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_crimpd_active_hip_mobility', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_active_posterior_chain', roleLabel: 'Complemento' },
      { exerciseId: 'mob_crimpd_hip_leg_static_flex', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_daily_flex_hooper_full',
    categoryId: 'mobility_skill',
    subcategoryId: 'flexibility',
    effort: 'easy',
    title: 'Crimpd "Hooper & Ieva Full Body" + Daily Lower Body (Follow Along)',
    subtitle: 'Secuencia restaurativa guiada de 16 posturas + rutina diaria de 10 min de piernas y manos',
    levelLabel: 'Todos los niveles',
    energyTag: 'Follow Along · 25m',
    whyItWorks:
      'Integra las tres rutinas restaurativas más populares de Crimpd (Hooper & Ieva 16 poses, Daily Lower Body 6 bloques y Finger Care) para días de descanso.',
    sourcesLabel: 'Crimpd (Hooper & Ieva Full Body Mobility, Daily Lower Body, Finger Care)',
    isQuick: true,
    bookBadge: 'Crimpd / Hooper',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_crimpd_finger_care_3', roleLabel: 'Activación' },
      { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_hooper_full_body_16', roleLabel: 'Principal' },
    ],
  },
  {
    id: 'rt_crimpd_hip_leg_upper_static_abc',
    categoryId: 'mobility_skill',
    subcategoryId: 'flexibility',
    effort: 'easy',
    title: 'Crimpd "Hip, Leg & Upper Body Flexibility" (A/B/C)',
    subtitle: 'Estiramiento estático progresivo (30s / 60s / 90s): Box Split, Mariposa, Psoas, High Step y Pecho',
    levelLabel: 'Todos los niveles',
    energyTag: 'Flexibilidad Estática',
    whyItWorks:
      'Reúne exactamente las progresiones de duración A (30s), B (60s) y C (90s) de Hip & Leg Flexibility, Upper Body Mobility y Forearm Mobility de Crimpd.',
    sourcesLabel: 'Crimpd (Hip & Leg, Upper Body & Forearm Mobility A/B/C)',
    progressions: [
      {
        code: 'A',
        label: 'Estática A (30s)',
        effort: 'easy',
        primaryPrescriptionOverride: '4 × 30s por postura (Box Split, Mariposa, Psoas, High Step)',
        prescriptionNote: '4 × 30s por postura · 60s pausa (~30 min)',
        primaryTimerOverride: { sets: 4, workSeconds: 30, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'B',
        label: 'Estática B (60s)',
        effort: 'easy',
        primaryPrescriptionOverride: '3–4 × 60s por postura · 60s pausa (~35 min)',
        prescriptionNote: '3–4 × 60s por postura · 60s pausa (~35 min)',
        durationDeltaMin: 5,
        primaryTimerOverride: { sets: 3, workSeconds: 60, restBetweenSetsSeconds: 60 },
      },
      {
        code: 'C',
        label: 'Estática C (90s)',
        effort: 'moderate',
        primaryPrescriptionOverride: '3 × 90s por postura · 60s pausa (~45 min)',
        prescriptionNote: '3 × 90s por postura · 60s pausa (~45 min)',
        durationDeltaMin: 12,
        primaryTimerOverride: { sets: 3, workSeconds: 90, restBetweenSetsSeconds: 60 },
      },
    ],
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_crimpd_finger_care_3', roleLabel: 'Activación' },
      { exerciseId: 'mob_crimpd_hip_leg_static_flex', roleLabel: 'Principal' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Complemento' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_warmup_protocol_official',
    categoryId: 'mobility_skill',
    subcategoryId: 'flexibility',
    effort: 'easy',
    title: 'Crimpd "Warm Up Protocol" (Bloque y Vías · 25–30 min)',
    subtitle: 'Calentamiento oficial en 5 fases: Cardio 5m → Movilidad → Pared suave → 3 Agarres → Bloque/Vía',
    levelLabel: 'Todos los niveles',
    energyTag: 'Warm-Up Oficial',
    whyItWorks:
      'Replica exactamente el Warm Up Protocol de Crimpd (Bouldering y Route Climbing) encadenando movilidad dinámica, Basic Grip Engagement y rampa progresiva.',
    sourcesLabel: 'Crimpd (Warm Up Protocol - Bouldering & Route Climbing, Basic Grip Engagement)',
    isQuick: true,
    bookBadge: 'Crimpd Warm-Up',
    progressions: [
      {
        code: 'A',
        label: 'Bloque (25m)',
        effort: 'easy',
        primaryPrescriptionOverride: 'Cardio 5m + Movilidad + Bloques progresivos + 3 Agarres',
        prescriptionNote: 'Cardio 5m + Movilidad + Bloques fáciles + 3 Agarres + Bloques medios',
      },
      {
        code: 'B',
        label: 'Vías (30m)',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Cardio 5m + Movilidad + 2 Vías fáciles + 3 Agarres + 1 Vía media',
        prescriptionNote: 'Cardio 5m + Movilidad + Vías fáciles + 3 Agarres + Vías con ligero bombeo',
        durationDeltaMin: 5,
      },
      {
        code: 'C',
        label: 'Board / Regleta',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Warm-up + Basic Grip Engagement + Tendon Glides',
        prescriptionNote: 'Añade activación tendinosa y 3 cuelgues progresivos 60–75% en 20 mm',
        stepsOverride: [
          { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
          { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_basic_grip_engagement', roleLabel: 'Complemento' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Principal' },
      { exerciseId: 'finger_crimpd_basic_grip_engagement', roleLabel: 'Complemento' },
    ],
  },

  // --- TECHNIQUE (ALL 12 CRIMPD TECHNIQUE DRILLS) ---
  {
    id: 'rt_crimpd_scorpion_tension_drills',
    categoryId: 'mobility_skill',
    subcategoryId: 'technique',
    effort: 'hard',
    title: 'Crimpd "Scorpion Drill" (Hooper’s Beta) + Tension Drills',
    subtitle: 'Domina la patada escorpión (A/B/C) y la tensión corporal en desplomes sin soltar pies',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Técnica Desplome',
    whyItWorks:
      'Combina los 3 niveles de Hooper’s Beta Scorpion Drill con Tension Activation / Project / Trainers de Crimpd para mantener pies pegados en techos.',
    sourcesLabel: 'Crimpd (Hooper’s Beta Scorpion Drill A/B/C & Tension Drills)',
    progressions: [
      {
        code: 'A',
        label: 'Scorpion A (Inic.)',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Floor Scorpion (3×3×10s) → Bar (3×5) → Foot Cut (4×3)',
        prescriptionNote: 'Floor Scorpion + Bar Scorpion + Foot Cut + Tension Activation (1×10)',
      },
      {
        code: 'B',
        label: 'Scorpion B (Inter.)',
        effort: 'hard',
        primaryPrescriptionOverride: 'Bar (1×5) → Large Edge (3×3) → Static Scorpion (4 sets)',
        prescriptionNote: 'Bar + Large Edge Scorpion + Static Scorpion + Tension Project (1×6)',
      },
      {
        code: 'C',
        label: 'Scorpion C (Avanz.)',
        effort: 'very_hard',
        primaryPrescriptionOverride: 'Small Edge (3×3) → Dynamic Scorpion (16 sets · 1m) + 3×3',
        prescriptionNote: 'Small Edge Scorpion + Dynamic Scorpion (16 sets) + Tension Trainers (3×3)',
        durationDeltaMin: 10,
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'tech_crimpd_scorpion_drill', roleLabel: 'Principal' },
      { exerciseId: 'tech_crimpd_tension_drills', roleLabel: 'Complemento' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_dyno_deadpoints_lockoff',
    categoryId: 'strength_power',
    subcategoryId: 'technique',
    effort: 'very_hard',
    title: 'Crimpd "Dyno Training" + Max Velocity Deadpoints & Lock-Off',
    subtitle: 'Coordinación explosiva, deadpoints de máxima velocidad en board y bloqueos controlados',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Dinámico + Bloqueo',
    whyItWorks:
      'Une los 3 drills de movimiento atlético de Crimpd (Max Velocity Deadpoints, Dyno Training y Lock-off Training) en estado fresco para transferir fuerza a la pared.',
    sourcesLabel: 'Crimpd (Dyno Training, Max Velocity Deadpoints, Lock-off Training)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'tech_crimpd_lockoff_bump', roleLabel: 'Activación' },
      { exerciseId: 'tech_crimpd_max_velocity_deadpoints', roleLabel: 'Principal' },
      { exerciseId: 'tech_crimpd_dyno_training', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_footwork_heels_slab',
    categoryId: 'mobility_skill',
    subcategoryId: 'technique',
    effort: 'hard',
    title: 'Crimpd "Footwork Project" + Heel Trainers & No Hands Slab',
    subtitle: 'Placa sin manos, bloques técnicos de pies y taloneos específicos en 3 ángulos',
    levelLabel: 'Todos los niveles',
    energyTag: 'Pies y Equilibrio',
    whyItWorks:
      'Agrupa los 3 drills técnicos de pies de Crimpd (No Hands Slab, Footwork Project y Heel Trainers) en estado fresco para perfeccionar el tren inferior.',
    sourcesLabel: 'Crimpd (No Hands Slab, Footwork Project, Heel Trainers)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'tech_crimpd_no_hands_slab', roleLabel: 'Activación' },
      { exerciseId: 'tech_crimpd_footwork_project', roleLabel: 'Principal' },
      { exerciseId: 'tech_crimpd_heel_trainers', roleLabel: 'Complemento' },
    ],
  },
  {
    id: 'rt_crimpd_efficiency_training',
    categoryId: 'mobility_skill',
    subcategoryId: 'technique',
    effort: 'hard',
    title: 'Crimpd "Efficiency Training" (4×3 Economía en Bloque Flash)',
    subtitle: 'Repite 4 bloques de grado flash 3 veces aislando y refinando cada movimiento clave',
    levelLabel: 'Todos los niveles',
    energyTag: 'Eficiencia Gestual',
    whyItWorks:
      'En lugar de encadenar y pasar al siguiente bloque, repetirlo 3 veces corrigiendo cadera y pies te enseña a ahorrar energía en roca.',
    sourcesLabel: 'Crimpd (Efficiency Training), Hague & Hunter',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'tech_crimpd_efficiency_training', roleLabel: 'Principal' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- ASSESSMENT TESTS (ALL 11 CRIMPD ASSESSMENT TESTS!) ---
  {
    id: 'rt_crimpd_finger_tests_complete',
    categoryId: 'mobility_skill',
    subcategoryId: 'assessment_test',
    effort: 'max_effort',
    title: 'Crimpd "Tests de Dedos": 20mm (HC/Open/3FD), 10mm, 1-Arm, Edge Lift & Pinza',
    subtitle: 'Elige tu test oficial de fuerza máxima de dedos en A/B/C para calibrar toda la app',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Tests Fuerza Dedos',
    whyItWorks:
      'Reúne todos los tests de fuerza de dedos de Crimpd (20 mm Half/Open/3FD, Small Edges 10 mm, One-Arm, Edge Lift y Pinch Strength) en sesiones seguras tras calentamiento completo.',
    sourcesLabel: 'Crimpd Assessment Tests (Finger, Open, 3FD, 10mm, One-Arm, Edge Lift, Pinch)',
    progressions: [
      {
        code: 'A',
        label: '20mm HC/Open/3FD',
        effort: 'max_effort',
        primaryPrescriptionOverride: '8 × 7s progresivos en 20 mm (Semiarqueo / Open / 3FD)',
        prescriptionNote: '8 × 7s progresivos en 20 mm (Semiarqueo, Open 4F o Front 3 Drag)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_benchmark_battery_20mm_14mm', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_open_grip_f3_test', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: '10mm / Edge Lift',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'Small Edges 10 mm (8×7s) + Edge Lift Unilateral 20 mm',
        prescriptionNote: 'Small Edges Test 10 mm (8×7s) + Edge Lift unilateral 20 mm',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_crimpd_small_edges_test_10mm', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_edge_lift_test', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: '1-Arm / Pinch Test',
        effort: 'max_effort',
        primaryPrescriptionOverride: 'One-Arm 20 mm (8×10s/lado) + Pinch Strength 1RM',
        prescriptionNote: 'One-Arm 20 mm (8×10s/lado) + Pinch Strength Test 1RM (8×7s/lado)',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_crimpd_one_arm_test', roleLabel: 'Principal' },
          { exerciseId: 'finger_crimpd_pinch_strength_test', roleLabel: 'Complemento' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_open_grip_f3_test', roleLabel: 'Principal' },
      { exerciseId: 'finger_crimpd_small_edges_test_10mm', roleLabel: 'Complemento' },
      { exerciseId: 'finger_crimpd_pinch_strength_test', roleLabel: 'Complemento' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_unilateral_finger_tests',
    categoryId: 'mobility_skill',
    subcategoryId: 'assessment_test',
    effort: 'max_effort',
    title: 'Crimpd "Tests Unilaterales": One-Arm 20mm + Edge Lift Test',
    subtitle: 'Evalúa asimetrías reales izquierda vs. derecha en 20 mm colgado y en bloque portátil',
    levelLabel: 'Avanzado – Élite',
    energyTag: 'Tests Unilaterales',
    whyItWorks:
      'Detecta diferencias de fuerza >10% entre mano izquierda y derecha antes de planificar bloques pesados de dedos.',
    sourcesLabel: 'Crimpd Assessment Tests (Finger Strength Test - One Arm & Edge Lift Test)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_edge_lift_test', roleLabel: 'Principal' },
      { exerciseId: 'finger_crimpd_one_arm_test', roleLabel: 'Complemento' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_endurance_tests_suite',
    categoryId: 'mobility_skill',
    subcategoryId: 'assessment_test',
    effort: 'max_effort',
    title: 'Crimpd "Tests de Resistencia": PE 60%, Lactate Curve & Max Moves',
    subtitle: 'Evalúa tu perfil aeróbico y anaeróbico de antebrazo en multipresa o campus con pies',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Tests Resistencia',
    whyItWorks:
      'Agrupa los 3 tests de resistencia oficiales de Crimpd: Power Endurance Test 60% (5 min), Lactate Curve Test (8×máx 1:1) y Max Moves Test.',
    sourcesLabel: 'Crimpd Assessment Tests (PE 60%, Lactate Curve & Max Moves)',
    progressions: [
      {
        code: 'A',
        label: 'PE Test 60% (5m)',
        effort: 'max_effort',
        primaryPrescriptionOverride: '1 serie al fallo de 7s:3s @ 60% Carga Total en 20 mm',
        prescriptionNote: '1 serie al fallo de 7s:3s @ 60% Carga Total en 20 mm',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_crimpd_pe_test_60pct', roleLabel: 'Principal' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'B',
        label: 'Lactate Curve (25m)',
        effort: 'max_effort',
        primaryPrescriptionOverride: '8 series al fallo de 7s:3s @ 60% · pausa 1:1',
        prescriptionNote: '8 series al fallo de 7s:3s @ 60% · pausa 1:1 igual al tiempo logrado',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'finger_crimpd_lactate_curve_test', roleLabel: 'Principal' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'Max Moves (10m)',
        effort: 'max_effort',
        primaryPrescriptionOverride: '1 serie continua al fallo en Campus con pies / Board',
        prescriptionNote: '1 serie continua al fallo en Campus con pies o Lattice Board',
        stepsOverride: [
          { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
          { exerciseId: 'power_crimpd_max_moves_campus_test', roleLabel: 'Principal' },
          { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
          { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_pe_test_60pct', roleLabel: 'Principal' },
      { exerciseId: 'finger_crimpd_lactate_curve_test', roleLabel: 'Complemento' },
      { exerciseId: 'power_crimpd_max_moves_campus_test', roleLabel: 'Complemento' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_core_hip_tests',
    categoryId: 'mobility_skill',
    subcategoryId: 'assessment_test',
    effort: 'very_hard',
    title: 'Crimpd "Tests de Core y Cadera": Hollow Body (2 min) + Hip Split',
    subtitle: 'Evalúa tu estándar oro de core (2:00 Hollow) y apertura lateral de cadera sin apoyo',
    levelLabel: 'Todos los niveles',
    energyTag: 'Tests Core/Cadera',
    whyItWorks:
      'Dos pruebas rápidas de 5 minutos sin necesidad de equipamiento para medir objetivamente tu control de tronco y movilidad de cadera cada mesociclo.',
    sourcesLabel: 'Crimpd Assessment Tests (Hollow Body Hold Test & Hip Flexibility Test)',
    isQuick: true,
    bookBadge: 'Crimpd Tests',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'core_crimpd_hollow_body_test', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_hip_flexibility_test', roleLabel: 'Principal' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // --- OPEN CLIMBING & CROSS-TRAINING ---
  {
    id: 'rt_crimpd_open_climbing_session',
    categoryId: 'mobility_skill',
    subcategoryId: 'open_crosstraining',
    effort: 'moderate',
    title: 'Crimpd "Open Climbing" (Bloque o Vía · Interior / Roca)',
    subtitle: 'Sesión libre de rocódromo o roca con calentamiento dinámico y soltura post-escalada',
    levelLabel: 'Todos los niveles',
    energyTag: 'Escalada Libre',
    whyItWorks:
      'Cubre los 4 modos de Open Climbing de Crimpd (Indoor/Outdoor Bouldering & Route Climbing) con activación segura y registro de sensaciones.',
    sourcesLabel: 'Crimpd (Indoor/Outdoor Bouldering & Route Climbing)',
    progressions: [
      {
        code: 'A',
        label: 'Sala · Bloque',
        effort: 'moderate',
        primaryPrescriptionOverride: 'Bloque interior libre (60–75m) controlando descansos',
        prescriptionNote: 'Sesión libre de bloque interior regulando descansos y piel',
      },
      {
        code: 'B',
        label: 'Sala · Cuerda',
        effort: 'hard',
        primaryPrescriptionOverride: 'Vías deportivas en rocódromo (vista / trabajo)',
        prescriptionNote: 'Sesión libre de vías en rocódromo (vista / trabajo de proyectos)',
      },
      {
        code: 'C',
        label: 'Roca Exterior',
        effort: 'hard',
        primaryPrescriptionOverride: 'Día completo en roca exterior (bloque o deportiva)',
        prescriptionNote: 'Día completo en roca exterior (bloque o deportiva)',
      },
    ],
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'open_crimpd_free_climbing_session', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_crosstraining_recovery',
    categoryId: 'mobility_skill',
    subcategoryId: 'open_crosstraining',
    effort: 'easy',
    title: 'Crimpd "Cross-Training" (Cardio, Yoga, Bici, Remo, Fisio)',
    subtitle: 'Días complementarios de base aeróbica, movilidad y recuperación activa fuera del muro',
    levelLabel: 'Todos los niveles',
    energyTag: 'Cross-Training',
    whyItWorks:
      'Agrupa las actividades complementarias de Crimpd (Running, Cycling, Rowing, Hiking, Swimming, Yoga, Calisthenics, Physical Therapy) con movilidad diaria.',
    sourcesLabel: 'Crimpd (Cross-Training Catalog)',
    progressions: [
      {
        code: 'A',
        label: 'Cardio Suave Z1–2',
        effort: 'easy',
        primaryPrescriptionOverride: '30–45 min cardio suave (carrera, bici, remo, natación)',
        prescriptionNote: '30–45 min de carrera suave, bici, natación, remo o senderismo',
      },
      {
        code: 'B',
        label: 'Yoga / Fisio',
        effort: 'easy',
        primaryPrescriptionOverride: 'Hooper & Ieva Full Body (16 posturas) + Finger Care',
        prescriptionNote: 'Sesión restaurativa de yoga (16 posturas), movilidad o fisioterapia',
        stepsOverride: [
          { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
          { exerciseId: 'mob_crimpd_finger_care_3', roleLabel: 'Activación' },
          { exerciseId: 'mob_crimpd_hooper_full_body_16', roleLabel: 'Principal' },
          { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Prehab / Cierre' },
        ],
      },
      {
        code: 'C',
        label: 'HIIT / Calistenia',
        effort: 'hard',
        primaryPrescriptionOverride: 'Flexiones estrictas + 6 Min Core + Movilidad inferior',
        prescriptionNote: '25–40 min de intervalos aeróbicos o calistenia complementaria',
        stepsOverride: [
          { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
          { exerciseId: 'gym_strict_pushups', roleLabel: 'Principal' },
          { exerciseId: 'core_crimpd_6min_core', roleLabel: 'Core' },
          { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Prehab / Cierre' },
        ],
      },
    ],
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_crimpd_finger_care_3', roleLabel: 'Activación' },
      { exerciseId: 'cross_crimpd_active_crosstraining', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_daily_lower_body_flex', roleLabel: 'Prehab / Cierre' },
    ],
  },
];

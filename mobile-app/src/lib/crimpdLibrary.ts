import type {
  CrimpdSubcategoryId,
  EffortRatingId,
  EquipmentId,
  ExerciseCategoryId,
  ExerciseItem,
  MacrocyclePlanMobile,
  MesocycleBlock,
  PlannedWorkoutSession,
} from '../types.ts';
import {
  CRIMPD_EXTRA_ROUTINES,
  CRIMPD_SUBCATEGORIES,
  CRIMPD_SUBCATEGORY_MAP,
  EFFORT_RATING_META,
  EXISTING_ROUTINE_METADATA,
  getExerciseCrimpdSubcategory,
  getExerciseEffortRating,
  type CrimpdSubcategoryMeta,
  type EffortRatingMeta,
  type RoutineProgressionVariant,
} from './crimpdCatalogExtra.ts';

export {
  CRIMPD_SUBCATEGORIES,
  CRIMPD_SUBCATEGORY_MAP,
  EFFORT_RATING_META,
  getExerciseCrimpdSubcategory,
  getExerciseEffortRating,
  type CrimpdSubcategoryMeta,
  type EffortRatingMeta,
  type RoutineProgressionVariant,
};
import {
  analyzeExerciseMuscles,
  type BodyZoneId,
} from './exerciseGuidance.ts';
import {
  createMacrocycleFromTemplate,
  isStaticOrPostMobility,
  isWarmupOrDynamicActivation,
} from './planEngine.ts';

export type CrimpdPillarId =
  | 'finger_strength'
  | 'power_bouldering'
  | 'power_endurance'
  | 'aerobic_endurance'
  | 'conditioning_gym'
  | 'mobility_tech_tests';

export interface CrimpdPillarDef {
  id: CrimpdPillarId;
  title: string;
  englishTag: string;
  subtitle: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  featuredIds: string[];
  scientificBacking: string;
  match: (ex: ExerciseItem) => boolean;
}

export const CRIMPD_PILLARS: CrimpdPillarDef[] = [
  {
    id: 'finger_strength',
    title: 'Fuerza de Dedos',
    englishTag: 'Finger Strength',
    subtitle: 'Max Hangs 7s/10s, Repeaters 7:3, Density, Pinzas y No-Hang',
    accentBg: 'bg-amber-50',
    accentBorder: 'border-amber-300',
    accentText: 'text-amber-950',
    featuredIds: [
      'finger_crimpd_max_hangs_7s_90pct',
      'finger_maw_10s_eva_lopez',
      'finger_crimpd_repeaters_7_3_80pct',
      'finger_crimpd_6_10_15_contrast',
      'finger_density_hangs_30_40s',
      'finger_c4hp_recruitment_pulls',
      'finger_nohang_block_deadlift',
    ],
    scientificBacking: 'López-Rivera (2012/2019/2022), Stien (2023), Feehally, Consuegra, Camp4',
    match: (ex) => ex.category === 'finger_strength' && !ex.id.includes('test') && !ex.id.includes('benchmark'),
  },
  {
    id: 'power_bouldering',
    title: 'Potencia y Bloque',
    englishTag: 'Power · AnPow',
    subtitle: 'Limit Bouldering, Board 40–50°, Power Pulls, Campus y PAP',
    accentBg: 'bg-orange-50',
    accentBorder: 'border-orange-300',
    accentText: 'text-orange-950',
    featuredIds: [
      'power_limit_bouldering_anpow',
      'power_crimpd_max_board_projecting',
      'power_board_session_40_50deg',
      'power_comp_5_in_5_minutes',
      'gym_crimpd_power_pulls',
      'campus_lvl3_standard_ladders',
    ],
    scientificBacking: 'Consuegra (VL20/RFD), Hörst, Mobråten & Christophersen, Feehally',
    match: (ex) => ex.category === 'power_rfd',
  },
  {
    id: 'power_endurance',
    title: 'Resistencia Láctica',
    englishTag: 'AnCap · PE',
    subtitle: '6 in 6, Boulder Triples, Linked Boulders, 4×4 y Series de Vías',
    accentBg: 'bg-rose-50',
    accentBorder: 'border-rose-300',
    accentText: 'text-rose-950',
    featuredIds: [
      'end_crimpd_6_in_6_ancap',
      'end_crimpd_boulder_triples',
      'end_crimpd_linked_boulders',
      'end_crimpd_1to2_hard_intervals',
      'end_classic_4x4_bouldering',
      'end_route_intervals_1x4_3x5',
    ],
    scientificBacking: 'Consuegra, Hörst, Mobråten & Christophersen, Giles (2021)',
    match: (ex) =>
      ex.category === 'endurance' &&
      ['anaerobic_capacity_ancap', 'anaerobic_lactic_pe'].includes(ex.energySystem),
  },
  {
    id: 'aerobic_endurance',
    title: 'Base Aeróbica',
    englishTag: 'AeroCap · AeroPow',
    subtitle: '5 On 3 Off, ARC, Minute On/Off, Aerobic Hangs y Broken Circuits',
    accentBg: 'bg-sky-50',
    accentBorder: 'border-sky-300',
    accentText: 'text-sky-950',
    featuredIds: [
      'end_crimpd_5_on_3_off',
      'end_arc_continuous_20_30m',
      'end_crimpd_aerocap_hangs_35pct',
      'end_crimpd_aeropow_intervals',
      'end_crimpd_broken_circuits',
      'end_crimpd_minute_on_off',
    ],
    scientificBacking: 'Giles (2021), Hörst, House & Johnston (Zona 1), Consuegra',
    match: (ex) =>
      ex.category === 'endurance' &&
      !['anaerobic_capacity_ancap', 'anaerobic_lactic_pe'].includes(ex.energySystem),
  },
  {
    id: 'conditioning_gym',
    title: 'Gym y Core',
    englishTag: 'Conditioning',
    subtitle: 'Dominadas VL20, Peso Muerto, Isometric Row, Front Lever y Antagonistas',
    accentBg: 'bg-indigo-50',
    accentBorder: 'border-indigo-300',
    accentText: 'text-indigo-950',
    featuredIds: [
      'gym_weighted_pullups_vl20',
      'gym_crimpd_isometric_db_row',
      'gym_deadlift_conventional',
      'core_front_lever_static_prog',
      'core_copenhagen_adductor_plank',
      'gym_db_pullover_overhead_eccentric',
    ],
    scientificBacking: 'Consuegra, Mobråten & Christophersen, House & Johnston, Saul (2019)',
    match: (ex) =>
      ['gym_pull_push', 'gym_legs_posterior', 'core_tension'].includes(ex.category),
  },
  {
    id: 'mobility_tech_tests',
    title: 'Técnica, Movilidad y Tests',
    englishTag: 'Skill · Mobility · Tests',
    subtitle: 'Pies, PNF, 90-90, Prehab Hombro/Codo y Evaluaciones de Marcas',
    accentBg: 'bg-emerald-50',
    accentBorder: 'border-emerald-300',
    accentText: 'text-emerald-950',
    featuredIds: [
      'mob_warmup_progressive_100moves',
      'foot_silent_ninja_feet',
      'foot_power_company_rooting',
      'mob_crimpd_90_90_hip_rotations',
      'mob_pnf_pancake_adductors_crac',
      'prehab_vagy_bentover_iyt_band',
      'finger_benchmark_battery_20mm_14mm',
    ],
    scientificBacking: 'Power Company, Hague & Hunter, Ilgner, Hooper’s Beta / Dr. Vagy, Ehiogu & Schöffl',
    match: (ex) =>
      ['footwork', 'movement_tactics', 'mobility_prehab'].includes(ex.category) ||
      ex.id.includes('test') ||
      ex.id.includes('benchmark'),
  },
];

export interface UnlockedPlanTemplate {
  id: string;
  title: string;
  tag: string;
  weeksCount: number;
  daysPerWeek: number;
  levelLabel: string;
  summary: string;
  sourcesLabel: string;
  equipmentSummary: EquipmentId[];
  build: () => MacrocyclePlanMobile;
}

function makePlanId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 7)}_${Date.now().toString(36).slice(-4)}`;
}

function makeCustomPlan(
  name: string,
  mesocycles: Array<Omit<MesocycleBlock, 'id' | 'sessions'> & {
    sessions: Array<{ dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7; title: string; exerciseIds: string[] }>;
  }>
): MacrocyclePlanMobile {
  const builtMesos: MesocycleBlock[] = mesocycles.map((m) => ({
    ...m,
    id: makePlanId('meso'),
    sessions: m.sessions.map((s) => ({
      ...s,
      id: makePlanId('ses'),
    })),
  }));
  return {
    id: makePlanId('macro'),
    name,
    templateType: 'custom',
    activeMesocycleId: builtMesos[0].id,
    createdAt: new Date().toISOString(),
    mesocycles: builtMesos,
  };
}

export const UNLOCKED_TRAINING_PLANS: UnlockedPlanTemplate[] = [
  {
    id: 'plan_finger_strength_6w',
    title: 'Fuerza de Dedos y Tracción (6 sem)',
    tag: 'Fuerza Máx',
    weeksCount: 6,
    daysPerWeek: 3,
    levelLabel: 'Intermedio – Avanzado',
    summary:
      'Estructura tipo Crimpd (Max Hangs 7s + Repeaters + Tracción VL20) con semana 4 de descarga tendinosa y re-test final.',
    sourcesLabel: 'López-Rivera (2012/2019), Feehally, Consuegra, Crimpd/Lattice',
    equipmentSummary: ['hangboard', 'boulder_gym', 'weights_rings'],
    build: () =>
      makeCustomPlan('Fuerza de Dedos y Tracción (6 sem)', [
        {
          name: '1. Reclutamiento Dedos + Tracción (Sem 1–3)',
          phaseId: 'max_strength',
          weeksCount: 3,
          sessions: [
            {
              dayOfWeek: 1,
              title: 'Max Hangs 7s (90%) + Dominadas VL20',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_crimpd_max_hangs_7s_90pct',
                'gym_weighted_pullups_vl20',
                'core_hanging_lsit',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              dayOfWeek: 3,
              title: 'Técnica Suave + Movilidad Cadera',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_silent_ninja_feet',
                'move_straight_arm_climbing',
                'mob_crimpd_90_90_hip_rotations',
                'mob_pnf_pancake_adductors_crac',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'MAW 10s + Bloque de Fuerza + Antagonistas',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_maw_10s_eva_lopez',
                'power_board_session_40_50deg',
                'gym_strict_pushups',
                'prehab_vagy_bentover_iyt_band',
              ],
            },
          ],
        },
        {
          name: '2. Semana de Descarga Tendinosa (Sem 4)',
          phaseId: 'deload',
          weeksCount: 1,
          isDeload: true,
          sessions: [
            {
              dayOfWeek: 2,
              title: 'Descarga Activa + Aerobic Restoration',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_aerobic_restoration_hangs',
                'foot_power_company_rooting',
                'prehab_smr_foam_roller_sequence',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'Movilidad + Prehab Hombro/Codo',
              exerciseIds: [
                'mob_cossack_squat_dynamic',
                'prehab_vagy_bentover_iyt_band',
                'prehab_pronator_supinator_hammer',
                'mob_open_book_thoracic_arch',
              ],
            },
          ],
        },
        {
          name: '3. Consolidación y Contraste 6-10-15 (Sem 5–6)',
          phaseId: 'max_strength',
          weeksCount: 2,
          sessions: [
            {
              dayOfWeek: 1,
              title: 'Contraste 6-10-15 + Isometric DB Row',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_crimpd_6_10_15_contrast',
                'gym_crimpd_isometric_db_row',
                'core_front_lever_static_prog',
                'mob_forearm_flexor_extensor_post',
              ],
            },
            {
              dayOfWeek: 4,
              title: 'Bloque Límite + Re-Test 20mm (Sem 6)',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_benchmark_battery_20mm_14mm',
                'power_limit_bouldering_anpow',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
          ],
        },
      ]),
  },
  {
    id: 'plan_boulder_power_6w',
    title: 'Potencia y Bloque al Límite (6 sem)',
    tag: 'Bloque / AnPow',
    weeksCount: 6,
    daysPerWeek: 3,
    levelLabel: 'Intermedio – Avanzado',
    summary:
      'Bloque límite, Board 40–50°, Power Pulls, formato competición 5-in-5 y tensión de core sin mezclar fatiga láctica.',
    sourcesLabel: 'Consuegra (VL20/RFD), Feehally, Mobråten & Christophersen, Crimpd',
    equipmentSummary: ['boulder_gym', 'system_board', 'weights_rings'],
    build: () =>
      makeCustomPlan('Potencia y Bloque al Límite (6 sem)', [
        {
          name: '1. Fuerza en Board y Tensión (Sem 1–3)',
          phaseId: 'power_rfd',
          weeksCount: 3,
          sessions: [
            {
              dayOfWeek: 2,
              title: 'Max Board Projecting + Core en Pared',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'power_crimpd_max_board_projecting',
                'core_board_walkarounds_feet_off',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              dayOfWeek: 4,
              title: 'Power Pulls + Pierna + Movilidad',
              exerciseIds: [
                'mob_cossack_squat_dynamic',
                'gym_crimpd_power_pulls',
                'gym_deadlift_conventional',
                'gym_parallel_dips_90deg',
                'mob_pnf_hamstrings_pike',
              ],
            },
            {
              dayOfWeek: 6,
              title: 'Limit Bouldering + Compresión',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'power_limit_bouldering_anpow',
                'power_compression_prow_boulders',
                'mob_pec_lat_biceps_post_stretch',
              ],
            },
          ],
        },
        {
          name: '2. Descarga y Pico Competición / Roca (Sem 4–6)',
          phaseId: 'peak_taper',
          weeksCount: 3,
          sessions: [
            {
              dayOfWeek: 2,
              title: 'PAP + Formato 5 en 5 Minutos',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'power_pap_post_activation',
                'power_comp_5_in_5_minutes',
                'mob_open_book_thoracic_arch',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'Pirámides de Potencia + Pies Fuertes',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_strong_feet_no_cutloose',
                'power_boulder_pyramids_32123',
                'core_hollow_body_hold_rocks',
              ],
            },
          ],
        },
      ]),
  },
  {
    id: 'plan_sport_endurance_8w',
    title: 'Resistencia para Vías Deportivas (8 sem)',
    tag: 'AeroCap → AnCap',
    weeksCount: 8,
    daysPerWeek: 3,
    levelLabel: 'Intermedio – Avanzado',
    summary:
      'Progresión energética completa: 3 sem AeroCap (5on3off/ARC) → 2 sem AeroPow (Broken Circuits) → 2 sem AnCap/PE (6 in 6, Boulder Triples, 1×4) → 1 sem Pico.',
    sourcesLabel: 'Giles (2021), Hörst, Consuegra, Crimpd/Lattice, Ilgner',
    equipmentSummary: ['boulder_gym', 'lead_wall', 'hangboard'],
    build: () =>
      makeCustomPlan('Resistencia para Vías Deportivas (8 sem)', [
        {
          name: '1. Base Aeróbica Local · AeroCap (Sem 1–3)',
          phaseId: 'base_accumulation',
          weeksCount: 3,
          sessions: [
            {
              dayOfWeek: 2,
              title: '5 On 3 Off + Pies Silenciosos',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_silent_ninja_feet',
                'end_crimpd_5_on_3_off',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              dayOfWeek: 4,
              title: 'Aerobic Hangs 35% + Gym Base',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_aerocap_hangs_35pct',
                'gym_regular_pullups_strict',
                'core_hanging_lsit',
                'mob_frog_pose_box_splits_static',
              ],
            },
            {
              dayOfWeek: 6,
              title: 'ARC Continuo + Lectura de Vías',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'move_route_reading_making_map',
                'end_arc_continuous_20_30m',
                'mob_open_book_thoracic_arch',
              ],
            },
          ],
        },
        {
          name: '2. Potencia Aeróbica · AeroPow (Sem 4–5)',
          phaseId: 'hypertrophy_conditioning',
          weeksCount: 2,
          sessions: [
            {
              dayOfWeek: 2,
              title: 'AeroPow Intervals + G-Tox',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_aeropow_intervals',
                'end_active_wall_recovery_gtox',
                'mob_forearm_flexor_extensor_post',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'Broken Circuits + Repeaters 7:3 (70%)',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_broken_circuits',
                'finger_crimpd_repeaters_7_3_70pct',
                'prehab_vagy_bentover_iyt_band',
              ],
            },
          ],
        },
        {
          name: '3. Capacidad Anaeróbica y PE · 6 in 6 / 1×4 (Sem 6–7)',
          phaseId: 'power_endurance_pe',
          weeksCount: 2,
          sessions: [
            {
              dayOfWeek: 2,
              title: 'Crimpd 6 in 6 (AnCap) + Prehab',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_6_in_6_ancap',
                'prehab_pronator_supinator_hammer',
                'mob_forearm_flexor_extensor_post',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'Boulder Triples o Series de Vías 1×4',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_boulder_triples',
                'end_route_intervals_1x4_3x5',
                'mob_pec_lat_biceps_post_stretch',
              ],
            },
          ],
        },
        {
          name: '4. Tapering y Encadene (Sem 8)',
          phaseId: 'peak_taper',
          weeksCount: 1,
          isDeload: true,
          sessions: [
            {
              dayOfWeek: 3,
              title: 'Activación Corta + Táctica Redpoint',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_short_and_hard_3_5s',
                'move_redpoint_onsight_tactics',
                'mental_breath_soft_eyes_ilgner',
              ],
            },
          ],
        },
      ]),
  },
  {
    id: 'plan_linear_horst_10w',
    title: 'Macrociclo Lineal 4-3-2-1 (10 sem · Hörst)',
    tag: 'Temporada',
    weeksCount: 10,
    daysPerWeek: 3,
    levelLabel: 'Todos los niveles',
    summary:
      'El clásico de temporada completa: 4 sem Base/Técnica → 3 sem Fuerza Máxima → 2 sem Resistencia 4×4/Repeaters → 1 sem Pico.',
    sourcesLabel: 'Eric Hörst (Training for Climbing), Consuegra, Mobråten',
    equipmentSummary: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    build: () => createMacrocycleFromTemplate('linear_4321'),
  },
  {
    id: 'plan_atr_consuegra_12w',
    title: 'Bloques ATR + Descargas (12 sem · Consuegra)',
    tag: 'ATR Científico',
    weeksCount: 12,
    daysPerWeek: 2,
    levelLabel: 'Intermedio – Élite',
    summary:
      'Periodización por bloques con descargas planificadas (-45% volumen): Acumulación → Descarga → Transformación I → Descarga → Transformación II → Realización.',
    sourcesLabel: 'Sergio Consuegra (The Science of Climbing Training), Camp4, Crimpd',
    equipmentSummary: ['boulder_gym', 'hangboard', 'system_board', 'weights_rings'],
    build: () => createMacrocycleFromTemplate('atr_blocks'),
  },
  {
    id: 'plan_home_gym_mobility_6w',
    title: 'Fuerza en Casa/Gym + Movilidad (6 sem)',
    tag: 'Sin Rocódromo',
    weeksCount: 6,
    daysPerWeek: 3,
    levelLabel: 'Todos los niveles',
    summary:
      'Ideal para semanas sin pared: dominadas, antagonistas, pierna, core, PNF de cadera y prehab de hombro/muñeca.',
    sourcesLabel: 'House & Johnston, Mobråten & Christophersen, Hooper’s Beta / Dr. Vagy',
    equipmentSummary: ['weights_rings'],
    build: () =>
      makeCustomPlan('Fuerza en Casa/Gym + Movilidad (6 sem)', [
        {
          name: '1. Fuerza Estructural + Movilidad Activa (Sem 1–6)',
          phaseId: 'base_accumulation',
          weeksCount: 6,
          sessions: [
            {
              dayOfWeek: 1,
              title: 'Tracción + Empuje + Core',
              exerciseIds: [
                'gym_hanging_scapular_shrugs',
                'gym_weighted_pullups_vl20',
                'gym_strict_pushups',
                'core_ab_wheel_rollout',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              dayOfWeek: 3,
              title: 'Cadera Activa + PNF + Prehab',
              exerciseIds: [
                'mob_cossack_squat_dynamic',
                'mob_crimpd_90_90_hip_rotations',
                'mob_pnf_pancake_adductors_crac',
                'prehab_vagy_bentover_iyt_band',
                'mob_open_book_thoracic_arch',
              ],
            },
            {
              dayOfWeek: 5,
              title: 'Cadena Posterior + Bloque Portátil + Core',
              exerciseIds: [
                'gym_romanian_deadlift_rdl',
                'gym_bulgarian_split_squat',
                'finger_nohang_block_deadlift',
                'core_copenhagen_adductor_plank',
                'mob_pnf_hamstrings_pike',
              ],
            },
          ],
        },
      ]),
  },
];

export interface AssessmentTestDef {
  id: string;
  exerciseId: string;
  title: string;
  shortGoal: string;
  metricKey?: 'max_hang_20mm_pct' | 'weighted_pullup_pct';
  sourceLabel: string;
}

export const UNLOCKED_ASSESSMENT_TESTS: AssessmentTestDef[] = [
  {
    id: 'test_max_hang_7s_20mm',
    exerciseId: 'finger_benchmark_battery_20mm_14mm',
    title: 'Test Máx Dedos 7s (20 mm) + Continuo 14 mm',
    shortGoal: 'Calibra el 100% de tus porcentajes de multipresa en toda la app.',
    metricKey: 'max_hang_20mm_pct',
    sourceLabel: 'López-Rivera (2022) · Lattice/Crimpd · Consuegra',
  },
  {
    id: 'test_critical_force_giles',
    exerciseId: 'finger_giles_critical_force_test',
    title: 'Test de Fuerza Crítica All-Out 24 × (7s:3s)',
    shortGoal: 'Mide tu umbral aeróbico local de antebrazo (CF) y capacidad anaeróbica (W’).',
    sourceLabel: 'Giles et al. (2021, IJSPP)',
  },
  {
    id: 'test_weighted_pullup_1rm',
    exerciseId: 'gym_weighted_pullups_vl20',
    title: 'Evaluación 1RM Dominada Lastrada (Brzycki)',
    shortGoal: 'Estima tu fuerza relativa de tracción superior para ajustar lastres.',
    metricKey: 'weighted_pullup_pct',
    sourceLabel: 'Consuegra · Saul et al. (2019)',
  },
  {
    id: 'test_9c_profile',
    exerciseId: 'prehab_9c_lattice_full_assessment',
    title: 'Perfilado Completo (4 Pilares / 9c Test)',
    shortGoal: 'Evalúa dedos, tracción, resistencia y core/movilidad cada 8–12 semanas.',
    sourceLabel: 'Lattice · Mobråten & Christophersen',
  },
];

export function getPillarForCategory(cat: ExerciseCategoryId): CrimpdPillarId {
  if (cat === 'finger_strength') return 'finger_strength';
  if (cat === 'power_rfd') return 'power_bouldering';
  if (cat === 'endurance') return 'power_endurance';
  if (['gym_pull_push', 'gym_legs_posterior', 'core_tension'].includes(cat)) {
    return 'conditioning_gym';
  }
  return 'mobility_tech_tests';
}

export type CrimpdRoutineCategoryId =
  | 'strength_power'
  | 'power_endurance'
  | 'endurance'
  | 'finger_health'
  | 'conditioning'
  | 'mobility_skill';

export interface CrimpdRoutineCategoryMeta {
  id: CrimpdRoutineCategoryId;
  title: string;
  englishTag: string;
  subtitle: string;
  barColorHex: string;
  accentBg: string;
  accentBorder: string;
  accentText: string;
  badgeClass: string;
}

export const CRIMPD_ROUTINE_CATEGORIES: CrimpdRoutineCategoryMeta[] = [
  {
    id: 'strength_power',
    title: 'Fuerza y Potencia',
    englishTag: 'Strength & Power',
    subtitle: 'Max Hangs 7s/10s, Contraste 6-10-15, Limit Bouldering, Board 40–50° y Campus',
    barColorHex: '#eb5757',
    accentBg: 'bg-[#fff5f5]',
    accentBorder: 'border-[#f7c6c6]',
    accentText: 'text-[#8f1d1d]',
    badgeClass: 'bg-[#fde8e8] text-[#9b1c1c] border-[#f8b4b4]',
  },
  {
    id: 'power_endurance',
    title: 'Fuerza-Resistencia',
    englishTag: 'Power Endurance',
    subtitle: '6 in 6, Boulder Triples, Linked Boulders, 1:2 Hard Intervals, 4×4 y Vías 1×4',
    barColorHex: '#212b46',
    accentBg: 'bg-[#f1f4f9]',
    accentBorder: 'border-[#c5cfdf]',
    accentText: 'text-[#1c243b]',
    badgeClass: 'bg-[#e3e8f2] text-[#212b46] border-[#bfc9dc]',
  },
  {
    id: 'endurance',
    title: 'Capacidad Aeróbica',
    englishTag: 'Endurance',
    subtitle: '5 On 3 Off, ARC, Aerobic Hangs, Broken Circuits, AeroPow, Tempo y Up-Down-Up',
    barColorHex: '#1d85e1',
    accentBg: 'bg-[#f0f7ff]',
    accentBorder: 'border-[#bedcf7]',
    accentText: 'text-[#0e4a80]',
    badgeClass: 'bg-[#e0effe] text-[#145ca0] border-[#a8d1f7]',
  },
  {
    id: 'finger_health',
    title: 'Dedos: Tendón y Densidad',
    englishTag: 'Finger Health',
    subtitle: 'Density Hangs, Repeaters 7:3, Pinch Repeaters, Recruitment Pulls y Regeneración',
    barColorHex: '#ea580c',
    accentBg: 'bg-[#fff6ed]',
    accentBorder: 'border-[#fed3aa]',
    accentText: 'text-[#8c3208]',
    badgeClass: 'bg-[#ffead5] text-[#9a3412] border-[#fdba74]',
  },
  {
    id: 'conditioning',
    title: 'Acondicionamiento y Gym',
    englishTag: 'Conditioning',
    subtitle: 'Tracción/Empuje, Pierna y Taloneo, Core de Techo, Killer Core y Antagonistas',
    barColorHex: '#ff9500',
    accentBg: 'bg-[#fff9eb]',
    accentBorder: 'border-[#fde0a3]',
    accentText: 'text-[#8a4d00]',
    badgeClass: 'bg-[#fef1cf] text-[#925100] border-[#fcd074]',
  },
  {
    id: 'mobility_skill',
    title: 'Movilidad, Técnica y Tests',
    englishTag: 'Mobility & Skill',
    subtitle: 'Cadera PNF, Hombros, Pies Power Company, Entreno Mental y Batería de Tests',
    barColorHex: '#7c3aed',
    accentBg: 'bg-[#f7f4ff]',
    accentBorder: 'border-[#d9ccfa]',
    accentText: 'text-[#4c1d95]',
    badgeClass: 'bg-[#ede7fe] text-[#5b21b6] border-[#c4b5fd]',
  },
];

export interface CrimpdRoutineStepRole {
  exerciseId: string;
  roleLabel: 'Calentamiento' | 'Activación' | 'Principal' | 'Complemento' | 'Core' | 'Prehab / Cierre';
}

export interface CrimpdRoutineDef {
  id: string;
  categoryId: CrimpdRoutineCategoryId;
  subcategoryId?: CrimpdSubcategoryId;
  effort?: EffortRatingId;
  progressions?: RoutineProgressionVariant[];
  title: string;
  subtitle: string;
  levelLabel: string;
  energyTag: string;
  whyItWorks: string;
  sourcesLabel: string;
  isQuick?: boolean;
  isCustom?: boolean;
  bookBadge?: string;
  steps: CrimpdRoutineStepRole[];
}

const BASE_CRIMPD_ROUTINES: CrimpdRoutineDef[] = [
  // === 1. STRENGTH & POWER (5 rutinas completas) ===
  {
    id: 'rt_max_hangs_7s_pull_vl20',
    categoryId: 'strength_power',
    title: 'Max Hangs 7s (90%) + Tracción VL20',
    subtitle: 'Sesión estrella de fuerza máxima de dedos y dominada lastrada sin fatiga basura',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Fuerza Máx Neural',
    whyItWorks:
      'Dedos frescos justo tras el calentamiento para máximo reclutamiento (90% carga total), seguido de tracción neural VL20, core en suspensión y antagonistas de muñeca al final.',
    sourcesLabel: 'Crimpd/Lattice, López-Rivera (2012/2019), Consuegra (VL20)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_max_hangs_7s_90pct', roleLabel: 'Principal' },
      { exerciseId: 'gym_weighted_pullups_vl20', roleLabel: 'Complemento' },
      { exerciseId: 'core_hanging_lsit', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_maw_10s_pinch_front_lever',
    categoryId: 'strength_power',
    title: 'MAW 10s (Eva López) + Pinza + Front Lever',
    subtitle: 'Fuerza estructural en regleta 18–20 mm, oposición del pulgar y palanca de core',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Fuerza Máx',
    whyItWorks:
      'Combina el protocolo científico MAW 10s en semiarqueo con pinza ancha (sin interferir entre sí) y palanca horizontal para transferir fuerza a desplomes, cerrando con manguito rotador.',
    sourcesLabel: 'López-Rivera & González-Badillo (2012), Feehally, Dr. Jared Vagy',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_maw_10s_eva_lopez', roleLabel: 'Principal' },
      { exerciseId: 'finger_wide_pinch_block_max', roleLabel: 'Complemento' },
      { exerciseId: 'core_front_lever_static_prog', roleLabel: 'Core' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_limit_bouldering_power_pulls',
    categoryId: 'strength_power',
    title: 'Limit Bouldering (AnPow) + Power Pulls',
    subtitle: 'Bloques de 1–5 pasos al límite con descansos completos y tracción explosiva',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Potencia · AnPow',
    whyItWorks:
      'Abre con precisión de pies fresco, realiza los pegues al límite cuando el sistema nervioso está al 100%, refuerza aceleración vertical con Power Pulls y descarga pectoral/dorsal al final.',
    sourcesLabel: 'Crimpd/Lattice, Consuegra (RFD), Mobråten & Christophersen, Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'power_limit_bouldering_anpow', roleLabel: 'Principal' },
      { exerciseId: 'gym_crimpd_power_pulls', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_max_board_tension_45',
    categoryId: 'strength_power',
    title: 'Max Board Projecting (40–50°) + Core en Pared',
    subtitle: 'Tensión corporal extrema en plafón desplomado sin soltar pies',
    levelLabel: 'Avanzado',
    energyTag: 'Fuerza en Plafón',
    whyItWorks:
      'Prioriza 2–4 pasos duros en board fresco, consolida tensión específica de pies en desplome con Walkarounds/Feet-Off y protege codos y flexores al finalizar.',
    sourcesLabel: 'Crimpd/Lattice, Feehally (Beastmaking), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'power_crimpd_max_board_projecting', roleLabel: 'Principal' },
      { exerciseId: 'core_board_walkarounds_feet_off', roleLabel: 'Core' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_campus_contact_strength',
    categoryId: 'strength_power',
    title: 'Campus Board + Fuerza de Contacto (RFD)',
    subtitle: 'Pliometría y velocidad de cierre en regletas con criterio estricto VL20',
    levelLabel: 'Avanzado – Élite',
    energyTag: 'Potencia / RFD',
    whyItWorks:
      'Exige calentamiento largo y activación escapular antes del Campus; complementa con lanzamientos con pies (menor impacto articular) y cierra fortaleciendo extensores.',
    sourcesLabel: 'Consuegra (Campus 1–6), Hörst (One-Arm Lunging), Mobråten',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'campus_lvl3_standard_ladders', roleLabel: 'Principal' },
      { exerciseId: 'power_one_arm_lunging_feeton', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_6_10_15_contrast_row',
    categoryId: 'strength_power',
    title: 'Crimpd Contraste 6-10-15 + Empuje y Core',
    subtitle: 'Ondas de 6s (90%) → 10s (85%) → 15s (75%) en 20 mm + antagonista de empuje',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Contraste Dedos',
    whyItWorks:
      'Combina en un mismo bloque el reclutamiento pesado de 6s con tiempo bajo tensión de 10s y 15s (con 2 min de pausa real entre cuelgues), equilibrado con flexiones estrictas antagonistas y core sin interferencia láctica.',
    sourcesLabel: 'Crimpd/Lattice (6-10-15 Contrast), López-Rivera, Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_6_10_15_contrast', roleLabel: 'Principal' },
      { exerciseId: 'gym_strict_pushups', roleLabel: 'Complemento' },
      { exerciseId: 'core_hanging_lsit', roleLabel: 'Core' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_max_hangs_10s_85pct',
    categoryId: 'strength_power',
    title: 'Crimpd Max Hangs 10s (85%) + Dominadas Estrictas',
    subtitle: 'Bloque híbrido de fuerza e hipertrofia de antebrazo en regleta 20 mm + tracción',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Fuerza-Hipertrofia',
    whyItWorks:
      'Los cuelgues de 10s al 85% generan mayor tiempo bajo tensión que los de 7s manteniendo alta intensidad mecánica; añade dominadas estrictas, core hollow y extensores de muñeca.',
    sourcesLabel: 'Crimpd/Lattice (Max Hangs 10s 85%), López-Rivera (2019), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_max_hangs_10s_85pct', roleLabel: 'Principal' },
      { exerciseId: 'gym_regular_pullups_strict', roleLabel: 'Complemento' },
      { exerciseId: 'core_hollow_body_hold_rocks', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === 2. POWER ENDURANCE / ANCAP (4 rutinas completas) ===
  {
    id: 'rt_crimpd_6_in_6_ancap',
    categoryId: 'power_endurance',
    title: 'Crimpd "6 in 6" (AnCap) + Cuidado de Codo',
    subtitle: '1 bloque duro cada minuto × 6 min × 3 series para resolver cruxes cansado',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'AnCap · EMOM',
    whyItWorks:
      'Economía de brazos rectos en calentamiento para entrar eficiente al EMOM de alta intensidad sin mezclar fuerza máxima neural; cierre específico de pronadores y antebrazo.',
    sourcesLabel: 'Crimpd/Lattice (6 in 6), Hörst, Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_6_in_6_ancap', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_boulder_triples',
    categoryId: 'power_endurance',
    title: 'Crimpd "Boulder Triples" (6×3) + Core',
    subtitle: '18 ascensos intensos (60s entre reps, 3 min entre bloques) para vías de bloque',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Fuerza-Resistencia',
    whyItWorks:
      'Los 60s entre repeticiones permiten mantener bloques más cercanos al flash que un 4×4; añade core en suelo sin cargar dedos y prehab de muñeca.',
    sourcesLabel: 'Crimpd/Lattice (Boulder Triples), Mobråten & Christophersen',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_boulder_triples', roleLabel: 'Principal' },
      { exerciseId: 'core_hollow_body_hold_rocks', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_classic_4x4_gtox',
    categoryId: 'power_endurance',
    title: '4×4 Clásico en Bloque + Recuperación G-Tox',
    subtitle: 'Tolerancia láctica clásica de pre-temporada con drenaje activo en pared',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'PE Láctico',
    whyItWorks:
      'Tras las 4 rondas de 4 bloques, el trabajo de recuperación activa con G-Tox acelera el aclarado de lactato mucho más que sentarse en la colchoneta.',
    sourcesLabel: 'Hörst (4×4 & G-Tox), Climbing Bible, Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_classic_4x4_bouldering', roleLabel: 'Principal' },
      { exerciseId: 'end_active_wall_recovery_gtox', roleLabel: 'Complemento' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_route_intervals_1x4',
    categoryId: 'power_endurance',
    title: 'Resistencia de Cuerda (Series 1×4 + Repeaters)',
    subtitle: 'Simulación directa de vías deportivas sostenidas bajo congestión alta',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'PE en Cuerda',
    whyItWorks:
      'Agrupa repeaters 7:3 al 70% con series de 4 largos seguidos en cuerda (misma vía metabólica glucolítica) y cierra abriendo flexores de cadera.',
    sourcesLabel: 'Climbing Bible (1×4 / 2×4), Hörst, Crimpd Repeaters 70%',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_repeaters_7_3_70pct', roleLabel: 'Principal' },
      { exerciseId: 'end_route_intervals_1x4_3x5', roleLabel: 'Complemento' },
      { exerciseId: 'mob_hip_flexors_couch_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_linked_boulders_core',
    categoryId: 'power_endurance',
    title: 'Crimpd "Linked Boulders" (14–20 Movs) + Core',
    subtitle: 'Encadena 2 bloques seguidos con 5–10s de transición para cruxes largos en vía',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'AnCap · Enlaces',
    whyItWorks:
      'Reproduce el esfuerzo exacto de un crux largo de deportiva (14–20 movimientos duros seguidos) sin necesidad de cuerda; añade estabilidad anti-rotación y estiramiento final de antebrazos.',
    sourcesLabel: 'Crimpd/Lattice (Linked Boulders), Consuegra, Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_linked_boulders', roleLabel: 'Principal' },
      { exerciseId: 'core_pallof_press_antirotation', roleLabel: 'Core' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_1to2_hard_intervals',
    categoryId: 'power_endurance',
    title: 'Crimpd "1:2 Hard Intervals" (45s : 90s) + Prehab',
    subtitle: 'Intervalos glucolíticos intensos 1:2 para tolerar picos de lactato sin perder técnica',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AnCap · 1:2',
    whyItWorks:
      'La relación trabajo:pausa 1:2 (45s a intensidad alta / 90s pausa) vacía progresivamente las reservas anaeróbicas; cierra protegiendo pronadores y abriendo pectoral/dorsal.',
    sourcesLabel: 'Crimpd/Lattice (1:2 Hard Intervals), Giles (2021), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_1to2_hard_intervals', roleLabel: 'Principal' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === 3. ENDURANCE / AEROCAP & AEROPOW (4 rutinas completas) ===
  {
    id: 'rt_crimpd_5_on_3_off_feet',
    categoryId: 'endurance',
    title: 'Crimpd "5 On 3 Off" + Pies Silenciosos',
    subtitle: 'Capilarización aeróbica local en pared con técnica limpia desde el primer minuto',
    levelLabel: 'Todos los niveles',
    energyTag: 'AeroCap',
    whyItWorks:
      'Entrenar precisión de pies fresco antes de los bloques de 5 minutos continuos te enseña a escalar ahorrando energía cuando aparece el bombeo suave.',
    sourcesLabel: 'Crimpd/Lattice (5 On 3 Off), Hague & Hunter (Silent Feet)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_5_on_3_off', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_arc_continuous_economy',
    categoryId: 'endurance',
    title: 'ARC Continuo (20–30m) + Economía Corporal',
    subtitle: 'Base aeróbica de antebrazo a muy baja intensidad sin sobrecargar tendones',
    levelLabel: 'Todos los niveles',
    energyTag: 'Base AeroCap',
    whyItWorks:
      'Prepara cadera de forma dinámica, automatiza brazos rectos y acumula 20–30 minutos de flujo sanguíneo continuo en antebrazos, cerrando con apertura de cadera en rana.',
    sourcesLabel: 'Hörst (ARC), Hague & Hunter (Straight-Arm), Giles (2021)',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
      { exerciseId: 'end_arc_continuous_20_30m', roleLabel: 'Principal' },
      { exerciseId: 'mob_frog_pose_box_splits_static', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_aerocap_hangs_volume',
    categoryId: 'endurance',
    title: 'Aerobic Hangs (35%) + Volumen Técnico',
    subtitle: 'Capilarización medida en multipresa + 16–24 bloques fluidos al 75% éxito',
    levelLabel: 'Intermedio',
    energyTag: 'AeroCap Mixto',
    whyItWorks:
      'Combina carga exacta al 35% en multipresa (cero picos de tensión) con kilometraje técnico variado y prevención escapular en desplome.',
    sourcesLabel: 'Crimpd/Lattice (Aerobic Hangs), Climbing Bible, Dr. Jared Vagy',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_aerocap_hangs_35pct', roleLabel: 'Principal' },
      { exerciseId: 'end_volume_mileage_boulders_75pct', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_aeropow_broken_circuits',
    categoryId: 'endurance',
    title: 'Crimpd Broken Circuits (AeroPow) + G-Tox',
    subtitle: 'Circuitos de 20–30 movimientos con micro-reposos tácticos en pared',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'AeroPow',
    whyItWorks:
      'Entrena el puente exacto entre base aeróbica y resistencia de vía: mantener congestión media-alta aprendiendo a deshinchar antebrazos en presas medianas.',
    sourcesLabel: 'Crimpd/Lattice (Broken Circuits), Hörst (G-Tox), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_broken_circuits', roleLabel: 'Principal' },
      { exerciseId: 'end_active_wall_recovery_gtox', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_aeropow_intervals',
    categoryId: 'endurance',
    title: 'Crimpd AeroPow Intervals (4–6 min) + Pies Limpios',
    subtitle: 'Series largas de congestión alta controlada para sostener vías de 25–35 m',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'AeroPow Continuo',
    whyItWorks:
      'Tras activar precisión de pies, eleva el techo aeróbico local de los flexores con 3–4 bloques de 4–6 min al borde del umbral y cierra estirando flexores/extensores.',
    sourcesLabel: 'Crimpd/Lattice (AeroPow Intervals), Giles (2021), Consuegra',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_aeropow_intervals', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_up_down_up_routes',
    categoryId: 'endurance',
    title: 'Crimpd Up-Down-Up en Vías + Respiración Soft-Eyes',
    subtitle: 'Triple largo continuo (subir → destrepar → subir) para resistencia y destrepe fluido',
    levelLabel: 'Todos los niveles',
    energyTag: 'AeroCap Cuerda',
    whyItWorks:
      'Entrena continuidad en cuerda y confianza en el destrepe mientras mantienes respiración audible y visión periférica (Soft-Eyes) sin colgar peso muerto.',
    sourcesLabel: 'Crimpd/Lattice (Up-Down-Up), Arno Ilgner, Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'mental_breath_soft_eyes_ilgner', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_up_down_up', roleLabel: 'Principal' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_tempo_boulders_hips',
    categoryId: 'endurance',
    title: 'Crimpd Tempo Boulders (Ritmo Fluido) + Cadera 90-90',
    subtitle: 'Bloques a cadencia constante sin pausas nerviosas para máxima economía gestual',
    levelLabel: 'Todos los niveles',
    energyTag: 'Economía / AeroCap',
    whyItWorks:
      'Aprender a escalar a ritmo constante con brazos estirados reduce drásticamente el gasto metabólico; aprovecha la baja fatiga tendinosa para abrir caderas en 90-90 al cerrar.',
    sourcesLabel: 'Crimpd/Lattice (Tempo Boulders & 90-90), Hague & Hunter',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Activación' },
      { exerciseId: 'end_crimpd_tempo_boulders', roleLabel: 'Principal' },
      { exerciseId: 'mob_crimpd_90_90_hip_rotations', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === 4. FINGER CONDITIONING & HEALTH (3 rutinas completas) ===
  {
    id: 'rt_density_nohang_home',
    categoryId: 'finger_health',
    title: 'Dedos en Casa: Density Hangs + Finger Curls',
    subtitle: 'Remodelado tendinoso (30–40s) e hipertrofia de antebrazo sin rocódromo',
    levelLabel: 'Intermedio',
    energyTag: 'Salud Tendinosa',
    whyItWorks:
      'Activa tendones y escápulas sin pared, estimula la síntesis de colágeno con isométricos largos de cesión (Density Hangs 30–40s), complementa con curls portátiles de flexores y cierra estabilizando la muñeca.',
    sourcesLabel: 'Camp4 (Dr. Tyler Nelson), Hooper’s Beta, Ehiogu & Schöffl (2023)',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'finger_density_hangs_30_40s', roleLabel: 'Principal' },
      { exerciseId: 'finger_portable_finger_curls', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_hoopers_wrist_stability_band_ext', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_c4hp_recruitment_repeaters',
    categoryId: 'finger_health',
    title: 'Crimpd Repeaters 7:3 (80%) + Core y Antagonistas',
    subtitle: 'Protocolo clásico 7s/3s de hipertrofia y resistencia local de antebrazo',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Fuerza-Hipertrofia Dedos',
    whyItWorks:
      'Aplica el volumen estructurado de Crimpd Repeaters 7:3 al 80% sin mezclar fuerza máxima neural (evitando interferencia mTOR/AMPK), complementado con tensión de core, extensores de muñeca y estiramiento suave por dedo.',
    sourcesLabel: 'Crimpd/Lattice Repeaters 80%, López-Rivera (2019), Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'finger_crimpd_repeaters_7_3_80pct', roleLabel: 'Principal' },
      { exerciseId: 'core_hollow_body_hold_rocks', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_horst_finger_isolation_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_finger_recovery_deload',
    categoryId: 'finger_health',
    title: 'Regeneración de Dedos y Descarga Activa',
    subtitle: 'Sesión ultra suave para días de descarga o tras bloques intensos de regleta',
    levelLabel: 'Todos los niveles',
    energyTag: 'Descarga / Recuperación',
    whyItWorks:
      'Aumenta el flujo sanguíneo local al 20–25% de carga sin generar fatiga ni daño tisular, acompañado de deslizamientos tendinosos, foam roller y estiramiento suave por dedo.',
    sourcesLabel: 'Crimpd (Aerobic Restoration), Hooper’s Beta, Hörst',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_aerobic_restoration_hangs', roleLabel: 'Principal' },
      { exerciseId: 'prehab_smr_foam_roller_sequence', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_horst_finger_isolation_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_crimpd_pinch_repeaters_wrist',
    categoryId: 'finger_health',
    title: 'Crimpd Pinch Repeaters 7:3 (Chorreras) + Muñeca',
    subtitle: 'Resistencia de pinza y oposición del pulgar para chorreras, romos y volúmenes',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Pinzas · Repeaters',
    whyItWorks:
      'Trabaja la fatiga específica del pulgar y la musculatura tenar (repeaters 7:3 en bloque de pinza sin sobrecargar poleas A2 en arqueo), cerrando con estabilidad de muñeca y extensores.',
    sourcesLabel: 'Crimpd/Lattice (Pinch Repeaters), Hooper’s Beta, Beastmaking',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'finger_crimpd_pinch_repeaters', roleLabel: 'Principal' },
      { exerciseId: 'prehab_hoopers_wrist_stability_band_ext', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === 5. CONDITIONING & GYM (4 rutinas completas) ===
  {
    id: 'rt_gym_climber_upper_core',
    categoryId: 'conditioning',
    title: 'Gym Escalador: Tracción, Empuje y Core',
    subtitle: 'Fuerza relativa de tren superior sin hipertrofia innecesaria (0 carga dedos)',
    levelLabel: 'Todos los niveles',
    energyTag: 'Fuerza General',
    whyItWorks:
      'Perfecta para el día intermedio entre sesiones de pared: equilibra tracción vertical/horizontal con fondos antagonistas hasta 90°, ab-wheel y estabilidad escapular.',
    sourcesLabel: 'Consuegra, Hörst, Crimpd Conditioning, Dr. Jared Vagy',
    steps: [
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_weighted_pullups_vl20', roleLabel: 'Principal' },
      { exerciseId: 'gym_parallel_dips_90deg', roleLabel: 'Complemento' },
      { exerciseId: 'gym_crimpd_isometric_db_row', roleLabel: 'Complemento' },
      { exerciseId: 'core_ab_wheel_rollout', roleLabel: 'Core' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_gym_legs_heelhooks',
    categoryId: 'conditioning',
    title: 'Pierna Útil, Taloneos y Rigidez de Canteo',
    subtitle: 'Cadena posterior, fuerza unilateral de rock-over, prevención de taloneo y gemelo',
    levelLabel: 'Todos los niveles',
    energyTag: 'Fuerza Tren Inferior',
    whyItWorks:
      'Ataca las 4 demandas reales de piernas en escalada: bisagra de cadera (RDL), empuje unilateral (Búlgara), excéntrico de isquios para taloneos (Nordic, -51% lesiones) y rigidez de canteo.',
    sourcesLabel: 'Consuegra, Climbing Bible, House & Johnston',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_romanian_deadlift_rdl', roleLabel: 'Principal' },
      { exerciseId: 'gym_bulgarian_split_squat', roleLabel: 'Complemento' },
      { exerciseId: 'gym_nordic_hamstring_curl', roleLabel: 'Complemento' },
      { exerciseId: 'gym_standing_calf_raises_edging', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pnf_hamstrings_pike', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_core_overhang_tension',
    categoryId: 'conditioning',
    title: 'Core Completo de Desplome y Anti-Rotación',
    subtitle: 'Palanca anterior, aductores en techo y estabilidad lateral 360°',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Core y Tensión',
    whyItWorks:
      'Cubre los 3 vectores que te mantienen pegado al desplome: anti-extensión (Front Lever/Hollow), aducción de cadera (Copenhagen Crimpd) y anti-rotación (Pallof).',
    sourcesLabel: 'Crimpd Conditioning, Climbing Bible, Consuegra',
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'core_front_lever_static_prog', roleLabel: 'Principal' },
      { exerciseId: 'core_copenhagen_adductor_plank', roleLabel: 'Core' },
      { exerciseId: 'core_pallof_press_antirotation', roleLabel: 'Core' },
      { exerciseId: 'core_hollow_body_hold_rocks', roleLabel: 'Core' },
    ],
  },
  {
    id: 'rt_prehab_antagonist_armor',
    categoryId: 'conditioning',
    title: 'Blindaje Antagonista (Hombros, Codos y Muñecas)',
    subtitle: 'Rutina preventiva de 30–35 min para reducir lesiones crónicas de escalada',
    levelLabel: 'Todos los niveles',
    energyTag: 'Prehab 360°',
    whyItWorks:
      'Compensa directamente la rotación interna de hombro y la dominancia flexora del antebrazo con serrato, I-Y-T inclinado, manguito externo, extensores de muñeca y pronador.',
    sourcesLabel: 'Hooper’s Beta / Dr. Vagy, Hörst, Consuegra',
    steps: [
      { exerciseId: 'gym_pushup_plus_serratus', roleLabel: 'Calentamiento' },
      { exerciseId: 'prehab_vagy_bentover_iyt_band', roleLabel: 'Principal' },
      { exerciseId: 'prehab_db_external_shoulder_rotation', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === 6. MOBILITY, TECHNIQUE & TESTS (4 rutinas completas) ===
  {
    id: 'rt_mobility_hips_highsteps',
    categoryId: 'mobility_skill',
    title: 'Movilidad Completa de Cadera y Pies Altos (PNF)',
    subtitle: 'Abre aductores, rotación interna/externa y rango activo para placas y techos',
    levelLabel: 'Todos los niveles',
    energyTag: 'Movilidad Cadera',
    whyItWorks:
      'Sigue la secuencia científica "roll → dinámico → activo → PNF → estático": baja tono neural con Cossack y 90-90 activo antes de ganar rango real con PNF CRAC y Rana.',
    sourcesLabel: 'Crimpd Mobility (90-90), Consuegra (PNF), Hörst, Climbing Bible',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_crimpd_90_90_hip_rotations', roleLabel: 'Principal' },
      { exerciseId: 'mob_pnf_pancake_adductors_crac', roleLabel: 'Principal' },
      { exerciseId: 'mob_frog_pose_box_splits_static', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'prehab_smr_foam_roller_sequence', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_mobility_thoracic_shoulders',
    categoryId: 'mobility_skill',
    title: 'Apertura Torácica, Hombros y Soltura Post-Escalada',
    subtitle: 'Revierte la postura encorvada de escalador y libera dorsales y pectorales',
    levelLabel: 'Todos los niveles',
    energyTag: 'Movilidad Superior',
    whyItWorks:
      'Comienza con movilidad dinámica de hombros con pica, desbloquea la rotación dorsal (Open Book y Cobra/Roadkill) y libera el acortamiento crónico de pectoral, dorsal y bíceps.',
    sourcesLabel: 'Feehally (Beastmaking), Hörst, Consuegra',
    steps: [
      { exerciseId: 'mob_shoulder_stick_dislocates_starfish', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Principal' },
      { exerciseId: 'mob_roadkill_modified_cobra_catcow', roleLabel: 'Complemento' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_technique_feet_hips_reading',
    categoryId: 'mobility_skill',
    title: 'Maestría Técnica: Pies, Cadera y Lectura de Vías',
    subtitle: 'Sesión técnica en estado fresco para ahorrar un grado entero de energía',
    levelLabel: 'Todos los niveles',
    energyTag: 'Técnica y Táctica',
    whyItWorks:
      'Encadena precisión silenciosa, transferencia de peso a los pies (Rooting), control del centro de masas con banderas y lectura previa del recorrido sin fatigar el sistema nervioso.',
    sourcesLabel: 'Power Company (Rooting), Hague & Hunter, Climbing Bible',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Principal' },
      { exerciseId: 'foot_power_company_rooting', roleLabel: 'Principal' },
      { exerciseId: 'move_line_and_flag_three_types', roleLabel: 'Complemento' },
      { exerciseId: 'move_route_reading_making_map', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_assessment_battery_full',
    categoryId: 'mobility_skill',
    title: 'Sesión de Evaluación: Calibración de Marcas (20mm + 1RM)',
    subtitle: 'Batería estandarizada 9c/Lattice para medir tus marcas reales cada 8–12 semanas',
    levelLabel: 'Intermedio – Élite',
    energyTag: 'Test / Evaluación',
    whyItWorks:
      'Calienta dedos y escápulas de forma progresiva antes de ejecutar la batería completa 9c/Lattice en estado fresco (20 mm 7s, dominada 1RM, Front Lever y 20 mm continuo) para recalibrar todas tus cargas.',
    sourcesLabel: 'López-Rivera (2022), Crimpd/Lattice, Consuegra, Saul (2019)',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'prehab_9c_lattice_full_assessment', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },

  // === RUTINAS RÁPIDAS DE LOS LIBROS (14 rutinas prácticas de 15–40 min) ===
  {
    id: 'rt_quick_climbing_bible_warmup',
    categoryId: 'mobility_skill',
    title: 'Calentamiento Oficial de Pared (The Climbing Bible)',
    subtitle: 'Bloque 1: cadera dinámica · Bloque 2: escápulas · Bloque 3: ≥100 movimientos progresivos',
    levelLabel: 'Todos los niveles',
    energyTag: 'Calentamiento Pre-Sesión',
    whyItWorks:
      'Sigue la secuencia oficial de The Climbing Bible (pp. 19–27) sin repetir bloques: haz primero Cossack + Open Wall Squat/Leg Swings (5–8 min de cadera dinámica <8s), luego activación escapular (3 min) y salta directo a la Fase 3 de los ≥100 movimientos progresivos en pared.',
    sourcesLabel: 'The Climbing Bible Practical (Mobråten & Christophersen, pp. 19–27), Consuegra',
    isQuick: true,
    bookBadge: 'The Climbing Bible',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'mob_open_wall_squat_legswings', roleLabel: 'Activación' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Principal' },
    ],
  },
  {
    id: 'rt_quick_beastmaking_daily_stretch',
    categoryId: 'mobility_skill',
    title: 'Movilidad Diaria de 15–20 min (Beastmaking)',
    subtitle: 'Secuencia rápida de columna torácica, cadera en rana y antebrazos para hacer cada día',
    levelLabel: 'Todos los niveles',
    energyTag: 'Movilidad Diaria',
    whyItWorks:
      'Condensa los estiramientos diarios del Cap. 15 de Beastmaking (Cat-Cow/Roadkill, torsión torácica, Frog Pose y antebrazos) para mantener rangos activos en días de descanso o al terminar de escalar.',
    sourcesLabel: 'Beastmaking (Ned Feehally, Ch. 15, pp. 285–297)',
    isQuick: true,
    bookBadge: 'Beastmaking',
    steps: [
      { exerciseId: 'mob_roadkill_modified_cobra_catcow', roleLabel: 'Principal' },
      { exerciseId: 'mob_open_book_thoracic_arch', roleLabel: 'Principal' },
      { exerciseId: 'mob_frog_pose_box_splits_static', roleLabel: 'Principal' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_beastmaking_hand_care',
    categoryId: 'finger_health',
    title: 'Mantenimiento Diario de Manos y Dedos (Beastmaking)',
    subtitle: '15–20 min en casa para salud de lumbricales, interóseos, extensores y tendones',
    levelLabel: 'Todos los niveles',
    energyTag: 'Salud de Manos',
    whyItWorks:
      'Aplica el Cap. 16 de Beastmaking y Hooper’s Beta: deslizamientos tendinosos, isométricos de extensores, estabilidad de muñeca/TFCC y estiramiento suave dedo a dedo sin fatigar las poleas.',
    sourcesLabel: 'Beastmaking (Ned Feehally, Ch. 16, pp. 300–318), Hooper’s Beta, Hörst',
    isQuick: true,
    bookBadge: 'Beastmaking',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'prehab_wrist_extensor_isometric_holds', roleLabel: 'Principal' },
      { exerciseId: 'prehab_hoopers_wrist_stability_band_ext', roleLabel: 'Complemento' },
      { exerciseId: 'mob_horst_finger_isolation_stretch', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_c4hp_home_recruitment',
    categoryId: 'finger_health',
    title: 'Multipresa Exprés en Casa: Recruitment Pulls (C4HP)',
    subtitle: 'Activación neural de dedos con pies en el suelo sin rocódromo + antagonistas de muñeca',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Reclutamiento Exprés',
    whyItWorks:
      'Despierta el reclutamiento neural de flexores en menos de 30 minutos desde casa usando el protocolo seguro sin despegue de Dr. Tyler Nelson (Camp4), tras calentamiento tendinoso y escapular.',
    sourcesLabel: 'Camp4 / C4HP (Dr. Tyler Nelson), Beastmaking, Hörst',
    isQuick: true,
    bookBadge: 'Camp4 / C4HP',
    steps: [
      { exerciseId: 'prehab_tendon_glides_lumbricals_interossei', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Activación' },
      { exerciseId: 'finger_c4hp_recruitment_pulls', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_beastmaking_emom_bar',
    categoryId: 'strength_power',
    title: 'Barra Exprés: Dominadas EMOM 10m + Core (Beastmaking)',
    subtitle: 'Sesión rápida de tracción y core colgado necesitando solo una barra de dominadas',
    levelLabel: 'Intermedio',
    energyTag: 'Tracción + Core',
    whyItWorks:
      'Combina el clásico "On the Minutes" de 10 minutos (Beastmaking Ch. 13) con Windscreen Wipers en barra (Ch. 14) y extensores de antebrazo para una sesión compacta en casa.',
    sourcesLabel: 'Beastmaking (Ned Feehally, Ch. 13–14, pp. 253–278), Hörst',
    isQuick: true,
    bookBadge: 'Beastmaking',
    steps: [
      { exerciseId: 'gym_hanging_scapular_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_pullups_emom_10m', roleLabel: 'Principal' },
      { exerciseId: 'core_windshield_wipers_bar', roleLabel: 'Core' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_minute_on_off_wall',
    categoryId: 'endurance',
    title: 'Aeróbico Exprés: 1 Min On / 1 Min Off en Muro',
    subtitle: 'Intervalos cortos 1:1 de continuidad y capilarización cuando tienes 40–45 minutos',
    levelLabel: 'Todos los niveles',
    energyTag: 'AeroCap Exprés',
    whyItWorks:
      'Calentamiento progresivo en pared seguido directamente de 10–16 intervalos de 1 min escalando / 1 min descanso en terreno fluido para acumular volumen limpio, cerrando con extensores y estiramiento de antebrazos.',
    sourcesLabel: 'Crimpd/Lattice (Minute On / Minute Off), Hörst, Consuegra',
    isQuick: true,
    bookBadge: 'Crimpd / Hörst',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'end_crimpd_minute_on_off', roleLabel: 'Principal' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_climbing_bible_bodyweight',
    categoryId: 'conditioning',
    title: 'Fuerza General en Casa sin Pesas (The Climbing Bible)',
    subtitle: 'La rutina exacta de peso corporal del Cap. 5: empujes, core Larva, sentadilla y zancadas',
    levelLabel: 'Todos los niveles',
    energyTag: 'Casa / Sin Pesas',
    whyItWorks:
      'Reproduce fielmente el circuito de peso corporal de The Climbing Bible (pp. 484–502) pensado para fortalecer antagonistas, cintura escapular y tren inferior en casa o de viaje.',
    sourcesLabel: 'The Climbing Bible Technical (Mobråten & Christophersen, pp. 484–502)',
    isQuick: true,
    bookBadge: 'The Climbing Bible',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_strict_pushups', roleLabel: 'Principal' },
      { exerciseId: 'core_the_larva_walkout', roleLabel: 'Core' },
      { exerciseId: 'gym_deep_squat_snow_angels', roleLabel: 'Complemento' },
      { exerciseId: 'gym_lunge_arm_raise_band', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_climbing_bible_rings',
    categoryId: 'conditioning',
    title: 'Trío Rápido en Anillas (The Climbing Bible)',
    subtitle: 'Empuje antagonista, aperturas de pecho y Superman en suspensión en <35 min',
    levelLabel: 'Intermedio',
    energyTag: 'Anillas / Suspensión',
    whyItWorks:
      'El trío literal en anillas/TRX de The Climbing Bible (pp. 503–506): combate la postura cifótica del escalador y construye anti-extensión de core sin cargar los dedos.',
    sourcesLabel: 'The Climbing Bible Technical (Mobråten & Christophersen, pp. 503–506)',
    isQuick: true,
    bookBadge: 'The Climbing Bible',
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_ring_pushups', roleLabel: 'Principal' },
      { exerciseId: 'gym_ring_chest_flies', roleLabel: 'Complemento' },
      { exerciseId: 'core_rings_superman_fallout', roleLabel: 'Core' },
    ],
  },
  {
    id: 'rt_quick_climbing_bible_4_weights',
    categoryId: 'conditioning',
    title: 'Los 4 Grandes con Pesas (The Climbing Bible)',
    subtitle: 'Peso Muerto, Sentadilla Overhead, Press Arnold unilateral y Pallof Press',
    levelLabel: 'Intermedio – Avanzado',
    energyTag: 'Fuerza General Gym',
    whyItWorks:
      'Reúne exactamente los 4 ejercicios con pesas seleccionados en The Climbing Bible (pp. 507–515) para cubrir cadena posterior, movilidad bajo carga, empuje unilateral y anti-rotación.',
    sourcesLabel: 'The Climbing Bible Technical (Mobråten & Christophersen, pp. 507–515)',
    isQuick: true,
    bookBadge: 'The Climbing Bible',
    steps: [
      { exerciseId: 'mob_cossack_squat_dynamic', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_deadlift_conventional', roleLabel: 'Principal' },
      { exerciseId: 'gym_overhead_squat_barbell', roleLabel: 'Principal' },
      { exerciseId: 'gym_one_arm_arnold_press', roleLabel: 'Complemento' },
      { exerciseId: 'core_pallof_press_antirotation', roleLabel: 'Core' },
    ],
  },
  {
    id: 'rt_quick_horst_antagonists_2x',
    categoryId: 'conditioning',
    title: 'Antagonistas y Estabilizadores 2×/sem (Hörst)',
    subtitle: 'Fondos estrictos a 90°, rotación externa de hombro, curl inverso y pronador',
    levelLabel: 'Todos los niveles',
    energyTag: 'Prevención 2×/sem',
    whyItWorks:
      'La sesión preventiva de 25–30 min del Cap. 6 de Training for Climbing (Eric Hörst): protege hombros y epicóndilos siguiendo la regla "estabilidad antes de fuerza".',
    sourcesLabel: 'Training for Climbing 3rd ed. (Eric J. Hörst, Ch. 6, pp. 275–303)',
    isQuick: true,
    bookBadge: 'Training for Climbing',
    steps: [
      { exerciseId: 'gym_scapular_pushup_shrugs', roleLabel: 'Calentamiento' },
      { exerciseId: 'gym_parallel_dips_90deg', roleLabel: 'Principal' },
      { exerciseId: 'prehab_db_external_shoulder_rotation', roleLabel: 'Complemento' },
      { exerciseId: 'prehab_reverse_wrist_curls_horst', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'prehab_pronator_supinator_hammer', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_horst_smr_cooldown',
    categoryId: 'mobility_skill',
    title: 'SMR y Descarga Post-Escalada 20 min (Hörst)',
    subtitle: 'Pelota lacrosse en pectoral/pronador, rodillo miofascial y estiramiento suave final',
    levelLabel: 'Todos los niveles',
    energyTag: 'Descarga Post-Sesión',
    whyItWorks:
      'Aplica la secuencia "liberar primero, estirar después" de Eric Hörst (Ch. 6, pp. 242–274) para soltar pectoral menor, pronadores, dorsal y flexores tras una sesión exigente.',
    sourcesLabel: 'Training for Climbing 3rd ed. (Eric J. Hörst, Ch. 6, pp. 242–274)',
    isQuick: true,
    bookBadge: 'Training for Climbing',
    steps: [
      { exerciseId: 'prehab_lacrosse_pec_pronator_pin_stretch', roleLabel: 'Principal' },
      { exerciseId: 'prehab_smr_foam_roller_sequence', roleLabel: 'Principal' },
      { exerciseId: 'mob_pec_lat_biceps_post_stretch', roleLabel: 'Prehab / Cierre' },
      { exerciseId: 'mob_forearm_flexor_extensor_post', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_new_alpinism_core',
    categoryId: 'conditioning',
    title: 'Scott’s Killer Core + Movilidad Activa (New Alpinism)',
    subtitle: 'Turkish Get-Up, circuito Killer Core y sentadilla a pared para fuerza integrada',
    levelLabel: 'Intermedio',
    energyTag: 'Core Funcional',
    whyItWorks:
      'Combina el célebre circuito Scott’s Killer Core con el principio de movilidad integrada bajo carga de Steve House y Scott Johnston (Ch. 7, pp. 232–262).',
    sourcesLabel: 'Training for the New Alpinism (House & Johnston, Ch. 7, pp. 232–262)',
    isQuick: true,
    bookBadge: 'New Alpinism',
    steps: [
      { exerciseId: 'mob_open_wall_squat_legswings', roleLabel: 'Calentamiento' },
      { exerciseId: 'core_turkish_getup_tgu', roleLabel: 'Principal' },
      { exerciseId: 'core_scotts_killer_core_circuit', roleLabel: 'Core' },
      { exerciseId: 'gym_wall_facing_squat', roleLabel: 'Prehab / Cierre' },
    ],
  },
  {
    id: 'rt_quick_self_coached_drills',
    categoryId: 'mobility_skill',
    title: 'Drills Fundamentales de Movimiento (Self-Coached Climber)',
    subtitle: 'Silent Feet, brazos rectos y Drop Knees en 35–40 min de técnica pura en estado fresco',
    levelLabel: 'Todos los niveles',
    energyTag: 'Técnica de Libro',
    whyItWorks:
      'Encadena los 3 ejercicios troncales de The Self-Coached Climber (Act. 3, 8 y 17) al inicio de la sesión para automatizar pies precisos, economía de brazos y rotación de cadera.',
    sourcesLabel: 'The Self-Coached Climber (Hague & Hunter, Ch. 2–4, pp. 82–155)',
    isQuick: true,
    bookBadge: 'Self-Coached Climber',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'foot_silent_ninja_feet', roleLabel: 'Principal' },
      { exerciseId: 'move_straight_arm_climbing', roleLabel: 'Principal' },
      { exerciseId: 'move_drop_knee_egyptian', roleLabel: 'Complemento' },
    ],
  },
  {
    id: 'rt_quick_rock_warriors_mental',
    categoryId: 'mobility_skill',
    title: 'Entreno Mental y Caídas Progresivas (Rock Warrior’s Way)',
    subtitle: 'Respiración + Soft-Eyes, práctica de caídas en 3 etapas y compromiso en el crux',
    levelLabel: 'Todos los niveles',
    energyTag: 'Entreno Mental',
    whyItWorks:
      'Tras un calentamiento tranquilo, aplica los 3 pilares accionables de Arno Ilgner para reducir el miedo a la caída, eliminar apneas y ejecutar el crux con intención consciente.',
    sourcesLabel: 'The Rock Warrior’s Way (Arno Ilgner, Ch. 2, 5 & 6, pp. 146–405)',
    isQuick: true,
    bookBadge: 'Rock Warrior’s Way',
    steps: [
      { exerciseId: 'mob_warmup_progressive_100moves', roleLabel: 'Calentamiento' },
      { exerciseId: 'mental_breath_soft_eyes_ilgner', roleLabel: 'Principal' },
      { exerciseId: 'mental_progressive_falling_3stages', roleLabel: 'Principal' },
      { exerciseId: 'mental_crux_commitment_liar_delay', roleLabel: 'Complemento' },
    ],
  },
];

export const CRIMPD_ROUTINES: CrimpdRoutineDef[] = [
  ...BASE_CRIMPD_ROUTINES.map((rt) => {
    const meta = EXISTING_ROUTINE_METADATA[rt.id];
    if (!meta) return rt;
    return {
      ...rt,
      subcategoryId: rt.subcategoryId || meta.subcategoryId,
      effort: rt.effort || meta.effort,
      progressions: rt.progressions || meta.progressions,
    };
  }),
  ...CRIMPD_EXTRA_ROUTINES,
];

export function getRoutineSubcategory(rt: CrimpdRoutineDef): CrimpdSubcategoryId {
  if (rt.subcategoryId) return rt.subcategoryId;
  if (rt.categoryId === 'strength_power') return 'bouldering';
  if (rt.categoryId === 'power_endurance') return 'anaerobic_capacity';
  if (rt.categoryId === 'endurance') return 'aerobic_capacity';
  if (rt.categoryId === 'finger_health') return 'finger_strength';
  if (rt.categoryId === 'conditioning') return 'core';
  return 'flexibility';
}

export function getRoutineEffort(rt: CrimpdRoutineDef): EffortRatingId {
  if (rt.effort) return rt.effort;
  if (rt.categoryId === 'strength_power' || rt.categoryId === 'power_endurance') return 'very_hard';
  if (rt.categoryId === 'conditioning' || rt.categoryId === 'finger_health') return 'hard';
  return 'moderate';
}

export function inferRoutineCategoryFromExercises(
  resolved: ExerciseItem[]
): CrimpdRoutineCategoryId {
  const counts: Record<CrimpdRoutineCategoryId, number> = {
    strength_power: 0,
    power_endurance: 0,
    endurance: 0,
    finger_health: 0,
    conditioning: 0,
    mobility_skill: 0,
  };
  for (const ex of resolved) {
    if (isWarmupOrDynamicActivation(ex)) continue;
    if (ex.category === 'power_rfd') counts.strength_power += 2;
    else if (ex.category === 'finger_strength') {
      if (['max_strength_neural', 'power_rfd', 'anaerobic_alactic'].includes(ex.energySystem)) {
        counts.strength_power += 2;
      } else {
        counts.finger_health += 2;
      }
    } else if (ex.category === 'endurance') {
      if (['anaerobic_lactic_pe', 'anaerobic_capacity_ancap'].includes(ex.energySystem)) {
        counts.power_endurance += 2;
      } else {
        counts.endurance += 2;
      }
    } else if (['gym_pull_push', 'gym_legs_posterior', 'core_tension'].includes(ex.category)) {
      counts.conditioning += 2;
    } else {
      counts.mobility_skill += 1;
    }
  }
  const best = (Object.entries(counts) as Array<[CrimpdRoutineCategoryId, number]>).sort(
    (a, b) => b[1] - a[1]
  )[0];
  return best && best[1] > 0 ? best[0] : 'conditioning';
}

export function buildCustomRoutineFromSession(
  session: PlannedWorkoutSession,
  exercisesById: Map<string, ExerciseItem>
): CrimpdRoutineDef {
  const resolved = session.exerciseIds
    .map((id) => exercisesById.get(id))
    .filter((e): e is ExerciseItem => Boolean(e));

  const steps: CrimpdRoutineStepRole[] = resolved.map((ex, idx) => {
    let roleLabel: CrimpdRoutineStepRole['roleLabel'] = 'Principal';
    if (idx === 0 && isWarmupOrDynamicActivation(ex)) roleLabel = 'Calentamiento';
    else if (isStaticOrPostMobility(ex) || ex.domain === 'prehab_mental') roleLabel = 'Prehab / Cierre';
    else if (ex.category === 'core_tension') roleLabel = 'Core';
    else if (idx > 1) roleLabel = 'Complemento';
    return { exerciseId: ex.id, roleLabel };
  });

  return {
    id: `rt_custom_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 5)}`,
    categoryId: inferRoutineCategoryFromExercises(resolved),
    title: session.title.trim() || 'Mi Rutina Personalizada',
    subtitle: `Rutina propia guardada (${resolved.length} ejercicios)`,
    levelLabel: 'Personalizada',
    energyTag: 'Mi Rutina',
    whyItWorks:
      session.notes?.trim() ||
      'Rutina guardada desde tu plan semanal para reutilizarla en cualquier semana o lanzarla directamente al cronómetro.',
    sourcesLabel: 'Guardada por ti en Atlas Escalada',
    isCustom: true,
    steps,
  };
}

export function routineTargetsBodyZones(
  routine: CrimpdRoutineDef,
  selectedZones: BodyZoneId[],
  exercisesById: Map<string, ExerciseItem>,
  primaryOnly: boolean = true
): boolean {
  if (selectedZones.length === 0) return true;
  const primSet = new Set<BodyZoneId>();
  const allSet = new Set<BodyZoneId>();
  const mainRoles = new Set<CrimpdRoutineStepRole['roleLabel']>([
    'Principal',
    'Complemento',
    'Core',
  ]);

  for (const step of routine.steps) {
    const ex = exercisesById.get(step.exerciseId);
    if (!ex) continue;
    const analysis = analyzeExerciseMuscles(ex);
    if (mainRoles.has(step.roleLabel)) {
      analysis.primaryZones.forEach((z) => primSet.add(z));
    }
    analysis.primaryZones.forEach((z) => allSet.add(z));
    analysis.secondaryZones.forEach((z) => allSet.add(z));
  }

  const pool = primaryOnly && primSet.size > 0 ? primSet : allSet;
  return selectedZones.every((z) => pool.has(z));
}

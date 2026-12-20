import type {
  ClimberTier,
  ExerciseItem,
  InjuryId,
  MacrocyclePlanMobile,
  PlannedWorkoutSession,
  UserBenchmarksState,
} from '../types.ts';
import {
  getPhysiologicalPriority,
  isStaticOrPostMobility,
  isWarmupOrDynamicActivation,
} from './planEngine.ts';
import { getMatchingActiveInjuries } from './exerciseGuidance.ts';

export const ESSENTIAL_EXERCISE_IDS = new Set<string>([
  // Tracción y Empuje (Gym)
  'gym_weighted_pullups_vl20',
  'gym_regular_pullups_strict',
  'gym_strict_pushups',
  'gym_parallel_dips_90deg',
  'gym_hanging_scapular_shrugs',
  // Pierna y Cadena Posterior
  'gym_deadlift_conventional',
  'gym_romanian_deadlift_rdl',
  'gym_bulgarian_split_squat',
  'gym_pistol_squat_progression',
  // Core y Tensión
  'core_front_lever_static_prog',
  'core_hanging_lsit',
  'core_hollow_body_hold_rocks',
  'core_ab_wheel_rollout',
  // Fuerza de Dedos
  'finger_maw_10s_eva_lopez',
  'finger_crimpd_max_hangs_7s_90pct',
  'finger_crimpd_repeaters_7_3_80pct',
  'finger_density_hangs_30_40s',
  'finger_nohang_block_deadlift',
  // Bloque, Potencia y Campus
  'power_limit_bouldering_anpow',
  'power_board_session_40_50deg',
  'power_boulder_pyramids_32123',
  'campus_lvl2_matching_ladders',
  // Resistencia
  'end_arc_continuous_20_30m',
  'end_crimpd_5_on_3_off',
  'end_volume_mileage_boulders_75pct',
  'end_classic_4x4_bouldering',
  'end_route_intervals_1x4_3x5',
  // Pies y Apoyos
  'foot_silent_ninja_feet',
  'foot_sticky_feet_no_readjust',
  'foot_active_high_steps',
  'foot_active_heel_hooks',
  // Movimiento y Táctica
  'move_straight_arm_climbing',
  'move_drop_knee_egyptian',
  'move_line_and_flag_three_types',
  'move_route_reading_making_map',
  // Movilidad y Prehab
  'mob_warmup_progressive_100moves',
  'mob_cossack_squat_dynamic',
  'mob_frog_pose_box_splits_static',
  'mob_pnf_pancake_adductors_crac',
  'mob_forearm_flexor_extensor_post',
  'prehab_reverse_wrist_curls_horst',
  'prehab_vagy_bentover_iyt_band',
]);

export interface ReadySessionTemplate {
  id: string;
  title: string;
  subtitle: string;
  durationLabel: string;
  exerciseIds: string[];
}

export const QUICK_READY_SESSIONS: ReadySessionTemplate[] = [
  {
    id: 'dedos_core_45',
    title: 'Dedos + Core',
    subtitle: 'Suspensiones de fuerza, dominadas y abdomen',
    durationLabel: '~45 min',
    exerciseIds: [
      'mob_warmup_progressive_100moves',
      'finger_maw_10s_eva_lopez',
      'gym_regular_pullups_strict',
      'core_hanging_lsit',
      'prehab_reverse_wrist_curls_horst',
    ],
  },
  {
    id: 'bloque_potencia_60',
    title: 'Bloque y Potencia',
    subtitle: 'Bloques duros al límite + core en suelo',
    durationLabel: '~60 min',
    exerciseIds: [
      'mob_warmup_progressive_100moves',
      'foot_silent_ninja_feet',
      'power_limit_bouldering_anpow',
      'core_hollow_body_hold_rocks',
      'mob_pec_lat_biceps_post_stretch',
    ],
  },
  {
    id: 'resistencia_vias_60',
    title: 'Resistencia para Vías (4×4)',
    subtitle: 'Aguantar el antebrazo cargado sin perder técnica',
    durationLabel: '~60 min',
    exerciseIds: [
      'mob_warmup_progressive_100moves',
      'move_straight_arm_climbing',
      'end_classic_4x4_bouldering',
      'prehab_reverse_wrist_curls_horst',
      'mob_forearm_flexor_extensor_post',
    ],
  },
  {
    id: 'base_tecnica_suave_50',
    title: 'Técnica de Pies + Base Suave',
    subtitle: 'Escalar fluido, sin ruido de pies y sin fatiga',
    durationLabel: '~50 min',
    exerciseIds: [
      'mob_warmup_progressive_100moves',
      'foot_silent_ninja_feet',
      'foot_sticky_feet_no_readjust',
      'end_arc_continuous_20_30m',
      'mob_open_book_thoracic_arch',
    ],
  },
  {
    id: 'gym_escalador_50',
    title: 'Fuerza en el Gym (sin pared)',
    subtitle: 'Dominadas, flexiones, pierna, core y hombros',
    durationLabel: '~50 min',
    exerciseIds: [
      'gym_hanging_scapular_shrugs',
      'gym_weighted_pullups_vl20',
      'gym_strict_pushups',
      'gym_romanian_deadlift_rdl',
      'core_ab_wheel_rollout',
      'prehab_vagy_bentover_iyt_band',
    ],
  },
  {
    id: 'movilidad_cadera_25',
    title: 'Abrir Cadera y Hombros',
    subtitle: 'Movilidad activa + estiramiento PNF post-sesión',
    durationLabel: '~25 min',
    exerciseIds: [
      'mob_cossack_squat_dynamic',
      'mob_crimpd_90_90_hip_rotations',
      'mob_pnf_pancake_adductors_crac',
      'mob_frog_pose_box_splits_static',
      'mob_open_book_thoracic_arch',
    ],
  },
];

export type GuidedGoal = 'routes' | 'boulder' | 'fingers' | 'all_around' | 'mobility' | 'gym_strength';
export type GuidedPlace = 'wall' | 'hangboard' | 'weights' | 'home';
export type PlanDurationWeeks = 4 | 8 | 12;
export type SessionMinutesChoice = 45 | 60 | 90;

function filterSafeIds(
  ids: string[],
  exercisesById: Map<string, ExerciseItem>,
  activeInjuries: InjuryId[]
): string[] {
  return ids.filter((id) => {
    const ex = exercisesById.get(id);
    if (!ex) return false;
    if (activeInjuries.length === 0) return true;
    return getMatchingActiveInjuries(ex, activeInjuries).length === 0;
  });
}

export function generateGuidedWeeklyRoutine(params: {
  goal: GuidedGoal;
  daysPerWeek: 2 | 3 | 4;
  places: GuidedPlace[];
  activeInjuries: InjuryId[];
  exercisesById: Map<string, ExerciseItem>;
}): MacrocyclePlanMobile {
  const { goal, daysPerWeek, places, activeInjuries, exercisesById } = params;
  const hasWall = places.includes('wall');
  const hasHang = places.includes('hangboard');
  const hasWeights = places.includes('weights');

  const dayMap: Record<2 | 3 | 4, Array<1 | 2 | 3 | 4 | 5 | 6 | 7>> = {
    2: [2, 5],
    3: [2, 4, 6],
    4: [1, 3, 5, 6],
  };
  const days = dayMap[daysPerWeek];

  const makeSession = (dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7, title: string, rawIds: string[]): PlannedWorkoutSession => {
    const safe = filterSafeIds(rawIds, exercisesById, activeInjuries);
    return {
      id: `ses_${dayOfWeek}_${Math.random().toString(36).slice(2, 7)}`,
      dayOfWeek,
      title,
      exerciseIds: safe.length > 0 ? safe : ['mob_open_book_thoracic_arch'],
    };
  };

  const goalNames: Record<GuidedGoal, string> = {
    routes: 'Mi Rutina · Subir en Vías',
    boulder: 'Mi Rutina · Subir en Bloque',
    fingers: 'Mi Rutina · Fuerza de Dedos',
    all_around: 'Mi Rutina · Fuerza y Escalada',
    mobility: 'Mi Rutina · Movilidad y Salud',
    gym_strength: 'Mi Rutina · Gym Escalador',
  };

  const sessions: PlannedWorkoutSession[] = [];

  if (goal === 'mobility') {
    const mobTemplates = [
      {
        title: 'Cadera Activa + PNF',
        ids: ['mob_cossack_squat_dynamic', 'mob_crimpd_90_90_hip_rotations', 'mob_pnf_pancake_adductors_crac', 'mob_frog_pose_box_splits_static'],
      },
      {
        title: 'Hombros, Espalda y Prehab',
        ids: ['mob_shoulder_stick_dislocates_starfish', 'mob_open_book_thoracic_arch', 'prehab_vagy_bentover_iyt_band', 'prehab_reverse_wrist_curls_horst'],
      },
      {
        title: 'Isquios, Tobillos y Antebrazo',
        ids: ['mob_open_wall_squat_legswings', 'mob_pnf_hamstrings_pike', 'mob_hip_flexors_couch_stretch', 'mob_forearm_flexor_extensor_post'],
      },
      {
        title: 'Descarga y Soltura Suave',
        ids: ['prehab_smr_foam_roller_sequence', 'mob_piriformis_pigeon_glute', 'mob_pec_lat_biceps_post_stretch'],
      },
    ];
    days.forEach((d, idx) => {
      const tpl = mobTemplates[idx % mobTemplates.length];
      sessions.push(makeSession(d, tpl.title, tpl.ids));
    });
  } else if (goal === 'gym_strength' || (!hasWall && !hasHang)) {
    const gymTemplates = [
      {
        title: 'Tracción + Empuje + Core',
        ids: [
          'gym_hanging_scapular_shrugs',
          hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
          'gym_strict_pushups',
          'core_hanging_lsit',
          'prehab_reverse_wrist_curls_horst',
        ],
      },
      {
        title: 'Pierna + Cadera + Hombros',
        ids: [
          'mob_cossack_squat_dynamic',
          hasWeights ? 'gym_romanian_deadlift_rdl' : 'gym_pistol_squat_progression',
          hasWeights ? 'gym_bulgarian_split_squat' : 'gym_single_leg_glute_bridge',
          'core_hollow_body_hold_rocks',
          'mob_pnf_pancake_adductors_crac',
        ],
      },
      {
        title: 'Estabilidad + Antagonistas',
        ids: [
          'gym_scapular_pushup_shrugs',
          'gym_parallel_dips_90deg',
          'core_ab_wheel_rollout',
          'prehab_vagy_bentover_iyt_band',
          'mob_open_book_thoracic_arch',
        ],
      },
      {
        title: 'Movilidad + Recuperación',
        ids: ['mob_crimpd_90_90_hip_rotations', 'mob_frog_pose_box_splits_static', 'mob_pec_lat_biceps_post_stretch'],
      },
    ];
    days.forEach((d, idx) => {
      const tpl = gymTemplates[idx % gymTemplates.length];
      sessions.push(makeSession(d, tpl.title, tpl.ids));
    });
  } else if (goal === 'boulder') {
    const boulderTemplates = [
      {
        title: 'Bloques Duros + Core',
        ids: [
          'mob_warmup_progressive_100moves',
          'foot_silent_ninja_feet',
          hasWall ? 'power_limit_bouldering_anpow' : 'finger_maw_10s_eva_lopez',
          'core_hollow_body_hold_rocks',
          'mob_pec_lat_biceps_post_stretch',
        ],
      },
      {
        title: hasHang ? 'Dedos + Fuerza Gym' : 'Técnica + Fuerza Gym',
        ids: [
          hasWall ? 'mob_warmup_progressive_100moves' : 'gym_hanging_scapular_shrugs',
          hasHang ? 'finger_crimpd_max_hangs_7s_90pct' : 'move_drop_knee_egyptian',
          hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
          'gym_strict_pushups',
          'prehab_reverse_wrist_curls_horst',
        ],
      },
      {
        title: 'Pirámides / Potencia + Cadera',
        ids: [
          'mob_warmup_progressive_100moves',
          hasWall ? 'power_boulder_pyramids_32123' : 'core_front_lever_static_prog',
          'mob_pnf_pancake_adductors_crac',
        ],
      },
      {
        title: 'Técnica Suave + Prehab',
        ids: [
          'mob_warmup_progressive_100moves',
          'foot_sticky_feet_no_readjust',
          'prehab_vagy_bentover_iyt_band',
          'mob_open_book_thoracic_arch',
        ],
      },
    ];
    days.forEach((d, idx) => {
      const tpl = boulderTemplates[idx % boulderTemplates.length];
      sessions.push(makeSession(d, tpl.title, tpl.ids));
    });
  } else if (goal === 'routes') {
    const routeTemplates = [
      {
        title: 'Resistencia 4×4 + Antebrazo',
        ids: [
          'mob_warmup_progressive_100moves',
          'move_straight_arm_climbing',
          hasWall ? 'end_classic_4x4_bouldering' : 'finger_crimpd_repeaters_7_3_80pct',
          'prehab_reverse_wrist_curls_horst',
          'mob_forearm_flexor_extensor_post',
        ],
      },
      {
        title: hasHang ? 'Dedos + Tracción' : 'Base Aeróbica + Fuerza',
        ids: [
          'mob_warmup_progressive_100moves',
          hasHang ? 'finger_maw_10s_eva_lopez' : 'end_arc_continuous_20_30m',
          hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
          'core_hanging_lsit',
          'prehab_vagy_bentover_iyt_band',
        ],
      },
      {
        title: 'Continuidad + Lectura de Vía',
        ids: [
          'mob_warmup_progressive_100moves',
          'move_route_reading_making_map',
          hasWall ? 'end_arc_continuous_20_30m' : 'core_hollow_body_hold_rocks',
          'mob_frog_pose_box_splits_static',
        ],
      },
      {
        title: 'Técnica de Pies + Movilidad',
        ids: [
          'mob_warmup_progressive_100moves',
          'foot_silent_ninja_feet',
          'mob_cossack_squat_dynamic',
          'mob_open_book_thoracic_arch',
        ],
      },
    ];
    days.forEach((d, idx) => {
      const tpl = routeTemplates[idx % routeTemplates.length];
      sessions.push(makeSession(d, tpl.title, tpl.ids));
    });
  } else {
    // all_around
    const allTemplates = [
      {
        title: hasHang ? 'Dedos + Pies + Core' : 'Bloque + Pies + Core',
        ids: [
          'mob_warmup_progressive_100moves',
          'foot_silent_ninja_feet',
          hasHang ? 'finger_maw_10s_eva_lopez' : 'power_limit_bouldering_anpow',
          'core_hanging_lsit',
          'prehab_reverse_wrist_curls_horst',
        ],
      },
      {
        title: 'Fuerza General + Movilidad',
        ids: [
          'gym_hanging_scapular_shrugs',
          hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
          'gym_strict_pushups',
          hasWeights ? 'gym_romanian_deadlift_rdl' : 'gym_pistol_squat_progression',
          'mob_pnf_pancake_adductors_crac',
        ],
      },
      {
        title: 'Resistencia Suave y Técnica',
        ids: [
          'mob_warmup_progressive_100moves',
          'move_straight_arm_climbing',
          hasWall ? 'end_crimpd_5_on_3_off' : 'core_hollow_body_hold_rocks',
          'mob_open_book_thoracic_arch',
        ],
      },
      {
        title: 'Prevención y Cadera',
        ids: ['mob_cossack_squat_dynamic', 'prehab_vagy_bentover_iyt_band', 'mob_frog_pose_box_splits_static'],
      },
    ];
    days.forEach((d, idx) => {
      const tpl = allTemplates[idx % allTemplates.length];
      sessions.push(makeSession(d, tpl.title, tpl.ids));
    });
  }

  const mesoId = `meso_${Date.now().toString(36)}`;
  return {
    id: `macro_${Date.now().toString(36)}`,
    name: goalNames[goal],
    templateType: 'custom',
    activeMesocycleId: mesoId,
    createdAt: new Date().toISOString(),
    mesocycles: [
      {
        id: mesoId,
        name: 'Semana Base',
        phaseId: 'base_accumulation',
        weeksCount: 4,
        sessions,
      },
    ],
  };
}

export function generateCustomMultiWeekPlan(params: {
  customName?: string;
  goal: GuidedGoal;
  durationWeeks: PlanDurationWeeks;
  selectedDays: Array<1 | 2 | 3 | 4 | 5 | 6 | 7>;
  sessionMinutes: SessionMinutesChoice;
  places: GuidedPlace[];
  activeInjuries: InjuryId[];
  exercisesById: Map<string, ExerciseItem>;
}): MacrocyclePlanMobile {
  const {
    customName,
    goal,
    durationWeeks,
    selectedDays,
    sessionMinutes,
    places,
    activeInjuries,
    exercisesById,
  } = params;

  const sortedDays = (
    selectedDays.length > 0 ? [...selectedDays].sort((a, b) => a - b) : [2, 4, 6]
  ) as Array<1 | 2 | 3 | 4 | 5 | 6 | 7>;

  const hasWall = places.includes('wall');
  const hasHang = places.includes('hangboard');
  const hasWeights = places.includes('weights');

  const trimByDuration = (ids: string[]): string[] => {
    const safe = filterSafeIds(ids, exercisesById, activeInjuries);
    const maxCount = sessionMinutes === 45 ? 4 : sessionMinutes === 60 ? 5 : 6;
    const trimmed = safe.slice(0, maxCount);
    return trimmed.length > 0 ? trimmed : ['mob_open_book_thoracic_arch'];
  };

  const makeSes = (
    dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7,
    title: string,
    ids: string[]
  ): PlannedWorkoutSession => ({
    id: `ses_${dayOfWeek}_${Math.random().toString(36).slice(2, 7)}`,
    dayOfWeek,
    title,
    exerciseIds: trimByDuration(ids),
  });

  const buildPhaseSessions = (
    phase: 'base' | 'strength_power' | 'specific' | 'deload'
  ): PlannedWorkoutSession[] => {
    if (phase === 'deload') {
      const deloadDays = sortedDays.length > 2 ? [sortedDays[0], sortedDays[sortedDays.length - 1]] : sortedDays;
      return deloadDays.map((d, idx) =>
        idx === 0
          ? makeSes(d, 'Descarga Activa + Técnica Suave', [
              'mob_warmup_progressive_100moves',
              hasWall ? 'foot_silent_ninja_feet' : 'mob_cossack_squat_dynamic',
              hasHang ? 'end_crimpd_aerobic_restoration_hangs' : 'move_straight_arm_climbing',
              'prehab_smr_foam_roller_sequence',
            ])
          : makeSes(d, 'Descarga · Movilidad y Prehab', [
              'mob_crimpd_90_90_hip_rotations',
              'prehab_vagy_bentover_iyt_band',
              'prehab_reverse_wrist_curls_horst',
              'mob_open_book_thoracic_arch',
            ])
      );
    }

    const catalogTemplates: Array<{ title: string; ids: string[] }> = [];

    if (goal === 'mobility') {
      catalogTemplates.push(
        {
          title: 'Cadera Activa + PNF Aductores',
          ids: ['mob_cossack_squat_dynamic', 'mob_crimpd_90_90_hip_rotations', 'mob_pnf_pancake_adductors_crac', 'mob_frog_pose_box_splits_static', 'mob_piriformis_pigeon_glute'],
        },
        {
          title: 'Torácica, Hombros y Prehab',
          ids: ['mob_shoulder_stick_dislocates_starfish', 'mob_open_book_thoracic_arch', 'prehab_vagy_bentover_iyt_band', 'prehab_reverse_wrist_curls_horst', 'mob_pec_lat_biceps_post_stretch'],
        },
        {
          title: 'Isquios PNF + Tobillos + Antebrazo',
          ids: ['mob_open_wall_squat_legswings', 'mob_pnf_hamstrings_pike', 'mob_hip_flexors_couch_stretch', 'mob_forearm_flexor_extensor_post', 'prehab_smr_foam_roller_sequence'],
        }
      );
    } else if (goal === 'gym_strength' || (!hasWall && !hasHang)) {
      catalogTemplates.push(
        {
          title: phase === 'strength_power' ? 'Fuerza Tracción + Empuje Pesado' : 'Tracción + Empuje + Core',
          ids: [
            'gym_hanging_scapular_shrugs',
            hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
            hasWeights ? 'gym_parallel_dips_90deg' : 'gym_strict_pushups',
            'core_hanging_lsit',
            'prehab_reverse_wrist_curls_horst',
            'mob_pec_lat_biceps_post_stretch',
          ],
        },
        {
          title: 'Pierna, Cadena Posterior y Cadera',
          ids: [
            'mob_cossack_squat_dynamic',
            hasWeights ? 'gym_deadlift_conventional' : 'gym_pistol_squat_progression',
            hasWeights ? 'gym_bulgarian_split_squat' : 'gym_single_leg_glute_bridge',
            'core_ab_wheel_rollout',
            'mob_pnf_pancake_adductors_crac',
            'mob_open_book_thoracic_arch',
          ],
        },
        {
          title: 'Estabilidad, Core y Antagonistas',
          ids: [
            'gym_scapular_pushup_shrugs',
            hasWeights ? 'gym_crimpd_isometric_db_row' : 'gym_inverted_ring_row',
            'core_front_lever_static_prog',
            'prehab_vagy_bentover_iyt_band',
            'prehab_pronator_supinator_hammer',
            'mob_pnf_hamstrings_pike',
          ],
        }
      );
    } else if (goal === 'fingers') {
      catalogTemplates.push(
        {
          title: phase === 'base' ? 'Density Hangs + Tracción Base' : 'Max Hangs 7s (90%) + Dominadas VL20',
          ids: [
            'mob_warmup_progressive_100moves',
            phase === 'base'
              ? 'finger_density_hangs_30_40s'
              : hasHang
                ? 'finger_crimpd_max_hangs_7s_90pct'
                : 'finger_nohang_block_deadlift',
            hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
            'core_hanging_lsit',
            'prehab_reverse_wrist_curls_horst',
            'mob_forearm_flexor_extensor_post',
          ],
        },
        {
          title: 'Técnica Suave + Movilidad Cadera',
          ids: [
            'mob_warmup_progressive_100moves',
            hasWall ? 'foot_silent_ninja_feet' : 'mob_cossack_squat_dynamic',
            hasWall ? 'move_straight_arm_climbing' : 'core_hollow_body_hold_rocks',
            'mob_crimpd_90_90_hip_rotations',
            'mob_pnf_pancake_adductors_crac',
          ],
        },
        {
          title: phase === 'specific' ? 'Contraste 6-10-15 + Board' : 'Repeaters 7:3 + Antagonistas',
          ids: [
            'mob_warmup_progressive_100moves',
            phase === 'specific'
              ? 'finger_crimpd_6_10_15_contrast'
              : 'finger_crimpd_repeaters_7_3_80pct',
            hasWall ? 'power_board_session_40_50deg' : 'gym_strict_pushups',
            'prehab_vagy_bentover_iyt_band',
            'prehab_pronator_supinator_hammer',
          ],
        }
      );
    } else if (goal === 'boulder') {
      catalogTemplates.push(
        {
          title: phase === 'base' ? 'Volumen Técnico de Bloque + Pies' : 'Limit Bouldering + Core',
          ids: [
            'mob_warmup_progressive_100moves',
            'foot_silent_ninja_feet',
            phase === 'base' ? 'end_volume_mileage_boulders_75pct' : 'power_limit_bouldering_anpow',
            'core_hollow_body_hold_rocks',
            'prehab_reverse_wrist_curls_horst',
            'mob_pec_lat_biceps_post_stretch',
          ],
        },
        {
          title: hasHang ? 'Dedos + Tracción Gym' : 'Fuerza Gym + Cadera',
          ids: [
            'mob_warmup_progressive_100moves',
            hasHang ? 'finger_crimpd_max_hangs_7s_90pct' : 'gym_crimpd_power_pulls',
            hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
            'gym_strict_pushups',
            'mob_pnf_pancake_adductors_crac',
          ],
        },
        {
          title: phase === 'specific' ? 'PAP + Formato Comp 5 en 5' : 'Board 40–50° + Tensión',
          ids: [
            'mob_warmup_progressive_100moves',
            phase === 'specific' ? 'power_pap_post_activation' : 'power_board_session_40_50deg',
            phase === 'specific' ? 'power_comp_5_in_5_minutes' : 'core_board_walkarounds_feet_off',
            'prehab_vagy_bentover_iyt_band',
            'mob_open_book_thoracic_arch',
          ],
        }
      );
    } else if (goal === 'routes') {
      catalogTemplates.push(
        {
          title: phase === 'specific' ? 'Crimpd 6 in 6 / 4×4 PE' : 'AeroCap 5 On 3 Off + Pies',
          ids: [
            'mob_warmup_progressive_100moves',
            'foot_silent_ninja_feet',
            phase === 'specific' ? 'end_crimpd_6_in_6_ancap' : 'end_crimpd_5_on_3_off',
            'prehab_reverse_wrist_curls_horst',
            'mob_forearm_flexor_extensor_post',
          ],
        },
        {
          title: phase === 'strength_power' ? 'Max Hangs 10s + Dominadas' : 'Aerobic Hangs + Tracción',
          ids: [
            'mob_warmup_progressive_100moves',
            hasHang
              ? phase === 'strength_power'
                ? 'finger_maw_10s_eva_lopez'
                : 'end_crimpd_aerocap_hangs_35pct'
              : 'move_straight_arm_climbing',
            hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
            'core_hanging_lsit',
            'prehab_vagy_bentover_iyt_band',
          ],
        },
        {
          title: phase === 'specific' ? 'Series de Vías 1×4 + Táctica' : 'ARC Continuo + Lectura de Vía',
          ids: [
            'mob_warmup_progressive_100moves',
            phase === 'specific' ? 'move_redpoint_onsight_tactics' : 'move_route_reading_making_map',
            phase === 'specific' ? 'end_route_intervals_1x4_3x5' : 'end_arc_continuous_20_30m',
            'mob_frog_pose_box_splits_static',
            'mob_open_book_thoracic_arch',
          ],
        }
      );
    } else {
      // all_around
      catalogTemplates.push(
        {
          title: phase === 'base' ? 'Técnica + Volumen + Core' : 'Dedos / Bloque + Core',
          ids: [
            'mob_warmup_progressive_100moves',
            'foot_silent_ninja_feet',
            phase === 'base'
              ? 'end_volume_mileage_boulders_75pct'
              : hasHang
                ? 'finger_maw_10s_eva_lopez'
                : 'power_limit_bouldering_anpow',
            'core_hanging_lsit',
            'prehab_reverse_wrist_curls_horst',
          ],
        },
        {
          title: 'Fuerza General Gym + Movilidad',
          ids: [
            'gym_hanging_scapular_shrugs',
            hasWeights ? 'gym_weighted_pullups_vl20' : 'gym_regular_pullups_strict',
            'gym_strict_pushups',
            hasWeights ? 'gym_romanian_deadlift_rdl' : 'gym_pistol_squat_progression',
            'mob_pnf_pancake_adductors_crac',
          ],
        },
        {
          title: phase === 'specific' ? 'Resistencia 4×4 / Triples + Prehab' : 'Resistencia Suave + Técnica',
          ids: [
            'mob_warmup_progressive_100moves',
            'move_straight_arm_climbing',
            phase === 'specific' ? 'end_classic_4x4_bouldering' : 'end_crimpd_5_on_3_off',
            'prehab_vagy_bentover_iyt_band',
            'mob_open_book_thoracic_arch',
          ],
        }
      );
    }

    // Días adicionales (4º y 5º día) siempre suaves para proteger ≥48h tendinosas
    const extraRecoveryTemplates = [
      {
        title: 'Movilidad Cadera + Prehab Suave',
        ids: ['mob_cossack_squat_dynamic', 'mob_crimpd_90_90_hip_rotations', 'prehab_vagy_bentover_iyt_band', 'mob_open_book_thoracic_arch'],
      },
      {
        title: 'Base Aeróbica Z1 + Soltura',
        ids: ['end_zone1_aerobic_base_general', 'prehab_smr_foam_roller_sequence', 'mob_pec_lat_biceps_post_stretch'],
      },
    ];

    return sortedDays.map((day, idx) => {
      const tpl =
        idx < catalogTemplates.length
          ? catalogTemplates[idx]
          : extraRecoveryTemplates[(idx - catalogTemplates.length) % extraRecoveryTemplates.length];
      return makeSes(day, tpl.title, tpl.ids);
    });
  };

  const goalLabelMap: Record<GuidedGoal, string> = {
    routes: 'Vías Deportivas',
    boulder: 'Bloque y Potencia',
    fingers: 'Fuerza de Dedos',
    all_around: 'Fuerza y Escalada',
    gym_strength: 'Gym sin Pared',
    mobility: 'Movilidad y Salud',
  };

  const planTitle =
    customName?.trim() || `Mi Plan · ${goalLabelMap[goal]} (${durationWeeks} sem)`;

  const mesocycles: MacrocyclePlanMobile['mesocycles'] = [];
  const mkMeso = (
    name: string,
    phaseId: MacrocyclePlanMobile['mesocycles'][number]['phaseId'],
    weeksCount: number,
    phaseKind: 'base' | 'strength_power' | 'specific' | 'deload',
    isDeload = false
  ) => ({
    id: `meso_${Math.random().toString(36).slice(2, 7)}_${mesocycles.length}`,
    name,
    phaseId,
    weeksCount,
    isDeload,
    sessions: buildPhaseSessions(phaseKind),
  });

  if (durationWeeks === 4) {
    mesocycles.push(
      mkMeso('1. Carga Progresiva (Sem 1–3)', goal === 'boulder' ? 'power_rfd' : goal === 'fingers' ? 'max_strength' : 'base_accumulation', 3, goal === 'boulder' || goal === 'fingers' ? 'strength_power' : 'base'),
      mkMeso('2. Semana de Descarga (Sem 4)', 'deload', 1, 'deload', true)
    );
  } else if (durationWeeks === 8) {
    mesocycles.push(
      mkMeso('1. Acumulación y Base (Sem 1–3)', 'base_accumulation', 3, 'base'),
      mkMeso('2. Descarga Intermedia (Sem 4)', 'deload', 1, 'deload', true),
      mkMeso('3. Fuerza / Específico (Sem 5–7)', goal === 'routes' ? 'power_endurance_pe' : 'max_strength', 3, goal === 'routes' ? 'specific' : 'strength_power'),
      mkMeso('4. Pico y Descarga Final (Sem 8)', 'peak_taper', 1, 'deload', true)
    );
  } else {
    mesocycles.push(
      mkMeso('1. Acumulación y Técnica (Sem 1–3)', 'base_accumulation', 3, 'base'),
      mkMeso('2. Descarga 1 (-45% vol · Sem 4)', 'deload', 1, 'deload', true),
      mkMeso('3. Fuerza Máxima y Potencia (Sem 5–7)', 'max_strength', 3, 'strength_power'),
      mkMeso('4. Descarga 2 Tendinosa (Sem 8)', 'deload', 1, 'deload', true),
      mkMeso('5. Transformación Específica (Sem 9–11)', goal === 'boulder' ? 'power_rfd' : 'power_endurance_pe', 3, 'specific'),
      mkMeso('6. Tapering / Pico en Roca (Sem 12)', 'peak_taper', 1, 'deload', true)
    );
  }

  return {
    id: `macro_${Date.now().toString(36)}`,
    name: planTitle,
    templateType: 'custom',
    activeMesocycleId: mesocycles[0].id,
    createdAt: new Date().toISOString(),
    mesocycles,
  };
}

export type SessionSlotId = 'warmup' | 'main_climb' | 'strength_core' | 'cooldown_mobility';

export function getSlotBadgeLabel(ex: ExerciseItem): { label: string; slot: SessionSlotId } {
  if (isWarmupOrDynamicActivation(ex)) return { label: 'Calentar', slot: 'warmup' };
  if (isStaticOrPostMobility(ex)) return { label: 'Estirar', slot: 'cooldown_mobility' };
  const prio = getPhysiologicalPriority(ex);
  if (prio <= 4) return { label: 'Principal', slot: 'main_climb' };
  return { label: 'Fuerza/Prehab', slot: 'strength_core' };
}

export function getExercisesForSlot(
  slot: SessionSlotId,
  subFocus: string,
  allExercises: ExerciseItem[],
  activeInjuries: InjuryId[]
): ExerciseItem[] {
  const safe = allExercises.filter(
    (ex) => getMatchingActiveInjuries(ex, activeInjuries).length === 0
  );

  const matching = safe.filter((ex) => {
    if (slot === 'warmup') return isWarmupOrDynamicActivation(ex);
    if (slot === 'cooldown_mobility') return isStaticOrPostMobility(ex);
    if (slot === 'main_climb') {
      if (subFocus === 'fingers') return ex.category === 'finger_strength';
      if (subFocus === 'power') return ex.category === 'power_rfd';
      if (subFocus === 'endurance') return ex.category === 'endurance';
      if (subFocus === 'technique') return ex.category === 'footwork' || ex.category === 'movement_tactics';
      return ['finger_strength', 'power_rfd', 'endurance', 'footwork', 'movement_tactics'].includes(ex.category);
    }
    // strength_core
    if (subFocus === 'pull_push') return ex.category === 'gym_pull_push';
    if (subFocus === 'legs') return ex.category === 'gym_legs_posterior';
    if (subFocus === 'core') return ex.category === 'core_tension';
    if (subFocus === 'prehab') return ex.category === 'mobility_prehab' && !isWarmupOrDynamicActivation(ex) && !isStaticOrPostMobility(ex);
    return (
      ['gym_pull_push', 'gym_legs_posterior', 'core_tension'].includes(ex.category) ||
      (ex.category === 'mobility_prehab' && !isWarmupOrDynamicActivation(ex) && !isStaticOrPostMobility(ex))
    );
  });

  return matching.sort((a, b) => {
    const aEss = ESSENTIAL_EXERCISE_IDS.has(a.id) ? 0 : 1;
    const bEss = ESSENTIAL_EXERCISE_IDS.has(b.id) ? 0 : 1;
    if (aEss !== bEss) return aEss - bEss;
    return a.name.localeCompare(b.name);
  });
}

export function getSimilarExercises(
  target: ExerciseItem,
  allExercises: ExerciseItem[],
  currentSessionIds: string[],
  activeInjuries: InjuryId[]
): ExerciseItem[] {
  const used = new Set(currentSessionIds);
  const targetPrio = getPhysiologicalPriority(target);

  const candidates = allExercises.filter(
    (ex) =>
      ex.id !== target.id &&
      !used.has(ex.id) &&
      getMatchingActiveInjuries(ex, activeInjuries).length === 0 &&
      (ex.category === target.category || getPhysiologicalPriority(ex) === targetPrio)
  );

  return candidates
    .sort((a, b) => {
      const aSameCat = a.category === target.category ? 0 : 1;
      const bSameCat = b.category === target.category ? 0 : 1;
      if (aSameCat !== bSameCat) return aSameCat - bSameCat;

      const aSameEs = a.energySystem === target.energySystem ? 0 : 1;
      const bSameEs = b.energySystem === target.energySystem ? 0 : 1;
      if (aSameEs !== bSameEs) return aSameEs - bSameEs;

      const aEss = ESSENTIAL_EXERCISE_IDS.has(a.id) ? 0 : 1;
      const bEss = ESSENTIAL_EXERCISE_IDS.has(b.id) ? 0 : 1;
      return aEss - bEss;
    })
    .slice(0, 6);
}

const TIER_RANK: Record<ClimberTier, number> = {
  novice: 1,
  intermediate: 2,
  advanced: 3,
  elite: 4,
};

export interface RecommendedAlternative {
  exercise: ExerciseItem;
  whyItFits: string;
}

export function getRecommendedAlternatives(
  target: ExerciseItem,
  allExercises: ExerciseItem[],
  user: UserBenchmarksState,
  currentSessionIds: string[]
): RecommendedAlternative[] {
  const used = new Set(currentSessionIds);
  const targetPrio = getPhysiologicalPriority(target);
  const targetTierRank = TIER_RANK[target.minTier];

  const hasUserEquipment = (ex: ExerciseItem) =>
    ex.requiredEquipment.length === 0 ||
    user.equipment.length === 0 ||
    ex.requiredEquipment.some((eq) => user.equipment.includes(eq));

  const candidates = allExercises.filter(
    (ex) =>
      ex.id !== target.id &&
      getMatchingActiveInjuries(ex, user.activeInjuries).length === 0 &&
      hasUserEquipment(ex) &&
      (ex.category === target.category || getPhysiologicalPriority(ex) === targetPrio)
  );

  const sorted = candidates.sort((a, b) => {
    // Preferir que no esté ya en sesión
    const aUsed = used.has(a.id) ? 1 : 0;
    const bUsed = used.has(b.id) ? 1 : 0;
    if (aUsed !== bUsed) return aUsed - bUsed;

    // Preferir misma categoría
    const aSameCat = a.category === target.category ? 0 : 1;
    const bSameCat = b.category === target.category ? 0 : 1;
    if (aSameCat !== bSameCat) return aSameCat - bSameCat;

    // Preferir nivel igual o más accesible si el original era exigente
    const aAccessible = TIER_RANK[a.minTier] <= targetTierRank ? 0 : 1;
    const bAccessible = TIER_RANK[b.minTier] <= targetTierRank ? 0 : 1;
    if (aAccessible !== bAccessible) return aAccessible - bAccessible;

    // Preferir menor carga tendinosa cuando el original era highTendonLoad
    if (target.highTendonLoad) {
      const aTendon = a.highTendonLoad ? 1 : 0;
      const bTendon = b.highTendonLoad ? 1 : 0;
      if (aTendon !== bTendon) return aTendon - bTendon;
    }

    const aEss = ESSENTIAL_EXERCISE_IDS.has(a.id) ? 0 : 1;
    const bEss = ESSENTIAL_EXERCISE_IDS.has(b.id) ? 0 : 1;
    if (aEss !== bEss) return aEss - bEss;

    return a.name.localeCompare(b.name);
  });

  return sorted.slice(0, 4).map((ex) => {
    const reasons: string[] = [];
    if (ex.requiredEquipment.length === 0) reasons.push('sin equipo específico');
    else if (ex.environment !== target.environment) reasons.push('compatible con tu equipo');
    if (TIER_RANK[ex.minTier] < targetTierRank) reasons.push('nivel más accesible');
    if (target.highTendonLoad && !ex.highTendonLoad) reasons.push('menor carga tendinosa');
    if (ex.category === target.category && reasons.length === 0) reasons.push('mismo objetivo y categoría');
    if (reasons.length === 0) reasons.push('misma zona de trabajo');

    return {
      exercise: ex,
      whyItFits: reasons.slice(0, 2).join(' · '),
    };
  });
}

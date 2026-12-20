import type {
  ExerciseItem,
  InjuryId,
  MacrocyclePlanMobile,
  MacrocycleTemplateType,
  PhysiologicalWarning,
  PlannedWorkoutSession,
  WeeklySpacingWarning,
} from '../types.ts';
import { getMatchingActiveInjuries } from './exerciseGuidance.ts';

export const DAY_LABELS: Record<number, { short: string; full: string }> = {
  1: { short: 'L', full: 'Lunes' },
  2: { short: 'M', full: 'Martes' },
  3: { short: 'X', full: 'Miércoles' },
  4: { short: 'J', full: 'Jueves' },
  5: { short: 'V', full: 'Viernes' },
  6: { short: 'S', full: 'Sábado' },
  7: { short: 'D', full: 'Domingo' },
};

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36).slice(-4)}`;
}

export function isWarmupOrDynamicActivation(ex: ExerciseItem): boolean {
  if (ex.id === 'mob_warmup_progressive_100moves') return true;
  if (
    ex.subcategory.includes('Calentamiento') ||
    ex.subcategory.includes('Activación Escapular') ||
    ex.subcategory.includes('Activación de Serrato')
  ) {
    return true;
  }
  if (
    ex.category === 'mobility_prehab' &&
    (ex.id.includes('dynamic') ||
      ex.id === 'mob_open_wall_squat_legswings' ||
      ex.id === 'mob_shoulder_stick_dislocates_starfish' ||
      ex.id === 'prehab_tendon_glides_lumbricals_interossei')
  ) {
    return true;
  }
  return false;
}

export function isStaticOrPostMobility(ex: ExerciseItem): boolean {
  if (ex.category !== 'mobility_prehab') return false;
  if (isWarmupOrDynamicActivation(ex)) return false;
  return (
    ex.domain === 'mobility' ||
    ex.timerPreset.mode === 'pnf_crac' ||
    ex.id.includes('stretch') ||
    ex.id.includes('static') ||
    ex.id.includes('pnf') ||
    ex.id === 'prehab_smr_foam_roller_sequence'
  );
}

export function getPhysiologicalPriority(ex: ExerciseItem): number {
  if (isWarmupOrDynamicActivation(ex)) return 1;
  if (ex.category === 'footwork' || ex.category === 'movement_tactics') return 2;
  if (
    (ex.category === 'finger_strength' &&
      ['max_strength_neural', 'power_rfd', 'anaerobic_alactic'].includes(ex.energySystem)) ||
    ex.category === 'power_rfd'
  ) {
    return 3;
  }
  if (ex.category === 'endurance' || ex.category === 'finger_strength') return 4;
  if (isStaticOrPostMobility(ex)) return 6;
  return 5;
}

export function estimateSessionDurationMinutes(resolved: ExerciseItem[]): number {
  if (resolved.length === 0) return 0;
  const hasWarmup = resolved.some((e) => isWarmupOrDynamicActivation(e));
  let total = 0;
  for (const ex of resolved) {
    if (hasWarmup && (ex.category === 'footwork' || ex.category === 'movement_tactics')) {
      total += Math.round(ex.durationMinutes * 0.65);
    } else if (ex.domain === 'prehab_mental') {
      total += Math.round(ex.durationMinutes * 0.75);
    } else {
      total += ex.durationMinutes;
    }
  }
  return Math.max(10, total);
}

export function sortSessionPhysiologically(
  exerciseIds: string[],
  exercisesById: Map<string, ExerciseItem>
): string[] {
  return exerciseIds
    .map((id, index) => ({
      id,
      index,
      priority: (() => {
        const ex = exercisesById.get(id);
        return ex ? getPhysiologicalPriority(ex) : 5;
      })(),
    }))
    .sort((a, b) => (a.priority !== b.priority ? a.priority - b.priority : a.index - b.index))
    .map((item) => item.id);
}

export function validateSession(
  exerciseIds: string[],
  exercisesById: Map<string, ExerciseItem>,
  activeInjuries: InjuryId[] = []
): PhysiologicalWarning[] {
  const resolved = exerciseIds
    .map((id) => exercisesById.get(id))
    .filter((ex): ex is ExerciseItem => Boolean(ex));

  if (resolved.length === 0) return [];

  const warnings: PhysiologicalWarning[] = [];

  const firstHighTendonIdx = resolved.findIndex((ex) => ex.highTendonLoad);
  if (firstHighTendonIdx >= 0) {
    const hasWarmupBefore = resolved
      .slice(0, firstHighTendonIdx)
      .some((ex) => isWarmupOrDynamicActivation(ex));
    if (!hasWarmupBefore) {
      warnings.push({
        code: 'missing_warmup_high_tendon',
        severity: 'critical',
        title: 'Falta calentamiento progresivo antes de carga tendinosa alta',
        detail:
          'Añade movilidad dinámica (<8s) y ≥100 movimientos progresivos al inicio antes de multipresa, board o campus para proteger poleas A2/A4 y tendones.',
      });
    }
  }

  let firstStaticIdx = -1;
  let lastForceOrClimbIdx = -1;
  resolved.forEach((ex, idx) => {
    const prio = getPhysiologicalPriority(ex);
    if (isStaticOrPostMobility(ex) && firstStaticIdx === -1) {
      firstStaticIdx = idx;
    }
    if (prio >= 2 && prio <= 5) {
      lastForceOrClimbIdx = idx;
    }
  });

  if (firstStaticIdx !== -1 && lastForceOrClimbIdx > firstStaticIdx) {
    warnings.push({
      code: 'static_stretch_before_load',
      severity: 'critical',
      title: 'Estiramiento estático / PNF antes de producir fuerza',
      detail:
        'Mantener estiramientos estáticos o PNF antes de escalar o tirar reduce la fuerza máxima y la RFD entre un 17% y un 30% por inhibición autogénica. Muévelos al final.',
      canAutoFixOrder: true,
    });
  }

  const hasMaxNeuralBlock = resolved.some(
    (ex) =>
      (ex.category === 'finger_strength' || ex.category === 'power_rfd') &&
      ['max_strength_neural', 'power_rfd', 'anaerobic_alactic'].includes(ex.energySystem)
  );
  const hasGlycolyticBlock = resolved.some((ex) =>
    ['anaerobic_lactic_pe', 'anaerobic_capacity_ancap'].includes(ex.energySystem)
  );

  if (hasMaxNeuralBlock && hasGlycolyticBlock) {
    warnings.push({
      code: 'mtor_ampk_interference',
      severity: 'warning',
      title: 'Interferencia metabólica Fuerza Máx (mTOR) + Láctico (AMPK)',
      detail:
        'Combinar reclutamiento neural máximo o potencia con bloques lácticos intensos (4×4, 6 in 6, Repeaters) en la misma sesión atenúa la adaptación neural y tendinosa. Sepáralos en días distintos si buscas máximo rendimiento.',
    });
  }

  const sorted = sortSessionPhysiologically(exerciseIds, exercisesById);
  const isDifferentOrder = sorted.some((id, idx) => id !== exerciseIds[idx]);
  if (isDifferentOrder) {
    warnings.push({
      code: 'suboptimal_order',
      severity: 'warning',
      title: 'Orden fisiológico mejorable',
      detail:
        'Secuencia recomendada: Calentamiento dinámico → Técnica/Pies → Fuerza Máx/Potencia → Resistencia → Gym/Core/Prehab → Estiramiento estático/PNF.',
      canAutoFixOrder: true,
    });
  }

  if (activeInjuries.length > 0) {
    const clashed = resolved.filter(
      (ex) => getMatchingActiveInjuries(ex, activeInjuries).length > 0
    );
    if (clashed.length > 0) {
      warnings.push({
        code: 'injury_contraindicated',
        severity: 'critical',
        title: `Contraindicado con tu lesión activa (${clashed.length} ejercicio${clashed.length > 1 ? 's' : ''})`,
        detail: `Revisa o sustituye: ${clashed.map((e) => e.name).join(', ')}.`,
      });
    }
  }

  return warnings;
}

export function validateWeeklyTendonSpacing(
  sessions: PlannedWorkoutSession[],
  exercisesById: Map<string, ExerciseItem>
): WeeklySpacingWarning[] {
  const highDays = new Map<number, string>();
  for (const s of sessions) {
    const hasHigh = s.exerciseIds.some((id) => exercisesById.get(id)?.highTendonLoad);
    if (hasHigh && !highDays.has(s.dayOfWeek)) {
      highDays.set(s.dayOfWeek, s.title);
    }
  }

  const warnings: WeeklySpacingWarning[] = [];
  const pairs: Array<[number, number]> = [
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 1],
  ];

  for (const [dA, dB] of pairs) {
    const titleA = highDays.get(dA);
    const titleB = highDays.get(dB);
    if (titleA && titleB) {
      warnings.push({
        dayA: dA,
        dayB: dB,
        sessionTitleA: titleA,
        sessionTitleB: titleB,
        detail: `${DAY_LABELS[dA].full} (${titleA}) y ${DAY_LABELS[dB].full} (${titleB}) acumulan alta carga tendinosa en días seguidos (<48h). Deja al menos 48h entre sesiones intensas de dedos, board o campus.`,
      });
    }
  }

  return warnings;
}

export function createMacrocycleFromTemplate(template: MacrocycleTemplateType): MacrocyclePlanMobile {
  const now = new Date().toISOString();

  if (template === 'linear_4321') {
    const meso1Id = makeId('meso');
    return {
      id: makeId('macro'),
      name: 'Lineal 4-3-2-1 (10 sem · Hörst)',
      templateType: 'linear_4321',
      activeMesocycleId: meso1Id,
      createdAt: now,
      mesocycles: [
        {
          id: meso1Id,
          name: '1. Base Técnica y Capacidad',
          phaseId: 'base_accumulation',
          weeksCount: 4,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: 'Base Aeróbica y Pies',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_silent_ninja_feet',
                'move_straight_arm_climbing',
                'end_arc_continuous_20_30m',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 4,
              title: 'Volumen Técnico y Gym Base',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_sticky_feet_no_readjust',
                'end_volume_mileage_boulders_75pct',
                'gym_regular_pullups_strict',
                'gym_romanian_deadlift_rdl',
                'mob_pec_lat_biceps_post_stretch',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 6,
              title: 'Umbral AeroPow y Core',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_5_on_3_off',
                'core_hanging_lsit',
                'prehab_vagy_bentover_iyt_band',
                'mob_piriformis_pigeon_glute',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '2. Fuerza Máxima y Potencia',
          phaseId: 'max_strength',
          weeksCount: 3,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: 'Max Hangs + Tracción Neural',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_maw_10s_eva_lopez',
                'gym_weighted_pullups_vl20',
                'core_front_lever_static_prog',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 5,
              title: 'Bloque Límite + Cadena Posterior',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'power_limit_bouldering_anpow',
                'gym_deadlift_conventional',
                'gym_strict_pushups',
                'mob_pnf_pancake_adductors_crac',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '3. Resistencia a la Fuerza (PE)',
          phaseId: 'power_endurance_pe',
          weeksCount: 2,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: '4×4 / Intervalos Lácticos',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_classic_4x4_bouldering',
                'prehab_pronator_supinator_hammer',
                'mob_forearm_flexor_extensor_post',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 6,
              title: 'Repeaters 7:3 + Continuidad',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_crimpd_repeaters_7_3_70pct',
                'end_route_intervals_1x4_3x5',
                'mob_hip_flexors_couch_stretch',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '4. Tapering y Pico',
          phaseId: 'peak_taper',
          weeksCount: 1,
          isDeload: true,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 3,
              title: 'Activación PAP y Táctica Redpoint',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'power_pap_post_activation',
                'move_redpoint_onsight_tactics',
                'mob_open_book_thoracic_arch',
              ],
            },
          ],
        },
      ],
    };
  }

  if (template === 'atr_blocks') {
    const meso1Id = makeId('meso');
    return {
      id: makeId('macro'),
      name: 'Bloques ATR + Descargas (12 sem · Consuegra)',
      templateType: 'atr_blocks',
      activeMesocycleId: meso1Id,
      createdAt: now,
      mesocycles: [
        {
          id: meso1Id,
          name: '1. Acumulación Base y Tejido',
          phaseId: 'base_accumulation',
          weeksCount: 3,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 1,
              title: 'Técnica + Density Hangs + AeroCap',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_silent_ninja_feet',
                'finger_density_hangs_30_40s',
                'end_crimpd_5_on_3_off',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 4,
              title: 'Gym Estructural + Movilidad PNF',
              exerciseIds: [
                'mob_cossack_squat_dynamic',
                'gym_weighted_pullups_vl20',
                'gym_romanian_deadlift_rdl',
                'core_hanging_lsit',
                'mob_pnf_hamstrings_pike',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: 'Descarga 1 (-45% volumen)',
          phaseId: 'deload',
          weeksCount: 1,
          isDeload: true,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 3,
              title: 'Descarga Activa y Prehab',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'move_straight_arm_climbing',
                'prehab_vagy_bentover_iyt_band',
                'prehab_smr_foam_roller_sequence',
                'mob_frog_pose_box_splits_static',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '2. Transformación I — Fuerza y RFD',
          phaseId: 'power_rfd',
          weeksCount: 3,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: 'Crimpd Max Hangs 7s + Board',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_crimpd_max_hangs_7s_90pct',
                'power_board_session_40_50deg',
                'prehab_reverse_wrist_curls_horst',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 5,
              title: 'Recruitment Pulls + Bloque Límite',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_c4hp_recruitment_pulls',
                'power_limit_bouldering_anpow',
                'core_front_lever_static_prog',
                'mob_pec_lat_biceps_post_stretch',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: 'Descarga 2 (Tendinosa)',
          phaseId: 'deload',
          weeksCount: 1,
          isDeload: true,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 3,
              title: 'Descarga Tendinosa y Movilidad',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'foot_lookup_lookdown_quiet_eye',
                'prehab_pronator_supinator_hammer',
                'mob_open_book_thoracic_arch',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '3. Transformación II — Específico PE',
          phaseId: 'power_endurance_pe',
          weeksCount: 2,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: '6 in 6 AnCap + Core',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_crimpd_6_in_6_ancap',
                'core_toes_to_bar_rooftouch',
                'mob_forearm_flexor_extensor_post',
              ],
            },
            {
              id: makeId('ses'),
              dayOfWeek: 6,
              title: 'CIRs Continuidad Específica',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'end_cirs_continuous_intensity_reps',
                'prehab_vagy_bentover_iyt_band',
              ],
            },
          ],
        },
        {
          id: makeId('meso'),
          name: '4. Realización / Pico en Roca',
          phaseId: 'peak_taper',
          weeksCount: 2,
          sessions: [
            {
              id: makeId('ses'),
              dayOfWeek: 2,
              title: 'Mantenimiento Neural + Táctica',
              exerciseIds: [
                'mob_warmup_progressive_100moves',
                'finger_short_and_hard_3_5s',
                'move_route_reading_making_map',
                'mental_crux_commitment_liar_delay',
              ],
            },
          ],
        },
      ],
    };
  }

  const customMesoId = makeId('meso');
  return {
    id: makeId('macro'),
    name: 'Mi Macrociclo Personalizado',
    templateType: 'custom',
    activeMesocycleId: customMesoId,
    createdAt: now,
    mesocycles: [
      {
        id: customMesoId,
        name: 'Mesociclo 1 · Base',
        phaseId: 'base_accumulation',
        weeksCount: 4,
        sessions: [
          {
            id: makeId('ses'),
            dayOfWeek: 2,
            title: 'Sesión A',
            exerciseIds: ['mob_warmup_progressive_100moves'],
          },
        ],
      },
    ],
  };
}

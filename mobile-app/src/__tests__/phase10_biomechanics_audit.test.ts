import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem } from '../types.ts';
import { analyzeExerciseMuscles } from '../lib/exerciseGuidance.ts';
import { computeExerciseLoad, getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import { createInitialTimerState, tickTimerSecondPure } from '../lib/timerEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Fase 10 — Auditoría biomecánica integral de los 234 ejercicios', () => {
  it('elimina falsos positivos anatómicos (isquiotibiales→gemelos, pulgar→aductores/espalda, pies→antebrazo)', () => {
    // 1. Isquiotibiales NO debe activar calves_feet en Peso Muerto convencional ni RDL como primario
    const dl = analyzeExerciseMuscles(byId.get('gym_deadlift_conventional')!);
    expect(dl.primaryZones).not.toContain('calves_feet');

    const nordic = analyzeExerciseMuscles(byId.get('gym_nordic_hamstring_curl')!);
    expect(nordic.primaryZones).toContain('hamstrings');
    expect(nordic.primaryZones).not.toContain('calves_feet');

    // 2. Pinza de mano y trepa de cuerda NO deben activar aductores de cadera ni espalda alta por "interóseo dorsal"
    for (const id of ['finger_wide_pinch_block_max', 'finger_narrow_pinch_max', 'finger_crimpd_pinch_repeaters']) {
      const a = analyzeExerciseMuscles(byId.get(id)!);
      expect(a.primaryZones, `${id} no debe activar adductors`).not.toContain('adductors');
      expect(a.primaryZones, `${id} no debe activar upper_back_lats`).not.toContain('upper_back_lats');
      expect(a.primaryZones).toContain('fingers_forearms');
    }
    const rope = analyzeExerciseMuscles(byId.get('gym_rope_climbing_footless')!);
    expect(rope.primaryZones).not.toContain('adductors');

    // 3. Ejercicios de pies (footwork) NO deben activar fingers_forearms como primario
    for (const ex of exercises.filter((e) => e.category === 'footwork')) {
      const a = analyzeExerciseMuscles(ex);
      expect(a.primaryZones, `${ex.id} (footwork) no debe marcar fingers_forearms primario`).not.toContain(
        'fingers_forearms'
      );
    }

    // 4. Core en suelo (RKC plank, Hollow Body, Ab Wheel, Larva, Treadmill) NO debe activar fingers_forearms
    for (const id of [
      'core_rkc_max_tension_plank',
      'core_two_point_plank_horst',
      'core_ab_wheel_rollout',
      'core_the_larva_walkout',
      'core_hollow_body_hold_rocks',
      'core_treadmill_hand_walking',
    ]) {
      const a = analyzeExerciseMuscles(byId.get(id)!);
      expect(a.primaryZones, `${id} en suelo no debe marcar fingers_forearms`).not.toContain('fingers_forearms');
      expect(a.secondaryZones, `${id} en suelo no debe marcar fingers_forearms`).not.toContain('fingers_forearms');
    }
  });

  it('corrige antagonistas invertidos y fallbacks erróneos en movilidad, prehab, rehab y tests', () => {
    // Epitrocleítis medial (golfista) = flexores/pronador, NO extensores radiales ni bíceps
    const golf = byId.get('rehab_medial_elbow_golfers_eccentric')!;
    expect(golf.primaryMuscles.join(' ').toLowerCase()).toContain('flexor');
    expect(golf.primaryMuscles.join(' ').toLowerCase()).not.toContain('ecrb');
    expect(analyzeExerciseMuscles(golf).secondaryZones).not.toContain('biceps');

    // Epicondilitis lateral (tenista) = extensores radiales (ECRB/ECRL), NO pronador/flexores primarios ni bíceps
    const tennis = byId.get('rehab_lateral_elbow_tennis_eccentric')!;
    expect(tennis.primaryMuscles.join(' ').toLowerCase()).toContain('ecrb');
    expect(tennis.primaryMuscles.join(' ').toLowerCase()).not.toContain('pronador');

    // Rotación externa e I-Y-T NO deben listar pectoral como músculo primario
    expect(analyzeExerciseMuscles(byId.get('prehab_db_external_shoulder_rotation')!).primaryZones).not.toContain('chest');
    expect(analyzeExerciseMuscles(byId.get('prehab_vagy_bentover_iyt_band')!).primaryZones).not.toContain('chest');

    // Couch stretch debe incluir cuádriceps y psoas; estiramiento pec/lat/bíceps debe incluir bíceps
    const couch = analyzeExerciseMuscles(byId.get('mob_hip_flexors_couch_stretch')!);
    expect(couch.primaryZones).toContain('quads');
    expect(couch.primaryZones).toContain('glutes_hips');
    expect(couch.primaryZones).not.toContain('adductors');

    const pecLatBic = analyzeExerciseMuscles(byId.get('mob_pec_lat_biceps_post_stretch')!);
    expect(pecLatBic.primaryZones).toContain('biceps');
    expect(pecLatBic.primaryZones).toContain('chest');
    expect(pecLatBic.primaryZones).toContain('upper_back_lats');

    // Foam roller y Open Wall Squat NO deben activar fingers_forearms
    expect(analyzeExerciseMuscles(byId.get('prehab_smr_foam_roller_sequence')!).primaryZones).not.toContain(
      'fingers_forearms'
    );
    expect(analyzeExerciseMuscles(byId.get('mob_open_wall_squat_legswings')!).primaryZones).not.toContain(
      'fingers_forearms'
    );

    // Batería 9c/Lattice es test máximo real (highTendonLoad=true, contraindicaciones y músculos completos)
    const test9c = byId.get('prehab_9c_lattice_full_assessment')!;
    expect(test9c.highTendonLoad).toBe(true);
    expect(test9c.contraindicatedInjuries).toContain('pulley_a2_a4');
    expect(analyzeExerciseMuscles(test9c).primaryZones).toContain('fingers_forearms');
  });

  it('garantiza coherencia de cronómetros (G-Tox, PNF-CRAC, EMOM, modo pared) y unidades de carga externa', () => {
    // G-Tox debe ejecutar realmente los descansos activos de 105s (duración total > 600s, no 225s)
    const gtox = byId.get('end_active_wall_recovery_gtox')!;
    let state = { ...createInitialTimerState(gtox.timerPreset), running: true };
    let totalSeconds = 0;
    let sawSetRest = false;
    while (state.phase !== 'done' && totalSeconds < 2000) {
      if (state.phase === 'set_rest') sawSetRest = true;
      state = tickTimerSecondPure(state, gtox.timerPreset).state;
      totalSeconds += 1;
    }
    expect(sawSetRest).toBe(true);
    expect(totalSeconds).toBeGreaterThanOrEqual(600);
    expect(gtox.timerPreset.mode).toBe('interval');

    // 6 in 6 debe estar en modo EMOM
    expect(byId.get('end_crimpd_6_in_6_ancap')!.timerPreset.mode).toBe('emom');

    // PNF-CRAC debe incluir las 4 fases completas (agonista, relajar, antagonista, nuevo rango)
    for (const id of ['mob_pnf_pancake_adductors_crac', 'mob_pnf_hamstrings_pike']) {
      const ex = byId.get(id)!;
      expect(ex.timerPreset.mode).toBe('pnf_crac');
      expect(ex.timerPreset.phases?.length).toBe(4);
    }

    // Ejercicios con carga total NO deben mostrar "por mano/lado"
    const user = getDefaultBenchmarks();
    for (const id of [
      'gym_bulgarian_split_squat',
      'gym_high_box_stepup',
      'gym_db_pullover_overhead_eccentric',
      'gym_single_leg_glute_bridge',
    ]) {
      const calc = computeExerciseLoad(byId.get(id)!, user);
      expect(calc.headline, `${id} no debe mostrar "por mano/lado"`).not.toContain('por mano/lado');
    }

    // Ejercicios genuinamente unilaterales SÍ deben mostrar "por mano/lado"
    for (const id of ['gym_single_leg_rdl', 'gym_crimpd_isometric_db_row', 'core_pallof_press_antirotation']) {
      const calc = computeExerciseLoad(byId.get(id)!, user);
      expect(calc.headline, `${id} debe mostrar "por mano/lado"`).toContain('por mano/lado');
    }
  });
});

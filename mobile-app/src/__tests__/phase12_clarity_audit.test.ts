import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem } from '../types.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

const AUDITED_COMPOUND_IDS = [
  'finger_crimpd_6_10_15_contrast',
  'mob_open_wall_squat_legswings',
  'core_scotts_killer_core_circuit',
  'prehab_9c_lattice_full_assessment',
  'prehab_tendon_glides_lumbricals_interossei',
  'prehab_hoopers_wrist_stability_band_ext',
  'rehab_medial_elbow_golfers_eccentric',
  'prehab_smr_foam_roller_sequence',
  'mob_roadkill_modified_cobra_catcow',
  'mob_shoulder_stick_dislocates_starfish',
  'mob_pec_lat_biceps_post_stretch',
  'mob_forearm_flexor_extensor_post',
  'mob_warmup_progressive_100moves',
  'core_posterior_superman_reverse_plank',
  'move_opposing_forces_sidepull_gaston_undercling',
  'move_jamming_layback_trad_skills',
  'foot_matching_switches_drill',
  'foot_tracking_and_elimination',
  'move_line_and_flag_three_types',
  'end_ladder_laps_yoyo_squaredance',
  'power_coordination_clutch_paddle',
  'power_jump_kick_starts',
  'mental_progressive_falling_3stages',
  'mental_crux_commitment_liar_delay',
  'prehab_vagy_bentover_iyt_band',
  'finger_benchmark_battery_20mm_14mm',
  'mob_pnf_pancake_adductors_crac',
  'mob_pnf_hamstrings_pike',
];

describe('Fase 12 — Auditoría de claridad y coherencia de ejercicios compuestos (28 fichas)', () => {
  it('todos los 28 ejercicios compuestos tienen instrucciones detalladas sin omisiones', () => {
    for (const id of AUDITED_COMPOUND_IDS) {
      const ex = byId.get(id);
      expect(ex, `Debe existir ${id}`).toBeDefined();
      expect(
        ex!.howToPerform.length,
        `${id} debe tener al menos 3 pasos detallados`
      ).toBeGreaterThanOrEqual(3);
      for (const step of ex!.howToPerform) {
        expect(step.trim().length, `Paso demasiado corto en ${id}`).toBeGreaterThanOrEqual(30);
      }
    }
  });

  it('Crimpd 6-10-15 mantiene 100% coherencia entre timerPreset (120s/240s) y howToPerform', () => {
    const ex = byId.get('finger_crimpd_6_10_15_contrast')!;
    const joined = ex.howToPerform.join(' ').toLowerCase();
    expect(joined).toContain('2 minutos');
    expect(joined).toContain('4 minutos');
    expect(joined).not.toContain('descansa 15 segundos');
    expect(joined).not.toContain('descansa otros 15 segundos');
  });

  it("Scott's Killer Core explica individualmente las 10 estaciones del circuito", () => {
    const ex = byId.get('core_scotts_killer_core_circuit')!;
    expect(ex.howToPerform.length).toBeGreaterThanOrEqual(11);
    const joined = ex.howToPerform.join(' ').toLowerCase();
    for (const station of [
      'estación 1',
      'estación 2',
      'estación 3',
      'estación 4',
      'estación 5',
      'estación 6',
      'estación 7',
      'estación 8',
      'estación 9',
      'estación 10',
    ]) {
      expect(joined).toContain(station);
    }
  });

  it('Open Wall Squat es sentadilla dinámica de pie (no rana tumbada estática 45–60s)', () => {
    const ex = byId.get('mob_open_wall_squat_legswings')!;
    const joined = ex.howToPerform.join(' ').toLowerCase();
    expect(joined).toContain('de pie');
    expect(joined).toContain('leg swings frontales');
    expect(joined).toContain('leg swings laterales');
    expect(joined).not.toContain('túmbate boca arriba');
  });

  it('Epitrocleítis explica tanto el Curl Palmar como la Pronación Excéntrica', () => {
    const ex = byId.get('rehab_medial_elbow_golfers_eccentric')!;
    const joined = ex.howToPerform.join(' ').toLowerCase();
    expect(joined).toContain('curl palmar');
    expect(joined).toContain('pronación excéntrica');
    expect(joined).toContain('5 segundos');
  });

  it('Fuerzas Opuestas diferencia biomecánicamente Sidepull, Gaston y Undercling', () => {
    const ex = byId.get('move_opposing_forces_sidepull_gaston_undercling')!;
    const joined = ex.howToPerform.join(' ').toLowerCase();
    expect(joined).toContain('sidepull');
    expect(joined).toContain('gaston');
    expect(joined).toContain('undercling');
    expect(joined).toContain('empujas la presa hacia fuera');
  });

  it('todos los sub-ejercicios prometidos en el título están explicados explícitamente', () => {
    const checks: Array<[string, string[]]> = [
      ['end_ladder_laps_yoyo_squaredance', ['ladder laps', 'yo-yo', 'square dance']],
      ['power_coordination_clutch_paddle', ['flick', 'cross clutch', 'paddle']],
      ['prehab_tendon_glides_lumbricals_interossei', ['tendon glides', 'finger slides', 'scissor squeezes']],
      ['prehab_hoopers_wrist_stability_band_ext', ['wrist push-ups', 'extensiones digitales']],
      ['move_jamming_layback_trad_skills', ['empotramiento', 'bavaresa', 'stemming']],
      ['foot_matching_switches_drill', ['step-through', 'roll', 'hop']],
      ['move_line_and_flag_three_types', ['bandera normal', 'bandera interior', 'bandera trasera']],
      ['mental_progressive_falling_3stages', ['etapa a', 'etapa b', 'etapa c']],
      ['mental_crux_commitment_liar_delay', ['liar, liar', 'delay', 'dissociate']],
      ['prehab_vagy_bentover_iyt_band', ['letra i', 'letra y', 'letra t']],
      ['mob_pnf_pancake_adductors_crac', ['fase 1', 'fase 2', 'fase 3', 'fase 4']],
      ['mob_pnf_hamstrings_pike', ['fase 1', 'fase 2', 'fase 3', 'fase 4']],
      ['prehab_9c_lattice_full_assessment', ['test 1', 'test 2', 'test 3', 'test 4']],
    ];
    for (const [id, keywords] of checks) {
      const ex = byId.get(id)!;
      const joined = ex.howToPerform.join(' ').toLowerCase();
      for (const kw of keywords) {
        expect(joined, `${id} debe explicar "${kw}"`).toContain(kw);
      }
    }
  });
});

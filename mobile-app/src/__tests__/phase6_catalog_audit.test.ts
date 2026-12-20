import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem } from '../types.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

const ALLOWED_DIAGRAMS = new Set([
  'none',
  'grip_half_crimp',
  'grip_open_drag',
  'grip_full_crimp_warning',
  'grip_pinch_nohang',
  'scapula_hang_posture',
  'footwork_precision_edging',
]);

describe('Phase 6: 1-by-1 Catalog Audit, Equipment, Step-by-Step & Useful SVGs', () => {
  it('ensures all 299 exercises have concrete equipmentText, >=3 howToPerform steps, and clean text', () => {
    expect(exercises.length).toBe(299);
    for (const ex of exercises) {
      expect(ex.equipmentText.length, `${ex.id} missing equipmentText`).toBeGreaterThanOrEqual(1);
      expect(ex.howToPerform.length, `${ex.id} howToPerform < 3`).toBeGreaterThanOrEqual(3);
      expect(ALLOWED_DIAGRAMS.has(ex.diagramType), `${ex.id} deprecated diagram ${ex.diagramType}`).toBe(true);

      const serialized = JSON.stringify(ex);
      expect(serialized.includes('$'), `${ex.id} has raw LaTeX $`).toBe(false);
      expect(serialized.includes('PREC-AUCI'), `${ex.id} has typo PREC-AUCI`).toBe(false);
      expect(serialized.includes('...'), `${ex.id} has truncated ellipsis`).toBe(false);

      if (ex.timerPreset.mode === 'pnf_crac') {
        expect(ex.timerPreset.phases?.length ?? 0, `${ex.id} pnf_crac missing phases`).toBeGreaterThanOrEqual(2);
      }
    }
  });

  it('keeps only truly helpful biomechanical SVGs and removes generic/mismatched ones', () => {
    // Kept meaningful biomechanical diagrams
    expect(byId.get('finger_crimpd_max_hangs_7s_90pct')?.diagramType).toBe('grip_half_crimp');
    expect(byId.get('finger_density_hangs_30_40s')?.diagramType).toBe('grip_open_drag');
    expect(byId.get('finger_full_crimp_3stage_prog')?.diagramType).toBe('grip_full_crimp_warning');
    expect(byId.get('finger_wide_pinch_block_max')?.diagramType).toBe('grip_pinch_nohang');
    expect(byId.get('gym_hanging_scapular_shrugs')?.diagramType).toBe('scapula_hang_posture');
    expect(byId.get('foot_silent_ninja_feet')?.diagramType).toBe('footwork_precision_edging');

    // Removed generic / mismatched diagrams
    expect(byId.get('gym_barbell_back_squat')?.diagramType).toBe('none');
    expect(byId.get('gym_bench_press_neural')?.diagramType).toBe('none');
    expect(byId.get('gym_parallel_dips_90deg')?.diagramType).toBe('none');
    expect(byId.get('end_classic_4x4_bouldering')?.diagramType).toBe('none');
    expect(byId.get('campus_lvl4_skipping_rungs_135')?.diagramType).toBe('none');
    expect(byId.get('mob_pnf_hamstrings_pike')?.diagramType).toBe('none');
    expect(byId.get('move_jamming_layback_trad_skills')?.diagramType).toBe('none');

    const withSvg = exercises.filter((e) => e.diagramType !== 'none');
    expect(withSvg.length).toBeLessThan(60);
    expect(withSvg.length).toBeGreaterThanOrEqual(35);
  });
});

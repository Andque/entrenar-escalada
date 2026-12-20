import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import fuentesJson from '../data/generated/fuentes.json';
import type { ExerciseItem, SourceItem } from '../types.ts';
import {
  computeExerciseLoad,
  estimateBrzycki1RM,
  getDefaultBenchmarks,
  shiftGradeInScale,
} from '../lib/loadCalculator.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const sources = fuentesJson as SourceItem[];

describe('Phase 2: Catalog Integrity, Muscles & Load Calculator', () => {
  it('loads 299 individual exercises with muscles and valid citations', () => {
    expect(exercises.length).toBe(299);
    const sourceIds = new Set(sources.map((s) => s.id));

    for (const ex of exercises) {
      expect(ex.primaryMuscles.length, `${ex.id} missing primaryMuscles`).toBeGreaterThan(0);
      expect(ex.secondaryMuscles.length, `${ex.id} missing secondaryMuscles`).toBeGreaterThan(0);
      expect(ex.progressionLadder.length, `${ex.id} progressionLadder < 3`).toBeGreaterThanOrEqual(3);
      for (const c of ex.citations) {
        expect(sourceIds.has(c.sourceId), `Unknown source ${c.sourceId} in ${ex.id}`).toBe(true);
      }
    }
  });

  it('computes Crimpd total-system hang load and pulley assistance accurately', () => {
    const user = getDefaultBenchmarks();
    expect(user.bodyWeightKg).toBe(68);
    expect(user.maxHang20mmPctBw).toBe(128); // 87.04 kg max total

    const maxHang = exercises.find((e) => e.id === 'finger_crimpd_max_hangs_7s_90pct')!;
    const res90 = computeExerciseLoad(maxHang, user, 90);
    // 68 * 1.28 * 0.90 = 78.3 kg total -> +10.3 kg added
    expect(res90.headline).toContain('+10.3 kg');

    const aeroCap = exercises.find((e) => e.id === 'end_crimpd_aerocap_hangs_35pct')!;
    const res35 = computeExerciseLoad(aeroCap, user, 35);
    // 68 * 1.28 * 0.35 = 30.5 kg total -> -37.5 kg assistance
    expect(res35.headline).toContain('-37.5 kg');
  });

  it('computes Brzycki 1RM and grade offsets accurately', () => {
    // 68 kg + 15 kg = 83 kg for 4 reps -> 83 / (1.0278 - 0.1112) = 90.6 kg
    expect(estimateBrzycki1RM(83, 4)).toBeCloseTo(90.6, 1);
    expect(shiftGradeInScale('7a', -3, 'french')).toBe('6b+');
    expect(shiftGradeInScale('6B+', 2, 'font')).toBe('6C+');
  });
});

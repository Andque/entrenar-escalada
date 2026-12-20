import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem, PlannedWorkoutSession } from '../types.ts';
import {
  createMacrocycleFromTemplate,
  sortSessionPhysiologically,
  validateSession,
  validateWeeklyTendonSpacing,
} from '../lib/planEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 3: Macrocycle Templates, Physiological Validation & 48h Spacing', () => {
  it('validates linear_4321 and atr_blocks templates with valid IDs and zero critical warnings', () => {
    const linear = createMacrocycleFromTemplate('linear_4321');
    const linearWeeks = linear.mesocycles.reduce((acc, m) => acc + m.weeksCount, 0);
    expect(linearWeeks).toBe(10);

    for (const meso of linear.mesocycles) {
      for (const ses of meso.sessions) {
        for (const id of ses.exerciseIds) {
          expect(byId.has(id), `Missing ID in linear template: ${id}`).toBe(true);
        }
        const criticals = validateSession(ses.exerciseIds, byId).filter((w) => w.severity === 'critical');
        expect(criticals.length, `Unexpected critical warning in ${ses.title}`).toBe(0);
      }
      expect(validateWeeklyTendonSpacing(meso.sessions, byId).length).toBe(0);
    }

    const atr = createMacrocycleFromTemplate('atr_blocks');
    const atrWeeks = atr.mesocycles.reduce((acc, m) => acc + m.weeksCount, 0);
    expect(atrWeeks).toBe(12);
    expect(atr.mesocycles.some((m) => m.isDeload)).toBe(true);

    for (const meso of atr.mesocycles) {
      for (const ses of meso.sessions) {
        for (const id of ses.exerciseIds) {
          expect(byId.has(id), `Missing ID in ATR template: ${id}`).toBe(true);
        }
        const criticals = validateSession(ses.exerciseIds, byId).filter((w) => w.severity === 'critical');
        expect(criticals.length, `Unexpected critical warning in ATR ${ses.title}`).toBe(0);
      }
      expect(validateWeeklyTendonSpacing(meso.sessions, byId).length).toBe(0);
    }
  });

  it('sorts scrambled exercises into the exact physiological sequence', () => {
    const scrambled = [
      'mob_forearm_flexor_extensor_post',
      'gym_weighted_pullups_vl20',
      'finger_maw_10s_eva_lopez',
      'foot_silent_ninja_feet',
      'mob_warmup_progressive_100moves',
    ];
    const sorted = sortSessionPhysiologically(scrambled, byId);
    expect(sorted).toEqual([
      'mob_warmup_progressive_100moves',
      'foot_silent_ninja_feet',
      'finger_maw_10s_eva_lopez',
      'gym_weighted_pullups_vl20',
      'mob_forearm_flexor_extensor_post',
    ]);
  });

  it('detects missing warmup, static stretch pre-load, and mTOR/AMPK interference', () => {
    const noWarmup = validateSession(['finger_maw_10s_eva_lopez'], byId);
    expect(noWarmup.some((w) => w.code === 'missing_warmup_high_tendon')).toBe(true);

    const staticBefore = validateSession(
      ['mob_warmup_progressive_100moves', 'mob_forearm_flexor_extensor_post', 'finger_maw_10s_eva_lopez'],
      byId
    );
    expect(staticBefore.some((w) => w.code === 'static_stretch_before_load')).toBe(true);

    const interference = validateSession(
      ['mob_warmup_progressive_100moves', 'finger_maw_10s_eva_lopez', 'end_classic_4x4_bouldering'],
      byId
    );
    expect(interference.some((w) => w.code === 'mtor_ampk_interference')).toBe(true);
  });

  it('detects consecutive-day high tendon load (<48h) and clears when spaced', () => {
    const consecutive: PlannedWorkoutSession[] = [
      { id: 's1', dayOfWeek: 2, title: 'Martes Dedos', exerciseIds: ['finger_maw_10s_eva_lopez'] },
      { id: 's2', dayOfWeek: 3, title: 'Miércoles Board', exerciseIds: ['power_board_session_40_50deg'] },
    ];
    expect(validateWeeklyTendonSpacing(consecutive, byId).length).toBe(1);

    const spaced: PlannedWorkoutSession[] = [
      { id: 's1', dayOfWeek: 2, title: 'Martes Dedos', exerciseIds: ['finger_maw_10s_eva_lopez'] },
      { id: 's2', dayOfWeek: 4, title: 'Jueves Board', exerciseIds: ['power_board_session_40_50deg'] },
    ];
    expect(validateWeeklyTendonSpacing(spaced, byId).length).toBe(0);
  });
});

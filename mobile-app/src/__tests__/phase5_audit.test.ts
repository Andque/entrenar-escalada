import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem } from '../types.ts';
import { computeExerciseLoad, getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import { formatExerciseTitle } from '../lib/displayHelpers.ts';
import { estimateSessionDurationMinutes } from '../lib/planEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 5 External Audit: Biomechanical Load Math & Visual Helpers', () => {
  it('prescribes realistic negative pulley assistance for 1-arm hang and 1-arm pull-up', () => {
    const user = getDefaultBenchmarks(); // 68 kg, 128% 20mm hang, 138% pull-up

    const oneArmHang = byId.get('finger_one_arm_assisted_prog')!;
    const hangLoad = computeExerciseLoad(oneArmHang, user);
    expect(hangLoad.headline).toContain('-');
    expect(hangLoad.headline).toContain('asistencia');

    const oneArmPull = byId.get('gym_one_arm_pullup_assisted')!;
    const pullLoad = computeExerciseLoad(oneArmPull, user);
    expect(pullLoad.headline).toContain('-');
    expect(pullLoad.headline).toContain('asistencia');
  });

  it('prescribes realistic belt load for parallel dips and per-hand load for no-hang block', () => {
    const user = getDefaultBenchmarks(); // 68 kg

    const dips = byId.get('gym_parallel_dips_90deg')!;
    const dipsLoad = computeExerciseLoad(dips, user);
    expect(dipsLoad.headline).toContain('+');
    expect(dipsLoad.headline).toContain('cinturón');

    const noHang = byId.get('finger_nohang_block_deadlift')!;
    const noHangLoad = computeExerciseLoad(noHang, user);
    // 40% of 68 kg = 27.2 kg per hand
    expect(noHangLoad.headline).toContain('27.2 kg');
    expect(noHangLoad.headline).toContain('por mano/lado');
  });

  it('does not extrapolate pinch/pocket loads from 4-finger 20mm crimp max', () => {
    const user = getDefaultBenchmarks();
    const pinchRep = byId.get('finger_crimpd_pinch_repeaters')!;
    expect(pinchRep.loadAdjustment.model).toBe('rpe_velocity_loss');

    const pockets = byId.get('finger_two_finger_pocket_conditioning')!;
    expect(pockets.loadAdjustment.model).toBe('rpe_velocity_loss');

    const wristCurls = byId.get('prehab_reverse_wrist_curls_horst')!;
    expect(wristCurls.loadAdjustment.model).toBe('pain_rom_threshold');
    expect(computeExerciseLoad(wristCurls, user).headline).toContain('Mancuerna ligera');
  });

  it('formats long exercise titles cleanly and estimates realistic session duration', () => {
    const { shortTitle, subtitle } = formatExerciseTitle(
      'Dominadas Lastradas de Fuerza Máxima (85–92% 1RM · VL20)'
    );
    expect(shortTitle).toBe('Dominadas Lastradas de Fuerza Máxima');
    expect(subtitle).toBe('85–92% 1RM · VL20');

    const warmup = byId.get('mob_warmup_progressive_100moves')!;
    const feet = byId.get('foot_silent_ninja_feet')!;
    const prehab = byId.get('prehab_reverse_wrist_curls_horst')!;
    const est = estimateSessionDurationMinutes([warmup, feet, prehab]);
    expect(est).toBeLessThan(warmup.durationMinutes + feet.durationMinutes + prehab.durationMinutes);
  });
});

import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem, TimerPreset } from '../types.ts';
import { createInitialTimerState, tickTimerSecondPure } from '../lib/timerEngine.ts';
import {
  ESSENTIAL_EXERCISE_IDS,
  QUICK_READY_SESSIONS,
  generateGuidedWeeklyRoutine,
  getSimilarExercises,
} from '../lib/routineAssistant.ts';
import { validateSession, validateWeeklyTendonSpacing } from '../lib/planEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 4 UX & Timer Fixes', () => {
  it('ticks Repeaters 7:3 cleanly without sticking at 0:00 on phase transitions', () => {
    const preset: TimerPreset = {
      mode: 'hang_repeaters',
      prepSeconds: 5,
      sets: 2,
      repsPerSet: 2,
      workSeconds: 7,
      restBetweenRepsSeconds: 3,
      restBetweenSetsSeconds: 10,
    };

    let state = { ...createInitialTimerState(preset), running: true };
    expect(state.phase).toBe('prep');
    expect(state.secondsLeft).toBe(5);

    // Tick 4 seconds in prep -> 1
    for (let i = 0; i < 4; i++) {
      state = tickTimerSecondPure(state, preset).state;
      expect(state.phase).toBe('prep');
      expect(state.secondsLeft).toBe(5 - (i + 1));
    }

    // 5th tick MUST transition directly to work with secondsLeft === 7 (never 0!)
    const toWork = tickTimerSecondPure(state, preset);
    state = toWork.state;
    expect(state.phase).toBe('work');
    expect(state.secondsLeft).toBe(7);
    expect(toWork.cue).toBe('work_start');

    // Run 7 ticks in work -> transitions to rep_rest with secondsLeft === 3
    for (let i = 0; i < 6; i++) {
      state = tickTimerSecondPure(state, preset).state;
      expect(state.secondsLeft).toBeGreaterThan(0);
    }
    const toRepRest = tickTimerSecondPure(state, preset);
    state = toRepRest.state;
    expect(state.phase).toBe('rep_rest');
    expect(state.secondsLeft).toBe(3);
    expect(toRepRest.cue).toBe('rest_start');
  });

  it('steps through PNF CRAC multi-phase sequence cleanly', () => {
    const pnf: TimerPreset = {
      mode: 'pnf_crac',
      prepSeconds: 2,
      sets: 1,
      repsPerSet: 1,
      workSeconds: 35,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds: 0,
      phases: [
        { label: 'Contraer', seconds: 12 },
        { label: 'Relajar', seconds: 3 },
        { label: 'Estirar', seconds: 20 },
      ],
    };

    let state = { ...createInitialTimerState(pnf), running: true };
    state = tickTimerSecondPure(state, pnf).state; // 1
    state = tickTimerSecondPure(state, pnf).state; // -> work subPhase 0 (12s)
    expect(state.phase).toBe('work');
    expect(state.subPhaseIdx).toBe(0);
    expect(state.secondsLeft).toBe(12);

    for (let i = 0; i < 12; i++) {
      state = tickTimerSecondPure(state, pnf).state;
    }
    expect(state.subPhaseIdx).toBe(1);
    expect(state.secondsLeft).toBe(3);

    for (let i = 0; i < 3; i++) {
      state = tickTimerSecondPure(state, pnf).state;
    }
    expect(state.subPhaseIdx).toBe(2);
    expect(state.secondsLeft).toBe(20);
  });

  it('validates all ESSENTIAL_EXERCISE_IDS and QUICK_READY_SESSIONS exist in 299 catalog', () => {
    expect(exercises.length).toBe(299);
    for (const id of ESSENTIAL_EXERCISE_IDS) {
      expect(byId.has(id), `Missing essential ID: ${id}`).toBe(true);
    }
    for (const ses of QUICK_READY_SESSIONS) {
      for (const id of ses.exerciseIds) {
        expect(byId.has(id), `Missing ready session ID ${id} in ${ses.id}`).toBe(true);
      }
      const criticals = validateSession(ses.exerciseIds, byId).filter((w) => w.severity === 'critical');
      expect(criticals.length).toBe(0);
    }
  });

  it('generates safe 2/3/4 day routines and finds similar swap exercises', () => {
    for (const goal of ['routes', 'boulder', 'all_around', 'mobility', 'gym_strength'] as const) {
      const plan = generateGuidedWeeklyRoutine({
        goal,
        daysPerWeek: 3,
        places: ['wall', 'hangboard', 'weights'],
        activeInjuries: [],
        exercisesById: byId,
      });
      expect(plan.mesocycles[0].sessions.length).toBe(3);
      expect(validateWeeklyTendonSpacing(plan.mesocycles[0].sessions, byId).length).toBe(0);
    }

    const pullup = byId.get('gym_weighted_pullups_vl20')!;
    const swaps = getSimilarExercises(pullup, exercises, ['gym_weighted_pullups_vl20'], []);
    expect(swaps.length).toBeGreaterThan(0);
    expect(swaps.some((s) => s.id === 'gym_weighted_pullups_vl20')).toBe(false);
  });
});

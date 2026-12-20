import type { TimerPreset } from '../types.ts';
import type { CueKind } from './audioHaptics.ts';

export type TimerPhaseKind = 'prep' | 'work' | 'rep_rest' | 'set_rest' | 'done';

export interface TimerEngineState {
  phase: TimerPhaseKind;
  subPhaseIdx: number;
  setIdx: number;
  repIdx: number;
  secondsLeft: number;
  running: boolean;
}

export function getWorkSeconds(preset: TimerPreset, subPhaseIdx = 0): number {
  if (preset.phases && preset.phases.length > 0) {
    return Math.max(1, preset.phases[subPhaseIdx]?.seconds || 10);
  }
  return Math.max(1, preset.workSeconds || 10);
}

export function createInitialTimerState(preset: TimerPreset): TimerEngineState {
  const prep = preset.prepSeconds ?? 5;
  if (prep <= 0) {
    return {
      phase: 'work',
      subPhaseIdx: 0,
      setIdx: 1,
      repIdx: 1,
      secondsLeft: getWorkSeconds(preset, 0),
      running: false,
    };
  }
  return {
    phase: 'prep',
    subPhaseIdx: 0,
    setIdx: 1,
    repIdx: 1,
    secondsLeft: prep,
    running: false,
  };
}

export function advanceTimerPhasePure(
  state: TimerEngineState,
  preset: TimerPreset
): { state: TimerEngineState; cue: CueKind | null } {
  const phases = preset.phases && preset.phases.length > 0 ? preset.phases : null;
  const totalSets = Math.max(1, preset.sets || 1);
  const totalReps = Math.max(1, preset.repsPerSet || 1);

  if (state.phase === 'prep') {
    return {
      state: {
        ...state,
        phase: 'work',
        subPhaseIdx: 0,
        secondsLeft: getWorkSeconds(preset, 0),
      },
      cue: 'work_start',
    };
  }

  if (state.phase === 'work') {
    if (phases && state.subPhaseIdx + 1 < phases.length) {
      const nextSub = state.subPhaseIdx + 1;
      return {
        state: {
          ...state,
          subPhaseIdx: nextSub,
          secondsLeft: getWorkSeconds(preset, nextSub),
        },
        cue: 'phase_switch',
      };
    }

    if (state.repIdx < totalReps && preset.restBetweenRepsSeconds > 0) {
      return {
        state: {
          ...state,
          phase: 'rep_rest',
          secondsLeft: preset.restBetweenRepsSeconds,
        },
        cue: 'rest_start',
      };
    }

    if (state.repIdx < totalReps) {
      return {
        state: {
          ...state,
          phase: 'work',
          repIdx: state.repIdx + 1,
          subPhaseIdx: 0,
          secondsLeft: getWorkSeconds(preset, 0),
        },
        cue: 'work_start',
      };
    }

    if (state.setIdx < totalSets && preset.restBetweenSetsSeconds > 0) {
      return {
        state: {
          ...state,
          phase: 'set_rest',
          secondsLeft: preset.restBetweenSetsSeconds,
        },
        cue: 'rest_start',
      };
    }

    if (state.setIdx < totalSets) {
      return {
        state: {
          ...state,
          phase: 'work',
          setIdx: state.setIdx + 1,
          repIdx: 1,
          subPhaseIdx: 0,
          secondsLeft: getWorkSeconds(preset, 0),
        },
        cue: 'work_start',
      };
    }

    return {
      state: {
        ...state,
        phase: 'done',
        secondsLeft: 0,
        running: false,
      },
      cue: 'complete',
    };
  }

  if (state.phase === 'rep_rest') {
    return {
      state: {
        ...state,
        phase: 'work',
        repIdx: state.repIdx + 1,
        subPhaseIdx: 0,
        secondsLeft: getWorkSeconds(preset, 0),
      },
      cue: 'work_start',
    };
  }

  if (state.phase === 'set_rest') {
    return {
      state: {
        ...state,
        phase: 'work',
        setIdx: state.setIdx + 1,
        repIdx: 1,
        subPhaseIdx: 0,
        secondsLeft: getWorkSeconds(preset, 0),
      },
      cue: 'work_start',
    };
  }

  return { state, cue: null };
}

export function tickTimerSecondPure(
  state: TimerEngineState,
  preset: TimerPreset
): { state: TimerEngineState; cue: CueKind | null } {
  if (!state.running || state.phase === 'done') {
    return { state, cue: null };
  }

  if (state.secondsLeft <= 1) {
    return advanceTimerPhasePure(state, preset);
  }

  const nextSec = state.secondsLeft - 1;
  const cue: CueKind | null = nextSec <= 3 && nextSec >= 1 ? 'countdown' : null;
  return {
    state: {
      ...state,
      secondsLeft: nextSec,
    },
    cue,
  };
}

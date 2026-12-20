import { Capacitor } from '@capacitor/core';
import { Haptics } from '@capacitor/haptics';

export type CueKind = 'countdown' | 'work_start' | 'rest_start' | 'phase_switch' | 'complete';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  try {
    if (!sharedAudioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return null;
      sharedAudioCtx = new Ctx();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume();
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(ctx: AudioContext, freq: number, durationMs: number, delaySec = 0) {
  const start = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(freq, start);
  gain.gain.setValueAtTime(0.12, start);
  gain.gain.exponentialRampToValueAtTime(0.001, start + durationMs / 1000);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + durationMs / 1000 + 0.02);
}

export function vibratePattern(pattern: number | number[]): void {
  try {
    if (Capacitor.isNativePlatform()) {
      const duration = Array.isArray(pattern) ? pattern.reduce((a, b) => a + b, 0) : pattern;
      void Haptics.vibrate({ duration: Math.max(20, Math.min(300, duration)) }).catch(() => {});
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(pattern);
    }
  } catch {
    // Vibration unavailable
  }
}

export function playCue(kind: CueKind, muted: boolean): void {
  if (kind === 'countdown') {
    vibratePattern(25);
  } else if (kind === 'work_start') {
    vibratePattern([80]);
  } else if (kind === 'rest_start') {
    vibratePattern([50, 40, 50]);
  } else if (kind === 'phase_switch') {
    vibratePattern([60]);
  } else if (kind === 'complete') {
    vibratePattern([100, 60, 140]);
  }

  if (muted) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    if (kind === 'countdown') {
      playTone(ctx, 580, 70);
    } else if (kind === 'work_start') {
      playTone(ctx, 880, 200);
    } else if (kind === 'rest_start') {
      playTone(ctx, 440, 180);
    } else if (kind === 'phase_switch') {
      playTone(ctx, 660, 150);
    } else if (kind === 'complete') {
      playTone(ctx, 880, 150, 0);
      playTone(ctx, 1046, 260, 0.18);
    }
  } catch {
    // Audio playback blocked
  }
}

export interface WakeLockHandle {
  release: () => Promise<void>;
}

export async function requestScreenWakeLock(): Promise<WakeLockHandle | null> {
  try {
    const nav =
      typeof navigator !== 'undefined'
        ? (navigator as Navigator & { wakeLock?: { request: (type: 'screen') => Promise<WakeLockHandle> } })
        : null;
    if (!nav?.wakeLock?.request) return null;
    return await nav.wakeLock.request('screen');
  } catch {
    return null;
  }
}

export async function releaseScreenWakeLock(handle: WakeLockHandle | null): Promise<void> {
  if (!handle) return;
  try {
    await handle.release();
  } catch {
    // Ignore release errors
  }
}

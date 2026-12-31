import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { buildQuickWorkoutLogEntry, type LogDraftSeed } from '../components/WorkoutLogModal.tsx';
import {
  approveProposalViaLan,
  buildMobileSyncBundle,
  extractShortBlockLoadHint,
  mergeIncomingSyncBundle,
  syncWithDashboardLanDetailed,
} from '../lib/syncEngine.ts';
import type { MasterPlanBlock, UserBenchmarksState } from '../types.ts';

const MOBILE_ROOT = path.resolve(__dirname, '..', '..');

const SAMPLE_USER: UserBenchmarksState = {
  bodyWeightKg: 70,
  maxHang20mmPctBw: 125,
  weightedPullupPctBw: 130,
  currentRouteGrade: '7a',
  currentBoulderGrade: '6B+',
  equipment: ['hangboard', 'boulder_gym', 'weights_rings'],
  activeInjuries: [],
};

describe('Phase 3 (Mobile): <30s Quick Session Logging & Sync Weekly Proposal Review', () => {
  it('builds a complete v2 log from preloaded session blocks, RPE, finger/elbow/shoulder pain, and sleep in <30s flow', () => {
    const preloadedSeed: LogDraftSeed = {
      planId: 'plan_test_1',
      sessionId: 'w1_d2',
      weekNumber: 1,
      sessionTitle: 'Martes: Dedos + Bloque',
      category: 'finger_strength',
      durationMinutes: 75,
      highTendonLoad: true,
      exerciseEntries: [
        { exerciseId: 'warmup_progressive_standard', title: 'Calentamiento', completed: true },
        { exerciseId: 'max_hang_7_10s', title: 'Max Hang 20mm', completed: true, loadUsed: '+14 kg' },
      ],
    };

    const entry = buildQuickWorkoutLogEntry(
      preloadedSeed,
      {
        title: preloadedSeed.sessionTitle,
        durationMinutes: 75,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 3,
        elbowPain: 1,
        shoulderPain: 0,
        sleepHoursLastNight: 6.0,
        pain24hNotBaseline: false,
        addedWeightKg: 14,
        loadUsed: '+14 kg',
        notes: 'Última serie justa',
        entries: preloadedSeed.exerciseEntries!,
      },
      '2026-04-07T19:00:00.000Z'
    );

    expect(entry.schemaVersion).toBe(2);
    expect(entry.sessionId).toBe('w1_d2');
    expect(entry.rpe).toBe(8);
    expect(entry.fingerPain).toBe(3);
    expect(entry.elbowPain).toBe(1);
    expect(entry.shoulderPain).toBe(0);
    expect(entry.sleepHoursLastNight).toBe(6);
    expect(entry.exerciseEntries).toHaveLength(2);
    expect(entry.exerciseEntries?.[1].loadUsed).toBe('+14 kg');
  });

  it('preserves sleepHoursLastNight, joint pain, and preloaded blocks in lossless bundle roundtrip', () => {
    const entry = buildQuickWorkoutLogEntry(
      {
        planId: 'plan_rt',
        sessionId: 'w1_d2',
        weekNumber: 1,
        sessionTitle: 'Martes: Fuerza',
        durationMinutes: 70,
        highTendonLoad: true,
        exerciseEntries: [
          { exerciseId: 'max_hang_7_10s', title: 'Max Hang', completed: true, loadUsed: '+16 kg' },
        ],
      },
      {
        title: 'Martes: Fuerza',
        durationMinutes: 70,
        rpe: 7,
        sessionGrade: 'B',
        fingerPain: 2,
        elbowPain: 1,
        shoulderPain: 3,
        sleepHoursLastNight: 5.5,
        pain24hNotBaseline: true,
        addedWeightKg: 16,
        loadUsed: '+16 kg',
        notes: '',
        entries: [
          { exerciseId: 'max_hang_7_10s', title: 'Max Hang', completed: true, loadUsed: '+16 kg' },
        ],
      },
      '2026-04-07T19:00:00.000Z'
    );

    const bundle = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [entry],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    const merged = mergeIncomingSyncBundle(
      {
        workoutLogs: [],
        climbingSends: [],
        weeklyCheckIns: [],
        masterPlan: null,
      },
      bundle
    );

    expect(merged.workoutLogs).toHaveLength(1);
    const roundtripped = merged.workoutLogs[0];
    expect(roundtripped.sleepHoursLastNight).toBe(5.5);
    expect(roundtripped.fingerPain).toBe(2);
    expect(roundtripped.elbowPain).toBe(1);
    expect(roundtripped.shoulderPain).toBe(3);
    expect(roundtripped.painBackToBaseline24h).toBe(false);
    expect(roundtripped.exerciseEntries?.[0].loadUsed).toBe('+16 kg');
  });

  it('extractShortBlockLoadHint prefers explicit numeric addedWeightKg from Phase 2 schema', () => {
    const blk: MasterPlanBlock = {
      protocolId: 'max_hang_7_10s',
      name: 'Max Hang',
      domain: 'climbing',
      category: 'finger_max',
      energySystem: 'alactic_power',
      durationMinutes: 25,
      addedWeightKg: 17.5,
      intensityPrescription: '85% MVC en 20 mm',
      gripTypes: ['half_crimp'],
      coachingCues: [],
      citations: [],
    };
    expect(extractShortBlockLoadHint(blk, [], 70)).toBe('+17.5 kg');
  });

  it('syncWithDashboardLanDetailed returns pending proposal without auto-applying and approveProposalViaLan surfaces 422 validator errors', async () => {
    const outgoing = buildMobileSyncBundle({
      user: SAMPLE_USER,
      workoutLogs: [],
      climbingSends: [],
      weeklyCheckIns: [],
      masterPlan: null,
    });

    const mockFetch = (async (url: string | URL | Request) => {
      const target = String(url);
      if (target.endsWith('/api/sync/bundle')) {
        return new Response(
          JSON.stringify({
            merged: true,
            bundle: outgoing,
            proposal: {
              id: 'prop_w2_abc',
              planId: 'plan_1',
              generatedAt: '2026-04-08T10:00:00.000Z',
              sourceWeekNumber: 1,
              targetWeekNumber: 2,
              status: 'pending',
              summary: 'Recorte Sem 2 por sueño 5.5h',
              metricsSnapshot: {
                logsAnalyzed7d: 1,
                maxFingerPain7d: 0,
                maxElbowPain7d: 0,
                maxShoulderPain7d: 0,
                maxOtherPain7d: 0,
                avgSleepHours7d: 5.5,
                minSleepHours7d: 5.5,
                pain24hFailed: false,
                recentGradesAF: ['C'],
                acwr: null,
              },
              triggers: [],
              changes: [
                {
                  id: 'chg_1',
                  weekNumber: 2,
                  sessionId: 'w2_d2',
                  sessionTitle: 'Fuerza',
                  field: 'targetRpe',
                  before: 'RPE 8/10',
                  after: 'RPE 7/10',
                  reason: 'Sueño <6.5h',
                  citations: ['Walsh et al. 2021'],
                },
              ],
              validation: {
                passed: true,
                exitCode: 0,
                errors: [],
                warnings: [],
                checkedAt: '2026-04-08T10:00:00.000Z',
              },
            },
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        );
      }
      return new Response(
        JSON.stringify({
          approved: false,
          error: 'La propuesta no pasó scripts/validar_plan.py (exit 1)',
        }),
        { status: 422, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const result = await syncWithDashboardLanDetailed('http://192.168.1.50:3001', outgoing, mockFetch);
    expect(result.proposal?.id).toBe('prop_w2_abc');
    expect(result.proposal?.status).toBe('pending');
    expect(result.proposal?.changes).toHaveLength(1);

    await expect(
      approveProposalViaLan('http://192.168.1.50:3001', 'prop_w2_abc', mockFetch)
    ).rejects.toThrow(/validar_plan\.py/);
  });

  it('WorkoutLogModal renders all <30s required controls (blocks, RPE, finger/elbow/shoulder pain, sleep, sticky save)', () => {
    const src = fs.readFileSync(
      path.join(MOBILE_ROOT, 'src', 'components', 'WorkoutLogModal.tsx'),
      'utf8'
    );
    expect(src).toContain('Bloques precargados');
    expect(src).toContain('Esfuerzo percibido (RPE)');
    expect(src).toContain('Dolor dedos');
    expect(src).toContain('Dolor codo');
    expect(src).toContain('Dolor hombro');
    expect(src).toContain('Sueño anoche (horas)');
    expect(src).toContain('Walsh et al. 2021');
    expect(src).toContain('sticky bottom-0');
    expect(src).toContain('Lastre rápido (+kg)');
  });
});

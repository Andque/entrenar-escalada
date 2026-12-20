import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import masterPlanJson from '../data/generated/master_plan.json';
import protocolosJson from '../data/generated/protocolos.json';
import sendsJson from '../data/generated/sends.json';
import checkinsJson from '../data/generated/checkins.json';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type {
  ClimbingSendEntry,
  ExerciseItem,
  MasterPlanData,
  WeeklyCheckIn,
  WorkoutLogEntry,
} from '../types.ts';
import { computeLiveProgressionAdvice } from '../lib/progressionEngine.ts';
import { computeSendPyramid, diagnosePyramid } from '../lib/pyramidEngine.ts';
import {
  adaptMasterPlanSessionToTimerQueue,
  buildMobileSyncBundle,
  mergeIncomingSyncBundle,
  syncWithDashboardLan,
} from '../lib/syncEngine.ts';
import { getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import { createMacrocycleFromTemplate } from '../lib/planEngine.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..', '..');
const WORKSPACE_ROOT = path.resolve(MOBILE_ROOT, '..');

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));
const masterPlan = masterPlanJson as unknown as MasterPlanData;

function makeSend(
  id: string,
  grade: string,
  style: ClimbingSendEntry['style'] = 'redpoint',
  terrainStyle?: ClimbingSendEntry['terrainStyle'],
  discipline: ClimbingSendEntry['discipline'] = 'route'
): ClimbingSendEntry {
  return {
    id,
    sentAt: '2026-12-01T12:00:00.000Z',
    date: '2026-12-01',
    discipline,
    grade,
    style,
    terrainStyle,
    attempts: style === 'onsight' || style === 'flash' ? 1 : 3,
    environment: 'outdoor',
  };
}

describe('Phase 17 — Living Coach Loop (Progression, 1-2-4-8 Diagnostics, Hybrid Sync & Master Plan)', () => {
  describe('1. Live Progression Engine (progressionEngine.ts)', () => {
    const fingerEx = byId.get('finger_crimpd_max_hangs_7s_90pct')!;
    const pullEx = byId.get('gym_weighted_pullup') || exercises.find((e) => e.category === 'gym_pull_push')!;
    const wallEx = exercises.find((e) => e.category === 'power_rfd')!;

    it('returns baseline when no matching workout log exists', () => {
      const advice = computeLiveProgressionAdvice(fingerEx, []);
      expect(advice.action).toBe('baseline');
      expect(advice.citation.length).toBeGreaterThan(5);
    });

    it('recommends progress with domain-specific deltas after 2-session consolidation when RPE <= 8.5, completed, and pain <= 1', () => {
      const baseLog1: WorkoutLogEntry = {
        id: 'log_prog_1a',
        loggedAt: '2026-12-03T18:00:00.000Z',
        exerciseId: fingerEx.id,
        sessionTitle: fingerEx.name,
        durationMinutes: 25,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        loadUsed: '+12 kg',
      };
      const baseLog2: WorkoutLogEntry = {
        ...baseLog1,
        id: 'log_prog_1b',
        loggedAt: '2026-12-05T18:00:00.000Z',
      };
      // 1 clean session requires consolidation first
      const singleFingerAdvice = computeLiveProgressionAdvice(fingerEx, [baseLog2]);
      expect(singleFingerAdvice.action).toBe('maintain');
      expect(singleFingerAdvice.consolidationPending).toBe(true);

      // 2 clean sessions unlock concrete +kg progression
      const fingerAdvice = computeLiveProgressionAdvice(fingerEx, [baseLog1, baseLog2]);
      expect(fingerAdvice.action).toBe('progress');
      expect(fingerAdvice.suggestedTargetKg).toBe(13.5);
      expect(fingerAdvice.deltaSummary).toContain('+13.5 kg');

      const pullAdvice = computeLiveProgressionAdvice(pullEx, [
        { ...baseLog1, id: 'log_prog_2a', exerciseId: pullEx.id, rpe: 7.5 },
        { ...baseLog2, id: 'log_prog_2b', exerciseId: pullEx.id, rpe: 7.5 },
      ]);
      expect(pullAdvice.action).toBe('progress');
      expect(pullAdvice.deltaSummary).toContain('+2.5 kg');

      const wallAdvice = computeLiveProgressionAdvice(wallEx, [
        { ...baseLog2, id: 'log_prog_3', exerciseId: wallEx.id, rpe: 8.5, fingerPain: 1, loadUsed: '6B+' },
      ]);
      expect(wallAdvice.action).toBe('progress');
      expect(wallAdvice.deltaSummary).toContain('+1');
    });

    it('recommends maintain when RPE is 9–9.5 with no pain', () => {
      const advice = computeLiveProgressionAdvice(fingerEx, [
        {
          id: 'log_maint_1',
          loggedAt: '2026-12-06T18:00:00.000Z',
          exerciseId: fingerEx.id,
          sessionTitle: fingerEx.name,
          durationMinutes: 25,
          rpe: 9.5,
          sessionGrade: 'B',
          fingerPain: 0,
          elbowPain: 0,
        },
      ]);
      expect(advice.action).toBe('maintain');
    });

    it('recommends deload when pain >= 3/10, 24h baseline fails, or sessionGrade is D/F', () => {
      const painDeload = computeLiveProgressionAdvice(fingerEx, [
        {
          id: 'log_deload_pain',
          loggedAt: '2026-12-06T18:00:00.000Z',
          exerciseId: fingerEx.id,
          sessionTitle: fingerEx.name,
          durationMinutes: 25,
          rpe: 7,
          fingerPain: 3,
          elbowPain: 0,
        },
      ]);
      expect(painDeload.action).toBe('deload');
      expect(painDeload.deltaSummary).toContain('-2.5 kg');

      const rule24hDeload = computeLiveProgressionAdvice(fingerEx, [
        {
          id: 'log_deload_24h',
          loggedAt: '2026-12-06T18:00:00.000Z',
          exerciseId: fingerEx.id,
          sessionTitle: fingerEx.name,
          durationMinutes: 25,
          rpe: 7,
          fingerPain: 1,
          elbowPain: 0,
          painBackToBaseline24h: false,
        },
      ]);
      expect(rule24hDeload.action).toBe('deload');

      const gradeFDeload = computeLiveProgressionAdvice(wallEx, [
        {
          id: 'log_deload_grade',
          loggedAt: '2026-12-06T18:00:00.000Z',
          exerciseId: wallEx.id,
          sessionTitle: wallEx.name,
          durationMinutes: 45,
          rpe: 8,
          sessionGrade: 'F',
          fingerPain: 0,
          elbowPain: 0,
        },
      ]);
      expect(gradeFDeload.action).toBe('deload');
    });

    it('matches Master Plan loadable blocks by protocolId inside exerciseEntries', () => {
      const sampleBlock =
        masterPlan.microcycles[0].sessions[0].blocks.find((b) => b.category === 'power_boulder') ||
        masterPlan.microcycles[0].sessions[0].blocks[2];
      const advice = computeLiveProgressionAdvice(sampleBlock, [
        {
          id: 'log_mp_1',
          loggedAt: '2026-12-07T18:00:00.000Z',
          sessionTitle: 'Lunes Plan Maestro',
          durationMinutes: 90,
          rpe: 7.5,
          fingerPain: 0,
          elbowPain: 0,
          exerciseEntries: [
            {
              exerciseId: sampleBlock.protocolId,
              title: sampleBlock.name,
              completed: true,
              loadUsed: '6b+',
            },
          ],
        },
      ]);
      expect(advice.action).toBe('progress');
      expect(advice.lastLoadUsed).toBe('6b+');
    });
  });

  describe('2. Pyramid 1-2-4-8 Diagnostics (pyramidEngine.ts)', () => {
    it('classifies insufficient_data when no sends exist', () => {
      const diag = diagnosePyramid([], 'route', '7b');
      expect(diag.bottleneck).toBe('insufficient_data');
      expect(diag.totalSends).toBe(0);
    });

    it('classifies narrow_base when top exists without 2-4-8 support', () => {
      const sends: ClimbingSendEntry[] = [
        makeSend('s1', '7b', 'redpoint', 'vertical'),
        makeSend('s2', '7a+', 'redpoint', 'overhang'),
      ];
      const diag = diagnosePyramid(sends, 'route');
      expect(diag.bottleneck).toBe('narrow_base');
      expect(diag.tiers.map((t) => t.targetCount)).toEqual([1, 2, 4, 8]);
      expect(diag.tiers[0].actualCount).toBe(1);
      expect(diag.tiers[1].deficit).toBe(1);
      // Verify legacy computeSendPyramid still works
      expect(computeSendPyramid(sends, 'route', 'all', Date.parse('2026-12-07T12:00:00Z')).diagnosisStatus).toBe(
        'steep'
      );
    });

    it('classifies flat_ceiling when 2-4-8 base is complete under targetGrade with 0 sends at top', () => {
      const sends: ClimbingSendEntry[] = [
        makeSend('a1', '7a+', 'redpoint', 'slab'),
        makeSend('a2', '7a+', 'onsight', 'vertical'),
        ...Array.from({ length: 4 }, (_, i) => makeSend(`b${i}`, '7a', 'onsight', 'overhang')),
        ...Array.from({ length: 8 }, (_, i) => makeSend(`c${i}`, '6c+', 'onsight', 'dynamic')),
      ];
      const diag = diagnosePyramid(sends, 'route', '7b');
      expect(diag.bottleneck).toBe('flat_ceiling');
      expect(diag.tiers[0].grade).toBe('7b');
      expect(diag.tiers[0].actualCount).toBe(0);
    });

    it('classifies onsight_mental_gap when redpoint exceeds onsight by >= 3 subgrades', () => {
      const sends: ClimbingSendEntry[] = [
        makeSend('rp1', '7b', 'redpoint', 'vertical'),
        makeSend('rp2', '7a+', 'redpoint', 'overhang'),
        makeSend('rp3', '7a+', 'redpoint', 'slab'),
        makeSend('os1', '6c+', 'onsight', 'dynamic'),
      ];
      const diag = diagnosePyramid(sends, 'route');
      expect(diag.onsightVsRedpointGap).toBe(3); // 7b vs 6c+ = 3 steps (7a, 7a+, 7b)
      expect(diag.bottleneck).toBe('onsight_mental_gap');
    });

    it('classifies style_asymmetry when >=70% tagged sends are in one style and another core style is missing', () => {
      const sends: ClimbingSendEntry[] = [
        makeSend('o1', '7b', 'redpoint', 'overhang'),
        makeSend('o2', '7a+', 'onsight', 'overhang'),
        makeSend('o3', '7a+', 'redpoint', 'overhang'),
        makeSend('o4', '7a', 'onsight', 'overhang'),
        makeSend('o5', '7a', 'onsight', 'overhang'),
        makeSend('o6', '6c+', 'onsight', 'vertical'),
      ];
      const diag = diagnosePyramid(sends, 'route');
      expect(diag.bottleneck).toBe('style_asymmetry');
      expect(diag.dominantStyle).toBe('overhang');
      expect(diag.terrainStyleCounts.overhang).toBe(5);
      expect(diag.terrainStyleCounts.slab).toBe(0);
    });
  });

  describe('3. Hybrid Sync Engine & Master Plan Timer Adaptation (syncEngine.ts)', () => {
    it('builds canonical CoachSyncBundleV2 (v2.1) and merges incoming bundles idempotently', () => {
      const user = getDefaultBenchmarks();
      const localLog: WorkoutLogEntry = {
        id: 'log_local_1',
        loggedAt: '2026-12-06T18:00:00.000Z',
        exerciseId: 'max_hang_7_10s',
        sessionTitle: 'MAW 18mm',
        category: 'finger_strength',
        durationMinutes: 25,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        highTendonLoad: true,
      };
      const localSend = makeSend('send_local_1', '7a', 'flash', 'overhang');
      const localCheckIn: WeeklyCheckIn = {
        id: 'chk_w1_local',
        weekNumber: 1,
        recordedAt: '2026-12-07T19:00:00.000Z',
        overallGradeAF: 'B',
        adherencePct: 100,
        sleepAvgHours: 7.5,
        stressLevel1to5: 2,
        skinCondition1to5: 4,
        pain24hIssues: false,
        videoClips: [
          {
            label: 'Clip 1 Warmup',
            clipType: 'warmup',
            pathOrUrl: 'videos/w1_warmup.mp4',
          },
        ],
      };

      const bundle = buildMobileSyncBundle({
        user,
        workoutLogs: [localLog],
        climbingSends: [localSend],
        weeklyCheckIns: [localCheckIn],
        benchmarkHistory: [
          {
            id: 'bm_hang_1',
            recordedAt: '2026-12-06T12:00:00.000Z',
            metric: 'max_hang_20mm_pct',
            valueLabel: '20mm 7s: 145% PC',
            numericValue: 145,
          },
          {
            id: 'bm_pull_1',
            recordedAt: '2026-12-06T12:00:00.000Z',
            metric: 'weighted_pullup_pct',
            valueLabel: '1RM Dominada: 140% PC',
            numericValue: 140,
          },
          {
            id: 'bm_non_canonical',
            recordedAt: '2026-12-06T12:00:00.000Z',
            metric: 'hollow_body_sec',
            valueLabel: 'Hollow: 60s',
            numericValue: 60,
          },
          {
            id: 'bm_unknown_legacy',
            recordedAt: '2026-12-06T12:00:00.000Z',
            metric: 'pullups2RMKg' as unknown as 'max_bw_pullups',
            valueLabel: 'Legacy pullup',
            numericValue: 30,
          },
        ],
        masterPlan,
      });

      expect(bundle.schemaVersion).toBe(2);
      expect(bundle.bundleVersion).toBe('2.1');
      expect(bundle.source).toBe('mobile-app');
      expect(bundle.profile).toBeUndefined();
      expect('profile' in bundle).toBe(false);
      expect(bundle.benchmarks).toHaveLength(2);
      expect(bundle.benchmarks?.map((b) => (b as { testType: string }).testType)).toEqual([
        'max_hang_20mm_7s_pct_bw',
        'weighted_pullup_pct_bw',
      ]);
      expect(bundle.logs).toHaveLength(1);
      expect(bundle.sends).toHaveLength(1);
      expect(bundle.sends[0].date).toBe('2026-12-01');
      expect(bundle.sends[0].terrainStyle).toBe('overhang');
      expect(bundle.checkins).toHaveLength(1);
      expect(bundle.plan?.id).toBe(masterPlan.id);

      // Incoming bundle from PC dashboard with 1 duplicate + 1 new item per collection
      const incomingFromPc = {
        schemaVersion: 2,
        bundleVersion: '2.1',
        exportedAt: '2026-12-07T20:00:00.000Z',
        source: 'dashboard',
        plan: masterPlan,
        logs: [
          bundle.logs[0],
          {
            schemaVersion: 2,
            id: 'log_pc_2',
            planId: masterPlan.id,
            sessionId: 'w1_d2',
            sessionType: 'strength_conditioning',
            weekNumber: 1,
            loggedAt: '2026-12-07T17:00:00.000Z',
            status: 'completed',
            actualDurationMinutes: 75,
            rpe: 7.5,
            fingerPain: 0,
            elbowPain: 0,
            shoulderPain: 0,
            fatigueScore: 3,
          },
        ],
        sends: [
          bundle.sends[0],
          {
            id: 'send_pc_2',
            date: '2026-12-06',
            discipline: 'route',
            grade: '7a+',
            style: 'redpoint',
            terrainStyle: 'slab',
            routeName: 'Placa Clásica',
            attempts: 2,
          },
        ],
        checkins: [
          {
            ...localCheckIn,
            coachActionsApplied: ['Mantener volumen Sem 2'],
          },
          {
            id: 'chk_w2_pc',
            weekNumber: 2,
            recordedAt: '2026-12-14T19:00:00.000Z',
            overallGradeAF: 'A',
            corosMetrics: {
              avgSleepHours: 7.8,
              avgOvernightHrvMs: 68,
              restingHrBpm: 50,
            },
          },
        ],
      };

      const mergedOnce = mergeIncomingSyncBundle(
        {
          workoutLogs: [localLog],
          climbingSends: [localSend],
          weeklyCheckIns: [localCheckIn],
          masterPlan: null,
        },
        incomingFromPc
      );

      expect(mergedOnce.stats.addedLogs).toBe(1);
      expect(mergedOnce.stats.addedSends).toBe(1);
      expect(mergedOnce.stats.addedCheckins).toBe(1);
      expect(mergedOnce.stats.updatedPlan).toBe(true);
      expect(mergedOnce.workoutLogs).toHaveLength(2);
      expect(mergedOnce.climbingSends).toHaveLength(2);
      expect(mergedOnce.weeklyCheckIns).toHaveLength(2);
      expect(
        mergedOnce.weeklyCheckIns.find((c) => c.id === 'chk_w1_local')?.coachActionsApplied
      ).toEqual(['Mantener volumen Sem 2']);

      // Second merge of exact same bundle must be 100% idempotent
      const mergedTwice = mergeIncomingSyncBundle(
        {
          workoutLogs: mergedOnce.workoutLogs,
          climbingSends: mergedOnce.climbingSends,
          weeklyCheckIns: mergedOnce.weeklyCheckIns,
          masterPlan: mergedOnce.masterPlan,
        },
        incomingFromPc
      );
      expect(mergedTwice.stats.addedLogs).toBe(0);
      expect(mergedTwice.stats.addedSends).toBe(0);
      expect(mergedTwice.stats.addedCheckins).toBe(0);
      expect(mergedTwice.stats.updatedPlan).toBe(false);
    });

    it('handles LAN POST sync and surfaces clear errors when unreachable', async () => {
      const bundle = buildMobileSyncBundle({
        user: getDefaultBenchmarks(),
        workoutLogs: [],
        climbingSends: [],
        weeklyCheckIns: [],
        masterPlan,
      });

      const mockOkFetch: typeof fetch = async (input, init) => {
        expect(String(input)).toBe('http://192.168.1.50:3001/api/sync/bundle');
        expect(init?.method).toBe('POST');
        return new Response(JSON.stringify({ ...bundle, source: 'dashboard' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      };

      const res = await syncWithDashboardLan('http://192.168.1.50:3001/', bundle, mockOkFetch);
      expect(res.source).toBe('dashboard');
      expect(res.bundleVersion).toBe('2.1');

      const mockFailFetch: typeof fetch = async () => {
        throw new TypeError('Failed to fetch');
      };
      await expect(
        syncWithDashboardLan('http://192.168.1.50:3001', bundle, mockFailFetch)
      ).rejects.toThrow(/No se pudo conectar/);
    });

    it('adapts Master Plan sessions cleanly into playable TimerQueueItem[] presets', () => {
      const sessionW1D1 = masterPlan.microcycles[0].sessions[0];
      const queue = adaptMasterPlanSessionToTimerQueue(sessionW1D1, []);
      expect(queue).toHaveLength(sessionW1D1.blocks.length);
      for (const item of queue) {
        expect(item.exerciseId.length).toBeGreaterThan(2);
        expect(item.preset.workSeconds).toBeGreaterThan(0);
        expect(item.loadLabel.length).toBeGreaterThan(0);
      }

      // Check a hangboard session in Mesocycle 2 (e.g. week 5) has hang timer preset
      const allSessions = masterPlan.microcycles.flatMap((m) => m.sessions);
      const maxHangSession = allSessions.find((s) =>
        s.blocks.some((b) => typeof b.workSeconds === 'number' && b.workSeconds > 0)
      );
      expect(maxHangSession).toBeDefined();
      const hangQueue = adaptMasterPlanSessionToTimerQueue(maxHangSession!, []);
      expect(
        hangQueue.some((q) => q.preset.mode === 'max_hang' || q.preset.mode === 'hang_repeaters')
      ).toBe(true);
    });
  });

  describe('4. Synced Master Plan integrity & preservation of generic templates', () => {
    it('syncs master_plan.json byte-identical to training/plan.json and includes protocolos/sends/checkins', () => {
      const srcPlan = fs.readFileSync(path.join(WORKSPACE_ROOT, 'training', 'plan.json'), 'utf8');
      const genPlan = fs.readFileSync(
        path.join(MOBILE_ROOT, 'src', 'data', 'generated', 'master_plan.json'),
        'utf8'
      );
      expect(genPlan).toBe(srcPlan);
      expect(masterPlan.totalWeeks).toBe(12);
      expect(masterPlan.microcycles).toHaveLength(12);
      expect(Array.isArray(protocolosJson)).toBe(true);
      expect((protocolosJson as unknown[]).length).toBeGreaterThanOrEqual(80);
      expect(Array.isArray(sendsJson)).toBe(true);
      expect(Array.isArray(checkinsJson)).toBe(true);
    });

    it('keeps existing generic templates (linear_4321, atr_blocks) completely intact', () => {
      const linear = createMacrocycleFromTemplate('linear_4321');
      const atr = createMacrocycleFromTemplate('atr_blocks');
      expect(linear.templateType).toBe('linear_4321');
      expect(linear.mesocycles.length).toBeGreaterThanOrEqual(4);
      expect(atr.templateType).toBe('atr_blocks');
      expect(atr.mesocycles.length).toBeGreaterThanOrEqual(4);
    });
  });
});

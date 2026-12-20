import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import masterPlanJson from '../data/generated/master_plan.json';
import type {
  ClimbingSendEntry,
  MasterPlanBlock,
  MasterPlanData,
  WorkoutLogEntry,
} from '../types.ts';
import { computeAcwrMetrics } from '../lib/analyticsEngine.ts';
import {
  computeLiveProgressionAdvice,
  getProgressionBadgeClasses,
  isNonLoadProtocol,
} from '../lib/progressionEngine.ts';
import { diagnosePyramid } from '../lib/pyramidEngine.ts';
import {
  adaptMasterPlanSessionToTimerQueue,
  buildMobileSyncBundle,
  extractShortBlockLoadHint,
  formatBidirectionalLanSyncSummary,
  inferCategoryFromMasterSession,
  isMasterPlanSessionCompleted,
  mergeIncomingSyncBundle,
  resolveTimerFinishedMetadata,
} from '../lib/syncEngine.ts';
import { getDefaultBenchmarks } from '../lib/loadCalculator.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const MOBILE_ROOT = path.resolve(__dirname, '..', '..');
const masterPlan = masterPlanJson as unknown as MasterPlanData;

describe('Phase 18 — P0/P1 Hardening (Android LAN, Master Plan Linkage, Clinical Progression, ACWR & UX)', () => {
  describe('1. Android APK Wi-Fi LAN Cleartext Configuration', () => {
    it('enables usesCleartextTraffic and networkSecurityConfig in AndroidManifest.xml', () => {
      const manifestPath = path.join(
        MOBILE_ROOT,
        'android',
        'app',
        'src',
        'main',
        'AndroidManifest.xml'
      );
      const xml = fs.readFileSync(manifestPath, 'utf8');
      expect(xml).toContain('android:usesCleartextTraffic="true"');
      expect(xml).toContain('android:networkSecurityConfig="@xml/network_security_config"');

      const nscPath = path.join(
        MOBILE_ROOT,
        'android',
        'app',
        'src',
        'main',
        'res',
        'xml',
        'network_security_config.xml'
      );
      expect(fs.existsSync(nscPath)).toBe(true);
      const nscXml = fs.readFileSync(nscPath, 'utf8');
      expect(nscXml).toContain('cleartextTrafficPermitted="true"');
    });
  });

  describe('2. Master Plan -> Timer -> Log -> Sync Linkage', () => {
    it('preserves real sessionId, weekNumber, planId, durationMinutes and highTendonLoad when finishing timer', () => {
      const w1 = masterPlan.microcycles[0];
      const wedSession = w1.sessions.find((s) => s.highTendonLoad) || w1.sessions[2];
      const queue = adaptMasterPlanSessionToTimerQueue(wedSession, [], 68);

      // Even when 0/N protocolIds resolve in ejercicios.json (resolvedCatalogExercises = []),
      // timer finish metadata MUST NOT fall back to 20 min or drop highTendonLoad or sessionId!
      const resolved = resolveTimerFinishedMetadata({
        masterSessionMeta: {
          planId: masterPlan.id,
          sessionId: wedSession.id,
          weekNumber: w1.weekNumber,
          durationMinutes: wedSession.durationMinutes,
          highTendonLoad: wedSession.highTendonLoad,
          category: inferCategoryFromMasterSession(wedSession),
        },
        queue,
        resolvedCatalogExercises: [],
        singleCatalogExercise: undefined,
        estimateCatalogDuration: () => 20,
        sessionTitle: `${wedSession.dayLabel}: ${wedSession.title}`,
        fallbackTitle: wedSession.title,
        draftLoadUsed: undefined,
        timerLoadLabel: queue[0]?.loadLabel,
      });

      expect(resolved.sessionId).toBe(wedSession.id);
      expect(resolved.weekNumber).toBe(w1.weekNumber);
      expect(resolved.planId).toBe(masterPlan.id);
      expect(resolved.durationMinutes).toBe(wedSession.durationMinutes);
      expect(resolved.durationMinutes).not.toBe(20);
      expect(resolved.highTendonLoad).toBe(wedSession.highTendonLoad);
      expect(resolved.loadUsed).toBeUndefined();
    });

    it('preserves multi-macrocycle sessionId, weekNumber, planId and shoulderPain across bundle roundtrip', () => {
      const m1LogW10: WorkoutLogEntry = {
        schemaVersion: 2,
        id: 'log_m1_w10_d3',
        loggedAt: '2027-02-10T18:00:00.000Z',
        planId: 'plan_m1_7b',
        sessionId: 'w10_d3',
        weekNumber: 10,
        sessionTitle: 'Miércoles M1 W10',
        category: 'finger_strength',
        durationMinutes: 115,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 1,
        elbowPain: 0,
        shoulderPain: 3,
        highTendonLoad: true,
      };
      const m2Plan: MasterPlanData = {
        ...masterPlan,
        id: 'plan_m2_7bplus',
        startDate: '2027-03-01',
      };

      const bundle = buildMobileSyncBundle({
        user: getDefaultBenchmarks(),
        workoutLogs: [m1LogW10],
        climbingSends: [],
        weeklyCheckIns: [],
        masterPlan: m2Plan,
      });

      expect(bundle.logs).toHaveLength(1);
      expect(bundle.logs[0].planId).toBe('plan_m1_7b');
      expect(bundle.logs[0].sessionId).toBe('w10_d3');
      expect(bundle.logs[0].weekNumber).toBe(10);
      expect(bundle.logs[0].shoulderPain).toBe(3);
      expect(bundle.logs[0].elbowPain).toBe(0);
      expect(bundle.logs[0].highTendonLoad).toBe(true);

      // Re-import into empty mobile state must preserve planId, sessionId, weekNumber and shoulderPain
      const merged = mergeIncomingSyncBundle(
        { workoutLogs: [], climbingSends: [], weeklyCheckIns: [], masterPlan: m2Plan },
        bundle
      );
      expect(merged.workoutLogs[0].planId).toBe('plan_m1_7b');
      expect(merged.workoutLogs[0].sessionId).toBe('w10_d3');
      expect(merged.workoutLogs[0].weekNumber).toBe(10);
      expect(merged.workoutLogs[0].shoulderPain).toBe(3);
      expect(merged.workoutLogs[0].elbowPain).toBe(0);
      expect(isMasterPlanSessionCompleted('w10_d3', 'plan_m1_7b', merged.workoutLogs)).toBe(true);
      expect(isMasterPlanSessionCompleted('w10_d3', 'plan_m2_7bplus', merged.workoutLogs)).toBe(false);
    });

    it('never stuffs a 95-char intensityPrescription string into the narrow block load input', () => {
      const longBlock: MasterPlanBlock = {
        protocolId: 'max_hang_7_10s',
        name: 'MAW 18-20mm Max Hangs',
        domain: 'climbing',
        category: 'finger_max',
        energySystem: 'alactic',
        durationMinutes: 20,
        sets: 5,
        reps: '1x10s',
        edgeSizeMm: 18,
        intensityPrescription:
          'MAW 18–20mm semiarqueo + mano abierta, 10 s con 3 s de margen (EL 3 s), 3 min descanso, regla ±15°',
        gripTypes: ['half_crimp'],
        coachingCues: [],
        citations: [],
      };
      const hint = extractShortBlockLoadHint(longBlock, [], 68);
      expect(hint.length).toBeLessThanOrEqual(20);
      expect(hint).toBe('18mm');
    });
  });

  describe('3. Clinical Progression, Consolidation, Ceilings & Anti-Bleed', () => {
    const maxHangBlock: MasterPlanBlock = {
      protocolId: 'max_hang_7_10s',
      name: 'Max Hangs 18mm',
      domain: 'climbing',
      category: 'finger_max',
      energySystem: 'alactic',
      durationMinutes: 20,
      intensityPrescription: '85-90% MVC',
      gripTypes: ['half_crimp'],
      coachingCues: [],
      citations: [],
    };

    it('maps Grade C to maintain (never progress)', () => {
      const logs: WorkoutLogEntry[] = [
        {
          id: 'c1',
          loggedAt: '2026-12-01T18:00:00Z',
          exerciseId: 'max_hang_7_10s',
          sessionTitle: 'Max Hangs',
          durationMinutes: 20,
          rpe: 8,
          sessionGrade: 'B',
          fingerPain: 0,
          elbowPain: 0,
          loadUsed: '+12 kg',
        },
        {
          id: 'c2',
          loggedAt: '2026-12-05T18:00:00Z',
          exerciseId: 'max_hang_7_10s',
          sessionTitle: 'Max Hangs',
          durationMinutes: 20,
          rpe: 8,
          sessionGrade: 'C',
          fingerPain: 0,
          elbowPain: 0,
          loadUsed: '+12 kg',
        },
      ];
      const advice = computeLiveProgressionAdvice(maxHangBlock, logs, 68);
      expect(advice.action).toBe('maintain');
      expect(advice.action).not.toBe('progress');
    });

    it('returns action="routine" for warmup, mobility, prehab, rehab, mental, and unweighted technique blocks', () => {
      const nonLoadTargets = [
        { id: 'warmup_progressive_standard', category: 'warmup', domain: 'climbing' },
        { id: 'feehally_10_daily_stretches', category: 'mobility_flexibility', domain: 'mobility' },
        { id: 'antagonist_wrist_forearm', category: 'antagonist_prehab', domain: 'prehab_mental' },
        { id: 'pulley_progressive_rehab', category: 'rehab', domain: 'prehab_mental' },
        { id: 'mental_visualization_dual_mode', category: 'mental_drill', domain: 'prehab_mental' },
        { id: 'drill_footwork_precision_edging', category: 'technique_drill', domain: 'climbing' },
        { id: 'cooldown_easy_traverse', category: 'cooldown', domain: 'mobility' },
      ];

      const painfulLog: WorkoutLogEntry = {
        id: 'log_pain',
        loggedAt: '2026-12-06T18:00:00Z',
        sessionTitle: 'Sesión con molestia',
        durationMinutes: 60,
        rpe: 8,
        fingerPain: 3,
        elbowPain: 0,
        exerciseEntries: nonLoadTargets.map((t) => ({
          exerciseId: t.id,
          title: t.id,
          completed: true,
        })),
      };

      for (const t of nonLoadTargets) {
        expect(isNonLoadProtocol(t)).toBe(true);
        const advice = computeLiveProgressionAdvice(t, [painfulLog], 68);
        expect(advice.action).toBe('routine');
        expect(advice.deltaSummary).not.toContain('-2.5 kg');
        expect(advice.deltaSummary).not.toContain('+2.5 kg');
      }
    });

    it('enforces 2-session consolidation, concrete numeric kg target, and physiological ceiling (<= +60% BW / <= 60 kg)', () => {
      // 1 clean session at +18 kg -> consolidate (1/2)
      const oneLog: WorkoutLogEntry[] = [
        {
          id: 'h1',
          loggedAt: '2026-12-03T18:00:00Z',
          exerciseId: 'max_hang_7_10s',
          sessionTitle: 'Max Hangs',
          durationMinutes: 20,
          rpe: 8,
          sessionGrade: 'B',
          fingerPain: 0,
          elbowPain: 0,
          loadUsed: '+18 kg',
        },
      ];
      const afterOne = computeLiveProgressionAdvice(maxHangBlock, oneLog, 68);
      expect(afterOne.action).toBe('maintain');
      expect(afterOne.consolidationPending).toBe(true);
      expect(afterOne.suggestedTargetKg).toBe(18);

      // 2 clean sessions at +18 kg -> progress to concrete numeric target (+19.5 kg)
      const twoLogs: WorkoutLogEntry[] = [
        ...oneLog,
        {
          ...oneLog[0],
          id: 'h2',
          loggedAt: '2026-12-06T18:00:00Z',
        },
      ];
      const afterTwo = computeLiveProgressionAdvice(maxHangBlock, twoLogs, 68);
      expect(afterTwo.action).toBe('progress');
      expect(afterTwo.suggestedTargetKg).toBe(19.5);
      expect(afterTwo.suggestedTargetLabel).toBe('+19.5 kg');
      expect(afterTwo.deltaSummary).toContain('+19.5 kg');

      // Ceiling test: 68 kg climber ceiling = 41 kg (60% BW); 110 kg climber ceiling = 60 kg hard cap
      const nearCeilingLogs: WorkoutLogEntry[] = [
        { ...oneLog[0], id: 'cap1', loggedAt: '2026-12-01T18:00:00Z', loadUsed: '+41 kg' },
        { ...oneLog[0], id: 'cap2', loggedAt: '2026-12-05T18:00:00Z', loadUsed: '+41 kg' },
      ];
      const cap68 = computeLiveProgressionAdvice(maxHangBlock, nearCeilingLogs, 68);
      expect(cap68.action).toBe('maintain');
      expect(cap68.ceilingReached).toBe(true);
      expect(cap68.suggestedTargetKg).toBeLessThanOrEqual(41);

      const heavyLogs: WorkoutLogEntry[] = [
        { ...oneLog[0], id: 'cap3', loggedAt: '2026-12-01T18:00:00Z', loadUsed: '+60 kg' },
        { ...oneLog[0], id: 'cap4', loggedAt: '2026-12-05T18:00:00Z', loadUsed: '+60 kg' },
      ];
      const cap110 = computeLiveProgressionAdvice(maxHangBlock, heavyLogs, 110);
      expect(cap110.action).toBe('maintain');
      expect(cap110.ceilingReached).toBe(true);
      expect(cap110.suggestedTargetKg).toBeLessThanOrEqual(60);
    });

    it('prevents session addedWeightKg from bleeding onto bodyweight or unrelated strength blocks', () => {
      const nordicTarget = {
        id: 'nordic_posterior_chain',
        category: 'general_strength',
        domain: 'strength',
      };
      const tuesdayLog1: WorkoutLogEntry = {
        id: 'tue1',
        loggedAt: '2026-12-01T18:00:00Z',
        sessionTitle: 'Martes Fuerza',
        durationMinutes: 60,
        rpe: 7.5,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        addedWeightKg: 30.5,
        loadUsed: '+30.5 kg',
        exerciseEntries: [
          { exerciseId: 'weighted_pullups_max', title: 'Weighted Pull-ups', completed: true, loadUsed: '+30.5 kg' },
          { exerciseId: 'nordic_posterior_chain', title: 'Nordic Curls', completed: true },
        ],
      };
      const tuesdayLog2: WorkoutLogEntry = {
        ...tuesdayLog1,
        id: 'tue2',
        loggedAt: '2026-12-08T18:00:00Z',
      };
      const nordicAdvice = computeLiveProgressionAdvice(nordicTarget, [tuesdayLog1, tuesdayLog2], 68);
      expect(nordicAdvice.lastLoadUsed).toBeUndefined();
      expect(nordicAdvice.suggestedTargetKg).toBeUndefined();
      expect(nordicAdvice.deltaSummary).not.toContain('30.5');
      expect(nordicAdvice.deltaSummary).not.toContain('33');
    });

    it('fires rotate_stimulus at >= 10 logged finger/hangboard sessions (book_02 p. 146) and renders violet badge classes', () => {
      const baseDateMs = Date.parse('2026-10-01T18:00:00Z');
      const dayMs = 24 * 60 * 60 * 1000;
      const tenCleanLogs: WorkoutLogEntry[] = Array.from({ length: 10 }, (_, idx) => ({
        id: `rot_${idx + 1}`,
        loggedAt: new Date(baseDateMs + idx * 3 * dayMs).toISOString(),
        exerciseId: 'max_hang_7_10s',
        sessionTitle: 'MAW 18mm',
        durationMinutes: 20,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        loadUsed: '+18 kg',
      }));
      const evalNow = baseDateMs + 30 * dayMs;

      // 9 sessions should still progress normally (not yet at 10-session threshold)
      const atNine = computeLiveProgressionAdvice(maxHangBlock, tenCleanLogs.slice(0, 9), 68, evalNow);
      expect(atNine.action).toBe('progress');

      // 10 sessions triggers rotate_stimulus (MAW -> MED / grip rotation)
      const atTen = computeLiveProgressionAdvice(maxHangBlock, tenCleanLogs, 68, evalNow);
      expect(atTen.action).toBe('rotate_stimulus');
      expect(atTen.rotationRecommended).toBe(true);
      expect(atTen.sessionCount).toBe(10);
      expect(atTen.badgeLabel).toBe('Rotar estímulo (10 ses.)');
      expect(atTen.deltaSummary).toContain('MED');
      expect(getProgressionBadgeClasses('rotate_stimulus')).toContain('violet');

      // Acute clinical pain on session 10 still overrides rotation with deload
      const painfulTen = tenCleanLogs.map((l, idx) =>
        idx === 9 ? { ...l, fingerPain: 3 } : l
      );
      const acutePain = computeLiveProgressionAdvice(maxHangBlock, painfulTen, 68, evalNow);
      expect(acutePain.action).toBe('deload');
    });

    it('expires stale deload signals older than 21 days so resolved niggles do not freeze progression', () => {
      const painfulLog: WorkoutLogEntry = {
        id: 'stale_pain_1',
        loggedAt: '2026-10-15T18:00:00Z',
        exerciseId: 'max_hang_7_10s',
        sessionTitle: 'MAW 18mm',
        durationMinutes: 20,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 3,
        elbowPain: 0,
        painBackToBaseline24h: false,
        loadUsed: '+18 kg',
      };

      // 10 days later (<= 21 days): deload is still active
      const activeDeload = computeLiveProgressionAdvice(
        maxHangBlock,
        [painfulLog],
        68,
        Date.parse('2026-10-25T18:00:00Z')
      );
      expect(activeDeload.action).toBe('deload');

      // 25 days later (> 21 days): stale deload expires to maintain/re-acclimatize
      const expiredDeload = computeLiveProgressionAdvice(
        maxHangBlock,
        [painfulLog],
        68,
        Date.parse('2026-11-09T18:00:00Z')
      );
      expect(expiredDeload.action).toBe('maintain');
      expect(expiredDeload.deloadExpired).toBe(true);
      expect(expiredDeload.reacclimatizationPending).toBe(true);
    });

    it('enforces 2-session re-acclimatization (maintain) after a hiatus > 14 days before allowing +kg progression', () => {
      const preHiatus1: WorkoutLogEntry = {
        id: 'hi_1',
        loggedAt: '2026-10-01T18:00:00Z',
        exerciseId: 'max_hang_7_10s',
        sessionTitle: 'MAW 18mm',
        durationMinutes: 20,
        rpe: 8,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        loadUsed: '+18 kg',
      };
      const preHiatus2: WorkoutLogEntry = {
        ...preHiatus1,
        id: 'hi_2',
        loggedAt: '2026-10-05T18:00:00Z',
      };

      // 20 days after last session (> 14 d hiatus): blocks +kg progression (0/2 re-acclimatization)
      const returningZero = computeLiveProgressionAdvice(
        maxHangBlock,
        [preHiatus1, preHiatus2],
        68,
        Date.parse('2026-10-25T18:00:00Z')
      );
      expect(returningZero.action).toBe('maintain');
      expect(returningZero.reacclimatizationPending).toBe(true);

      // 1st clean return session after 20-day gap: still requires 2nd re-acclimatization session (1/2)
      const returnSession1: WorkoutLogEntry = {
        ...preHiatus1,
        id: 'hi_ret_1',
        loggedAt: '2026-10-25T18:00:00Z',
      };
      const afterFirstReturn = computeLiveProgressionAdvice(
        maxHangBlock,
        [preHiatus1, preHiatus2, returnSession1],
        68,
        Date.parse('2026-10-27T18:00:00Z')
      );
      expect(afterFirstReturn.action).toBe('maintain');
      expect(afterFirstReturn.reacclimatizationPending).toBe(true);

      // 2nd clean return session 3 days later: 2-session re-acclimatization complete -> unlocks +kg progression
      const returnSession2: WorkoutLogEntry = {
        ...preHiatus1,
        id: 'hi_ret_2',
        loggedAt: '2026-10-28T18:00:00Z',
      };
      const afterSecondReturn = computeLiveProgressionAdvice(
        maxHangBlock,
        [preHiatus1, preHiatus2, returnSession1, returnSession2],
        68,
        Date.parse('2026-10-29T18:00:00Z')
      );
      expect(afterSecondReturn.action).toBe('progress');
      expect(afterSecondReturn.suggestedTargetKg).toBe(19.5);
    });
  });

  describe('4. ACWR Cold-Start Fix & Strict Calendar Windows', () => {
    it('keeps Week 1-3 at 100% adherence optimal (never 4.00 or 2.03 spike) and enforces strict < 7d window', () => {
      const makeLog = (id: string, iso: string, mins: number, rpe: number): WorkoutLogEntry => ({
        id,
        loggedAt: iso,
        sessionTitle: 'Sesión Plan',
        durationMinutes: mins,
        rpe,
        fingerPain: 0,
        elbowPain: 0,
      });

      // Week 1: Mon-Thu (~3120 sRPE total) evaluated on Sunday
      const w1Logs = [
        makeLog('w1_1', '2026-12-07T18:00:00Z', 100, 7.5),
        makeLog('w1_2', '2026-12-08T18:00:00Z', 100, 7.5),
        makeLog('w1_3', '2026-12-09T18:00:00Z', 110, 8.0),
        makeLog('w1_4', '2026-12-10T18:00:00Z', 100, 7.4),
      ];
      const w1Acwr = computeAcwrMetrics(w1Logs, Date.parse('2026-12-13T20:00:00Z'));
      expect(w1Acwr.status).toBe('optimal');
      expect(w1Acwr.ratio).toBe(1);

      // Week 2: same consistent load evaluated on W2 Sunday
      const w2Logs = [
        ...w1Logs,
        makeLog('w2_1', '2026-12-14T18:00:00Z', 105, 7.5),
        makeLog('w2_2', '2026-12-15T18:00:00Z', 105, 7.5),
        makeLog('w2_3', '2026-12-16T18:00:00Z', 110, 8.0),
        makeLog('w2_4', '2026-12-17T18:00:00Z', 100, 7.5),
      ];
      const w2Acwr = computeAcwrMetrics(w2Logs, Date.parse('2026-12-20T20:00:00Z'));
      expect(w2Acwr.status).toBe('optimal');
      expect(w2Acwr.ratio!).toBeGreaterThanOrEqual(0.95);
      expect(w2Acwr.ratio!).toBeLessThanOrEqual(1.1);

      // Week 3: 3 consistent weeks (~2444 avg) evaluated on W3 Sunday (spanDays = 20.2 < 21)
      // Must divide by 3 (never 4 -> which would falsely inflate ratio to ~1.38!)
      const w3Logs = [
        ...w2Logs,
        makeLog('w3_1', '2026-12-21T18:00:00Z', 105, 7.5),
        makeLog('w3_2', '2026-12-22T18:00:00Z', 105, 7.5),
        makeLog('w3_3', '2026-12-23T18:00:00Z', 110, 8.0),
        makeLog('w3_4', '2026-12-24T18:00:00Z', 105, 7.5),
      ];
      const w3Acwr = computeAcwrMetrics(w3Logs, Date.parse('2026-12-27T22:48:00Z')); // spanDays = 20.2
      const w3Total = w3Logs.reduce((acc, l) => acc + Math.round(l.durationMinutes * l.rpe), 0);
      expect(w3Acwr.chronicWeeklyAvg).toBe(Math.round(w3Total / 3));
      expect(w3Acwr.status).toBe('optimal');
      expect(w3Acwr.ratio!).toBeGreaterThanOrEqual(0.95);
      expect(w3Acwr.ratio!).toBeLessThanOrEqual(1.1);

      // Strict < 7d boundary test: log at exact 7.0 days ago MUST NOT be counted in acute7dLoad
      const exactBoundaryLogs = [
        makeLog('b_old', '2026-12-01T18:00:00Z', 100, 8), // exact 7.0 days before now -> excluded from <7d
        makeLog('b_new', '2026-12-08T18:00:00Z', 100, 8), // 0 days before now -> included
      ];
      const boundary = computeAcwrMetrics(exactBoundaryLogs, Date.parse('2026-12-08T18:00:00Z'));
      expect(boundary.acute7dLoad).toBe(800);
    });
  });

  describe('5. Pyramid 12-Month Rolling Window & UX Hardening', () => {
    it('excludes stale multi-year sends by default (windowMonths = 12) in diagnosePyramid()', () => {
      const sends: ClimbingSendEntry[] = [
        {
          id: 'stale_8a',
          sentAt: '2024-06-15T12:00:00Z',
          date: '2024-06-15',
          discipline: 'route',
          grade: '8a',
          style: 'redpoint',
          terrainStyle: 'overhang',
          attempts: 8,
          environment: 'outdoor',
        },
        {
          id: 'recent_7a',
          sentAt: '2026-11-20T12:00:00Z',
          date: '2026-11-20',
          discipline: 'route',
          grade: '7a',
          style: 'redpoint',
          terrainStyle: 'vertical',
          attempts: 2,
          environment: 'outdoor',
        },
      ];

      const diag = diagnosePyramid(sends, 'route', undefined, 12, Date.parse('2026-12-07T12:00:00Z'));
      expect(diag.topGrade).toBe('7a');
      expect(diag.totalSends).toBe(1);
    });

    it('formats bidirectional LAN sync summary with both uploaded and downloaded counts and strips backticks in modals', () => {
      const msg = formatBidirectionalLanSyncSummary(
        { logs: 4, sends: 8, checkins: 1 },
        { addedLogs: 2, addedSends: 3, addedCheckins: 1, updatedPlan: true }
      );
      expect(msg).toContain('Subidos al PC: 4 logs · 8 encadenes · 1 check-ins');
      expect(msg).toContain('Recibidos: +2 / +3 / +1');
      expect(msg).toContain('Plan Maestro actualizado');

      const syncModalSrc = fs.readFileSync(
        path.join(MOBILE_ROOT, 'src', 'components', 'CoachSyncModal.tsx'),
        'utf8'
      );
      expect(syncModalSrc).not.toContain('(`coach-sync-bundle.json`)');

      const checkInSrc = fs.readFileSync(
        path.join(MOBILE_ROOT, 'src', 'components', 'WeeklyCheckInModal.tsx'),
        'utf8'
      );
      expect(checkInSrc).not.toContain('`coach-sync-bundle.json`');

      const logModalSrc = fs.readFileSync(
        path.join(MOBILE_ROOT, 'src', 'components', 'WorkoutLogModal.tsx'),
        'utf8'
      );
      expect(logModalSrc).toContain('sticky bottom-0');
      expect(logModalSrc).toContain('Dolor hombro');
      expect(logModalSrc).toContain('Lastre rápido (+kg)');
    });
  });
});

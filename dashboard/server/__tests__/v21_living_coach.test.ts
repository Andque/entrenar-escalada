import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computeTrainingAnalytics } from '../analytics.js';
import { createApp } from '../index.js';
import { generateDraftPlan } from '../planDraft.js';
import { computeProgressionReport, computeProtocolProgression } from '../progression.js';
import { computePyramidDiagnostics, diagnoseDisciplinePyramid } from '../pyramidDiagnostics.js';
import { loadLibrary } from '../storage.js';
import {
  ClimberProfileSchema,
  ClimbingSendEntrySchema,
  SessionLogSchema,
  WeeklyCheckInSchema,
  type ClimbingSendEntry,
  type SessionLog,
  type WeeklyCheckIn,
} from '../types.js';

describe('Live Session-to-Session Progression Engine (progression.ts)', () => {
  const fingerProto = {
    id: 'max_hang_7_10s',
    name: 'Max Hangs 20mm (7–10s)',
    category: 'finger_max',
    domain: 'climbing' as const,
  };

  const pullProto = {
    id: 'weighted_pullups_vl20',
    name: 'Dominadas Lastradas VL20',
    category: 'pull_max',
    domain: 'strength' as const,
  };

  const wallProto = {
    id: 'limit_bouldering',
    name: 'Bloque al Límite',
    category: 'power_boulder',
    domain: 'climbing' as const,
  };

  it('returns baseline when no prior logs exist', () => {
    const res = computeProtocolProgression(fingerProto, []);
    expect(res.action).toBe('baseline');
    expect(res.sampleCount).toBe(0);
    expect(res.citations.some((c) => c.sourceId === 'book_04_science_of_climbing')).toBe(true);
  });

  it('enforces 2-session consolidation and then triggers progress (+1.5 kg on fingers -> +18 kg from 16.5 kg, +2.5 kg on pull, +1 step on wall)', () => {
    const fingerLog1: SessionLog = SessionLogSchema.parse({
      id: 'log_f1',
      planId: 'plan_1',
      sessionId: 'w1_d1',
      weekNumber: 1,
      loggedAt: '2026-12-01T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 80,
      rpe: 8,
      addedWeightKg: 16.5,
      edgeSizeMm: 20,
      fingerPain: 1,
      elbowPain: 0,
      shoulderPain: 0,
      sessionGrade: 'B',
    });
    const fingerLog2: SessionLog = SessionLogSchema.parse({
      ...fingerLog1,
      id: 'log_f2',
      weekNumber: 2,
      loggedAt: '2026-12-04T18:00:00Z',
    });

    // 1st clean session at +16.5 kg -> maintain (consolidating 1/2)
    const firstSug = computeProtocolProgression(fingerProto, [fingerLog1]);
    expect(firstSug.action).toBe('maintain');
    expect(firstSug.recommendedLoadKg).toBe(16.5);
    expect(firstSug.consolidationNote).toMatch(/Feehally|López/i);

    // 2nd consecutive clean session at +16.5 kg -> progress (+1.5 kg -> +18 kg)
    const fingerSug = computeProtocolProgression(fingerProto, [fingerLog1, fingerLog2]);
    expect(fingerSug.action).toBe('progress');
    expect(fingerSug.recommendedLoadKg).toBe(18);
    expect(fingerSug.badgeLabel).toContain('+18 kg');
    expect(fingerSug.consolidationNote).toMatch(/Feehally|López/i);
    expect(fingerSug.citations.some((c) => c.sourceId === 'book_02_beastmaking' && c.pages === '131')).toBe(true);
    expect(fingerSug.citations.some((c) => c.sourceId === 'book_04_science_of_climbing' && c.pages === '31')).toBe(true);

    const pullLog1: SessionLog = SessionLogSchema.parse({
      id: 'log_p1',
      planId: 'plan_1',
      sessionId: 'w1_d2',
      weekNumber: 1,
      loggedAt: '2026-12-02T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 60,
      rpe: 7.5,
      addedWeightKg: 20,
      fingerPain: 0,
      elbowPain: 0,
      shoulderPain: 0,
    });
    const pullLog2: SessionLog = SessionLogSchema.parse({
      ...pullLog1,
      id: 'log_p2',
      weekNumber: 2,
      loggedAt: '2026-12-05T18:00:00Z',
    });
    const pullSug = computeProtocolProgression(pullProto, [pullLog1, pullLog2]);
    expect(pullSug.action).toBe('progress');
    expect(pullSug.recommendedLoadKg).toBe(22.5);
    expect(pullSug.badgeLabel).toContain('+2.5 kg');

    const wallSug = computeProtocolProgression(wallProto, [pullLog1, pullLog2]);
    expect(wallSug.action).toBe('progress');
    expect(wallSug.deltaSummary).toContain('+1');
  });

  it('triggers maintain when RPE is 9–9.5 with no pain', () => {
    const hardLog: SessionLog = SessionLogSchema.parse({
      id: 'log_m1',
      planId: 'plan_1',
      sessionId: 'w1_d1',
      weekNumber: 1,
      loggedAt: '2026-12-03T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 85,
      rpe: 9.5,
      addedWeightKg: 17,
      fingerPain: 0,
      elbowPain: 0,
      shoulderPain: 0,
      sessionGrade: 'B',
    });

    const sug = computeProtocolProgression(fingerProto, [hardLog]);
    expect(sug.action).toBe('maintain');
    expect(sug.recommendedLoadKg).toBe(17);
    expect(sug.badgeLabel).toContain('Mantener');
  });

  it('triggers deload (-2.5 kg) on pain >= 3, painBackToBaseline24h === false, or sessionGrade D/F', () => {
    const painLog: SessionLog = SessionLogSchema.parse({
      id: 'log_d1',
      planId: 'plan_1',
      sessionId: 'w1_d1',
      weekNumber: 1,
      loggedAt: '2026-12-04T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 75,
      rpe: 7,
      addedWeightKg: 17,
      fingerPain: 3,
      elbowPain: 0,
      shoulderPain: 0,
    });
    const painSug = computeProtocolProgression(fingerProto, [painLog]);
    expect(painSug.action).toBe('deload');
    expect(painSug.recommendedLoadKg).toBe(14.5);
    expect(painSug.citations.some((c) => c.sourceId === 'book_01_climbing_bible_technical' && c.pages.includes('534'))).toBe(true);
    expect(painSug.citations.some((c) => c.sourceId === 'book_07_new_alpinism' && c.pages.includes('267'))).toBe(true);

    const rule24hLog: SessionLog = SessionLogSchema.parse({
      ...painLog,
      id: 'log_d2',
      fingerPain: 1,
      painBackToBaseline24h: false,
    });
    expect(computeProtocolProgression(fingerProto, [rule24hLog]).action).toBe('deload');

    const gradeFLog: SessionLog = SessionLogSchema.parse({
      ...painLog,
      id: 'log_d3',
      fingerPain: 0,
      painBackToBaseline24h: true,
      sessionGrade: 'F',
    });
    expect(computeProtocolProgression(fingerProto, [gradeFLog]).action).toBe('deload');
  });

  it('computes per-protocol and per-session-block progression across a real generated plan (warmups stay routine)', () => {
    const { protocolos, reglasLesiones } = loadLibrary();
    const profile = ClimberProfileSchema.parse({
      name: 'Escalador Progresión',
      currentRouteGrade: '7b',
      currentBoulderGrade: '7A',
      goalType: 'sport_lead',
      daysPerWeek: 4,
      minutesPerSession: 90,
      yearsClimbing: 5,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    });
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    const firstSession = plan.microcycles[0].sessions[0];
    const warmupBlock = firstSession.blocks[0];
    const mainBlock =
      firstSession.blocks.find((b) => !['warmup', 'technique_drill', 'antagonist_prehab', 'mobility_flexibility'].includes(b.category)) ??
      firstSession.blocks[1];

    const logs: SessionLog[] = [
      SessionLogSchema.parse({
        id: 'log_plan_1',
        planId: plan.id,
        sessionId: firstSession.id,
        weekNumber: 1,
        loggedAt: '2026-12-01T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 90,
        rpe: 8,
        addedWeightKg: 14,
        fingerPain: 0,
        sessionGrade: 'A',
      }),
      SessionLogSchema.parse({
        id: 'log_plan_2',
        planId: plan.id,
        sessionId: firstSession.id,
        weekNumber: 1,
        loggedAt: '2026-12-05T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 90,
        rpe: 8,
        addedWeightKg: 14,
        fingerPain: 0,
        sessionGrade: 'A',
      }),
    ];

    const report = computeProgressionReport(plan, logs, protocolos);
    expect(report.byProtocol[warmupBlock.protocolId]?.action).toBe('routine');
    expect(report.byProtocol[mainBlock.protocolId]?.action).toBe('progress');
    expect(report.bySessionBlock[`${firstSession.id}::${mainBlock.protocolId}`]?.action).toBe('progress');
    expect(report.summary.progressCount).toBeGreaterThanOrEqual(1);
    expect(report.summary.routineCount).toBeGreaterThanOrEqual(1);
  });
});

describe('1-2-4-8 Pyramid Diagnostics Engine (pyramidDiagnostics.ts)', () => {
  const mkSend = (
    id: string,
    grade: string,
    style: ClimbingSendEntry['style'],
    terrainStyle: ClimbingSendEntry['terrainStyle'] = 'vertical',
    discipline: ClimbingSendEntry['discipline'] = 'route'
  ): ClimbingSendEntry =>
    ClimbingSendEntrySchema.parse({
      id,
      date: '2026-11-20',
      discipline,
      grade,
      style,
      terrainStyle,
    });

  it('detects narrow_base when top grade has minimal sub-max pyramid volume', () => {
    const sends = [
      mkSend('s1', '7b', 'redpoint', 'overhang'),
      mkSend('s2', '7a', 'flash', 'vertical'),
      mkSend('s3', '6c+', 'redpoint', 'slab'),
    ];
    const diag = diagnoseDisciplinePyramid(sends, 'route', 'french');
    expect(diag.bottleneck).toBe('narrow_base');
    expect(diag.topGrade).toBe('7b');
    expect(diag.tiers.length).toBe(4);
    expect(diag.tiers.map((t) => t.targetCount)).toEqual([1, 2, 4, 8]);
    expect(diag.baseCompletionPct).toBeLessThan(55);
  });

  it('detects flat_ceiling when top grade has >=3 sends and base 1-2-4-8 is solid', () => {
    const sends = [
      mkSend('t1', '7a', 'redpoint', 'overhang'),
      mkSend('t2', '7a', 'redpoint', 'vertical'),
      mkSend('t3', '7a', 'redpoint', 'slab'),
      mkSend('m1_1', '6c+', 'flash', 'dynamic'),
      mkSend('m1_2', '6c+', 'redpoint', 'overhang'),
      mkSend('m1_3', '6c+', 'redpoint', 'vertical'),
      mkSend('m2_1', '6c', 'onsight', 'slab'),
      mkSend('m2_2', '6c', 'onsight', 'vertical'),
      mkSend('m2_3', '6c', 'flash', 'overhang'),
      mkSend('m2_4', '6c', 'flash', 'dynamic'),
      mkSend('m3_1', '6b+', 'onsight', 'mixed'),
      mkSend('m3_2', '6b+', 'onsight', 'slab'),
      mkSend('m3_3', '6b+', 'onsight', 'vertical'),
      mkSend('m3_4', '6b+', 'onsight', 'overhang'),
      mkSend('m3_5', '6b+', 'onsight', 'dynamic'),
      mkSend('m3_6', '6b+', 'onsight', 'vertical'),
      mkSend('m3_7', '6b+', 'onsight', 'slab'),
      mkSend('m3_8', '6b+', 'onsight', 'overhang'),
    ];
    const diag = diagnoseDisciplinePyramid(sends, 'route', 'french');
    expect(diag.bottleneck).toBe('flat_ceiling');
    expect(diag.baseCompletionPct).toBe(100);
    expect(diag.recommendations[0].title).toContain('7a+');
  });

  it('detects onsight_mental_gap when onsight vs redpoint gap >= 3 grades', () => {
    const sends = [
      mkSend('r1', '7b+', 'redpoint', 'overhang'),
      mkSend('r2', '7b', 'redpoint', 'vertical'),
      mkSend('r3', '7b', 'redpoint', 'slab'),
      mkSend('r4', '7a+', 'redpoint', 'dynamic'),
      mkSend('r5', '7a+', 'redpoint', 'overhang'),
      mkSend('r6', '7a+', 'redpoint', 'vertical'),
      mkSend('r7', '7a+', 'redpoint', 'slab'),
      mkSend('o1', '6c', 'onsight', 'vertical'),
      mkSend('o2', '6c', 'onsight', 'slab'),
    ];
    const diag = diagnoseDisciplinePyramid(sends, 'route', 'french');
    expect(diag.onsightVsRedpointGap).toBeGreaterThanOrEqual(3);
    expect(diag.onsightMentalFlag).toBe(true);
    expect(diag.bottleneck).toBe('onsight_mental_gap');
    expect(diag.recommendations[0].citations.some((c) => c.sourceId === 'book_06_rock_warriors_way')).toBe(true);
  });

  it('detects style_asymmetry when sends concentrate heavily in one terrain style', () => {
    const sends = [
      mkSend('a1', '7a', 'redpoint', 'overhang'),
      mkSend('a2', '6c+', 'redpoint', 'overhang'),
      mkSend('a3', '6c+', 'flash', 'overhang'),
      mkSend('a4', '6c', 'onsight', 'overhang'),
      mkSend('a5', '6c', 'onsight', 'overhang'),
      mkSend('a6', '6c', 'onsight', 'overhang'),
      mkSend('a7', '6c', 'onsight', 'overhang'),
      mkSend('a8', '6b+', 'onsight', 'overhang'),
      mkSend('a9', '6b+', 'onsight', 'overhang'),
      mkSend('a10', '6b+', 'onsight', 'overhang'),
      mkSend('a11', '6b+', 'onsight', 'overhang'),
    ];
    const diag = diagnoseDisciplinePyramid(sends, 'route', 'french');
    expect(diag.bottleneck).toBe('style_asymmetry');
    expect(diag.underrepresentedStyles).toContain('slab');
    expect(diag.underrepresentedStyles).toContain('vertical');
    expect(diag.recommendations[0].citations.some((c) => c.sourceId === 'book_03_climbing_bible_practical')).toBe(true);
  });

  it('diagnoses route and boulder pyramids independently', () => {
    const sends = [
      mkSend('r1', '7a', 'redpoint', 'vertical', 'route'),
      mkSend('r2', '6c', 'flash', 'slab', 'route'),
      mkSend('r3', '6b+', 'onsight', 'overhang', 'route'),
      mkSend('b1', '7A', 'redpoint', 'overhang', 'boulder'),
    ];
    const report = computePyramidDiagnostics(sends, {
      routeScale: 'french',
      boulderScale: 'font',
      primaryDiscipline: 'sport_lead',
    });
    expect(report.route.totalSends).toBe(3);
    expect(report.boulder.totalSends).toBe(1);
    expect(report.boulder.bottleneck).toBe('insufficient_data');
    expect(report.primaryDiscipline).toBe('route');
  });
});

describe('Check-In Clinical Flags in Analytics', () => {
  it('raises skin, fatigue A-F, pain24h, and COROS low recovery clinical flags', () => {
    const { protocolos, reglasLesiones } = loadLibrary();
    const profile = ClimberProfileSchema.parse({
      name: 'Escalador Check-In',
      currentRouteGrade: '7a',
      currentBoulderGrade: '6C',
      goalType: 'sport_lead',
      daysPerWeek: 4,
      minutesPerSession: 90,
      yearsClimbing: 4,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    });
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    const checkins: WeeklyCheckIn[] = [
      WeeklyCheckInSchema.parse({
        id: 'ci_w1',
        weekNumber: 1,
        recordedAt: '2026-12-06T20:00:00Z',
        overallGradeAF: 'D',
        sleepAvgHours: 6,
        stressLevel1to5: 4,
        skinCondition1to5: 2,
        pain24hIssues: true,
        persistentPainNotes: 'Molestia A2 anular >24h',
        corosMetrics: {
          recoveryPct: 38,
          avgSleepHours: 5.9,
          avgOvernightHrvMs: 42,
          restingHrBpm: 61,
        },
      }),
    ];

    const analytics = computeTrainingAnalytics(plan, profile, [], [], {
      sends: [],
      checkins,
      protocolos,
    });
    const ids = analytics.clinicalFlags.map((f) => f.id);
    expect(ids).toContain('checkin_skin_alert');
    expect(ids).toContain('checkin_fatigue_af_alert');
    expect(ids).toContain('checkin_pain_24h_alert');
    expect(ids).toContain('checkin_coros_recovery_alert');
    expect(analytics.latestCheckIn?.id).toBe('ci_w1');
  });
});

describe('Coach Sync v2.1 API E2E (CORS, Sends, Check-Ins, Progression, Idempotent Bundle Merge)', () => {
  let tmpDir = '';
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-v21-e2e-'));
    process.env.CLIMBING_TRAINING_DIR = tmpDir;
    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    delete process.env.CLIMBING_TRAINING_DIR;
    if (tmpDir && fs.existsSync(tmpDir)) {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('serves CORS headers, persists sends & check-ins, computes progression, and merges sync bundles idempotently', async () => {
    // 1. CORS headers check
    const optionsRes = await fetch(`${baseUrl}/api/sync/bundle`, {
      method: 'OPTIONS',
      headers: { Origin: 'http://192.168.1.99:5173' },
    });
    expect(optionsRes.headers.get('access-control-allow-origin')).toBe('*');

    // 2. POST /api/sends & GET /api/sends
    const send1Res = await fetch(`${baseUrl}/api/sends`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'local_send_1',
        date: '2026-12-01',
        discipline: 'route',
        grade: '7b',
        style: 'redpoint',
        terrainStyle: 'overhang',
        routeName: 'La Clásica',
        cragOrGym: 'Chulilla',
        attempts: 4,
      }),
    });
    expect(send1Res.status).toBe(201);
    const send1Json = await send1Res.json();
    expect(send1Json.sends.length).toBe(1);
    expect(send1Json.pyramidDiagnostics.route.topGrade).toBe('7b');

    const getSendsRes = await fetch(`${baseUrl}/api/sends`);
    expect(getSendsRes.status).toBe(200);
    expect((await getSendsRes.json()).sends.length).toBe(1);

    // 3. POST /api/checkins & GET /api/checkins
    const ciRes = await fetch(`${baseUrl}/api/checkins`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        id: 'local_ci_1',
        weekNumber: 1,
        recordedAt: '2026-12-01T20:00:00.000Z',
        overallGradeAF: 'B',
        sleepAvgHours: 7.5,
        stressLevel1to5: 2,
        skinCondition1to5: 4,
        pain24hIssues: false,
        keySendOrCrux: '7b en 4 pegues',
        videoClips: [
          {
            label: 'Proyecto crux',
            clipType: 'project',
            pathOrUrl: 'videos/w1_project.mp4',
            focusQuestion: '¿Posición de talón en el paso clave?',
          },
        ],
      }),
    });
    expect(ciRes.status).toBe(201);
    const ciJson = await ciRes.json();
    expect(ciJson.latestCheckIn.id).toBe('local_ci_1');

    // 4. GET /api/sync/bundle
    const bundleRes = await fetch(`${baseUrl}/api/sync/bundle`);
    expect(bundleRes.status).toBe(200);
    const initialBundle = await bundleRes.json();
    expect(initialBundle.schemaVersion).toBe(2);
    expect(initialBundle.bundleVersion).toBe('2.1');
    expect(initialBundle.source).toBe('dashboard');
    expect(initialBundle.sends.length).toBe(1);
    expect(initialBundle.checkins.length).toBe(1);

    // 5. POST /api/sync/bundle (incoming mobile bundle with new records)
    const firstSessionId = initialBundle.plan.microcycles[0].sessions[0].id;
    const incomingMobileBundle = {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-12-07T09:00:00.000Z',
      source: 'mobile-app',
      logs: [
        {
          id: 'mobile_log_1',
          planId: initialBundle.plan.id,
          sessionId: firstSessionId,
          sessionType: 'climbing',
          weekNumber: 1,
          loggedAt: '2026-12-06T17:00:00.000Z',
          status: 'completed',
          actualDurationMinutes: 85,
          rpe: 8,
          addedWeightKg: 16.5,
          edgeSizeMm: 20,
          fingerPain: 0,
          elbowPain: 0,
          shoulderPain: 0,
          sessionGrade: 'B',
        },
      ],
      sends: [
        {
          id: 'mobile_send_2',
          date: '2026-12-05',
          discipline: 'route',
          grade: '7a',
          style: 'flash',
          terrainStyle: 'vertical',
        },
        {
          id: 'mobile_send_3',
          date: '2026-12-06',
          discipline: 'route',
          grade: '6c+',
          style: 'onsight',
          terrainStyle: 'slab',
        },
      ],
      checkins: [
        {
          id: 'mobile_ci_2',
          weekNumber: 2,
          recordedAt: '2026-12-07T08:30:00.000Z',
          overallGradeAF: 'D',
          skinCondition1to5: 2,
          pain24hIssues: true,
          corosMetrics: { recoveryPct: 44, avgSleepHours: 6.1 },
        },
      ],
      benchmarks: [
        {
          id: 'mobile_bm_1',
          profileId: 'personal',
          recordedAt: '2026-12-06',
          testType: 'max_hang_20mm_7s_pct_bw',
          value: 138,
          unit: '%PC',
        },
      ],
    };

    const merge1Res = await fetch(`${baseUrl}/api/sync/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(incomingMobileBundle),
    });
    expect(merge1Res.status).toBe(200);
    const merge1 = await merge1Res.json();
    expect(merge1.merged).toBe(true);
    expect(merge1.counts.logs.added).toBe(1);
    expect(merge1.counts.sends.added).toBe(2);
    expect(merge1.counts.sends.total).toBe(3); // preserved local_send_1!
    expect(merge1.counts.checkins.added).toBe(1);
    expect(merge1.counts.checkins.total).toBe(2); // preserved local_ci_1!
    expect(merge1.counts.benchmarks.added).toBe(1);

    // 6. Re-posting the exact same bundle MUST be 100% idempotent
    const merge2Res = await fetch(`${baseUrl}/api/sync/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(incomingMobileBundle),
    });
    expect(merge2Res.status).toBe(200);
    const merge2 = await merge2Res.json();
    expect(merge2.counts.logs.added).toBe(0);
    expect(merge2.counts.logs.updated).toBe(0);
    expect(merge2.counts.sends.added).toBe(0);
    expect(merge2.counts.sends.updated).toBe(0);
    expect(merge2.counts.sends.total).toBe(3);
    expect(merge2.counts.checkins.added).toBe(0);
    expect(merge2.counts.checkins.updated).toBe(0);
    expect(merge2.counts.checkins.total).toBe(2);
    expect(merge2.counts.benchmarks.added).toBe(0);
    expect(merge2.counts.benchmarks.updated).toBe(0);

    // 7. GET /api/progression reflects the synced log (1 clean session -> maintain/consolidating 1/2)
    const progRes = await fetch(`${baseUrl}/api/progression`);
    expect(progRes.status).toBe(200);
    const progJson = await progRes.json();
    expect(progJson.summary.maintainCount + progJson.summary.progressCount).toBeGreaterThanOrEqual(1);

    // 8. GET /api/state includes pyramidDiagnostics, progressionByProtocol, latestCheckIn & check-in clinical flags
    const stateRes = await fetch(`${baseUrl}/api/state`);
    expect(stateRes.status).toBe(200);
    const state = await stateRes.json();
    expect(state.sends.length).toBe(3);
    expect(state.checkins.length).toBe(2);
    expect(state.latestCheckIn.id).toBe('mobile_ci_2');
    expect(state.pyramidDiagnostics.route.totalSends).toBe(3);
    expect(state.pyramidDiagnostics.route.bottleneck).toBe('narrow_base');
    expect(Object.keys(state.progressionByProtocol).length).toBeGreaterThan(0);
    const flagIds = state.analytics.clinicalFlags.map((f: { id: string }) => f.id);
    expect(flagIds).toContain('checkin_skin_alert');
    expect(flagIds).toContain('checkin_fatigue_af_alert');
    expect(flagIds).toContain('checkin_pain_24h_alert');
    expect(flagIds).toContain('checkin_coros_recovery_alert');
  });

  it('safely skips partial/non-v2 profile & unrecognized mobile benchmarks and enforces newest-timestamp-wins on id collisions', async () => {
    // Send a bundle containing a partial non-v2 mobile profile, an unrecognized mobile benchmark key,
    // a valid canonical benchmark, an OLDER collision on mobile_log_1 / local_send_1 / mobile_ci_2,
    // and a NEWER collision on mobile_bm_1.
    const partialAndCollisionBundle = {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-12-07T10:00:00.000Z',
      source: 'mobile-app',
      profile: {
        // Partial non-v2 mobile profile (missing name, goalType, daysPerWeek, etc.)
        bodyWeightKg: 70,
        externalLoad: { otherSports: ['bici'] },
      },
      benchmarks: [
        {
          id: 'mobile_non_canonical_1',
          recordedAt: '2026-12-06',
          testType: 'pullups2RMKg', // non-canonical mobile key -> must be safely skipped
          value: 25,
          unit: 'kg',
        },
        {
          id: 'mobile_bm_1', // collision with newer timestamp -> must win and update value 138 -> 142
          profileId: 'personal',
          recordedAt: '2026-12-07',
          testType: 'max_hang_20mm_7s_pct_bw',
          value: 142,
          unit: '%PC',
        },
      ],
      logs: [
        {
          id: 'mobile_log_1', // collision with OLDER timestamp than 2026-12-06T17:00:00Z -> must NOT overwrite!
          sessionId: 'w1_d1',
          sessionType: 'climbing',
          weekNumber: 1,
          loggedAt: '2026-12-05T10:00:00.000Z',
          status: 'partial',
          actualDurationMinutes: 20,
          rpe: 3,
          addedWeightKg: 5,
          fingerPain: 0,
        },
      ],
      sends: [
        {
          id: 'local_send_1', // collision with OLDER date than 2026-12-01 -> must NOT overwrite grade 7b!
          date: '2026-11-28',
          discipline: 'route',
          grade: '6a',
          style: 'onsight',
          terrainStyle: 'slab',
        },
      ],
      checkins: [
        {
          id: 'mobile_ci_2', // collision with OLDER recordedAt than 2026-12-07T08:30:00Z -> must NOT overwrite grade D!
          weekNumber: 2,
          recordedAt: '2026-12-06T20:00:00.000Z',
          overallGradeAF: 'A',
          skinCondition1to5: 5,
          pain24hIssues: false,
        },
      ],
    };

    const res = await fetch(`${baseUrl}/api/sync/bundle`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(partialAndCollisionBundle),
    });
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.merged).toBe(true);
    expect(json.profileUpdated).toBe(false);

    // Older incoming collisions must be ignored (0 updated)
    expect(json.counts.logs.updated).toBe(0);
    expect(json.counts.sends.updated).toBe(0);
    expect(json.counts.checkins.updated).toBe(0);
    // Newer incoming benchmark collision must update, while invalid mobile benchmark is skipped
    expect(json.counts.benchmarks.added).toBe(0);
    expect(json.counts.benchmarks.updated).toBe(1);
    expect(json.counts.benchmarks.total).toBe(1);

    // Verify stored values reflect newest-timestamp-wins
    const persistedLog = json.bundle.logs.find((l: { id: string }) => l.id === 'mobile_log_1');
    expect(persistedLog.rpe).toBe(8);
    expect(persistedLog.addedWeightKg).toBe(16.5);

    const persistedSend = json.bundle.sends.find((s: { id: string }) => s.id === 'local_send_1');
    expect(persistedSend.grade).toBe('7b');

    const persistedCi = json.bundle.checkins.find((c: { id: string }) => c.id === 'mobile_ci_2');
    expect(persistedCi.overallGradeAF).toBe('D');

    const persistedBm = json.bundle.benchmarks.find((b: { id: string }) => b.id === 'mobile_bm_1');
    expect(persistedBm.value).toBe(142);
  });
});

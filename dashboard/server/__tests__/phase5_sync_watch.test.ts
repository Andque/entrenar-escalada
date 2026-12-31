import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  pullBundleFromGitHubCloud,
  pushBundleToGitHubCloud,
} from '../githubCloudSync.js';
import { createApp } from '../index.js';
import { generateDraftPlan } from '../planDraft.js';
import { isOriginAllowed } from '../remoteSyncSecurity.js';
import {
  loadLibrary,
  loadTrainingState,
  saveLogs,
  savePlan,
  saveProfile,
  writeCheckIns,
} from '../storage.js';
import {
  ClimberProfileSchema,
  type CoachSyncBundleV2,
  type SessionLog,
  type WeeklyCheckIn,
} from '../types.js';
import {
  fetchIntervalsWatchMetrics,
  mergeWatchMetricsIntoTrainingState,
  parseFitActivityBuffer,
} from '../watchImport.js';

const FIT_EPOCH_MS = Date.UTC(1989, 11, 31, 0, 0, 0);

function buildMinimalClimbingFitBuffer(params: {
  startIso: string;
  durationMinutes: number;
  avgHr: number;
  maxHr: number;
  sportNum?: number;
}): Buffer {
  const startFitSec = Math.floor((Date.parse(params.startIso) - FIT_EPOCH_MS) / 1000);
  const timerMs = params.durationMinutes * 60 * 1000;

  // Definition message for local type 0, global msg 18 (Session), little-endian, 5 fields:
  // field 2 (start_time, 4B), field 5 (sport, 1B), field 8 (total_timer_time, 4B),
  // field 16 (avg_heart_rate, 1B), field 17 (max_heart_rate, 1B)
  const defBuf = Buffer.from([
    0x40, // definition header, local msg 0
    0x00, // reserved
    0x00, // little-endian
    18,
    0, // globalMsgNum = 18 (LE)
    5, // numFields
    2,
    4,
    0x86, // start_time (uint32)
    5,
    1,
    0x00, // sport (enum)
    8,
    4,
    0x86, // total_timer_time (uint32, ms)
    16,
    1,
    0x02, // avg_heart_rate (uint8)
    17,
    1,
    0x02, // max_heart_rate (uint8)
  ]);

  const dataBuf = Buffer.alloc(1 + 4 + 1 + 4 + 1 + 1);
  dataBuf.writeUInt8(0x00, 0); // data header, local msg 0
  dataBuf.writeUInt32LE(startFitSec, 1);
  dataBuf.writeUInt8(params.sportNum ?? 31, 5); // 31 = rock_climbing
  dataBuf.writeUInt32LE(timerMs, 6);
  dataBuf.writeUInt8(params.avgHr, 10);
  dataBuf.writeUInt8(params.maxHr, 11);

  const payload = Buffer.concat([defBuf, dataBuf]);
  const header = Buffer.alloc(14);
  header.writeUInt8(14, 0); // headerSize
  header.writeUInt8(0x10, 1); // protocol version
  header.writeUInt16LE(2100, 2); // profile version
  header.writeUInt32LE(payload.length, 4); // dataSize
  header.write('.FIT', 8, 'ascii');
  header.writeUInt16LE(0, 12); // CRC placeholder (not validated by parser)

  return Buffer.concat([header, payload]);
}

function makeTestProfile() {
  return ClimberProfileSchema.parse({
    schemaVersion: 2,
    id: 'phase5_test_climber',
    name: 'Test Climber Phase 5',
    isTemplate: false,
    routeScale: 'french',
    boulderScale: 'font',
    currentRouteGrade: '7a',
    currentBoulderGrade: '6C',
    goalType: 'general_improvement',
    planWeeks: 6,
    daysPerWeek: 3,
    minutesPerSession: 100,
    yearsClimbing: 5,
    bodyWeightKg: 70,
    includeGeneralStrength: true,
    includeMobilityWork: true,
    equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    injuries: [],
    limiters: ['finger_strength'],
    ageYears: 31,
    ageCategory: 'adult',
    sex: 'unspecified',
    primaryDiscipline: 'sport_lead',
    preferredDaysOfWeek: [2, 4, 6],
    outdoorCalendar: { typicalWeekendOutdoor: false, upcomingTrips: [] },
    externalLoad: { otherSports: [], sleepHoursAvg: 7.5, lifeStressLevel: 2 },
    mentalProfile: { fallComfortLevel: 3, mainMentalLimiter: '' },
  });
}

describe('Phase 5: Private GitHub Cloud Sync, Remote Sync Security, and Watch Import (Intervals.icu + .FIT/CSV)', () => {
  let tmpDir: string;
  let prevTrainingDir: string | undefined;
  let prevSyncToken: string | undefined;
  let server: Server | undefined;
  let baseUrl = '';

  beforeEach(async () => {
    prevTrainingDir = process.env.CLIMBING_TRAINING_DIR;
    prevSyncToken = process.env.COACH_SYNC_TOKEN;
    delete process.env.COACH_SYNC_TOKEN;

    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-phase5-'));
    process.env.CLIMBING_TRAINING_DIR = tmpDir;

    const { protocolos, reglasLesiones } = loadLibrary();
    const profile = makeTestProfile();
    saveProfile(profile);
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    plan.startDate = '2026-04-06';
    savePlan(plan);

    const app = createApp();
    await new Promise<void>((resolve) => {
      server = app.listen(0, '127.0.0.1', () => {
        const addr = server?.address();
        if (addr && typeof addr === 'object') {
          baseUrl = `http://127.0.0.1:${addr.port}`;
        }
        resolve();
      });
    });
  });

  afterEach(async () => {
    if (server) {
      await new Promise<void>((resolve) => server!.close(() => resolve()));
      server = undefined;
    }
    if (prevTrainingDir === undefined) {
      delete process.env.CLIMBING_TRAINING_DIR;
    } else {
      process.env.CLIMBING_TRAINING_DIR = prevTrainingDir;
    }
    if (prevSyncToken === undefined) {
      delete process.env.COACH_SYNC_TOKEN;
    } else {
      process.env.COACH_SYNC_TOKEN = prevSyncToken;
    }
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('enforces private LAN/Tailscale CORS allowlist and X-Coach-Token authentication when COACH_SYNC_TOKEN is set', async () => {
    expect(isOriginAllowed('http://localhost:5173', '')).toBe(true);
    expect(isOriginAllowed('http://192.168.1.42:5173', '')).toBe(true);
    expect(isOriginAllowed('http://100.88.12.34:3001', '')).toBe(true);
    expect(isOriginAllowed('https://home-pc.tail1234.ts.net', '')).toBe(true);
    expect(isOriginAllowed('capacitor://localhost', '')).toBe(true);
    expect(isOriginAllowed('https://evil.example.com', '')).toBe(false);
    expect(isOriginAllowed('http://100.200.1.1:3001', '')).toBe(false);

    process.env.COACH_SYNC_TOKEN = 'super-secret-coach-token-2026';

    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthJson = (await healthRes.json()) as { remoteAuthEnabled: boolean };
    expect(healthJson.remoteAuthEnabled).toBe(true);

    const noTokenRes = await fetch(`${baseUrl}/api/state`);
    expect(noTokenRes.status).toBe(401);
    const noTokenJson = (await noTokenRes.json()) as { code: string };
    expect(noTokenJson.code).toBe('COACH_SYNC_UNAUTHORIZED');

    const badTokenRes = await fetch(`${baseUrl}/api/state`, {
      headers: { 'X-Coach-Token': 'wrong-token' },
    });
    expect(badTokenRes.status).toBe(401);

    const okHeaderRes = await fetch(`${baseUrl}/api/state`, {
      headers: { 'X-Coach-Token': 'super-secret-coach-token-2026' },
    });
    expect(okHeaderRes.status).toBe(200);

    const okBearerRes = await fetch(`${baseUrl}/api/state`, {
      headers: { Authorization: 'Bearer super-secret-coach-token-2026' },
    });
    expect(okBearerRes.status).toBe(200);
  });

  it('blocks uploading personal health data to PUBLIC GitHub repos and syncs cleanly with PRIVATE repos', async () => {
    const publicFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/repos/Andque/entrenar-escalada')) {
        return new Response(JSON.stringify({ private: false }), { status: 200 });
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    await expect(
      pullBundleFromGitHubCloud({
        repoFullName: 'Andque/entrenar-escalada',
        token: 'ghp_test_token',
        fetchImpl: publicFetch,
      })
    ).rejects.toThrow(/Bloqueado por privacidad.*PÚBLICO/);

    const remoteBundlePayload = {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-04-07T20:00:00.000Z',
      source: 'mobile-app',
      logs: [{ id: 'log_remote_1' }],
    };
    const encodedRemote = Buffer.from(JSON.stringify(remoteBundlePayload), 'utf-8').toString(
      'base64'
    );
    const capturedPutBodies: Array<Record<string, unknown>> = [];

    const privateFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      if (url.endsWith('/repos/Andque/entrenar-escalada-datos')) {
        return new Response(JSON.stringify({ private: true }), { status: 200 });
      }
      if (url.includes('/contents/coach-sync-bundle.json') && (!init?.method || init.method === 'GET')) {
        return new Response(
          JSON.stringify({ sha: 'blob_sha_123', content: encodedRemote, encoding: 'base64' }),
          { status: 200 }
        );
      }
      if (url.includes('/contents/coach-sync-bundle.json') && init?.method === 'PUT') {
        capturedPutBodies.push(JSON.parse(String(init.body)) as Record<string, unknown>);
        return new Response(
          JSON.stringify({
            commit: { sha: 'commit_sha_999', html_url: 'https://github.com/Andque/entrenar-escalada-datos/commit/commit_sha_999' },
            content: { sha: 'blob_sha_456' },
          }),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected fetch URL: ${url}`);
    };

    const pulled = await pullBundleFromGitHubCloud({
      repoFullName: 'Andque/entrenar-escalada-datos',
      token: 'ghp_test_token',
      fetchImpl: privateFetch,
    });
    expect(pulled.repoPrivate).toBe(true);
    expect(pulled.exists).toBe(true);
    expect(pulled.sha).toBe('blob_sha_123');
    expect((pulled.remoteBundle?.logs as Array<{ id: string }>)[0].id).toBe('log_remote_1');

    const bundleToPush: CoachSyncBundleV2 = {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-04-07T21:00:00.000Z',
      source: 'dashboard',
      logs: [],
      sends: [],
      checkins: [],
      benchmarks: [],
    };
    const pushed = await pushBundleToGitHubCloud(
      {
        repoFullName: 'Andque/entrenar-escalada-datos',
        token: 'ghp_test_token',
        fetchImpl: privateFetch,
      },
      bundleToPush,
      pulled.sha,
      'sync(dashboard): test'
    );
    expect(pushed.commitSha).toBe('commit_sha_999');
    expect(capturedPutBodies[0]?.sha).toBe('blob_sha_123');

    const conflictFetch: typeof fetch = async () => new Response('conflict', { status: 409 });
    await expect(
      pushBundleToGitHubCloud(
        {
          repoFullName: 'Andque/entrenar-escalada-datos',
          token: 'ghp_test_token',
          fetchImpl: conflictFetch,
        },
        bundleToPush,
        'stale_sha',
        'sync(dashboard): conflict'
      )
    ).rejects.toThrow(/HTTP 409/);
  });

  it('imports COROS metrics via Intervals.icu Open API, recalculates sRPE, emits sleep & optical HR alerts, and NEVER mutates plan.json', async () => {
    const state = loadTrainingState();
    const firstSession = state.plan.microcycles[0].sessions[0];
    const planBefore = JSON.stringify(state.plan);

    let capturedAuthHeader = '';
    const mockIntervalsFetch: typeof fetch = async (input, init) => {
      const url = String(input);
      const headers = (init?.headers ?? {}) as Record<string, string>;
      capturedAuthHeader = headers.Authorization ?? '';
      if (url.includes('/wellness')) {
        return new Response(
          JSON.stringify([
            { id: '2026-04-06', sleepSecs: 20880, restingHR: 56, hrv: 64 }, // 5.8 h
            { id: '2026-04-07', sleepSecs: 19800, restingHR: 58, hrv: 60 }, // 5.5 h
          ]),
          { status: 200 }
        );
      }
      if (url.includes('/activities')) {
        return new Response(
          JSON.stringify([
            {
              id: 'act_coros_1',
              start_date_local: '2026-04-07T18:00:00',
              type: 'RockClimbing',
              name: 'Bloque + Multipresa COROS',
              moving_time: 85 * 60,
              average_heartrate: 138,
              max_heartrate: 169,
            },
          ]),
          { status: 200 }
        );
      }
      throw new Error(`Unexpected URL: ${url}`);
    };

    const imported = await fetchIntervalsWatchMetrics({
      athleteId: 'i98765',
      apiKey: 'intervals_secret_key',
      oldestYmd: '2026-04-01',
      newestYmd: '2026-04-07',
      fetchImpl: mockIntervalsFetch,
    });

    const expectedBasic = `Basic ${Buffer.from('API_KEY:intervals_secret_key', 'utf-8').toString('base64')}`;
    expect(capturedAuthHeader).toBe(expectedBasic);
    expect(imported.wellness).toHaveLength(2);
    expect(imported.activities).toHaveLength(1);
    expect(imported.activities[0].isClimbing).toBe(true);

    const existingLog: SessionLog = {
      schemaVersion: 2,
      id: 'log_coros_day',
      planId: state.plan.id,
      sessionId: firstSession.id,
      sessionType: 'climbing',
      weekNumber: 1,
      loggedAt: '2026-04-07T19:30:00.000Z',
      status: 'completed',
      rpe: 8,
      fatigueScore: 3,
      actualDurationMinutes: 0,
      fingerPain: 1,
      elbowPain: 0,
      shoulderPain: 0,
      lowerBackKneePain: 0,
      notes: 'Sesión registrada rápido en el móvil',
    };
    const existingCheckIn: WeeklyCheckIn = {
      id: 'ci_w1',
      weekNumber: 1,
      recordedAt: '2026-04-07T21:00:00.000Z',
      overallGradeAF: 'B',
      stressLevel1to5: 2,
      skinCondition1to5: 4,
      pain24hIssues: false,
    };

    const merged = mergeWatchMetricsIntoTrainingState({
      source: 'intervals_icu',
      wellness: imported.wellness,
      activities: imported.activities,
      logs: [existingLog],
      checkins: [existingCheckIn],
      plan: state.plan,
    });

    expect(merged.summary.updatedLogsCount).toBe(1);
    expect(merged.logs[0].actualDurationMinutes).toBe(85);
    expect(merged.logs[0].srpeLoad).toBe(85 * 8); // Foster 2001 sRPE
    expect(merged.logs[0].sleepHoursLastNight).toBe(5.5);
    expect(merged.logs[0].morningRhrBpm).toBe(58);
    expect(merged.logs[0].externalActivityNotes).toContain('FC med 138 bpm');

    expect(merged.checkins[0].corosMetrics?.avgSleepHours).toBe(5.7);
    expect(merged.checkins[0].corosMetrics?.restingHrBpm).toBe(57);
    expect(merged.checkins[0].corosMetrics?.avgOvernightHrvMs).toBe(62);

    const alertCodes = merged.summary.alerts.map((a) => a.code);
    expect(alertCodes).toContain('WATCH_SLEEP_LOW');
    expect(alertCodes).toContain('WATCH_OPTICAL_HR_CAVEAT');
    expect(JSON.stringify(state.plan)).toBe(planBefore);
  });

  it('parses binary .FIT and Intervals wellness.csv via POST /api/watch/import/file, triggers RHR spike alert, and leaves plan.json untouched', async () => {
    const state = loadTrainingState();
    const firstSession = state.plan.microcycles[0].sessions[0];
    const planRawBefore = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');

    saveLogs([
      {
        schemaVersion: 2,
        id: 'log_fit_day',
        planId: state.plan.id,
        sessionId: firstSession.id,
        sessionType: 'climbing',
        weekNumber: 1,
        loggedAt: '2026-04-07T19:00:00.000Z',
        status: 'completed',
        rpe: 7,
        fatigueScore: 3,
        actualDurationMinutes: 0,
        fingerPain: 0,
        elbowPain: 0,
        shoulderPain: 0,
        lowerBackKneePain: 0,
        notes: 'Sesión bloque',
      },
    ]);
    writeCheckIns([
      {
        id: 'ci_fit_1',
        weekNumber: 1,
        recordedAt: '2026-04-07T20:00:00.000Z',
        overallGradeAF: 'B',
        stressLevel1to5: 2,
        skinCondition1to5: 4,
        pain24hIssues: false,
      },
    ]);

    const fitBuf = buildMinimalClimbingFitBuffer({
      startIso: '2026-04-07T17:30:00.000Z',
      durationMinutes: 95,
      avgHr: 132,
      maxHr: 166,
      sportNum: 31,
    });
    const parsedDirect = parseFitActivityBuffer(fitBuf, 'coros_boulder.fit');
    expect(parsedDirect.durationMinutes).toBe(95);
    expect(parsedDirect.sport).toBe('rock_climbing');
    expect(parsedDirect.isClimbing).toBe(true);
    expect(parsedDirect.avgHrBpm).toBe(132);
    expect(parsedDirect.maxHrBpm).toBe(166);

    const fitRes = await fetch(`${baseUrl}/api/watch/import/file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'coros_boulder.fit',
        contentBase64: fitBuf.toString('base64'),
      }),
    });
    expect(fitRes.status).toBe(200);
    const fitJson = (await fitRes.json()) as {
      summary: { updatedLogsCount: number; alerts: Array<{ code: string }> };
      logs: SessionLog[];
    };
    expect(fitJson.summary.updatedLogsCount).toBe(1);
    expect(fitJson.logs[0].actualDurationMinutes).toBe(95);
    expect(fitJson.logs[0].srpeLoad).toBe(95 * 7);
    expect(fitJson.summary.alerts.some((a) => a.code === 'WATCH_OPTICAL_HR_CAVEAT')).toBe(true);

    // Import Intervals.icu wellness.csv with +20% RHR spike across last 2 days (House & Johnston book_07 pp. 94-95)
    const wellnessCsv = [
      'id,sleepSecs,restingHR,hrv',
      '2026-04-02,27000,50,70',
      '2026-04-03,26640,51,69',
      '2026-04-04,27360,49,71',
      '2026-04-05,27000,50,68',
      '2026-04-06,21600,60,52',
      '2026-04-07,20880,61,50',
    ].join('\n');

    const csvRes = await fetch(`${baseUrl}/api/watch/import/file`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: 'wellness.csv',
        contentText: wellnessCsv,
      }),
    });
    expect(csvRes.status).toBe(200);
    const csvJson = (await csvRes.json()) as {
      summary: { importedWellnessDays: number; alerts: Array<{ code: string }> };
    };
    expect(csvJson.summary.importedWellnessDays).toBe(6);
    expect(csvJson.summary.alerts.some((a) => a.code === 'WATCH_RHR_SPIKE')).toBe(true);

    // plan.json MUST remain byte-for-byte untouched
    const planRawAfter = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    expect(planRawAfter).toBe(planRawBefore);
  });
});

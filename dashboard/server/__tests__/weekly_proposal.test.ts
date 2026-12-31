import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index.js';
import { generateDraftPlan } from '../planDraft.js';
import {
  loadLibrary,
  loadTrainingState,
  savePlan,
  saveProfile,
  writePendingProposal,
} from '../storage.js';
import { ClimberProfileSchema, type WeeklyAdjustmentProposal } from '../types.js';

function makeHealthyProfile() {
  return ClimberProfileSchema.parse({
    schemaVersion: 2,
    id: 'phase3_test_climber',
    name: 'Test Climber Phase 3',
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

async function postJson(baseUrl: string, route: string, body: unknown) {
  const res = await fetch(`${baseUrl}${route}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  return { status: res.status, body: json };
}

describe('Phase 3: Weekly Adjustment Proposal on Sync + Mandatory validar_plan.py Approval Gate', () => {
  let tmpDir: string;
  let prevTrainingDir: string | undefined;
  let server: Server | undefined;
  let baseUrl = '';

  beforeEach(async () => {
    prevTrainingDir = process.env.CLIMBING_TRAINING_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-phase3-'));
    process.env.CLIMBING_TRAINING_DIR = tmpDir;

    const { protocolos, reglasLesiones } = loadLibrary();
    const profile = makeHealthyProfile();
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
    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  it('POST /api/sync/bundle generates a next-week proposal for pain 6/10 WITHOUT mutating plan.json until approved and validated', async () => {
    const beforeState = loadTrainingState();
    const planBeforeRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    const w1FirstSession = beforeState.plan.microcycles[0].sessions[0];

    const syncRes = await postJson(baseUrl, '/api/sync/bundle', {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-04-07T20:00:00.000Z',
      source: 'mobile-app',
      logs: [
        {
          schemaVersion: 2,
          id: 'log_p3_pain6',
          planId: beforeState.plan.id,
          sessionId: w1FirstSession.id,
          sessionType: 'climbing',
          weekNumber: 1,
          loggedAt: '2026-04-07T19:30:00.000Z',
          status: 'completed',
          actualDurationMinutes: 65,
          rpe: 8,
          fingerPain: 6,
          elbowPain: 0,
          shoulderPain: 0,
          lowerBackKneePain: 0,
          sleepHoursLastNight: 7.5,
          sessionGrade: 'C',
        },
      ],
      sends: [],
      checkins: [],
    });

    expect(syncRes.status).toBe(200);
    expect(syncRes.body.merged).toBe(true);
    const proposal = syncRes.body.proposal as WeeklyAdjustmentProposal;
    expect(proposal).toBeTruthy();
    expect(proposal.status).toBe('pending');
    expect(proposal.targetWeekNumber).toBe(2);
    expect(proposal.triggers.some((t) => t.code === 'PAIN_HIGH_7D')).toBe(true);
    expect(proposal.changes.length).toBeGreaterThan(0);
    expect(proposal.changes.some((c) => c.field === 'highTendonLoad' && c.after === 'false')).toBe(true);
    expect(proposal.changes.every((c) => c.reason.length > 10 && c.citations.length > 0)).toBe(true);
    expect(proposal.validation?.passed).toBe(true);
    expect(proposal.validation?.exitCode).toBe(0);

    // Crucial invariant: plan.json MUST NOT change before explicit approval
    const planAfterSyncRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    expect(planAfterSyncRaw).toBe(planBeforeRaw);

    // Approve -> re-runs scripts/validar_plan.py and applies cleanly
    const approveRes = await postJson(
      baseUrl,
      `/api/proposals/${encodeURIComponent(proposal.id)}/approve`,
      { asOf: '2026-04-08' }
    );

    expect(approveRes.status).toBe(200);
    expect(approveRes.body.approved).toBe(true);
    expect(approveRes.body.validation.passed).toBe(true);
    expect(approveRes.body.validation.exitCode).toBe(0);
    expect(approveRes.body.proposal.status).toBe('approved');

    const afterState = loadTrainingState();
    const w2Sessions = afterState.plan.microcycles.find((m) => m.weekNumber === 2)?.sessions ?? [];
    expect(w2Sessions.some((s) => s.highTendonLoad)).toBe(false);
    expect((afterState.plan.adaptationHistory ?? []).length).toBeGreaterThan(0);
  });

  it('POST /api/proposals/:id/approve BLOCKS with HTTP 422 if candidatePlan fails validar_plan.py and leaves plan.json untouched', async () => {
    const beforeState = loadTrainingState();
    const planBeforeRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');

    const unsafeCandidate = JSON.parse(JSON.stringify(beforeState.plan));
    const w2 = unsafeCandidate.microcycles.find((m: { weekNumber: number }) => m.weekNumber === 2);
    const targetSession =
      w2.sessions.find((s: { blocks: Array<{ category: string }> }) =>
        s.blocks.some((b) => b.category === 'finger_max')
      ) ?? w2.sessions[0];
    const fingerBlk = targetSession.blocks.find((b: { category: string }) => b.category === 'finger_max');
    if (fingerBlk) {
      fingerBlk.addedWeightKg = 90;
      fingerBlk.sets = 20;
      fingerBlk.intensityPrescription = '+90 kg x 20 series';
    } else {
      targetSession.blocks.push({
        protocolId: 'max_hang_7_10s',
        name: 'Unsafe Hang',
        domain: 'climbing',
        category: 'finger_max',
        energySystem: 'alactic_power',
        durationMinutes: 25,
        sets: 20,
        reps: '1x10s',
        addedWeightKg: 90,
        intensityPrescription: '+90 kg',
        gripTypes: ['half_crimp'],
        coachingCues: [],
        citations: [
          {
            sourceId: 'book_04_science_of_climbing',
            chapter: 'Ch. 8',
            pages: '124',
            rationale: 'Synthetic unsafe test',
          },
        ],
      });
    }

    const unsafeProposal: WeeklyAdjustmentProposal = {
      schemaVersion: 2,
      id: 'prop_unsafe_gate_test',
      planId: beforeState.plan.id,
      generatedAt: new Date().toISOString(),
      sourceWeekNumber: 1,
      targetWeekNumber: 2,
      status: 'pending',
      summary: 'Unsafe synthetic proposal to test mandatory validator gate',
      metricsSnapshot: {
        logsAnalyzed7d: 1,
        maxFingerPain7d: 0,
        maxElbowPain7d: 0,
        maxShoulderPain7d: 0,
        maxOtherPain7d: 0,
        avgSleepHours7d: 8,
        minSleepHours7d: 8,
        pain24hFailed: false,
        recentGradesAF: ['A'],
        acwr: null,
      },
      triggers: [],
      changes: [
        {
          id: 'chg_unsafe_1',
          weekNumber: 2,
          sessionId: targetSession.id,
          sessionTitle: targetSession.title,
          protocolId: 'max_hang_7_10s',
          field: 'addedWeightKg',
          before: '+14 kg',
          after: '+90 kg',
          reason: 'Synthetic unsafe test',
          citations: [],
        },
      ],
      candidatePlan: unsafeCandidate,
    };
    writePendingProposal(unsafeProposal);

    const approveRes = await postJson(baseUrl, '/api/proposals/prop_unsafe_gate_test/approve', {});

    expect(approveRes.status).toBe(422);
    expect(approveRes.body.approved).toBe(false);
    expect(approveRes.body.validation.passed).toBe(false);
    expect(approveRes.body.validation.exitCode).toBe(1);
    const errCodes = approveRes.body.validation.errors.map((e: { code: string }) => e.code);
    expect(errCodes).toContain('LOAD_CEILING_EXCEEDED');
    expect(errCodes).toContain('PROTOCOL_SETS_EXCEEDED');

    // plan.json MUST remain untouched
    const planAfterRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    expect(planAfterRaw).toBe(planBeforeRaw);
  });

  it('generates sleep-deficit (<6.5h) proposal with scientific citations and allows rejection without mutating plan.json', async () => {
    const beforeState = loadTrainingState();
    const planBeforeRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    const w1Session = beforeState.plan.microcycles[0].sessions[0];

    const syncRes = await postJson(baseUrl, '/api/sync/bundle', {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-04-08T20:00:00.000Z',
      source: 'mobile-app',
      logs: [
        {
          schemaVersion: 2,
          id: 'log_p3_sleep_low',
          planId: beforeState.plan.id,
          sessionId: w1Session.id,
          sessionType: 'climbing',
          weekNumber: 1,
          loggedAt: '2026-04-08T19:00:00.000Z',
          status: 'completed',
          actualDurationMinutes: 70,
          rpe: 8,
          fingerPain: 0,
          elbowPain: 0,
          shoulderPain: 0,
          lowerBackKneePain: 0,
          sleepHoursLastNight: 5.5,
          sessionGrade: 'C',
        },
      ],
      sends: [],
      checkins: [],
    });

    expect(syncRes.status).toBe(200);
    const proposal = syncRes.body.proposal as WeeklyAdjustmentProposal;
    expect(proposal).toBeTruthy();
    expect(proposal.triggers.some((t) => t.code === 'SLEEP_DEFICIT_7D')).toBe(true);
    expect(proposal.metricsSnapshot.avgSleepHours7d).toBe(5.5);
    expect(proposal.changes.length).toBeGreaterThan(0);
    expect(
      proposal.triggers.some((t) => t.citations.some((c) => c.includes('Walsh et al. 2021')))
    ).toBe(true);
    expect(proposal.validation?.passed).toBe(true);

    const rejectRes = await postJson(
      baseUrl,
      `/api/proposals/${encodeURIComponent(proposal.id)}/reject`,
      {}
    );
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.rejected).toBe(true);
    expect(rejectRes.body.proposal.status).toBe('rejected');

    const planAfterRaw = fs.readFileSync(path.join(tmpDir, 'plan.json'), 'utf-8');
    expect(planAfterRaw).toBe(planBeforeRaw);
  });

  it('generates pain 3/10 deload & finger-load freeze proposal that passes scripts/validar_plan.py', async () => {
    const beforeState = loadTrainingState();
    const w1Session = beforeState.plan.microcycles[0].sessions[0];

    const syncRes = await postJson(baseUrl, '/api/sync/bundle', {
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2026-04-08T20:00:00.000Z',
      source: 'mobile-app',
      logs: [
        {
          schemaVersion: 2,
          id: 'log_p3_pain3',
          planId: beforeState.plan.id,
          sessionId: w1Session.id,
          sessionType: 'climbing',
          weekNumber: 1,
          loggedAt: '2026-04-08T19:00:00.000Z',
          status: 'completed',
          actualDurationMinutes: 65,
          rpe: 7,
          fingerPain: 3,
          elbowPain: 0,
          shoulderPain: 0,
          lowerBackKneePain: 0,
          sleepHoursLastNight: 7.5,
          sessionGrade: 'B',
          exerciseEntries: [
            { protocolId: 'max_hang_7_10s', title: 'Max Hang', completed: true, loadUsed: '+12 kg' },
          ],
        },
      ],
      sends: [],
      checkins: [],
    });

    expect(syncRes.status).toBe(200);
    const proposal = syncRes.body.proposal as WeeklyAdjustmentProposal;
    expect(proposal).toBeTruthy();
    expect(proposal.triggers.some((t) => t.code === 'PAIN_MODERATE_3_7D')).toBe(true);
    expect(proposal.changes.length).toBeGreaterThan(0);
    expect(proposal.validation?.passed).toBe(true);
    expect(proposal.validation?.exitCode).toBe(0);
  });
});

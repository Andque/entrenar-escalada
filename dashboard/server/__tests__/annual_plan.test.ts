import fs from 'node:fs';
import type { Server } from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../index.js';
import { generateDraftPlan } from '../planDraft.js';
import {
  loadLibrary,
  PROJECT_ROOT,
  saveBenchmarks,
  savePlan,
  saveProfile,
} from '../storage.js';
import { AnnualPlanSchema, ClimberProfileSchema, type AnnualPlan } from '../types.js';

function makeHealthyProfile() {
  return ClimberProfileSchema.parse({
    schemaVersion: 2,
    id: 'phase4_test_climber',
    name: 'Test Climber Phase 4',
    isTemplate: false,
    routeScale: 'french',
    boulderScale: 'font',
    currentRouteGrade: '7a',
    currentBoulderGrade: '6C',
    goalType: 'general_improvement',
    planWeeks: 13,
    daysPerWeek: 3,
    minutesPerSession: 100,
    yearsClimbing: 5,
    bodyWeightKg: 70,
    includeGeneralStrength: true,
    includeMobilityWork: true,
    equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    injuries: [],
    limiters: ['finger_strength'],
    ageYears: 32,
    ageCategory: 'adult',
    sex: 'unspecified',
    primaryDiscipline: 'sport_lead',
    preferredDaysOfWeek: [2, 4, 6],
    outdoorCalendar: { typicalWeekendOutdoor: false, upcomingTrips: [] },
    externalLoad: { otherSports: [], sleepHoursAvg: 7.5, lifeStressLevel: 2 },
    mentalProfile: { fallComfortLevel: 3, mainMentalLimiter: '' },
  });
}

describe('Phase 4: 12-Month Annual Plan Layer & Macrocycle Close-Out Re-Testing', () => {
  let tmpDir: string;
  let prevTrainingDir: string | undefined;
  let server: Server | undefined;
  let baseUrl = '';

  beforeEach(async () => {
    prevTrainingDir = process.env.CLIMBING_TRAINING_DIR;
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-phase4-'));
    process.env.CLIMBING_TRAINING_DIR = tmpDir;

    // Seed with repo's real training/annual_plan.json
    const repoAnnualPath = path.join(PROJECT_ROOT, 'training', 'annual_plan.json');
    fs.copyFileSync(repoAnnualPath, path.join(tmpDir, 'annual_plan.json'));

    const { protocolos, reglasLesiones } = loadLibrary();
    const profile = makeHealthyProfile();
    saveProfile(profile);
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    savePlan(plan);
    saveBenchmarks([
      {
        schemaVersion: 2,
        id: 'bm_init_fingers',
        profileId: profile.id,
        recordedAt: '2027-01-04',
        testType: 'max_hang_20mm_7s_pct_bw',
        axis: 'fingers',
        value: 118,
        unit: '%PC',
      },
      {
        schemaVersion: 2,
        id: 'bm_init_pull',
        profileId: profile.id,
        recordedAt: '2027-01-04',
        testType: 'weighted_pullup_pct_bw',
        axis: 'pull_strength',
        value: 124,
        unit: '%PC',
      },
      {
        schemaVersion: 2,
        id: 'bm_init_endurance',
        profileId: profile.id,
        recordedAt: '2027-01-04',
        testType: 'hang_20mm_continuous_seconds',
        axis: 'endurance_pyramid',
        value: 52,
        unit: 's',
      },
    ]);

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

  it('validates repository training/annual_plan.json covering 52 continuous weeks, chained macrocycles, deloads, and verified citations', () => {
    const raw = JSON.parse(
      fs.readFileSync(path.join(PROJECT_ROOT, 'training', 'annual_plan.json'), 'utf-8')
    );
    const parsed = AnnualPlanSchema.parse(raw);

    expect(parsed.totalWeeks).toBe(52);
    expect(parsed.goals.length).toBeGreaterThanOrEqual(3);
    expect(parsed.macrocycles).toHaveLength(4);
    expect(parsed.deloadWeeks.length).toBeGreaterThanOrEqual(12);

    // Verify contiguous chaining without gaps or overlaps (W1..W52)
    let expectedStart = 1;
    for (const m of parsed.macrocycles) {
      expect(m.startWeek).toBe(expectedStart);
      expect(m.totalWeeks).toBe(m.endWeek - m.startWeek + 1);
      expect(m.limits.totalWeeks).toBe(m.totalWeeks);
      expect(m.limits.maxConsecutivePeakPeWeeks).toBeLessThanOrEqual(3);
      expect(m.limits.minHighTendonRestHours).toBeGreaterThanOrEqual(48);
      expect(m.limits.maxFingerAddedPctBw).toBeLessThanOrEqual(60);
      expect(m.limits.maxFingerAddedKg).toBeLessThanOrEqual(50);
      expect(m.limits.maxPullAddedPctBw).toBeLessThanOrEqual(75);
      expect(m.limits.maxPullAddedKg).toBeLessThanOrEqual(60);
      expect(m.retestBattery).toHaveLength(5);
      expectedStart = m.endWeek + 1;
    }
    expect(expectedStart).toBe(53);

    // Verify all citation sourceIds exist in biblioteca/fuentes.json
    const { fuentes } = loadLibrary();
    const validIds = new Set((fuentes as Array<{ id: string }>).map((f) => f.id));
    for (const c of parsed.citations) {
      expect(validIds.has(c.sourceId)).toBe(true);
    }
    for (const p of parsed.phases) {
      for (const c of p.citations) expect(validIds.has(c.sourceId)).toBe(true);
    }
    for (const d of parsed.deloadWeeks) {
      for (const c of d.citations) expect(validIds.has(c.sourceId)).toBe(true);
    }
  });

  it('closes Macrocycle 1 with 5-axis re-tests, saves benchmarks, recalibrates Macrocycle 2, and strictly preserves ALL macrocycle limits', async () => {
    const beforeRes = await fetch(`${baseUrl}/api/annual-plan`);
    expect(beforeRes.status).toBe(200);
    const { annualPlan: beforePlan } = (await beforeRes.json()) as { annualPlan: AnnualPlan };

    const snapshotLimits = beforePlan.macrocycles.map((m) => ({
      id: m.id,
      startDate: m.startDate,
      endDate: m.endDate,
      startWeek: m.startWeek,
      endWeek: m.endWeek,
      totalWeeks: m.totalWeeks,
      limits: m.limits,
    }));

    const closeRes = await fetch(
      `${baseUrl}/api/annual-plan/macrocycles/macro_1_invierno/close`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          retestResults: [
            { testType: 'max_hang_20mm_7s_pct_bw', value: 126, unit: '%PC' }, // improved +8%
            { testType: 'weighted_pullup_pct_bw', value: 125, unit: '%PC' }, // flat, <130% -> limiter
            { testType: 'hang_20mm_continuous_seconds', value: 49, unit: 's' }, // declined -3s, <60s -> limiter
            { testType: 'hip_mobility_score_1_5', value: 3, unit: 'score_1_5' }, // <=3 -> limiter
            { testType: 'horst_self_assessment_mental', value: 38, unit: 'pts_0_50' },
          ],
          generateNextPlanDraft: true,
          applyNextPlan: false,
        }),
      }
    );

    expect(closeRes.status).toBe(200);
    const body = await closeRes.json();

    expect(body.closingEvaluation.limitsPreserved).toBe(true);
    expect(body.closingEvaluation.deltas).toHaveLength(5);
    expect(body.savedBenchmarks.length).toBeGreaterThanOrEqual(8); // 3 initial + 5 retest

    const fingerDelta = body.closingEvaluation.deltas.find(
      (d: { testType: string }) => d.testType === 'max_hang_20mm_7s_pct_bw'
    );
    expect(fingerDelta.previousValue).toBe(118);
    expect(fingerDelta.newValue).toBe(126);
    expect(fingerDelta.delta).toBe(8);
    expect(fingerDelta.direction).toBe('improved');

    const enduranceDelta = body.closingEvaluation.deltas.find(
      (d: { testType: string }) => d.testType === 'hang_20mm_continuous_seconds'
    );
    expect(enduranceDelta.delta).toBe(-3);
    expect(enduranceDelta.direction).toBe('declined');

    // Macrocycle 1 closed, Macrocycle 2 activated & calibrated with updated limiters
    const updatedAnnual = body.annualPlan as AnnualPlan;
    expect(updatedAnnual.macrocycles[0].status).toBe('completed');
    expect(updatedAnnual.macrocycles[1].status).toBe('active');
    expect(updatedAnnual.macrocycles[1].targetLimiters).toContain('power_endurance');
    expect(updatedAnnual.macrocycles[1].targetLimiters).toContain('pull_strength');
    expect(updatedAnnual.macrocycles[1].calibrationNotes).toContain('macro_1_invierno');

    // CRITICAL INVARIANT: Every macrocycle's dates, week bounds, and physiological limits are 100% UNCHANGED
    const afterLimits = updatedAnnual.macrocycles.map((m) => ({
      id: m.id,
      startDate: m.startDate,
      endDate: m.endDate,
      startWeek: m.startWeek,
      endWeek: m.endWeek,
      totalWeeks: m.totalWeeks,
      limits: m.limits,
    }));
    expect(afterLimits).toEqual(snapshotLimits);

    // Optional next-macrocycle draft preview passed scripts/validar_plan.py
    expect(body.nextPlanPreview).toBeTruthy();
    expect(body.nextPlanPreview.applied).toBe(false);
    expect(body.nextPlanPreview.validation.passed).toBe(true);
    expect(body.nextPlanPreview.validation.exitCode).toBe(0);
  });

  it('PUT /api/annual-plan blocks attempts to alter macrocycle limits while allowing goal updates', async () => {
    const res = await fetch(`${baseUrl}/api/annual-plan`);
    const { annualPlan } = (await res.json()) as { annualPlan: AnnualPlan };

    // Valid update: add a goal without touching macrocycle limits
    const withGoal: AnnualPlan = {
      ...annualPlan,
      goals: [
        ...annualPlan.goals,
        {
          id: 'goal_extra_test',
          title: 'Test Goal Margalef',
          priority: 'B',
          discipline: 'sport_lead',
          targetDate: '2027-05-15',
          targetGrade: '7b',
        },
      ],
    };
    const okRes = await fetch(`${baseUrl}/api/annual-plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(withGoal),
    });
    expect(okRes.status).toBe(200);

    // Invalid update: try to change macrocycle 1 totalWeeks / limits
    const mutatedLimits: AnnualPlan = JSON.parse(JSON.stringify(withGoal));
    mutatedLimits.macrocycles[0].totalWeeks = 16;
    const blockedRes = await fetch(`${baseUrl}/api/annual-plan`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mutatedLimits),
    });
    expect(blockedRes.status).toBe(400);
    const errJson = await blockedRes.json();
    expect(String(errJson.error)).toMatch(/limits|boundaries/i);
  });
});

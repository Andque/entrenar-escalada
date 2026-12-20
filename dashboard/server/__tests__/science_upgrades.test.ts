import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { computeTrainingAnalytics } from '../analytics.js';
import { exportPlanToMarkdown } from '../exporter.js';
import {
  applyClinicalAdjustmentToPlan,
  applyOutdoorTripToPlan,
  generateDraftPlan,
} from '../planDraft.js';
import { computeProgressionReport, computeProtocolProgression } from '../progression.js';
import { computePyramidDiagnostics } from '../pyramidDiagnostics.js';
import { loadLibrary, PROJECT_ROOT } from '../storage.js';
import {
  BenchmarkEntrySchema,
  ClimberProfileSchema,
  ClimbingSendEntrySchema,
  SessionLogSchema,
  type ClimberProfile,
  type MacrocyclePlan,
  type SessionLog,
} from '../types.js';

const { protocolos, reglasLesiones } = loadLibrary();

function runValidator(plan: MacrocyclePlan, profile: ClimberProfile): {
  passed: boolean;
  errors: Array<{ code: string; location: string; message: string }>;
  warnings: Array<{ code: string; location: string; message: string }>;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-sci-val-'));
  try {
    const planPath = path.join(dir, 'plan.json');
    const planMdPath = path.join(dir, 'plan.md');
    const profilePath = path.join(dir, 'profile.json');
    const logsPath = path.join(dir, 'logs.json');
    fs.writeFileSync(planPath, JSON.stringify(plan, null, 2), 'utf-8');
    fs.writeFileSync(planMdPath, exportPlanToMarkdown(plan, profile, []), 'utf-8');
    fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2), 'utf-8');
    fs.writeFileSync(logsPath, '[]', 'utf-8');

    const pyBin = path.join(PROJECT_ROOT, '.venv', 'Scripts', 'python.exe');
    const pythonCmd = fs.existsSync(pyBin) ? pyBin : 'python';
    const validatorScript = path.join(PROJECT_ROOT, 'scripts', 'validar_plan.py');

    let stdout = '';
    try {
      stdout = execFileSync(
        pythonCmd,
        [validatorScript, '--plan', planPath, '--profile', profilePath, '--logs', logsPath, '--json'],
        { encoding: 'utf-8' }
      );
    } catch (err: unknown) {
      const e = err as { stdout?: string };
      stdout = e.stdout ?? '';
      if (!stdout) throw err;
    }
    return JSON.parse(stdout) as {
      passed: boolean;
      errors: Array<{ code: string; location: string; message: string }>;
      warnings: Array<{ code: string; location: string; message: string }>;
    };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

function maxCategoryGapDays(
  plan: MacrocyclePlan,
  predicate: (b: MacrocyclePlan['microcycles'][number]['sessions'][number]['blocks'][number]) => boolean,
  nonTaperOnly = false
): number {
  const mesoPhase = new Map(plan.mesocycles.map((m) => [m.id, m.phaseType]));
  const hitDays: number[] = [];
  let maxDay = 0;
  for (const wk of plan.microcycles) {
    if (nonTaperOnly && mesoPhase.get(wk.mesocycleId) === 'peak_taper') continue;
    maxDay = Math.max(maxDay, wk.weekNumber * 7);
    for (const s of wk.sessions) {
      if (s.blocks.some(predicate)) {
        hitDays.push((wk.weekNumber - 1) * 7 + s.dayOfWeek);
      }
    }
  }
  if (hitDays.length === 0) return maxDay;
  hitDays.sort((a, b) => a - b);
  let worst = hitDays[0] - 1;
  for (let i = 1; i < hitDays.length; i++) {
    worst = Math.max(worst, hitDays[i] - hitDays[i - 1]);
  }
  worst = Math.max(worst, maxDay - hitDays[hitDays.length - 1]);
  return worst;
}

describe('7 Sports-Science Engine Upgrades (6-Month Longitudinal Audit Fixes)', () => {
  const m1Profile = ClimberProfileSchema.parse({
    name: 'Escalador M1 7a',
    currentRouteGrade: '7a',
    currentBoulderGrade: '6B+',
    goalType: 'specific_project',
    primaryDiscipline: 'sport_lead',
    preferredDaysOfWeek: [1, 2, 3, 4],
    planWeeks: 12,
    daysPerWeek: 4,
    minutesPerSession: 150,
    yearsClimbing: 6,
    bodyWeightKg: 68,
    limiters: ['power_endurance', 'technique', 'mobility_flexibility'],
    equipment: ['boulder_gym', 'lead_wall', 'system_board', 'hangboard', 'campus_board', 'weights_rings'],
    externalLoad: {
      otherSports: [
        { name: 'Bici commuting', hoursPerWeek: 3, intensity: 'low' },
        { name: 'Esquí de travesía', hoursPerWeek: 4, intensity: 'moderate' },
      ],
      sleepHoursAvg: 7.5,
      lifeStressLevel: 2,
    },
  });

  const m2Profile = ClimberProfileSchema.parse({
    ...m1Profile,
    name: 'Escalador M2 7b',
    currentRouteGrade: '7b',
    currentBoulderGrade: '6C',
    goalType: 'sport_lead',
    projectStyle: 'overhang_power',
    limiters: ['mental', 'technique', 'power_endurance'],
    outdoorCalendar: {
      typicalWeekendOutdoor: true,
      upcomingTrips: [{ name: 'Margalef', startDate: '2026-05-06', endDate: '2026-05-10', discipline: 'sport_lead', priority: 'A' }],
    },
    mentalProfile: {
      fallComfortLevel: 2,
      mainMentalLimiter: 'miedo_caidas_a_vista',
    },
  });

  it('Upgrade 1: Enforces 80/20 anti-detraining (finger_max <= 14d, aerobic <= 21d), PE <= 2x/wk non-consecutive, and no 3-day heavy pulling', () => {
    const plan = generateDraftPlan(m1Profile, protocolos, reglasLesiones);

    // 1a. finger_max gap <= 14 days across all 12 weeks
    const fingerGap = maxCategoryGapDays(plan, (b) => b.category === 'finger_max', false);
    expect(fingerGap, `finger_max max gap (${fingerGap}d) must be <= 14d`).toBeLessThanOrEqual(14);

    // 1b. aerobic maintenance (arc_aerobic_cap >= 20m or threshold_intervals/endurance_aerobic) gap <= 21 days in non-taper
    const aerobicGap = maxCategoryGapDays(
      plan,
      (b) =>
        (b.protocolId === 'arc_aerobic_cap' && b.durationMinutes >= 20) ||
        b.category === 'endurance_aerobic',
      true
    );
    expect(aerobicGap, `aerobic non-taper gap (${aerobicGap}d) must be <= 21d`).toBeLessThanOrEqual(21);

    // 1c. PE <= 2x/wk and NEVER back-to-back days
    const peIds = new Set(['lead_route_intervals', 'boulder_4x4_pe', 'boulder_6x8_low_anaerobic', 'active_wall_rest_intervals']);
    for (const wk of plan.microcycles) {
      const peDays = wk.sessions
        .filter((s) => s.blocks.some((b) => peIds.has(b.protocolId) || b.category === 'power_endurance'))
        .map((s) => s.dayOfWeek)
        .sort((a, b) => a - b);
      expect(peDays.length, `W${wk.weekNumber} PE count <= 2`).toBeLessThanOrEqual(2);
      for (let i = 1; i < peDays.length; i++) {
        expect(peDays[i] - peDays[i - 1], `W${wk.weekNumber} back-to-back PE forbidden`).toBeGreaterThan(1);
      }

      // 1d. No 3 consecutive days of heavy pulling (Tue sandwiched between Mon & Wed must NOT have weighted_pullups_max)
      const tue = wk.sessions.find((s) => s.dayOfWeek === 2);
      if (tue) {
        expect(tue.blocks.some((b) => b.protocolId === 'weighted_pullups_max')).toBe(false);
      }
    }

    const val = runValidator(plan, m1Profile);
    expect(val.errors).toEqual([]);
    expect(val.warnings).toEqual([]);
  });

  it('Upgrade 2 & 3 (planDraft): Context-aware M1->M2 activates real DUP, Adjustment W1 (0.75-0.80x), MAW->MED, pyramid targeting, and stops novice tendon_hangs_long regression', () => {
    const m1Plan = generateDraftPlan(m1Profile, protocolos, reglasLesiones);

    const m2Benchmarks = [
      BenchmarkEntrySchema.parse({
        id: 'bm_f',
        recordedAt: '2026-03-28',
        testType: 'max_hang_20mm_7s_pct_bw',
        value: 135,
        unit: '%PC',
      }),
      BenchmarkEntrySchema.parse({
        id: 'bm_p',
        recordedAt: '2026-03-28',
        testType: 'weighted_pullup_pct_bw',
        value: 138,
        unit: '%PC',
      }),
    ];

    const m2Sends = [
      ClimbingSendEntrySchema.parse({ id: 's1', date: '2026-03-20', discipline: 'route', grade: '7b', style: 'redpoint', terrainStyle: 'slab' }),
      ClimbingSendEntrySchema.parse({ id: 's2', date: '2026-03-18', discipline: 'route', grade: '7a+', style: 'redpoint', terrainStyle: 'vertical' }),
      ClimbingSendEntrySchema.parse({ id: 's3', date: '2026-03-15', discipline: 'route', grade: '7a+', style: 'redpoint', terrainStyle: 'slab' }),
      ClimbingSendEntrySchema.parse({ id: 's4', date: '2026-03-12', discipline: 'route', grade: '7a', style: 'redpoint', terrainStyle: 'vertical' }),
      ClimbingSendEntrySchema.parse({ id: 's5', date: '2026-03-10', discipline: 'route', grade: '6c+', style: 'onsight', terrainStyle: 'slab' }),
      ClimbingSendEntrySchema.parse({ id: 's6', date: '2026-03-08', discipline: 'route', grade: '6c+', style: 'onsight', terrainStyle: 'vertical' }),
    ];
    const pyramidDiag = computePyramidDiagnostics(m2Sends, m2Profile, { referenceDate: '2026-03-30' });

    const m2Plan = generateDraftPlan(m2Profile, protocolos, reglasLesiones, {
      benchmarks: m2Benchmarks,
      pyramidDiagnostics: pyramidDiag,
      previousPlan: m1Plan,
      sends: m2Sends,
    });

    // Real DUP model selected
    expect(m2Plan.periodizationModelId).toBe('dup_rock_season');

    // Adjustment / Transition Week 1 (~0.75-0.80x before external scaling, strictly <= 0.80)
    expect(m2Plan.microcycles[0].volumeMultiplier).toBeLessThanOrEqual(0.8);
    expect(m2Plan.microcycles[0].intensityFocus).toMatch(/Ajuste|Transición/i);

    // Unlock min_edge_hang (MED) for advanced climber with 135% BW & previousPlan MAW
    const allM2Ids = new Set(
      m2Plan.microcycles.flatMap((w) => w.sessions.flatMap((s) => s.blocks.map((b) => b.protocolId)))
    );
    expect(allM2Ids.has('min_edge_hang')).toBe(true);
    // Stop regressing strong-finger climber (>=120% BW) to novice tendon_hangs_long!
    expect(allM2Ids.has('tendon_hangs_long')).toBe(false);
    // Actively targets overhang/style_asymmetry + onsight_mental_gap
    expect(allM2Ids.has('board_hard_session')).toBe(true);
    expect(allM2Ids.has('wall_core_tension_drills')).toBe(true);
    expect(allM2Ids.has('mental_progressive_falling')).toBe(true);
    expect(allM2Ids.has('mental_rock_warrior_7_steps')).toBe(true);

    // Pre-weekend Thu is light aerobic (RPE <= 6.0, no HTL)
    const w2Thu = m2Plan.microcycles[1].sessions.find((s) => s.dayOfWeek === 4)!;
    expect(w2Thu.highTendonLoad).toBe(false);
    expect(w2Thu.targetRpe).toBeLessThanOrEqual(6.0);

    const val = runValidator(m2Plan, m2Profile);
    expect(val.errors).toEqual([]);
    expect(val.warnings).toEqual([]);
  });

  it('Upgrade 3 (progression.ts): Enforces 10-session rotate_stimulus, 21-day stale deload expiry, and >14d hiatus 2-session re-acclimatization gate', () => {
    const fingerProto = {
      id: 'max_hang_7_10s',
      name: 'Max Hangs 18–20mm',
      category: 'finger_max',
      domain: 'climbing' as const,
    };

    // 1. >=10 logged sessions -> action: 'rotate_stimulus' (book_02 p. 146)
    const tenLogs: SessionLog[] = Array.from({ length: 10 }, (_, i) =>
      SessionLogSchema.parse({
        id: `mh_${i}`,
        planId: 'p1',
        sessionId: 'w1_d1',
        weekNumber: Math.floor(i / 2) + 1,
        loggedAt: new Date(Date.parse('2026-01-05T18:00:00Z') + i * 3 * 86_400_000).toISOString(),
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 8,
        addedWeightKg: 18 + Math.floor(i / 3) * 1.5,
        fingerPain: 0,
        sessionGrade: 'B',
      })
    );
    const rotSug = computeProtocolProgression(fingerProto, tenLogs, 68, '2026-02-05T18:00:00Z');
    expect(rotSug.action).toBe('rotate_stimulus');
    expect(rotSug.rationale).toMatch(/10|MED|min_edge_hang/i);

    // 2. Stale deload > 21 days expires to 'maintain' (not stuck in 'deload' 10 weeks later!)
    const oldPainLog = SessionLogSchema.parse({
      id: 'pain_w7',
      planId: 'p1',
      sessionId: 'w7_d3',
      weekNumber: 7,
      loggedAt: '2026-02-18T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 80,
      rpe: 8,
      addedWeightKg: 21,
      fingerPain: 3,
      pain24hFollowUp: 3,
      painBackToBaseline24h: false,
    });
    // 5 days later -> still deload
    const freshDeload = computeProtocolProgression(fingerProto, [oldPainLog], 68, '2026-02-23T18:00:00Z');
    expect(freshDeload.action).toBe('deload');
    // 35 days later (>21d) -> stale deload expires!
    const expiredDeload = computeProtocolProgression(fingerProto, [oldPainLog], 68, '2026-03-25T18:00:00Z');
    expect(expiredDeload.action).toBe('maintain');
    expect(expiredDeload.action).not.toBe('deload');

    // 3. Hiatus > 14 days enforces 2-session re-acclimatization (maintain) before allowing +kg progress
    const preHiatusLog = SessionLogSchema.parse({
      id: 'pre_h',
      planId: 'p1',
      sessionId: 'w7_d3',
      weekNumber: 7,
      loggedAt: '2026-02-18T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 80,
      rpe: 8,
      addedWeightKg: 18,
      fingerPain: 0,
      sessionGrade: 'B',
    });
    const back1 = SessionLogSchema.parse({
      ...preHiatusLog,
      id: 'back_1',
      weekNumber: 17,
      loggedAt: '2026-04-27T18:00:00Z', // 68 days later!
    });
    const back2SameWeek = SessionLogSchema.parse({
      ...preHiatusLog,
      id: 'back_2',
      weekNumber: 17,
      loggedAt: '2026-04-29T18:00:00Z', // 2 days after back_1 (same return week!)
    });
    const back3NextWeek = SessionLogSchema.parse({
      ...preHiatusLog,
      id: 'back_3',
      weekNumber: 18,
      loggedAt: '2026-05-04T18:00:00Z', // 3rd clean session back (next week)
    });

    // Even after 2 clean sessions inside the first return week -> MUST stay 'maintain' (NOT +kg!)
    const returnWkSug = computeProtocolProgression(
      fingerProto,
      [preHiatusLog, back1, back2SameWeek],
      68,
      '2026-04-30T18:00:00Z'
    );
    expect(returnWkSug.action).toBe('maintain');

    // After 3rd clean session back (re-acclimatization complete) -> now allows 'progress'!
    const postReaccSug = computeProtocolProgression(
      fingerProto,
      [preHiatusLog, back1, back2SameWeek, back3NextWeek],
      68,
      '2026-05-05T18:00:00Z'
    );
    expect(postReaccSug.action).toBe('progress');

    // Also verify computeProgressionReport anchors stale expiry to latest overall log
    const plan = generateDraftPlan(m1Profile, protocolos, reglasLesiones);
    const laterOtherLog = SessionLogSchema.parse({
      id: 'later_other',
      planId: plan.id,
      sessionId: 'w12_d4',
      weekNumber: 12,
      loggedAt: '2026-04-20T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 40,
      rpe: 5,
    });
    const report = computeProgressionReport(
      plan,
      [{ ...oldPainLog, planId: plan.id, exerciseEntries: [{ protocolId: 'max_hang_7_10s', title: 'MAW', completed: true, loadUsed: '+21 kg' }] }, laterOtherLog],
      protocolos,
      68
    );
    expect(report.byProtocol['max_hang_7_10s']?.action).not.toBe('deload');
  });

  it('Upgrade 4: 3-week clinical elbow return ramp (3x/wk rehab, W+2 <=85%, monotonic taper W11>W12) & 5-day post-trip scaling pass validar_plan.py with 0 errors & 0 warnings', () => {
    const basePlan: MacrocyclePlan = {
      ...generateDraftPlan(m2Profile, protocolos, reglasLesiones),
      startDate: '2026-03-30', // Mon W1
    };

    // 4a. 5-day outdoor rock trip in W6 (Wed May 6 – Sun May 10, 2026)
    const tripRes = applyOutdoorTripToPlan(
      basePlan,
      {
        startDate: '2026-05-06',
        endDate: '2026-05-10',
        tripType: 'outdoor_rock',
        intensity: 'high',
        label: 'Margalef 5d',
      },
      protocolos
    );
    // Trip week W6 marked isDeload = true
    expect(tripRes.plan.microcycles[5].isDeload).toBe(true);
    // W7 Wed (72h post-trip) must NOT contain max_hang_7_10s or min_edge_hang!
    const w7Wed = tripRes.plan.microcycles[6].sessions.find((s) => s.dayOfWeek === 3)!;
    expect(w7Wed.blocks.some((b) => b.category === 'finger_max')).toBe(false);
    expect(w7Wed.highTendonLoad).toBe(false);

    const tripVal = runValidator(tripRes.plan, m2Profile);
    expect(tripVal.errors, `5d trip errors: ${JSON.stringify(tripVal.errors)}`).toEqual([]);
    expect(tripVal.warnings, `5d trip warnings: ${JSON.stringify(tripVal.warnings)}`).toEqual([]);

    // 4b. Mid-cycle elbow flare at W5 -> 3-week ramp (W5, W6, W7), elbow_eccentric_rehab 3x/wk, no board/PE/max_hang/pull_max
    const midElbow = applyClinicalAdjustmentToPlan(basePlan, 'tendon_pain_alert', 5, protocolos, {
      joint: 'elbow',
    });
    const w5RehabSessions = midElbow.microcycles[4].sessions.filter((s) =>
      s.blocks.some((b) => b.protocolId === 'elbow_eccentric_rehab')
    ).length;
    expect(w5RehabSessions).toBeGreaterThanOrEqual(3);
    const w5Ids = midElbow.microcycles[4].sessions.flatMap((s) => s.blocks.map((b) => b.protocolId));
    expect(w5Ids).not.toContain('board_hard_session');
    expect(w5Ids).not.toContain('lead_route_intervals');
    expect(w5Ids).not.toContain('weighted_pullups_max');
    expect(w5Ids).not.toContain('max_hang_7_10s');
    expect(w5Ids).not.toContain('min_edge_hang');
    // W+2 (W7) included as progressive ramp <= 85%
    expect(midElbow.adaptationHistory[0].affectedWeeks).toContain(7);
    expect(midElbow.microcycles[6].volumeMultiplier).toBeLessThanOrEqual(0.85);

    const midElbowVal = runValidator(midElbow, m2Profile);
    expect(midElbowVal.errors, `Mid elbow errors: ${JSON.stringify(midElbowVal.errors)}`).toEqual([]);
    expect(midElbowVal.warnings, `Mid elbow warnings: ${JSON.stringify(midElbowVal.warnings)}`).toEqual([]);

    // 4c. Late elbow flare at W10 (hitting W10 & W11 inside taper!) MUST preserve monotonic taper W11 > W12!
    const lateElbow = applyClinicalAdjustmentToPlan(tripRes.plan, 'tendon_pain_alert', 10, protocolos, {
      joint: 'elbow',
    });
    const w11Load = lateElbow.microcycles[10].targetLoad;
    const w12Load = lateElbow.microcycles[11].targetLoad;
    expect(w12Load, `Monotonic taper W12 (${w12Load}) < W11 (${w11Load})`).toBeLessThan(w11Load);

    const lateElbowVal = runValidator(lateElbow, m2Profile);
    expect(lateElbowVal.errors, `Late elbow errors: ${JSON.stringify(lateElbowVal.errors)}`).toEqual([]);
    expect(lateElbowVal.warnings, `Late elbow warnings: ${JSON.stringify(lateElbowVal.warnings)}`).toEqual([]);
  });

  it('Upgrade 5: External load >=5h/wk trims indoor load & blocks stacked Nordic, ACWR W3 cold-start has no false spike, and systemicAcwr blends external u.a.', () => {
    const zeroExtProfile = ClimberProfileSchema.parse({
      ...m1Profile,
      externalLoad: { otherSports: [], sleepHoursAvg: 7.5, lifeStressLevel: 2 },
    });

    const planWith7h = generateDraftPlan(m1Profile, protocolos, reglasLesiones);
    const planWith0h = generateDraftPlan(zeroExtProfile, protocolos, reglasLesiones);

    const total7h = planWith7h.microcycles.reduce((s, w) => s + w.targetLoad, 0);
    const total0h = planWith0h.microcycles.reduce((s, w) => s + w.targetLoad, 0);
    expect(total7h, `7h external load (${total7h}) must reduce indoor load vs 0h (${total0h})`).toBeLessThan(total0h);

    // Must NOT stack nordic_posterior_chain onto max_strength_alpinism_no_fail
    for (const wk of planWith7h.microcycles) {
      for (const s of wk.sessions) {
        const ids = s.blocks.map((b) => b.protocolId);
        expect(ids.includes('max_strength_alpinism_no_fail') && ids.includes('nordic_posterior_chain')).toBe(false);
      }
    }

    // ACWR W3 cold-start bug fix: 3 weeks of logs with spanDays = 20.2 (<21) must divide by 3 (+1 planned), NOT 4!
    const dayMs = 86_400_000;
    const startMs = Date.parse('2026-01-05T09:00:00Z');
    const w3Logs: SessionLog[] = [];
    for (let wi = 0; wi < 3; wi++) {
      const wk = planWith7h.microcycles[wi];
      for (const s of wk.sessions) {
        // Put W3 last log on Sunday evening (day 20.2 from Mon W1 09:00 -> spanDays = 20.2 < 21!)
        const dayOffset = wi === 2 && s.dayOfWeek === 4 ? 20.2 : wi * 7 + (s.dayOfWeek - 1);
        w3Logs.push(
          SessionLogSchema.parse({
            id: `cs_${wi}_${s.id}`,
            planId: planWith7h.id,
            sessionId: s.id,
            weekNumber: wk.weekNumber,
            loggedAt: new Date(startMs + dayOffset * dayMs).toISOString(),
            status: 'completed',
            actualDurationMinutes: s.durationMinutes,
            rpe: s.targetRpe,
          })
        );
      }
    }
    const w3Analytics = computeTrainingAnalytics(planWith7h, m1Profile, w3Logs, [], { protocolos });
    expect(w3Analytics.acwr, `W3 cold-start ACWR (${w3Analytics.acwr}) must NOT spike > 1.30`).toBeLessThanOrEqual(1.25);
    expect(w3Analytics.clinicalFlags.some((f) => f.id === 'acwr_spike_alert')).toBe(false);
    // Systemic ACWR + external weekly u.a. (3h*60*4 + 4h*60*6.5 = 2280)
    expect(w3Analytics.estimatedExternalWeeklyLoad).toBe(2280);
    expect(w3Analytics.externalLoadSummary?.estimatedWeeklyLoadUa).toBe(2280);
    expect(w3Analytics.systemicAcwr).toBeGreaterThan(0.8);
    expect(w3Analytics.systemicAcwr).toBeLessThanOrEqual(1.25);
  });

  it('Upgrade 6 & 7: Progressive 4-level motor & 3-stage mental progression, zero heavy weights in taper, and physiological block minimums', () => {
    const plan = generateDraftPlan(m2Profile, protocolos, reglasLesiones);

    const blocksByMeso = (mesoId: string) =>
      new Set(
        plan.microcycles
          .filter((w) => w.mesocycleId === mesoId)
          .flatMap((w) => w.sessions.flatMap((s) => s.blocks.map((b) => b.protocolId)))
      );

    const m1 = blocksByMeso('meso_1');
    const m2 = blocksByMeso('meso_2');
    const m3 = blocksByMeso('meso_3');
    const m4 = blocksByMeso('meso_4');

    // Motor learning progression across mesocycles
    expect(m1.has('drill_silent_feet_glue_hands') || m1.has('drill_footwork_precision_edging')).toBe(true);
    expect(m2.has('drill_inward_arcs_dynos') || m2.has('drill_twist_flag_dropknee')).toBe(true);
    expect(m3.has('drill_redpoint_onsight_tactics') || m3.has('drill_find_rest_clipping_efficiency')).toBe(true);

    // 3-stage mental progression
    expect(m1.has('mental_breath_soft_eyes') || m1.has('mental_thinkbox_playbox_routines')).toBe(true);
    expect(m2.has('mental_progressive_falling') || m2.has('mental_appropriate_risk_abc')).toBe(true);
    expect(m3.has('mental_rock_warrior_7_steps') || m4.has('mental_visualization_dual_mode')).toBe(true);

    // Zero heavy general_strength_weights / weighted_pullups_max in peak_taper (meso_4)
    expect(m4.has('general_strength_weights')).toBe(false);
    expect(m4.has('max_strength_alpinism_no_fail')).toBe(false);
    expect(m4.has('weighted_pullups_max')).toBe(false);

    // Physiological minimum durations enforced across ALL sessions
    for (const wk of plan.microcycles) {
      for (const s of wk.sessions) {
        for (const b of s.blocks) {
          if (b.protocolId === 'arc_aerobic_cap') {
            expect(b.durationMinutes, `${s.id} arc_aerobic_cap >= 20m`).toBeGreaterThanOrEqual(20);
          }
          if (b.protocolId === 'max_hang_7_10s' || b.protocolId === 'min_edge_hang') {
            expect(b.durationMinutes, `${s.id} ${b.protocolId} >= 20m`).toBeGreaterThanOrEqual(20);
          }
          if (b.protocolId === 'general_strength_weights') {
            expect(b.durationMinutes, `${s.id} general_strength_weights >= 22m`).toBeGreaterThanOrEqual(22);
          }
        }
      }
    }
  });

  it('Weekly Spacing & Contiguous-Window Rest: [1,2,3,4] maximizes recovery for 2d/3d/4d and NEVER stacks >=3 consecutive climbing days', () => {
    // Helper to check max consecutive climbing days across all 12 weeks (including Sun->Mon wrap)
    const maxConsecutiveClimbingDays = (plan: MacrocyclePlan): number => {
      const climbDays = new Set<number>();
      for (const wk of plan.microcycles) {
        for (const s of wk.sessions) {
          if (s.sessionType === 'climbing') {
            climbDays.add((wk.weekNumber - 1) * 7 + s.dayOfWeek);
          }
        }
      }
      const sorted = [...climbDays].sort((a, b) => a - b);
      let worst = 0;
      let run = 0;
      let prev = -99;
      for (const d of sorted) {
        run = d === prev + 1 ? run + 1 : 1;
        worst = Math.max(worst, run);
        prev = d;
      }
      return worst;
    };

    // Case 1: [1, 2, 3, 4] + daysPerWeek = 2 -> [1, 4] (Mon + Thu, 72h apart — NEVER Mon+Tue!)
    const prof2d = ClimberProfileSchema.parse({
      ...m1Profile,
      preferredDaysOfWeek: [1, 2, 3, 4],
      daysPerWeek: 2,
    });
    const plan2d = generateDraftPlan(prof2d, protocolos, reglasLesiones);
    for (const wk of plan2d.microcycles) {
      expect(wk.sessions.map((s) => s.dayOfWeek)).toEqual([1, 4]);
    }
    expect(maxConsecutiveClimbingDays(plan2d)).toBeLessThanOrEqual(1);
    const val2d = runValidator(plan2d, prof2d);
    expect(val2d.errors, `2d errors: ${JSON.stringify(val2d.errors)}`).toEqual([]);

    // Case 2: [1, 2, 3, 4] + daysPerWeek = 3 + includeGeneralStrength=true -> [1, 2, 4] (Wed FULL REST!)
    const prof3d = ClimberProfileSchema.parse({
      ...m1Profile,
      preferredDaysOfWeek: [1, 2, 3, 4],
      daysPerWeek: 3,
      includeGeneralStrength: true,
    });
    const plan3d = generateDraftPlan(prof3d, protocolos, reglasLesiones);
    for (const wk of plan3d.microcycles) {
      expect(wk.sessions.map((s) => s.dayOfWeek)).toEqual([1, 2, 4]);
      expect(wk.sessions[0].sessionType).toBe('climbing');
      expect(
        wk.sessions[1].sessionType === 'strength_conditioning' ||
          wk.sessions[1].sessionType === 'mobility_recovery'
      ).toBe(true);
      expect(wk.sessions[2].sessionType).toBe('climbing');
    }
    expect(maxConsecutiveClimbingDays(plan3d)).toBe(1);
    const val3d = runValidator(plan3d, prof3d);
    expect(val3d.errors, `3d errors: ${JSON.stringify(val3d.errors)}`).toEqual([]);
    expect(val3d.warnings, `3d warnings: ${JSON.stringify(val3d.warnings)}`).toEqual([]);

    // Case 3: [1, 2, 3, 4] + daysPerWeek = 4 -> Wed is mobility_recovery (RPE 3.5, 0 climbing, 0 weights), 0 consecutive climbing days!
    const prof4d = ClimberProfileSchema.parse({
      ...m1Profile,
      preferredDaysOfWeek: [1, 2, 3, 4],
      daysPerWeek: 4,
      includeGeneralStrength: true,
    });
    const plan4d = generateDraftPlan(prof4d, protocolos, reglasLesiones);
    for (const wk of plan4d.microcycles) {
      expect(wk.sessions.map((s) => s.dayOfWeek)).toEqual([1, 2, 3, 4]);
      const wed = wk.sessions.find((s) => s.dayOfWeek === 3)!;
      expect(wed.sessionType).toBe('mobility_recovery');
      expect(wed.targetRpe).toBeLessThanOrEqual(4.0);
      expect(wed.highTendonLoad).toBe(false);
      expect(wed.durationMinutes).toBeGreaterThanOrEqual(28);
      expect(wed.durationMinutes).toBeLessThanOrEqual(42);
      expect(wed.blocks.every((b) => b.domain !== 'climbing' && b.category !== 'general_strength')).toBe(true);
    }
    expect(maxConsecutiveClimbingDays(plan4d)).toBe(1);
    const val4d = runValidator(plan4d, prof4d);
    expect(val4d.errors, `4d errors: ${JSON.stringify(val4d.errors)}`).toEqual([]);
    expect(val4d.warnings, `4d warnings: ${JSON.stringify(val4d.warnings)}`).toEqual([]);

    // Case 4: includeGeneralStrength=false on [1, 2, 3, 4] (both 3d & 4d) -> 0 runs of >=3 consecutive climbing days!
    for (const daysCount of [3, 4]) {
      const profNoStr = ClimberProfileSchema.parse({
        ...m1Profile,
        preferredDaysOfWeek: [1, 2, 3, 4],
        daysPerWeek: daysCount,
        includeGeneralStrength: false,
      });
      const planNoStr = generateDraftPlan(profNoStr, protocolos, reglasLesiones);
      expect(maxConsecutiveClimbingDays(planNoStr), `no-strength ${daysCount}d max consec climbing`).toBeLessThan(3);
      const valNoStr = runValidator(planNoStr, profNoStr);
      expect(valNoStr.errors, `no-strength ${daysCount}d errors: ${JSON.stringify(valNoStr.errors)}`).toEqual([]);
    }

    // Case 5: Direct validator check — 3 consecutive climbing days => HARD ERROR CONSECUTIVE_CLIMBING_3PLUS;
    // 4 consecutive hard days (RPE >= 6) => WARNING FOUR_CONSECUTIVE_HARD_DAYS
    const badPlan: MacrocyclePlan = JSON.parse(JSON.stringify(plan4d)) as MacrocyclePlan;
    badPlan.microcycles[0].sessions[1] = {
      ...badPlan.microcycles[0].sessions[0],
      id: 'w1_d2_bad',
      dayOfWeek: 2,
      dayLabel: 'Martes',
      highTendonLoad: false,
      targetRpe: 6.5,
      blocks: badPlan.microcycles[0].sessions[3].blocks,
    };
    badPlan.microcycles[0].sessions[2] = {
      ...badPlan.microcycles[0].sessions[3],
      id: 'w1_d3_bad',
      dayOfWeek: 3,
      dayLabel: 'Miércoles',
      highTendonLoad: false,
      targetRpe: 6.5,
    };
    const badVal = runValidator(badPlan, prof4d);
    expect(badVal.errors.some((e) => e.code === 'CONSECUTIVE_CLIMBING_3PLUS')).toBe(true);
    expect(badVal.warnings.some((w) => w.code === 'FOUR_CONSECUTIVE_HARD_DAYS')).toBe(true);
  });
});

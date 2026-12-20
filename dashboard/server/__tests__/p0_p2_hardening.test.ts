import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { computeTrainingAnalytics } from '../analytics.js';
import { exportPlanToMarkdown } from '../exporter.js';
import { createApp } from '../index.js';
import {
  applyClinicalAdjustmentToPlan,
  applyOutdoorTripToPlan,
  classifyClimberTier,
  generateDraftPlan,
} from '../planDraft.js';
import { computeProgressionReport, computeProtocolProgression } from '../progression.js';
import { computePyramidDiagnostics, diagnoseDisciplinePyramid } from '../pyramidDiagnostics.js';
import { loadLibrary, mergeSyncBundle, PROJECT_ROOT, savePlan, saveProfile } from '../storage.js';
import {
  ClimberProfileSchema,
  ClimbingSendEntrySchema,
  MacrocyclePlanSchema,
  SessionLogSchema,
  WeeklyCheckInSchema,
  type ClimberProfile,
  type MacrocyclePlan,
  type SessionLog,
  type WeeklyCheckIn,
} from '../types.js';

const { protocolos, reglasLesiones } = loadLibrary();
const protocolIdSet = new Set(protocolos.map((p) => p.id));

function runValidatorOnTempPlan(plan: MacrocyclePlan, profile: ClimberProfile): {
  passed: boolean;
  errors: Array<{ code: string; location: string; message: string }>;
  warnings: Array<{ code: string; location: string; message: string }>;
} {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-val-'));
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
      const e = err as { stdout?: string; stderr?: string };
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

describe('5-Profile planDraft.ts Hardening + Tightened validar_plan.py Gate', () => {
  const profiles: Record<string, ClimberProfile> = {
    novice: ClimberProfileSchema.parse({
      name: 'Profile A: Novice',
      currentRouteGrade: '5c',
      currentBoulderGrade: '5+',
      goalType: 'general_improvement',
      primaryDiscipline: 'sport_lead',
      planWeeks: 12,
      daysPerWeek: 3,
      minutesPerSession: 75,
      yearsClimbing: 0.5,
      equipment: ['boulder_gym', 'lead_wall', 'weights_rings'],
      injuries: [],
    }),
    youth: ClimberProfileSchema.parse({
      name: 'Profile B: Youth 14yo',
      ageYears: 14,
      ageCategory: 'youth_under_16',
      currentRouteGrade: '7a',
      currentBoulderGrade: '6C',
      goalType: 'boulder',
      primaryDiscipline: 'boulder',
      planWeeks: 12,
      daysPerWeek: 5,
      minutesPerSession: 90,
      yearsClimbing: 3,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'campus_board', 'weights_rings'],
      injuries: [],
    }),
    pulley: ClimberProfileSchema.parse({
      name: 'Profile C: Active A2 Pulley',
      currentRouteGrade: '7b',
      currentBoulderGrade: '7A',
      goalType: 'sport_lead',
      primaryDiscipline: 'sport_lead',
      planWeeks: 12,
      daysPerWeek: 4,
      minutesPerSession: 90,
      yearsClimbing: 5,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'campus_board', 'weights_rings'],
      injuries: [{ type: 'pulley_a2_a4', status: 'active' }],
    }),
    masterElbow: ClimberProfileSchema.parse({
      name: 'Profile D: Master 55yo + Recovering Elbow',
      ageYears: 55,
      ageCategory: 'masters_50_plus',
      currentRouteGrade: '6c+',
      currentBoulderGrade: '6B+',
      goalType: 'sport_lead',
      primaryDiscipline: 'sport_lead',
      preferredDaysOfWeek: [1, 2, 4, 6],
      planWeeks: 12,
      daysPerWeek: 4,
      minutesPerSession: 105,
      yearsClimbing: 10,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
      injuries: [{ type: 'elbow_tendinopathy', status: 'recovering' }],
    }),
    eliteBoulder: ClimberProfileSchema.parse({
      name: 'Profile E: Elite 8A Boulderer',
      currentRouteGrade: '7c',
      currentBoulderGrade: '8A',
      goalType: 'boulder',
      primaryDiscipline: 'boulder',
      planWeeks: 12,
      daysPerWeek: 5,
      minutesPerSession: 120,
      yearsClimbing: 9,
      equipment: [
        'boulder_gym',
        'system_board',
        'spray_wall',
        'hangboard',
        'campus_board',
        'weights_rings',
      ],
      injuries: [],
    }),
  };

  it('classifies Elite 8A boulderer as elite and passes validar_plan.py with 0 hard errors on ALL 5 profiles', () => {
    expect(classifyClimberTier(profiles.eliteBoulder)).toBe('elite');
    expect(classifyClimberTier(profiles.novice)).toBe('novice');

    for (const [key, prof] of Object.entries(profiles)) {
      const plan = generateDraftPlan(prof, protocolos, reglasLesiones);

      // Exact duration sync on EVERY session
      for (const wk of plan.microcycles) {
        for (const s of wk.sessions) {
          const sumDur = s.blocks.reduce((acc, b) => acc + b.durationMinutes, 0);
          expect(s.durationMinutes, `${key} ${s.id} duration sync`).toBe(sumDur);
        }
      }

      // 2-week progressive taper on 12-week plans (W11 -> W12 decreasing)
      const w11 = plan.microcycles[10];
      const w12 = plan.microcycles[11];
      expect(w12.targetLoad, `${key} progressive taper W12 < W11`).toBeLessThan(w11.targetLoad);

      // Tightened validar_plan.py gate -> 0 hard errors!
      const report = runValidatorOnTempPlan(plan, prof);
      expect(report.errors, `${key} validator errors: ${JSON.stringify(report.errors)}`).toEqual([]);
      expect(report.passed, `${key} validator pass`).toBe(true);
    }
  });

  it('fixes Novice W9-W11 climbing volume, Youth <16 blocks, Pulley prehab dedup, Master >50 warmup/elbow, and Elite board usage', () => {
    // Novice W9-W10 has real climbing blocks (no empty main block)
    const novPlan = generateDraftPlan(profiles.novice, protocolos, reglasLesiones);
    const novW9Mon = novPlan.microcycles[8].sessions[0];
    expect(
      novW9Mon.blocks.some((b) =>
        ['boulder_pyramids', 'boulder_pyramids_1_2_4_8', 'volume_mileage_boulders', 'arc_aerobic_cap', 'drill_redpoint_onsight_tactics', 'threshold_intervals'].includes(b.protocolId)
      )
    ).toBe(true);

    // Youth <16 blocks limit_bouldering, boulder_4x4_pe, lockoff_isometric, and HTL
    const youthPlan = generateDraftPlan(profiles.youth, protocolos, reglasLesiones);
    for (const wk of youthPlan.microcycles) {
      for (const s of wk.sessions) {
        expect(s.highTendonLoad).toBe(false);
        for (const b of s.blocks) {
          expect(['limit_bouldering', 'boulder_4x4_pe', 'lockoff_isometric', 'weighted_pullups_max']).not.toContain(
            b.protocolId
          );
        }
      }
    }

    // Active A2 Pulley: includes BOTH required prehabs, NO boulder_4x4_pe, NO duplicate pulley_progressive_rehab in same session
    const pulleyPlan = generateDraftPlan(profiles.pulley, protocolos, reglasLesiones);
    const pulleyPids = new Set<string>();
    for (const wk of pulleyPlan.microcycles) {
      for (const s of wk.sessions) {
        const rehabCount = s.blocks.filter((b) => b.protocolId === 'pulley_progressive_rehab').length;
        expect(rehabCount).toBeLessThanOrEqual(1);
        for (const b of s.blocks) {
          expect(b.protocolId).not.toBe('boulder_4x4_pe');
          pulleyPids.add(b.protocolId);
        }
      }
    }
    expect(pulleyPids.has('pulley_progressive_rehab')).toBe(true);
    expect(pulleyPids.has('tendon_glides_lumbricals')).toBe(true);

    // Master >50 + recovering elbow: >=30m warmup on climbing days, no weighted_pullups_max, includes antagonist_wrist_forearm, no consecutive RPE>=7.5
    const masterPlan = generateDraftPlan(profiles.masterElbow, protocolos, reglasLesiones);
    const masterPids = new Set<string>();
    for (const wk of masterPlan.microcycles) {
      for (let i = 0; i < wk.sessions.length; i++) {
        const s = wk.sessions[i];
        if (s.sessionType === 'climbing' || s.sessionType === 'hybrid') {
          expect(s.blocks[0].durationMinutes).toBeGreaterThanOrEqual(30);
        }
        for (const b of s.blocks) {
          expect(b.protocolId).not.toBe('weighted_pullups_max');
          masterPids.add(b.protocolId);
        }
        if (i > 0 && s.dayOfWeek - wk.sessions[i - 1].dayOfWeek === 1) {
          expect(wk.sessions[i - 1].targetRpe >= 7.5 && s.targetRpe >= 7.5).toBe(false);
        }
      }
    }
    expect(masterPids.has('elbow_eccentric_rehab')).toBe(true);
    expect(masterPids.has('antagonist_wrist_forearm')).toBe(true);

    // Elite boulderer utilizes system_board / one_arm_hang_prog and has real climbing in W9-W10
    const elitePlan = generateDraftPlan(profiles.eliteBoulder, protocolos, reglasLesiones);
    const elitePids = new Set(
      elitePlan.microcycles.flatMap((w) => w.sessions.flatMap((s) => s.blocks.map((b) => b.protocolId)))
    );
    expect(elitePids.has('board_hard_session') || elitePids.has('system_wall_hypertrophy_recruitment')).toBe(true);
    expect(elitePids.has('one_arm_hang_prog') || elitePids.has('rfd_one_arm_levernier')).toBe(true);
    const eliteW9Mon = elitePlan.microcycles[8].sessions[0];
    expect(eliteW9Mon.blocks.some((b) => b.category === 'power_boulder')).toBe(true);
  });
});

describe('2-Macrocycle Rollover, ACWR Cold-Start, Progression Ceilings, Joint-Aware Adjuster & Pyramid 12m Window', () => {
  const personalProfile = ClimberProfileSchema.parse({
    name: 'Escalador 7a->7b',
    currentRouteGrade: '7a',
    currentBoulderGrade: '6B+',
    goalType: 'specific_project',
    primaryDiscipline: 'sport_lead',
    planWeeks: 12,
    daysPerWeek: 4,
    minutesPerSession: 120,
    yearsClimbing: 6,
    bodyWeightKg: 68,
    equipment: ['boulder_gym', 'lead_wall', 'system_board', 'hangboard', 'weights_rings'],
    externalLoad: {
      otherSports: [
        { name: 'Bici commuting', hoursPerWeek: 3, intensity: 'low' },
        { name: 'Esquí travesía', hoursPerWeek: 4, intensity: 'moderate' },
      ],
      sleepHoursAvg: 7.5,
      lifeStressLevel: 2,
    },
  });

  it('scopes weeklyLoadSeries & adherencePct to active plan.id and sorts latestCheckIn by recordedAt DESC across M1->M2', () => {
    const planM1 = {
      ...generateDraftPlan(personalProfile, protocolos, reglasLesiones),
      id: 'plan_m1',
      startDate: '2026-12-07',
      createdAt: '2026-12-07T08:00:00Z',
    };
    const planM2 = {
      ...generateDraftPlan(personalProfile, protocolos, reglasLesiones),
      id: 'plan_m2',
      startDate: '2027-03-01',
      createdAt: '2027-03-01T08:00:00Z',
    };

    const logs: SessionLog[] = [
      // M1 Week 1 logs (must NOT sum into M2 Week 1!)
      SessionLogSchema.parse({
        id: 'm1_w1_1',
        planId: 'plan_m1',
        sessionId: 'w1_d1',
        weekNumber: 1,
        loggedAt: '2026-12-07T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 7.5,
      }),
      SessionLogSchema.parse({
        id: 'm1_w12_1',
        planId: 'plan_m1',
        sessionId: 'w12_d1',
        weekNumber: 12,
        loggedAt: '2027-02-22T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 60,
        rpe: 6,
      }),
      // M2 Week 1 single log (600 u.a.)
      SessionLogSchema.parse({
        id: 'm2_w1_1',
        planId: 'plan_m2',
        sessionId: 'w1_d1',
        weekNumber: 1,
        loggedAt: '2027-03-01T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 7.5,
      }),
    ];

    const checkins: WeeklyCheckIn[] = [
      WeeklyCheckInSchema.parse({
        id: 'ci_m1_w12',
        weekNumber: 12,
        recordedAt: '2027-02-28T20:00:00Z',
        overallGradeAF: 'A',
        skinCondition1to5: 5,
      }),
      WeeklyCheckInSchema.parse({
        id: 'ci_m2_w1',
        weekNumber: 1,
        recordedAt: '2027-03-07T20:00:00Z',
        overallGradeAF: 'B',
        skinCondition1to5: 2,
        pain24hIssues: true,
        persistentPainNotes: 'Codo medial 3/10',
      }),
    ];

    const analytics = computeTrainingAnalytics(planM2, personalProfile, logs, [], {
      checkins,
      protocolos,
    });

    // M2 Week 1 must only reflect M2's 600 u.a., NOT M1+M2 (1200 u.a.)
    expect(analytics.weeklyLoadSeries[0].actualLoad).toBe(600);
    // Adherence: 1 completed out of 4 planned sessions in M2 Week 1 = 25% (NOT 100%!)
    expect(analytics.adherencePct).toBe(25);
    // latestCheckIn MUST be ci_m2_w1 (newer recordedAt), NOT ci_m1_w12!
    expect(analytics.latestCheckIn?.id).toBe('ci_m2_w1');
    const flagIds = analytics.clinicalFlags.map((f) => f.id);
    expect(flagIds).toContain('checkin_skin_alert');
    expect(flagIds).toContain('checkin_pain_24h_alert');
    // External load summary
    expect(analytics.externalLoadSummary?.totalHoursPerWeek).toBe(7);
    expect(analytics.externalLoadSummary?.loadLevel).toBe('high');
  });

  it('prevents ACWR cold-start false CRITICAL spikes on W1-W3 100% adherence and enforces strict <7d window', () => {
    const plan = generateDraftPlan(personalProfile, protocolos, reglasLesiones);
    const w1 = plan.microcycles[0];
    const startMs = Date.parse('2026-12-07T18:00:00Z');
    const dayMs = 86_400_000;

    // 100% adherence across Weeks 1, 2, 3
    const logs: SessionLog[] = [];
    for (let wi = 0; wi < 3; wi++) {
      const wk = plan.microcycles[wi];
      for (const s of wk.sessions) {
        const dt = new Date(startMs + (wi * 7 + (s.dayOfWeek - 1)) * dayMs).toISOString();
        logs.push(
          SessionLogSchema.parse({
            id: `l_w${wk.weekNumber}_${s.id}`,
            planId: plan.id,
            sessionId: s.id,
            weekNumber: wk.weekNumber,
            loggedAt: dt,
            status: 'completed',
            actualDurationMinutes: s.durationMinutes,
            rpe: s.targetRpe,
          })
        );
      }
      const analytics = computeTrainingAnalytics(plan, personalProfile, logs, [], { protocolos });
      expect(analytics.acwr, `W${wk.weekNumber} ACWR`).toBeGreaterThanOrEqual(0.85);
      expect(analytics.acwr, `W${wk.weekNumber} ACWR`).toBeLessThanOrEqual(1.25);
      expect(analytics.clinicalFlags.some((f) => f.id === 'acwr_spike_alert')).toBe(false);
    }

    // Strict < 7 day window check: a log exactly 7.0 days before anchor must NOT be in acuteLoad7d
    const exact7Logs = [
      SessionLogSchema.parse({
        id: 't0',
        planId: plan.id,
        sessionId: w1.sessions[0].id,
        weekNumber: 1,
        loggedAt: '2026-12-07T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 7,
      }),
      SessionLogSchema.parse({
        id: 't7',
        planId: plan.id,
        sessionId: w1.sessions[0].id,
        weekNumber: 2,
        loggedAt: '2026-12-14T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 7,
      }),
    ];
    const strictRes = computeTrainingAnalytics(plan, personalProfile, exact7Logs, [], { protocolos });
    expect(strictRes.acuteLoad7d).toBe(560); // Only t7, NOT t0+t7 (1120)!
  });

  it('enforces progression routine exclusions, physiological ceilings, no load bleed, and pain escalation', () => {
    // 1. Warmup/mobility/prehab return action: 'routine' even on pain 4/10
    const painLog = SessionLogSchema.parse({
      id: 'p_1',
      planId: 'p1',
      sessionId: 'w1_d1',
      weekNumber: 1,
      loggedAt: '2026-12-07T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 80,
      rpe: 8,
      addedWeightKg: 20,
      fingerPain: 4,
    });
    const warmupSug = computeProtocolProgression(
      { id: 'warmup_progressive_standard', name: 'Warmup', category: 'warmup', domain: 'climbing' },
      [painLog],
      68
    );
    expect(warmupSug.action).toBe('routine');
    expect(warmupSug.recommendedLoadKg).toBeUndefined();

    const stretchSug = computeProtocolProgression(
      { id: 'feehally_10_daily_stretches', name: '10 Stretches', category: 'mobility_flexibility', domain: 'mobility' },
      [painLog],
      68
    );
    expect(stretchSug.action).toBe('routine');
    expect(stretchSug.recommendedLoadKg).toBeUndefined();

    // 2. Physiological ceilings: 68kg climber -> finger ceiling = 40.8kg (<=50, <=80), pull ceiling = 51kg (<=60, <=80)
    const highFingerLogs = [1, 2].map((i) =>
      SessionLogSchema.parse({
        id: `hf_${i}`,
        planId: 'p1',
        sessionId: 'w1_d3',
        weekNumber: i,
        loggedAt: `2026-12-0${i}T18:00:00Z`,
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 8,
        addedWeightKg: 42,
        fingerPain: 0,
        sessionGrade: 'B',
      })
    );
    const ceilFinger = computeProtocolProgression(
      { id: 'max_hang_7_10s', name: 'Max Hang', category: 'finger_max', domain: 'climbing' },
      highFingerLogs,
      68
    );
    expect(ceilFinger.action).toBe('maintain');
    expect(ceilFinger.recommendedLoadKg).toBeLessThanOrEqual(41);

    // 3. No cross-exercise load bleed onto nordic_posterior_chain
    const tueLog = SessionLogSchema.parse({
      id: 'tue_1',
      planId: 'p1',
      sessionId: 'w1_d2',
      weekNumber: 1,
      loggedAt: '2026-12-08T18:00:00Z',
      status: 'completed',
      actualDurationMinutes: 70,
      rpe: 7.5,
      addedWeightKg: 30.5,
      exerciseEntries: [
        { protocolId: 'weighted_pullups_max', title: 'Pullups', completed: true, loadUsed: '+30.5 kg' },
        { protocolId: 'nordic_posterior_chain', title: 'Nordics', completed: true },
      ],
    });
    const nordicSug = computeProtocolProgression(
      { id: 'nordic_posterior_chain', name: 'Nordics', category: 'general_strength', domain: 'strength' },
      [tueLog, { ...tueLog, id: 'tue_2', loggedAt: '2026-12-15T18:00:00Z' }],
      68
    );
    expect(nordicSug.previousLoadKg).toBeUndefined();
    expect(nordicSug.recommendedLoadKg).toBeUndefined();

    // 4. Consecutive pain deloads escalate to clinical review
    const painLog2 = SessionLogSchema.parse({ ...painLog, id: 'p_2', loggedAt: '2026-12-10T18:00:00Z' });
    const escalated = computeProtocolProgression(
      { id: 'max_hang_7_10s', name: 'Max Hang', category: 'finger_max', domain: 'climbing' },
      [painLog, painLog2],
      68
    );
    expect(escalated.action).toBe('deload');
    expect(escalated.badgeLabel).toContain('PARAR');
  });

  it('acts on ALL check-in & youth flags and performs joint-aware elbow/finger substitutions', () => {
    const basePlan = generateDraftPlan(personalProfile, protocolos, reglasLesiones);

    // Elbow flare removes weighted_pullups_max and adds elbow_eccentric_rehab
    const elbowAdapted = applyClinicalAdjustmentToPlan(basePlan, 'tendon_pain_alert', 5, protocolos, {
      joint: 'elbow',
    });
    const w5Blocks = elbowAdapted.microcycles[4].sessions.flatMap((s) => s.blocks.map((b) => b.protocolId));
    expect(w5Blocks).not.toContain('weighted_pullups_max');
    expect(w5Blocks).not.toContain('lockoff_isometric');
    expect(w5Blocks).toContain('elbow_eccentric_rehab');
    expect(elbowAdapted.adaptationHistory.length).toBe(1);

    // All 4 checkin_* flags + youth_u16_guardrail produce non-empty affectedWeeks!
    for (const flag of [
      'checkin_skin_alert',
      'checkin_fatigue_af_alert',
      'checkin_pain_24h_alert',
      'checkin_coros_recovery_alert',
      'youth_u16_guardrail',
    ]) {
      const res = applyClinicalAdjustmentToPlan(basePlan, flag, 5, protocolos);
      expect(res.adaptationHistory.length, `Flag ${flag} must log adaptation`).toBe(1);
      expect(res.adaptationHistory[0].affectedWeeks.length, `Flag ${flag} affectedWeeks`).toBeGreaterThan(0);
    }
  });

  it('uses 100% valid biblioteca protocol IDs in pyramidDiagnostics and filters out stale >12m sends', () => {
    const sends = [
      // Stale 2.5-year-old 8a send -> MUST be excluded by default 12-month rolling window!
      ClimbingSendEntrySchema.parse({
        id: 'old_8a',
        date: '2024-06-15',
        discipline: 'route',
        grade: '8a',
        style: 'redpoint',
        terrainStyle: 'overhang',
      }),
      ClimbingSendEntrySchema.parse({
        id: 'cur_1',
        date: '2026-11-10',
        discipline: 'route',
        grade: '7b',
        style: 'redpoint',
        terrainStyle: 'overhang',
      }),
      ClimbingSendEntrySchema.parse({
        id: 'cur_2',
        date: '2026-11-15',
        discipline: 'route',
        grade: '7a',
        style: 'flash',
        terrainStyle: 'vertical',
      }),
      ClimbingSendEntrySchema.parse({
        id: 'cur_3',
        date: '2026-11-20',
        discipline: 'route',
        grade: '6c+',
        style: 'onsight',
        terrainStyle: 'slab',
      }),
    ];

    const diag = computePyramidDiagnostics(sends, personalProfile);
    expect(diag.route.topGrade).toBe('7b'); // NOT '8a'!
    expect(diag.route.totalSends).toBe(3);

    // Verify 100% of suggestedProtocolIds exist in biblioteca/protocolos.json across all bottleneck scenarios
    const allScenarios = [
      diagnoseDisciplinePyramid([], 'route', 'french'),
      diagnoseDisciplinePyramid(sends, 'route', 'french'),
      diagnoseDisciplinePyramid(
        [
          ClimbingSendEntrySchema.parse({ id: 'o1', date: '2026-11-01', discipline: 'route', grade: '7b+', style: 'redpoint', terrainStyle: 'overhang' }),
          ClimbingSendEntrySchema.parse({ id: 'o2', date: '2026-11-02', discipline: 'route', grade: '7b', style: 'redpoint', terrainStyle: 'overhang' }),
          ClimbingSendEntrySchema.parse({ id: 'o3', date: '2026-11-03', discipline: 'route', grade: '7b', style: 'redpoint', terrainStyle: 'overhang' }),
          ClimbingSendEntrySchema.parse({ id: 'o4', date: '2026-11-04', discipline: 'route', grade: '6c', style: 'onsight', terrainStyle: 'overhang' }),
          ClimbingSendEntrySchema.parse({ id: 'o5', date: '2026-11-05', discipline: 'route', grade: '6c', style: 'onsight', terrainStyle: 'overhang' }),
        ],
        'route',
        'french'
      ),
    ];
    for (const sc of allScenarios) {
      for (const rec of sc.recommendations) {
        for (const pid of rec.suggestedProtocolIds) {
          expect(protocolIdSet.has(pid), `Invalid pyramid suggestedProtocolId: ${pid}`).toBe(true);
        }
      }
    }
  });

  it('applies Outdoor/Ski Trip Mode with ±48h micro-taper & tendon deload and stays validar_plan.py-clean', () => {
    const plan: MacrocyclePlan = {
      ...generateDraftPlan(personalProfile, protocolos, reglasLesiones),
      startDate: '2026-12-07', // Monday W1
    };
    // Weekend rock trip on Saturday-Sunday of Week 5 (2027-01-09..2027-01-10)
    // Hits W5 Thu/Fri pre-trip (48h) and W6 Mon/Tue post-trip (48h)
    const tripRes = applyOutdoorTripToPlan(
      plan,
      {
        startDate: '2027-01-09',
        endDate: '2027-01-10',
        tripType: 'outdoor_rock',
        intensity: 'high',
        label: 'Siurana Weekend',
      },
      protocolos
    );
    expect(tripRes.affectedWeeks.length).toBeGreaterThanOrEqual(1);
    expect(tripRes.plan.adaptationHistory.some((a) => a.flagId === 'outdoor_trip_mode')).toBe(true);

    // Every modified session retains exact duration sync
    for (const wk of tripRes.plan.microcycles) {
      for (const s of wk.sessions) {
        expect(s.durationMinutes).toBe(s.blocks.reduce((acc, b) => acc + b.durationMinutes, 0));
      }
    }

    const val = runValidatorOnTempPlan(tripRes.plan, personalProfile);
    expect(val.errors, `Outdoor trip plan errors: ${JSON.stringify(val.errors)}`).toEqual([]);
    expect(val.passed).toBe(true);
  });
});

describe('API E2E: Macrocycle 2 Rollover via mergeSyncBundle & POST /api/plan/outdoor-trip', () => {
  let tmpDir = '';
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-p0p2-e2e-'));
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

  it('accepts newer Macrocycle 2 in mergeSyncBundle for non-template personal profiles and serves POST /api/plan/outdoor-trip', async () => {
    const personal = saveProfile(
      ClimberProfileSchema.parse({
        name: 'Personal Non-Template',
        isTemplate: false,
        currentRouteGrade: '7a',
        currentBoulderGrade: '6B+',
        goalType: 'sport_lead',
        daysPerWeek: 4,
        minutesPerSession: 100,
        yearsClimbing: 5,
        equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
      })
    );
    const m1 = savePlan(
      MacrocyclePlanSchema.parse({
        ...generateDraftPlan(personal, protocolos, reglasLesiones),
        id: 'plan_m1_personal',
        isDraftTemplate: false,
        startDate: '2026-12-07',
        createdAt: '2026-12-07T08:00:00.000Z',
      })
    );
    expect(m1.id).toBe('plan_m1_personal');

    // Sync bundle carrying Macrocycle 2
    const m2 = MacrocyclePlanSchema.parse({
      ...generateDraftPlan(personal, protocolos, reglasLesiones),
      id: 'plan_m2_personal',
      isDraftTemplate: false,
      startDate: '2027-03-01',
      createdAt: '2027-03-01T08:00:00.000Z',
    });
    const mergeRes = mergeSyncBundle({
      schemaVersion: 2,
      bundleVersion: '2.1',
      exportedAt: '2027-03-01T09:00:00.000Z',
      source: 'cli',
      plan: m2,
      logs: [],
      sends: [],
      checkins: [],
    });
    expect(mergeRes.planUpdated).toBe(true);
    expect(mergeRes.state.plan.id).toBe('plan_m2_personal');

    // POST /api/plan/outdoor-trip persists plan.json + plan.md and returns affectedWeeks
    const tripRes = await fetch(`${baseUrl}/api/plan/outdoor-trip`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        startDate: '2027-03-06',
        endDate: '2027-03-07',
        tripType: 'ski_touring',
        intensity: 'high',
        label: 'Travesía Pirineos',
      }),
    });
    expect(tripRes.status).toBe(200);
    const tripJson = await tripRes.json();
    expect(tripJson.affectedWeeks.length).toBeGreaterThanOrEqual(1);
    expect(tripJson.plan.adaptationHistory.some((a: { flagId: string }) => a.flagId === 'outdoor_trip_mode')).toBe(true);
    const persistedMd = fs.readFileSync(path.join(tmpDir, 'plan.md'), 'utf-8');
    expect(persistedMd).toContain('Travesía Pirineos');
  });
});

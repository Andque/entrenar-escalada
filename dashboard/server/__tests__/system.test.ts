import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { computeSixAreaProfile, computeTrainingAnalytics } from '../analytics.js';
import { exportCoachingBrief, exportPlanToMarkdown } from '../exporter.js';
import { convertGrade, parseGradeToIndex, shiftGrade } from '../grades.js';
import { applyClinicalAdjustmentToPlan, generateDraftPlan, type InjuryRuleDef, type ProtocolDef } from '../planDraft.js';
import { BIBLIOTECA_DIR, loadLibrary } from '../storage.js';
import {
  BenchmarkEntrySchema,
  ClimberProfileSchema,
  InjuryRuleV2Schema,
  ProtocolV2Schema,
  SessionLogSchema,
  type BenchmarkEntry,
  type SessionLog,
} from '../types.js';

const fuentes = JSON.parse(fs.readFileSync(path.join(BIBLIOTECA_DIR, 'fuentes.json'), 'utf-8')) as Array<{
  id: string;
  kind: string;
}>;
const protocolos = JSON.parse(fs.readFileSync(path.join(BIBLIOTECA_DIR, 'protocolos.json'), 'utf-8')) as ProtocolDef[];
const reglasLesiones = JSON.parse(
  fs.readFileSync(path.join(BIBLIOTECA_DIR, 'reglas_lesiones.json'), 'utf-8')
) as Record<string, InjuryRuleDef>;

describe('Biblioteca v2 Integrity & Traceability', () => {
  it('has all 8 project books and 13 scientific papers', () => {
    expect(fuentes.filter((f) => f.kind === 'book').length).toBe(8);
    expect(fuentes.filter((f) => f.kind === 'paper').length).toBe(13);
  });

  it('has 83 v2 protocols parsing cleanly against ProtocolV2Schema with 100% valid citations', () => {
    expect(protocolos.length).toBe(83);
    expect(protocolos.some((p) => p.domain === 'strength')).toBe(true);
    expect(protocolos.some((p) => p.domain === 'mobility')).toBe(true);

    const sourceIds = new Set(fuentes.map((f) => f.id));
    for (const raw of protocolos) {
      const p = ProtocolV2Schema.parse(raw);
      expect(p.schemaVersion).toBe(2);
      expect(p.citations.length).toBeGreaterThanOrEqual(1);
      for (const c of p.citations) {
        expect(sourceIds.has(c.sourceId), `Unknown source ${c.sourceId} in ${p.id}`).toBe(true);
        expect(c.chapter.trim().length).toBeGreaterThan(0);
        expect(c.pages.trim().length).toBeGreaterThan(0);
        expect(c.rationale.trim().length).toBeGreaterThan(0);
      }
    }
  });

  it('has all 8 v2 injury rules parsing cleanly with valid protocol & source refs', () => {
    const keys = Object.keys(reglasLesiones);
    expect(keys.length).toBe(8);
    expect(keys).toContain('youth_epiphysis_growth_plate');
    expect(keys).toContain('lower_back_knee_overuse');

    const sourceIds = new Set(fuentes.map((f) => f.id));
    const protocolIds = new Set(protocolos.map((p) => p.id));
    for (const rawRule of Object.values(reglasLesiones)) {
      const rule = InjuryRuleV2Schema.parse(rawRule);
      expect(rule.schemaVersion).toBe(2);
      expect(rule.rule24hCheck.length).toBeGreaterThan(0);
      expect(rule.deloadTrigger.length).toBeGreaterThan(0);
      expect(rule.returnToClimbCriteria.length).toBeGreaterThanOrEqual(1);
      for (const c of rule.citations) {
        expect(sourceIds.has(c.sourceId)).toBe(true);
      }
      for (const list of Object.values(rule.requiredPrehabProtocolIds)) {
        for (const pid of list) {
          expect(protocolIds.has(pid), `Unknown prehab ${pid}`).toBe(true);
        }
      }
      for (const list of Object.values(rule.forbiddenProtocolIds)) {
        for (const pid of list) {
          expect(protocolIds.has(pid), `Unknown forbidden protocol ${pid}`).toBe(true);
        }
      }
    }
  });

  it('loads motor/tests_benchmarks.json and motor/reglas_decision.json via loadLibrary()', () => {
    const lib = loadLibrary();
    expect(lib.protocolos.length).toBe(83);
    expect(Object.keys(lib.reglasLesiones).length).toBe(8);
    expect(lib.testsBenchmarks.tests.length).toBeGreaterThanOrEqual(20);
    expect(lib.reglasDecision.rules.length).toBeGreaterThanOrEqual(20);
    expect(lib.reglasDecision.forbiddenCombinations.length).toBeGreaterThanOrEqual(20);
  });
});

describe('Grade Converter', () => {
  it('converts between french, font, vscale, and yds', () => {
    expect(convertGrade('7a', 'french', 'yds')).toBe('5.12a');
    expect(convertGrade('7B', 'font', 'vscale')).toBe('V8');
    expect(shiftGrade('7a', 'french', 2)).toBe('7b');
    expect(parseGradeToIndex('8a', 'french')).toBe(18);
  });
});

describe('Plan Draft Generator, Safety, Youth <16 & v2 Injury Rules', () => {
  it('generates general strength and mobility blocks alongside climbing without consecutive highTendonLoad', () => {
    const profile = ClimberProfileSchema.parse({
      name: 'Escalador Avanzado',
      currentRouteGrade: '7c',
      currentBoulderGrade: '7A+',
      goalType: 'specific_project',
      projectName: 'Proyecto 8a',
      projectTargetGrade: '8a',
      planWeeks: 12,
      daysPerWeek: 5,
      minutesPerSession: 100,
      yearsClimbing: 5,
      includeGeneralStrength: true,
      includeMobilityWork: true,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'campus_board', 'weights_rings'],
      injuries: [],
    });

    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    expect(plan.schemaVersion).toBe(2);
    expect(plan.totalWeeks).toBe(12);
    expect(plan.microcycles.some((w) => w.isDeload)).toBe(true);

    const w1 = plan.microcycles[0];
    expect(w1.sessions.some((s) => s.sessionType === 'strength_conditioning')).toBe(true);
    expect(w1.sessions.some((s) => s.sessionType === 'mobility_recovery')).toBe(true);

    for (const week of plan.microcycles) {
      for (let i = 1; i < week.sessions.length; i++) {
        const prev = week.sessions[i - 1];
        const curr = week.sessions[i];
        if (curr.dayOfWeek - prev.dayOfWeek === 1) {
          expect(prev.highTendonLoad && curr.highTendonLoad).toBe(false);
        }
      }
    }
  });

  it('blocks campus, max hangs, and limit bouldering for active A2 pulley injury', () => {
    const profile = ClimberProfileSchema.parse({
      name: 'Lesión Polea',
      currentRouteGrade: '7a',
      currentBoulderGrade: '6C',
      goalType: 'sport_lead',
      daysPerWeek: 4,
      minutesPerSession: 80,
      yearsClimbing: 4,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'campus_board', 'weights_rings'],
      injuries: [{ type: 'pulley_a2_a4', status: 'active' }],
    });

    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    expect(plan.periodizationModelId).toBe('foundation_skill');
    for (const week of plan.microcycles) {
      for (const s of week.sessions) {
        for (const b of s.blocks) {
          expect(['max_hang_7_10s', 'min_edge_hang', 'limit_bouldering', 'campus_laddering']).not.toContain(
            b.protocolId
          );
        }
      }
    }
  });

  it('strictly enforces youth <16 guardrails (blocks campus & youthForbidden protocols and caps <=4 days)', () => {
    const youthProfile = ClimberProfileSchema.parse({
      name: 'Escalador Sub-16',
      ageYears: 14,
      ageCategory: 'youth_under_16',
      primaryDiscipline: 'boulder',
      currentRouteGrade: '7b',
      currentBoulderGrade: '7A',
      goalType: 'boulder',
      planWeeks: 8,
      daysPerWeek: 5,
      minutesPerSession: 90,
      yearsClimbing: 4,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'campus_board', 'weights_rings'],
      injuries: [],
    });

    const plan = generateDraftPlan(youthProfile, protocolos, reglasLesiones);
    expect(plan.periodizationModelId).toBe('foundation_skill');
    expect(plan.safetyConstraintsApplied.some((c) => c.includes('<16'))).toBe(true);

    const protocolMap = new Map(protocolos.map((p) => [p.id, p]));
    for (const week of plan.microcycles) {
      expect(week.sessions.length).toBeLessThanOrEqual(4);
      for (const s of week.sessions) {
        for (const b of s.blocks) {
          const def = protocolMap.get(b.protocolId);
          expect(def).toBeDefined();
          expect(def?.category).not.toBe('campus');
          expect(def?.ageRestrictions?.youthForbidden).toBe(false);
          expect(def?.ageRestrictions?.minAge ?? 0).toBeLessThan(16);
        }
      }
    }
  });

  it('respects lower_back_knee_overuse active injury rules', () => {
    const profile = ClimberProfileSchema.parse({
      name: 'Rodilla / Lumbar Activa',
      currentRouteGrade: '7a',
      currentBoulderGrade: '6B+',
      goalType: 'sport_lead',
      daysPerWeek: 4,
      minutesPerSession: 90,
      yearsClimbing: 4,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
      injuries: [{ type: 'lower_back_knee_overuse', status: 'active' }],
    });

    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    for (const week of plan.microcycles) {
      for (const s of week.sessions) {
        for (const b of s.blocks) {
          expect([
            'general_strength_weights',
            'nordic_posterior_chain',
            'max_strength_alpinism_no_fail',
            'drill_twist_flag_dropknee',
          ]).not.toContain(b.protocolId);
        }
      }
    }
  });
});

describe('6-Area Diagnostics, v2 Clinical Flags (24h Pain, A-F Fatigue, RHR, Youth) & Exporters', () => {
  it('identifies strong vs limiter areas with v2 benchmarks and triggers v2 clinical flags', () => {
    const profile = ClimberProfileSchema.parse({
      name: 'Perfil Prueba v2',
      ageYears: 15,
      ageCategory: 'youth_under_16',
      primaryDiscipline: 'sport_lead',
      currentRouteGrade: '7b',
      currentBoulderGrade: '7A',
      goalType: 'sport_lead',
      daysPerWeek: 4,
      minutesPerSession: 90,
      yearsClimbing: 4,
      equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
      externalLoad: {
        otherSports: [{ name: 'Bici', hoursPerWeek: 3, intensity: 'low' }],
        sleepHoursAvg: 9,
        lifeStressLevel: 2,
      },
      mentalProfile: { fallComfortLevel: 3, mainMentalLimiter: 'lectura' },
    });
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);

    const benchmarks: BenchmarkEntry[] = [
      BenchmarkEntrySchema.parse({
        profileId: 'personal',
        recordedAt: '2026-11-01',
        testType: 'max_hang_20mm_7s_pct_bw',
        value: 155,
        unit: '%PC',
      }),
      BenchmarkEntrySchema.parse({
        profileId: 'personal',
        recordedAt: '2026-11-01',
        testType: 'max_bw_pullups',
        value: 16,
        unit: 'reps',
      }),
      BenchmarkEntrySchema.parse({
        profileId: 'personal',
        recordedAt: '2026-11-01',
        testType: 'hip_mobility_score_1_5',
        value: 2,
        unit: '1-5',
      }),
      BenchmarkEntrySchema.parse({
        profileId: 'personal',
        recordedAt: '2026-11-01',
        testType: 'shoulder_mobility_score_1_5',
        value: 2,
        unit: '1-5',
      }),
    ];

    const logs: SessionLog[] = [
      SessionLogSchema.parse({
        planId: plan.id,
        sessionId: 'w1_d1',
        sessionType: 'climbing',
        weekNumber: 1,
        loggedAt: '2026-11-18T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 7,
        fingerPain: 0,
        sessionGrade: 'B',
        morningRhrBpm: 50,
      }),
      SessionLogSchema.parse({
        planId: plan.id,
        sessionId: 'w1_d2',
        sessionType: 'strength_conditioning',
        weekNumber: 1,
        loggedAt: '2026-11-19T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 70,
        rpe: 7,
        fingerPain: 0,
        sessionGrade: 'B',
        morningRhrBpm: 51,
      }),
      SessionLogSchema.parse({
        planId: plan.id,
        sessionId: 'w1_d3',
        sessionType: 'climbing',
        weekNumber: 1,
        loggedAt: '2026-11-21T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 100,
        rpe: 9,
        fingerPain: 4,
        pain24hFollowUp: 3,
        painBackToBaseline24h: false,
        sessionGrade: 'C',
        morningRhrBpm: 58,
      }),
      SessionLogSchema.parse({
        planId: plan.id,
        sessionId: 'w1_d4',
        sessionType: 'climbing',
        weekNumber: 1,
        loggedAt: '2026-11-22T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 80,
        rpe: 8,
        fingerPain: 3,
        sessionGrade: 'D',
        morningRhrBpm: 59,
      }),
    ];

    const areas = computeSixAreaProfile(profile, logs, benchmarks);
    expect(areas.length).toBe(6);
    expect(areas.find((a) => a.id === 'finger_strength')?.status).toBe('strong');
    expect(areas.find((a) => a.id === 'pull_strength')?.status).toBe('strong');
    expect(areas.find((a) => a.id === 'mobility_flexibility')?.status).toBe('limiter');

    const analytics = computeTrainingAnalytics(plan, profile, logs, benchmarks);
    const flagIds = analytics.clinicalFlags.map((f) => f.id);
    expect(flagIds).toContain('tendon_pain_alert');
    expect(flagIds).toContain('pain_24h_baseline_alert');
    expect(flagIds).toContain('fatigue_grade_af_alert');
    expect(flagIds).toContain('morning_rhr_spike_alert');
    expect(flagIds).toContain('youth_u16_guardrail');
    expect(analytics.clinicalFlags.find((f) => f.id === 'youth_u16_guardrail')?.severity).toBe('critical');

    const adapted24h = applyClinicalAdjustmentToPlan(plan, 'pain_24h_baseline_alert', 1, protocolos);
    expect(adapted24h.adaptationHistory.length).toBe(1);
    const adaptedAF = applyClinicalAdjustmentToPlan(plan, 'fatigue_grade_af_alert', 1, protocolos);
    expect(adaptedAF.microcycles[0].isDeload).toBe(true);

    const md = exportPlanToMarkdown(plan, profile, logs);
    const brief = exportCoachingBrief(profile, plan, logs, benchmarks, analytics);
    expect(md).toContain('Schema v2');
    expect(md).toContain('Bici');
    expect(md).toContain('Perfil mental');
    expect(brief).toContain('Diagnóstico por 6 Áreas');
    expect(brief).toContain('Nota D');
  });
});

import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import reglasLesionesJson from '../data/generated/reglas_lesiones.json';
import benchmarksJson from '../data/generated/benchmarks.json';
import type {
  BenchmarkEntryV2,
  ExerciseItem,
  InjuryId,
  InjuryRule,
  UserBenchmarksState,
  WorkoutLogEntry,
} from '../types.ts';
import {
  ALL_INJURY_IDS,
  evaluateExercisePrecautions,
  getMatchingActiveInjuries,
} from '../lib/exerciseGuidance.ts';
import {
  computeExerciseLoad,
  getDefaultBenchmarks,
  groupBenchmarksByAxis,
  inferBenchmarkAxis,
} from '../lib/loadCalculator.ts';
import { evaluateUserAssessment } from '../lib/assessmentEngine.ts';
import { validateSession } from '../lib/planEngine.ts';
import { rankCoachRoutines } from '../lib/coachEngine.ts';
import { getRecommendedAlternatives } from '../lib/routineAssistant.ts';
import { computeLogbookSummary } from '../lib/logbookEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));
const injuryRules = reglasLesionesJson as unknown as Record<InjuryId, InjuryRule>;

describe('Phase 16 — Unified Schema v2 (8 Injury Rules, v2 Profile & 5-Axis Benchmarks)', () => {
  it('syncs all 8 canonical v2 injury rules with pain threshold, 24h rule, deload trigger & return criteria', () => {
    const keys = Object.keys(injuryRules).sort();
    expect(keys).toEqual([...ALL_INJURY_IDS].sort());
    expect(keys).toHaveLength(8);

    for (const id of ALL_INJURY_IDS) {
      const rule = injuryRules[id];
      expect(rule.schemaVersion).toBe(2);
      expect(rule.injuryType).toBe(id);
      expect(rule.label.length).toBeGreaterThan(5);
      expect(typeof rule.maxAcceptablePainScale0to10).toBe('number');
      expect(rule.rule24hCheck && rule.rule24hCheck.length > 15).toBe(true);
      expect(rule.deloadTrigger && rule.deloadTrigger.length > 15).toBe(true);
      expect(Array.isArray(rule.returnToClimbCriteria) && rule.returnToClimbCriteria.length >= 2).toBe(true);
      expect(rule.forbiddenCategories).toBeDefined();
      expect(rule.forbiddenProtocolIds).toBeDefined();
      expect(rule.requiredPrehabProtocolIds).toBeDefined();
    }

    expect(injuryRules.youth_epiphysis_growth_plate.maxAcceptablePainScale0to10).toBe(0);
    expect(injuryRules.pulley_a2_a4.maxAcceptablePainScale0to10).toBe(2);
    expect(injuryRules.elbow_tendinopathy.maxAcceptablePainScale0to10).toBe(3);
    expect(injuryRules.lower_back_knee_overuse.maxAcceptablePainScale0to10).toBe(2);
  });

  it('enforces precautions, session validation, coach advisories, and safe alternatives for the 2 new v2 injuries', () => {
    const baseUser = getDefaultBenchmarks();
    const maxHang = byId.get('finger_crimpd_max_hangs_7s_90pct')!;
    const backSquat = byId.get('gym_barbell_back_squat')!;

    // 1. Youth epiphysis growth plate (0/10 pain tolerance)
    const youthInjuryUser: UserBenchmarksState = {
      ...baseUser,
      activeInjuries: ['youth_epiphysis_growth_plate'],
    };
    expect(getMatchingActiveInjuries(maxHang, youthInjuryUser.activeInjuries)).toContain(
      'youth_epiphysis_growth_plate'
    );
    const youthPrecautions = evaluateExercisePrecautions(maxHang, youthInjuryUser, injuryRules);
    const youthInjPrec = youthPrecautions.find((p) => p.kind === 'injury');
    expect(youthInjPrec).toBeDefined();
    expect(youthInjPrec?.maxAcceptablePainScale0to10).toBe(0);
    expect(youthInjPrec?.rule24hCheck).toContain('0/10');

    const youthSessionWarnings = validateSession(
      ['mob_warmup_progressive_100moves', maxHang.id],
      byId,
      youthInjuryUser.activeInjuries
    );
    expect(youthSessionWarnings.some((w) => w.code === 'injury_contraindicated')).toBe(true);

    const coachYouth = rankCoachRoutines(
      {
        quality: 'fingers',
        location: 'hangboard_only',
        minutes: 45,
        feeling: 'normal',
        freeText: '',
      },
      youthInjuryUser,
      [],
      byId
    );
    expect(coachYouth.advisories.some((a) => a.id === 'pain_guard' && a.title.includes('0/10'))).toBe(
      true
    );

    // 2. Lower back / knee overuse
    const kneeUser: UserBenchmarksState = {
      ...baseUser,
      activeInjuries: ['lower_back_knee_overuse'],
    };
    expect(getMatchingActiveInjuries(backSquat, kneeUser.activeInjuries)).toContain(
      'lower_back_knee_overuse'
    );
    const kneePrecautions = evaluateExercisePrecautions(backSquat, kneeUser, injuryRules);
    const kneeInjPrec = kneePrecautions.find((p) => p.kind === 'injury');
    expect(kneeInjPrec).toBeDefined();
    expect(kneeInjPrec?.maxAcceptablePainScale0to10).toBe(2);
    expect(kneeInjPrec?.rule24hCheck).toContain('24h');

    const kneeAlternatives = getRecommendedAlternatives(backSquat, exercises, kneeUser, []);
    for (const alt of kneeAlternatives) {
      expect(getMatchingActiveInjuries(alt.exercise, kneeUser.activeInjuries)).toHaveLength(0);
    }
  });

  it('loads v2 profile.json and 5-axis benchmarks.json without breaking loadCalculator or assessmentEngine', () => {
    const user = getDefaultBenchmarks();
    expect(user.schemaVersion).toBe(2);
    expect(user.ageCategory).toBe('adult');
    expect(user.ageYears === null || typeof user.ageYears === 'number').toBe(true);
    expect(user.primaryDiscipline).toBe('sport_lead');
    expect(user.externalLoad?.otherSports.length).toBeGreaterThanOrEqual(2);
    expect(typeof user.externalLoad?.sleepHoursAvg).toBe('number');
    expect(typeof user.mentalProfile?.fallComfortLevel).toBe('number');
    expect(typeof user.outdoorCalendar?.typicalWeekendOutdoor).toBe('boolean');

    // Verify synced benchmarks grouped by canonical axis
    expect(user.benchmarksByAxis?.fingers?.length).toBeGreaterThanOrEqual(1);
    expect(user.benchmarksByAxis?.pull_strength?.length).toBeGreaterThanOrEqual(1);
    expect(user.benchmarksByAxis?.endurance_pyramid?.length).toBeGreaterThanOrEqual(1);

    // Verify 5-axis grouping including legacy v1 entries lacking explicit `axis`
    const syntheticFiveAxis: BenchmarkEntryV2[] = [
      ...(benchmarksJson as BenchmarkEntryV2[]),
      {
        schemaVersion: 2,
        id: 'bm_core_test',
        profileId: 'personal',
        recordedAt: '2026-12-01',
        testType: 'front_lever_seconds',
        value: 15,
        unit: 's',
      },
      {
        schemaVersion: 2,
        id: 'bm_mob_test',
        profileId: 'personal',
        recordedAt: '2026-12-01',
        testType: 'hip_mobility_score_1_5',
        value: 4,
        unit: '1-5',
      },
    ];
    const grouped = groupBenchmarksByAxis(syntheticFiveAxis);
    expect(inferBenchmarkAxis('front_lever_seconds')).toBe('general_strength_core');
    expect(inferBenchmarkAxis('hip_mobility_score_1_5')).toBe('mobility_posture');
    expect(Object.keys(grouped)).toEqual(
      expect.arrayContaining([
        'fingers',
        'pull_strength',
        'endurance_pyramid',
        'general_strength_core',
        'mobility_posture',
      ])
    );

    // Existing loadCalculator & assessmentEngine contracts remain intact
    const maxHang = byId.get('finger_crimpd_max_hangs_7s_90pct')!;
    const load = computeExerciseLoad(maxHang, user, 90);
    expect(load.adjustKind).toBe('kg');
    expect(load.headline).toContain('kg');

    const reportAdult = evaluateUserAssessment(user);
    expect(reportAdult.prerequisites.isYouthUnder16).toBe(false);
    expect(reportAdult.prerequisites.isMasterOver50).toBe(false);

    // v2 ageCategory fallback triggers youth & masters gates cleanly
    const youthByCategory = evaluateUserAssessment({ ...user, ageCategory: 'youth_under_16' });
    expect(youthByCategory.prerequisites.isYouthUnder16).toBe(true);
    expect(youthByCategory.prerequisites.allowCampusBoard).toBe(false);
    expect(youthByCategory.prerequisites.allowMaxWeightedHangs).toBe(false);

    const masterByCategory = evaluateUserAssessment({ ...user, ageCategory: 'masters_50_plus' });
    expect(masterByCategory.prerequisites.isMasterOver50).toBe(true);
    expect(masterByCategory.prerequisites.allowOneArmProgressions).toBe(false);
  });

  it('triggers v2 clinical deload advisories in logbookEngine on 24h baseline failure or lumbar/knee pain', () => {
    const now = Date.parse('2026-12-06T12:00:00Z');
    const logs24hFail: WorkoutLogEntry[] = [
      {
        schemaVersion: 2,
        id: 'log_24h',
        loggedAt: '2026-12-05T18:00:00Z',
        sessionTitle: 'Max Hangs 20mm',
        durationMinutes: 45,
        rpe: 8,
        fingerPain: 2,
        elbowPain: 0,
        pain24hFollowUp: 3,
        painBackToBaseline24h: false,
      },
    ];
    const sum24h = computeLogbookSummary(logs24hFail, byId, now);
    expect(sum24h.advisory.status).toBe('deload');
    expect(sum24h.advisory.title).toContain('24 h');

    const logsKneePain: WorkoutLogEntry[] = [
      {
        schemaVersion: 2,
        id: 'log_knee',
        loggedAt: '2026-12-05T18:00:00Z',
        sessionTitle: 'Bloque Desplome',
        durationMinutes: 60,
        rpe: 7,
        fingerPain: 0,
        elbowPain: 0,
        lowerBackKneePain: 5,
      },
    ];
    const sumKnee = computeLogbookSummary(logsKneePain, byId, now);
    expect(sumKnee.advisory.status).toBe('deload');
    expect(sumKnee.maxRecentPain).toBe(5);
  });
});

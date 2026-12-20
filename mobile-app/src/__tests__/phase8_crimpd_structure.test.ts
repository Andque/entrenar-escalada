import { describe, it, expect } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { BenchmarkHistoryEntry, ExerciseItem, WorkoutLogEntry } from '../types.ts';
import {
  CRIMPD_PILLARS,
  UNLOCKED_ASSESSMENT_TESTS,
  UNLOCKED_TRAINING_PLANS,
} from '../lib/crimpdLibrary.ts';
import { computeLogbookSummary, getLatestBenchmarkDelta } from '../lib/logbookEngine.ts';
import { ALL_BODY_ZONES, exerciseTargetsBodyZones } from '../lib/exerciseGuidance.ts';
import { generateCustomMultiWeekPlan } from '../lib/routineAssistant.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 8: Crimpd-Style Structure (100% Unlocked) & Logbook Analytics', () => {
  it('covers all 299 exercises across the 6 Crimpd pillars with valid featured IDs', () => {
    expect(CRIMPD_PILLARS.length).toBe(6);
    const covered = new Set<string>();
    for (const pillar of CRIMPD_PILLARS) {
      expect(pillar.scientificBacking.length).toBeGreaterThan(10);
      for (const fid of pillar.featuredIds) {
        expect(byId.has(fid), `Missing featured exercise ${fid} in ${pillar.id}`).toBe(true);
      }
      for (const ex of exercises) {
        if (pillar.match(ex)) covered.add(ex.id);
      }
    }
    expect(covered.size).toBe(299);
  });

  it('builds all 6 unlocked multi-week plans with 100% valid exercise IDs and sources', () => {
    expect(UNLOCKED_TRAINING_PLANS.length).toBe(6);
    for (const tpl of UNLOCKED_TRAINING_PLANS) {
      expect(tpl.sourcesLabel.length).toBeGreaterThan(10);
      const built = tpl.build();
      expect(built.mesocycles.length).toBeGreaterThanOrEqual(1);
      for (const meso of built.mesocycles) {
        expect(meso.sessions.length).toBeGreaterThanOrEqual(1);
        for (const ses of meso.sessions) {
          for (const id of ses.exerciseIds) {
            expect(byId.has(id), `Invalid exercise ID ${id} in unlocked plan ${tpl.id}`).toBe(true);
          }
        }
      }
    }
  });

  it('resolves all 4 unlocked standardized assessment tests', () => {
    expect(UNLOCKED_ASSESSMENT_TESTS.length).toBe(4);
    for (const test of UNLOCKED_ASSESSMENT_TESTS) {
      expect(byId.has(test.exerciseId), `Missing test exercise ${test.exerciseId}`).toBe(true);
    }
  });

  it('computes 7-day logbook stats, pain-triggered deload advisory, and benchmark deltas', () => {
    const now = Date.parse('2026-12-01T12:00:00Z');
    const logs: WorkoutLogEntry[] = [
      {
        id: 'l1',
        loggedAt: '2026-11-30T18:00:00Z',
        exerciseId: 'finger_crimpd_max_hangs_7s_90pct',
        sessionTitle: 'Max Hangs 7s',
        category: 'finger_strength',
        durationMinutes: 40,
        rpe: 9,
        fingerPain: 4,
        elbowPain: 0,
        highTendonLoad: true,
      },
      {
        id: 'l2',
        loggedAt: '2026-11-28T18:00:00Z',
        exerciseId: 'end_crimpd_5_on_3_off',
        sessionTitle: '5 On 3 Off',
        category: 'endurance',
        durationMinutes: 50,
        rpe: 7,
        fingerPain: 1,
        elbowPain: 0,
      },
    ];

    const summary = computeLogbookSummary(logs, byId, now);
    expect(summary.last7DaysSessions).toBe(2);
    expect(summary.last7DaysMinutes).toBe(90);
    expect(summary.last7DaysAvgRpe).toBe(8);
    expect(summary.maxRecentPain).toBe(4);
    expect(summary.advisory.status).toBe('deload');

    const history: BenchmarkHistoryEntry[] = [
      { id: 'b1', recordedAt: '2026-11-01T10:00:00Z', metric: 'max_hang_20mm_pct', valueLabel: '128% PC', numericValue: 128 },
      { id: 'b2', recordedAt: '2026-12-01T10:00:00Z', metric: 'max_hang_20mm_pct', valueLabel: '134% PC', numericValue: 134 },
    ];
    const trend = getLatestBenchmarkDelta(history, 'max_hang_20mm_pct');
    expect(trend.deltaNumeric).toBe(6);
  });

  it('filters exercises accurately across all 13 detailed anatomical body zones', () => {
    expect(ALL_BODY_ZONES.length).toBe(13);
    for (const zone of ALL_BODY_ZONES) {
      const primaryMatches = exercises.filter((e) => exerciseTargetsBodyZones(e, [zone], true));
      expect(primaryMatches.length, `Zone ${zone} has 0 primary exercises`).toBeGreaterThan(0);
    }

    const rdl = byId.get('gym_romanian_deadlift_rdl')!;
    expect(exerciseTargetsBodyZones(rdl, ['hamstrings'], true)).toBe(true);
    expect(exerciseTargetsBodyZones(rdl, ['triceps'], true)).toBe(false);
  });

  it('builds custom multi-week plans (4, 8, 12 weeks) with deloads and injury filtering', () => {
    const plan8 = generateCustomMultiWeekPlan({
      customName: 'Plan Test 8s',
      goal: 'fingers',
      durationWeeks: 8,
      selectedDays: [1, 3, 5],
      sessionMinutes: 60,
      places: ['wall', 'hangboard', 'weights'],
      activeInjuries: ['pulley_a2_a4'],
      exercisesById: byId,
    });
    expect(plan8.name).toBe('Plan Test 8s');
    expect(plan8.mesocycles.length).toBe(4);
    expect(plan8.mesocycles.some((m) => m.isDeload)).toBe(true);
    for (const m of plan8.mesocycles) {
      for (const s of m.sessions) {
        for (const id of s.exerciseIds) {
          const ex = byId.get(id)!;
          expect(ex).toBeDefined();
          expect(ex.contraindicatedInjuries).not.toContain('pulley_a2_a4');
        }
      }
    }

    const plan12 = generateCustomMultiWeekPlan({
      goal: 'routes',
      durationWeeks: 12,
      selectedDays: [2, 4, 6, 7],
      sessionMinutes: 45,
      places: ['wall', 'hangboard', 'weights'],
      activeInjuries: [],
      exercisesById: byId,
    });
    expect(plan12.mesocycles.length).toBe(6);
    expect(plan12.mesocycles.filter((m) => m.isDeload).length).toBe(3);
    expect(plan12.mesocycles[0].sessions[0].exerciseIds.length).toBeLessThanOrEqual(4);
  });
});

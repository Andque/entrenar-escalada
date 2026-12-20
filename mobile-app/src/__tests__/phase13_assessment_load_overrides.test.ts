import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem, UserBenchmarksState, WorkoutLogEntry } from '../types.ts';
import {
  estimateFingerPctFromContinuous,
  estimatePullPctFromBwPullups,
  evaluateUserAssessment,
  getAutoregulationCueForExercise,
  getRecommendedProgressionForRoutine,
} from '../lib/assessmentEngine.ts';
import { computeExerciseLoad, getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import { computeLogbookSummary } from '../lib/logbookEngine.ts';
import { CRIMPD_ROUTINES } from '../lib/crimpdLibrary.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 13 — Motor de Tests de Nivelación, Cargas Editables y Fatiga A–F', () => {
  it('aplica baremos López-Rivera 14mm y puerta de seguridad <2 años / <16 años (Consuegra pp. 123-126)', () => {
    const novice: UserBenchmarksState = {
      ...getDefaultBenchmarks(),
      maxHang20mmPctBw: 140,
      assessment: {
        completedAt: '2026-12-04T10:00:00Z',
        ageYears: 24,
        yearsClimbing: 1,
        fingerTestMethod: 'continuous_14mm',
        maxHang14mmContinuousSec: 55,
      },
    };
    const reportNovice = evaluateUserAssessment(novice);
    expect(reportNovice.prerequisites.allowMaxWeightedHangs).toBe(false);
    expect(reportNovice.areas.fingers.level).toBe('A');

    const advanced: UserBenchmarksState = {
      ...getDefaultBenchmarks(),
      maxHang20mmPctBw: estimateFingerPctFromContinuous('continuous_14mm', 58),
      assessment: {
        completedAt: '2026-12-04T10:00:00Z',
        ageYears: 28,
        yearsClimbing: 5,
        fingerTestMethod: 'continuous_14mm',
        maxHang14mmContinuousSec: 58,
      },
    };
    const reportAdv = evaluateUserAssessment(advanced);
    expect(reportAdv.prerequisites.allowMaxWeightedHangs).toBe(true);
    expect(reportAdv.areas.fingers.level).toBe('C');

    const youth: UserBenchmarksState = {
      ...advanced,
      assessment: {
        ...advanced.assessment,
        ageYears: 14,
      },
    };
    const reportYouth = evaluateUserAssessment(youth);
    expect(reportYouth.prerequisites.isYouthUnder16).toBe(true);
    expect(reportYouth.prerequisites.allowCampusBoard).toBe(false);
    expect(reportYouth.areas.fingers.level).toBe('A');
  });

  it('detecta prerrequisitos de Campus (<10 dominadas Feehally p. 242) y debilidad aeróbica (>2.5 grados Hague p. 297)', () => {
    const user: UserBenchmarksState = {
      ...getDefaultBenchmarks(),
      currentRouteGrade: '7b',
      weightedPullupPctBw: estimatePullPctFromBwPullups(7),
      assessment: {
        completedAt: '2026-12-04T10:00:00Z',
        ageYears: 30,
        yearsClimbing: 4,
        pullTestMethod: 'max_bw_pullups',
        maxBwPullups: 7,
        continuous20MinRouteGrade: '5+',
        hollowBodySec: 115,
        frontLeverStage: 'one_leg',
      },
    };
    const report = evaluateUserAssessment(user);
    expect(report.prerequisites.allowCampusBoard).toBe(false);
    expect(report.areas.pull.level).toBe('A');
    expect(report.areas.endurance.level).toBe('A');
    expect(report.areas.core.level).toBe('C');
    expect(report.weakestArea).toBe('endurance');

    // Verificar recomendación automática en rutinas con progresiones
    const coreRoutine = CRIMPD_ROUTINES.find((r) => r.subcategoryId === 'core' && r.progressions);
    expect(coreRoutine).toBeDefined();
    if (coreRoutine) {
      const rec = getRecommendedProgressionForRoutine(coreRoutine, user, byId);
      expect(rec.recommendedCode).toBe('C');
    }

    const campusRoutine = CRIMPD_ROUTINES.find((r) => r.id.includes('campus'));
    if (campusRoutine) {
      const rec = getRecommendedProgressionForRoutine(campusRoutine, user, byId);
      expect(rec.recommendedCode).toBe('A');
      expect(rec.safetyCaution).toBeTruthy();
    }
  });

  it('ajusta cargas en kg, grados y Modo Día Bajo (-10%, Beastmaking p. 216) en computeExerciseLoad', () => {
    const user = getDefaultBenchmarks();
    const maxHang = byId.get('finger_crimpd_max_hangs_7s_90pct');
    expect(maxHang).toBeDefined();
    if (maxHang) {
      const base = computeExerciseLoad(maxHang, user, 90);
      const plus2 = computeExerciseLoad(maxHang, user, 90, {
        kgDeltaOffset: 2,
        updatedAt: '2026-12-04T10:00:00Z',
      });
      const lowDay = computeExerciseLoad(maxHang, user, 90, undefined, 0.9);
      expect(base.adjustKind).toBe('kg');
      expect(base.stepKg).toBe(1);
      expect((plus2.baseDeltaKg ?? 0) - (base.baseDeltaKg ?? 0)).toBeCloseTo(2, 1);
      expect(plus2.isModified).toBe(true);
      expect((lowDay.baseDeltaKg ?? 0)).toBeLessThan(base.baseDeltaKg ?? 0);
      expect(getAutoregulationCueForExercise(maxHang)).toContain('>15°');
    }

    const boulderEx = exercises.find((e) => e.loadAdjustment.model === 'relative_boulder_grade');
    expect(boulderEx).toBeDefined();
    if (boulderEx) {
      const baseB = computeExerciseLoad(boulderEx, user);
      const easierB = computeExerciseLoad(boulderEx, user, undefined, {
        gradeOffsetDelta: -1,
        updatedAt: '2026-12-04T10:00:00Z',
      });
      expect(baseB.adjustKind).toBe('grade');
      expect(easierB.isModified).toBe(true);
      expect(easierB.headline).not.toBe(baseB.headline);
    }
  });

  it('dispara alerta de fatiga con escala A–F de House & Johnston (>2 C seguidas o C+D en 48h)', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    const logsCD: WorkoutLogEntry[] = [
      {
        id: 'l1',
        loggedAt: '2026-12-03T18:00:00Z',
        sessionTitle: 'Sesión 1',
        durationMinutes: 60,
        rpe: 7,
        sessionGrade: 'C',
        fingerPain: 0,
        elbowPain: 0,
      },
      {
        id: 'l2',
        loggedAt: '2026-12-04T10:00:00Z',
        sessionTitle: 'Sesión 2',
        durationMinutes: 45,
        rpe: 8,
        sessionGrade: 'D',
        fingerPain: 0,
        elbowPain: 0,
      },
    ];
    const summaryCD = computeLogbookSummary(logsCD, byId, now);
    expect(summaryCD.advisory.status).toBe('deload');
    expect(summaryCD.advisory.title).toContain('A–F');

    const logsGood: WorkoutLogEntry[] = [
      {
        id: 'l3',
        loggedAt: '2026-12-04T10:00:00Z',
        sessionTitle: 'Sesión buena',
        durationMinutes: 60,
        rpe: 7,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
      },
    ];
    const summaryGood = computeLogbookSummary(logsGood, byId, now);
    expect(summaryGood.advisory.status).toBe('ok');
  });
});

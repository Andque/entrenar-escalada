import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem, WorkoutLogEntry } from '../types.ts';
import {
  COACH_QUALITIES,
  parseNaturalCoachInput,
  rankCoachRoutines,
} from '../lib/coachEngine.ts';
import {
  buildWorkoutLogsCsv,
  computeAcwrMetrics,
  computeCategoryBreakdown,
  computePeerInsights,
  computeWeeklyLoadSeries,
} from '../lib/analyticsEngine.ts';
import {
  buildMacrocycleFromSkillTemplate,
  CRIMPD_SKILL_TEMPLATES,
} from '../lib/skillTemplates.ts';
import { getDefaultBenchmarks } from '../lib/loadCalculator.ts';
import { validateSession } from '../lib/planEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 14 — Coach Offline y Funciones Crimpd+ (Skill Templates, Analítica, CSV)', () => {
  it('parsea frases naturales en español en el Coach 100% offline', () => {
    const p1 = parseNaturalCoachInput('45 min en casa, dedos cargados, quiero core');
    expect(p1.minutes).toBe(45);
    expect(p1.location).toBe('home_no_gear');
    expect(p1.quality).toBe('gym_core');
    expect(p1.feeling).toBe('tired');

    const p2 = parseNaturalCoachInput('Tengo 20 min en multipresa y estoy fresco para dedos');
    expect(p2.minutes).toBe(20);
    expect(p2.location).toBe('hangboard_only');
    expect(p2.quality).toBe('fingers');
    expect(p2.feeling).toBe('fresh');
  });

  it('devuelve rutinas ganadoras para las 6 cualidades y avisa (sin bloquear) si hay <48h de carga tendinosa', () => {
    const user = getDefaultBenchmarks();
    const now = Date.parse('2026-12-04T18:00:00Z');
    const recentHighTendonLog: WorkoutLogEntry[] = [
      {
        id: 'log_ht',
        loggedAt: '2026-12-04T08:00:00Z', // hace 10h
        sessionTitle: 'Max Hangs 7s',
        category: 'finger_strength',
        durationMinutes: 50,
        rpe: 9,
        highTendonLoad: true,
        fingerPain: 0,
        elbowPain: 0,
      },
    ];

    for (const q of COACH_QUALITIES) {
      const res = rankCoachRoutines(
        {
          quality: q.id,
          location: 'boulder_gym',
          minutes: 60,
          feeling: 'normal',
          freeText: '',
        },
        user,
        recentHighTendonLog,
        byId,
        [],
        {},
        now
      );
      expect(res.candidates.length).toBeGreaterThan(0);
      if (q.id === 'fingers') {
        expect(res.advisories.some((a) => a.id === 'tendon_48h')).toBe(true);
      }
    }
  });

  it('valida las 8 Plantillas Crimpd+ (100% IDs existentes y 0 avisos fisiológicos)', () => {
    const user = getDefaultBenchmarks();
    expect(CRIMPD_SKILL_TEMPLATES.length).toBe(8);

    for (const tpl of CRIMPD_SKILL_TEMPLATES) {
      const plan = buildMacrocycleFromSkillTemplate(tpl, user, byId);
      expect(plan.mesocycles.length).toBeGreaterThan(0);

      for (const meso of plan.mesocycles) {
        expect(meso.sessions.length).toBeGreaterThan(0);
        for (const ses of meso.sessions) {
          expect(ses.exerciseIds.length).toBeGreaterThan(0);
          for (const exId of ses.exerciseIds) {
            expect(byId.has(exId), `Falta ejercicio ${exId} en ${tpl.id}`).toBe(true);
          }
          const warnings = validateSession(ses.exerciseIds, byId, []);
          expect(
            warnings,
            `Avisos fisiológicos en ${tpl.id} / ${ses.title}: ${warnings.map((w) => w.code).join(', ')}`
          ).toHaveLength(0);
        }
      }
    }
  });

  it('calcula analítica semanal (8 semanas), ACWR, Peer Insights y exporta CSV limpio', () => {
    const user = getDefaultBenchmarks();
    const now = Date.parse('2026-12-04T18:00:00Z');
    const logs: WorkoutLogEntry[] = [
      {
        id: 'w1',
        loggedAt: '2026-11-18T18:00:00Z',
        sessionTitle: 'ARC Base',
        category: 'endurance',
        durationMinutes: 45,
        rpe: 5,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
      },
      {
        id: 'w2',
        loggedAt: '2026-11-25T18:00:00Z',
        sessionTitle: 'Max Hangs',
        category: 'finger_strength',
        durationMinutes: 50,
        rpe: 8,
        sessionGrade: 'A',
        fingerPain: 0,
        elbowPain: 0,
        highTendonLoad: true,
      },
      {
        id: 'w3',
        loggedAt: '2026-12-03T18:00:00Z',
        sessionTitle: 'Bloque Límite',
        category: 'power_rfd',
        durationMinutes: 75,
        rpe: 9,
        sessionGrade: 'B',
        fingerPain: 0,
        elbowPain: 0,
        highTendonLoad: true,
      },
    ];

    const series = computeWeeklyLoadSeries(logs, 8, now);
    expect(series).toHaveLength(8);
    expect(series[7].sRpeLoad).toBe(675);

    const acwr = computeAcwrMetrics(logs, now);
    expect(acwr.ratio).not.toBeNull();
    expect(acwr.status).toBe('high_risk'); // 675 vs chronic avg 325 -> > 1.35

    const breakdown = computeCategoryBreakdown(logs, byId);
    expect(breakdown.reduce((acc, x) => acc + x.count, 0)).toBe(3);

    const insights = computePeerInsights(user);
    expect(insights.length).toBeGreaterThanOrEqual(2);

    const csv = buildWorkoutLogsCsv(logs, []);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Carga sRPE');
    expect(csv).toContain('Bloque Límite');
  });
});

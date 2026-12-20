import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ClimbingSendEntry, ExerciseItem } from '../types.ts';
import {
  computeMacrocycleTimeline,
  computeWeeklyCoachSummary,
} from '../lib/macrocycleTimeline.ts';
import {
  computeSendPyramid,
  isNewMaxGrade,
} from '../lib/pyramidEngine.ts';
import {
  buildMacrocycleFromSkillTemplate,
  CRIMPD_SKILL_TEMPLATES,
} from '../lib/skillTemplates.ts';
import { buildWorkoutLogsCsv } from '../lib/analyticsEngine.ts';
import { getDefaultBenchmarks } from '../lib/loadCalculator.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Phase 15 — Pro Escalador & Entrenador (Macrociclo Gantt, Resumen Semanal, Pirámide 1-2-4-8)', () => {
  it('calcula calendario hacia atrás desde Fecha Objetivo, semana actual y hito de Re-Test', () => {
    const user = getDefaultBenchmarks();
    const mawTpl = CRIMPD_SKILL_TEMPLATES.find((t) => t.id === 'tpl_maw_med_fingers')!;
    const plan = buildMacrocycleFromSkillTemplate(mawTpl, user, byId);
    // Plan de 10 sem (4 sem MAW + 2 sem Descarga + 4 sem MED)
    // Si fecha objetivo es 2027-02-01 y hoy es 2027-01-01 (~4.4 semanas antes), estamos en Sem 6 (última de descarga -> Re-Test!)
    const withTarget = {
      ...plan,
      targetDate: '2027-02-01',
      targetName: 'Viaje a Rodellar',
    };
    const nowMs = new Date(2027, 0, 1).getTime(); // 1 ene 2027
    const tl = computeMacrocycleTimeline(withTarget, nowMs);

    expect(tl.totalWeeks).toBe(10);
    expect(tl.anchorMode).toBe('target');
    expect(tl.currentWeekNumber).toBe(6);
    expect(tl.isRetestMilestoneWeek).toBe(true);
    expect(tl.ganttBlocks).toHaveLength(3);
    expect(tl.ganttBlocks[1].isCurrent).toBe(true);

    const weeklySum = computeWeeklyCoachSummary(plan.mesocycles[0], byId);
    expect(weeklySum.totalMinutes).toBeGreaterThan(60);
    expect(weeklySum.highTendonCount).toBe(2);
    expect(weeklySum.tendonStatus).toBe('ok');
  });

  it('diagnostica Pirámide 1-2-4-8 (empinada, lista para subir y estancamiento) según Hague & Hunter Cap. 12', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    const makeSend = (
      id: string,
      grade: string,
      attempts = 2,
      style: ClimbingSendEntry['style'] = 'redpoint'
    ): ClimbingSendEntry => ({
      id,
      sentAt: '2026-11-20T12:00:00Z',
      discipline: 'route',
      grade,
      style,
      attempts,
      environment: 'outdoor',
    });

    // 1. Pirámide empinada (1x 7b, 0x 7a+, 1x 7a, 1x 6c+)
    const steep = computeSendPyramid(
      [makeSend('s1', '7b', 4), makeSend('s2', '7a', 2), makeSend('s3', '6c+', 1, 'onsight')],
      'route',
      'all',
      now
    );
    expect(steep.topGrade).toBe('7b');
    expect(steep.diagnosisStatus).toBe('steep');

    // 2. Pirámide plana lista para subir (2x 7a en 3 pegues + base completa 2-4-8)
    const readyList: ClimbingSendEntry[] = [
      makeSend('t1', '7a', 3),
      makeSend('t2', '7a', 4),
      ...Array.from({ length: 2 }, (_, i) => makeSend(`b1_${i}`, '6c+', 2)),
      ...Array.from({ length: 4 }, (_, i) => makeSend(`b2_${i}`, '6c', 1, 'flash')),
      ...Array.from({ length: 8 }, (_, i) => makeSend(`b3_${i}`, '6b+', 1, 'onsight')),
    ];
    const ready = computeSendPyramid(readyList, 'route', 'all', now);
    expect(ready.diagnosisStatus).toBe('flat_ready');

    // 3. Pirámide plana con estancamiento (media >= 10 intentos en techo)
    const plateauList: ClimbingSendEntry[] = [
      makeSend('p1', '7a', 12),
      makeSend('p2', '7a', 11),
      ...readyList.slice(2),
    ];
    const plateau = computeSendPyramid(plateauList, 'route', 'all', now);
    expect(plateau.diagnosisStatus).toBe('flat_plateau');

    // 4. Detección de nuevo grado máximo + exportación CSV con encadenes
    expect(isNewMaxGrade({ discipline: 'route', grade: '7a+' }, '7a')).toBe(true);
    expect(isNewMaxGrade({ discipline: 'boulder', grade: '6C' }, '6B+')).toBe(true);
    expect(isNewMaxGrade({ discipline: 'route', grade: '6c+' }, '7a')).toBe(false);

    const csv = buildWorkoutLogsCsv([], [], readyList.slice(0, 2));
    expect(csv).toContain('ENCADENES (PIRÁMIDE 1-2-4-8)');
    expect(csv).toContain('7a');
  });
});

import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem } from '../types.ts';
import {
  CRIMPD_ROUTINE_CATEGORIES,
  CRIMPD_ROUTINES,
  CRIMPD_SUBCATEGORIES,
  EFFORT_RATING_META,
  getExerciseCrimpdSubcategory,
  getExerciseEffortRating,
  getRoutineEffort,
  getRoutineSubcategory,
} from '../lib/crimpdLibrary.ts';
import { estimateSessionDurationMinutes, validateSession } from '../lib/planEngine.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Fase 9 — 92 Rutinas completas estilo Crimpd (100% catálogo + A/B/C + clasificaciones + libros)', () => {
  it('cubre las 6 categorías y 14 clasificaciones oficiales Crimpd con 92 rutinas únicas y >= 4 ejercicios cada una', () => {
    expect(CRIMPD_ROUTINE_CATEGORIES).toHaveLength(6);
    expect(CRIMPD_SUBCATEGORIES).toHaveLength(14);
    expect(CRIMPD_ROUTINES).toHaveLength(92);
    const quickRoutines = CRIMPD_ROUTINES.filter((r) => r.isQuick);
    expect(quickRoutines.length).toBeGreaterThanOrEqual(14);
    for (const qr of quickRoutines) {
      expect(qr.bookBadge, `Rutina rápida ${qr.id} debe indicar libro/fuente`).toBeTruthy();
    }

    const routineIds = new Set(CRIMPD_ROUTINES.map((r) => r.id));
    expect(routineIds.size).toBe(92);

    // Todas las 14 clasificaciones oficiales Crimpd tienen rutinas y ejercicios asignados
    for (const sub of CRIMPD_SUBCATEGORIES) {
      const rtMatches = CRIMPD_ROUTINES.filter((r) => getRoutineSubcategory(r) === sub.id);
      const exMatches = exercises.filter((e) => getExerciseCrimpdSubcategory(e) === sub.id);
      expect(rtMatches.length, `Clasificación ${sub.id} sin rutinas`).toBeGreaterThanOrEqual(1);
      expect(exMatches.length, `Clasificación ${sub.id} sin ejercicios`).toBeGreaterThanOrEqual(1);
    }

    // Todas las rutinas con progresiones A/B/C tienen 3 niveles válidos que cambian ejercicios, carga o prescripción
    const withProg = CRIMPD_ROUTINES.filter((r) => (r.progressions?.length || 0) > 0);
    expect(withProg.length).toBeGreaterThanOrEqual(30);
    const progressionWarnings: string[] = [];
    for (const rt of withProg) {
      expect(rt.progressions!.map((p) => p.code)).toEqual(['A', 'B', 'C']);
      for (const prog of rt.progressions!) {
        expect(EFFORT_RATING_META[prog.effort]).toBeDefined();
        expect(prog.prescriptionNote.length).toBeGreaterThan(10);
        expect(
          Boolean(
            prog.stepsOverride ||
              prog.targetPctOverride !== undefined ||
              prog.primaryPrescriptionOverride
          ),
          `Progresión ${rt.id} [${prog.code}] debe modificar ejercicios, % carga o prescripción`
        ).toBe(true);

        if (prog.stepsOverride) {
          expect(prog.stepsOverride.length).toBeGreaterThanOrEqual(4);
          for (const st of prog.stepsOverride) {
            expect(
              byId.has(st.exerciseId),
              `Progresión ${rt.id} [${prog.code}] referencia ejercicio inexistente: ${st.exerciseId}`
            ).toBe(true);
          }
          const w = validateSession(
            prog.stepsOverride.map((s) => s.exerciseId),
            byId,
            []
          );
          if (w.length > 0) {
            progressionWarnings.push(
              `${rt.id}[${prog.code}]: ${w.map((x) => `[${x.code}] ${x.title}`).join(' | ')}`
            );
          }
        }
      }
    }
    expect(
      progressionWarnings,
      `Progresiones A/B/C con avisos fisiológicos:\n${progressionWarnings.join('\n')}`
    ).toEqual([]);

    // Todos los ejercicios y rutinas tienen calificación de esfuerzo válida
    for (const rt of CRIMPD_ROUTINES) {
      expect(EFFORT_RATING_META[getRoutineEffort(rt)]).toBeDefined();
    }
    for (const ex of exercises) {
      expect(EFFORT_RATING_META[getExerciseEffortRating(ex)]).toBeDefined();
    }

    const allRoutineExerciseIds = new Set(
      CRIMPD_ROUTINES.flatMap((r) => r.steps.map((s) => s.exerciseId))
    );
    for (const ex of exercises) {
      if (ex.id.includes('crimpd')) {
        expect(
          allRoutineExerciseIds.has(ex.id),
          `El protocolo Crimpd ${ex.id} debe estar integrado en al menos una rutina`
        ).toBe(true);
      }
    }

    for (const cat of CRIMPD_ROUTINE_CATEGORIES) {
      const inCat = CRIMPD_ROUTINES.filter((r) => r.categoryId === cat.id);
      expect(inCat.length, `Categoría ${cat.id} debe tener al menos 3 rutinas`).toBeGreaterThanOrEqual(3);
    }

    for (const rt of CRIMPD_ROUTINES) {
      expect(rt.steps.length, `Rutina ${rt.id} debe tener >= 4 ejercicios`).toBeGreaterThanOrEqual(4);
      const uniqueSteps = new Set(rt.steps.map((s) => s.exerciseId));
      expect(uniqueSteps.size, `Rutina ${rt.id} tiene ejercicios duplicados`).toBe(rt.steps.length);

      for (const step of rt.steps) {
        expect(
          byId.has(step.exerciseId),
          `Rutina ${rt.id} referencia un ejercicio inexistente: ${step.exerciseId}`
        ).toBe(true);
      }

      const resolved = rt.steps.map((s) => byId.get(s.exerciseId)!);
      const mins = estimateSessionDurationMinutes(resolved);
      expect(mins, `Duración de ${rt.id} debe ser realista (20–120 min)`).toBeGreaterThanOrEqual(20);
      expect(mins, `Duración de ${rt.id} debe ser realista (20–120 min)`).toBeLessThanOrEqual(120);
    }
  });

  it('todas las 24 rutinas pasan validateSession() con CERO avisos fisiológicos (orden, calentamiento, interferencia, estiramientos)', () => {
    const failures: string[] = [];

    for (const rt of CRIMPD_ROUTINES) {
      const ids = rt.steps.map((s) => s.exerciseId);
      const warnings = validateSession(ids, byId, []);
      if (warnings.length > 0) {
        failures.push(
          `${rt.id} (${rt.title}): ${warnings.map((w) => `[${w.code}] ${w.title}`).join(' | ')}`
        );
      }
    }

    expect(failures, `Rutinas con avisos fisiológicos:\n${failures.join('\n')}`).toEqual([]);
  });
});

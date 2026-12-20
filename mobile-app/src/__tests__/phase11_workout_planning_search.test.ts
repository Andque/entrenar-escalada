import { describe, expect, it } from 'vitest';
import ejerciciosJson from '../data/generated/ejercicios.json';
import type { ExerciseItem, PlannedWorkoutSession, WorkoutLogEntry } from '../types.ts';
import {
  getCurrentWeekCompletedDays,
  getLastExerciseLog,
} from '../lib/logbookEngine.ts';
import {
  buildCustomRoutineFromSession,
  CRIMPD_ROUTINES,
  routineTargetsBodyZones,
} from '../lib/crimpdLibrary.ts';

const exercises = ejerciciosJson as ExerciseItem[];
const byId = new Map(exercises.map((e) => [e.id, e]));

describe('Fase 11 — Entreno guiado con historial, planificación semanal, Mis Rutinas y búsqueda unificada', () => {
  it('getLastExerciseLog recupera la última carga real tanto desde exerciseEntries como desde logs antiguos', () => {
    const now = new Date('2026-12-02T12:00:00Z').getTime();
    const logs: WorkoutLogEntry[] = [
      {
        id: 'old_single',
        loggedAt: '2026-11-25T10:00:00Z',
        exerciseId: 'finger_crimpd_max_hangs_7s_90pct',
        sessionTitle: 'Max Hangs 7s',
        durationMinutes: 25,
        rpe: 8,
        fingerPain: 0,
        elbowPain: 0,
        loadUsed: '+12 kg',
      },
      {
        id: 'new_multi',
        loggedAt: '2026-11-30T18:00:00Z',
        sessionTitle: 'Max Hangs + Tracción',
        durationMinutes: 60,
        rpe: 8,
        fingerPain: 0,
        elbowPain: 0,
        exerciseEntries: [
          {
            exerciseId: 'finger_crimpd_max_hangs_7s_90pct',
            title: 'Max Hangs 7s',
            completed: true,
            loadUsed: '+15 kg',
          },
          {
            exerciseId: 'gym_weighted_pullups_vl20',
            title: 'Dominadas VL20',
            completed: true,
            loadUsed: '+20 kg',
          },
        ],
      },
    ];

    const lastHang = getLastExerciseLog('finger_crimpd_max_hangs_7s_90pct', logs, now);
    expect(lastHang).not.toBeNull();
    expect(lastHang?.loadUsed).toBe('+15 kg');
    expect(lastHang?.relativeLabel).toBe('hace 2 días');

    const lastPull = getLastExerciseLog('gym_weighted_pullups_vl20', logs, now);
    expect(lastPull?.loadUsed).toBe('+20 kg');

    // Retrocompatibilidad cuando solo existe log antiguo de ejercicio suelto
    const onlyOld = getLastExerciseLog('finger_crimpd_max_hangs_7s_90pct', [logs[0]], now);
    expect(onlyOld?.loadUsed).toBe('+12 kg');
    expect(onlyOld?.relativeLabel).toBe('hace 7 días');
  });

  it('getCurrentWeekCompletedDays marca únicamente los días L–D de la semana actual', () => {
    // Miércoles 2026-12-02 (Lunes fue 2026-11-30, Martes 2026-12-01, Domingo pasado 2026-11-29)
    const now = new Date('2026-12-02T12:00:00').getTime();
    const logs: WorkoutLogEntry[] = [
      {
        id: 'prev_week',
        loggedAt: '2026-11-29T18:00:00',
        sessionTitle: 'Domingo anterior',
        durationMinutes: 40,
        rpe: 7,
        fingerPain: 0,
        elbowPain: 0,
      },
      {
        id: 'mon',
        loggedAt: '2026-11-30T19:00:00',
        sessionTitle: 'Lunes actual',
        durationMinutes: 50,
        rpe: 8,
        fingerPain: 0,
        elbowPain: 0,
      },
      {
        id: 'wed',
        loggedAt: '2026-12-02T09:00:00',
        sessionTitle: 'Miércoles hoy',
        durationMinutes: 30,
        rpe: 6,
        fingerPain: 0,
        elbowPain: 0,
      },
    ];

    const doneDays = getCurrentWeekCompletedDays(logs, now);
    expect(doneDays.has(1)).toBe(true); // Lunes
    expect(doneDays.has(3)).toBe(true); // Miércoles
    expect(doneDays.has(7)).toBe(false); // Domingo de la semana pasada NO debe contar
  });

  it('buildCustomRoutineFromSession crea una Mi Rutina reutilizable y routineTargetsBodyZones filtra rutinas por músculo', () => {
    const ses: PlannedWorkoutSession = {
      id: 'ses_1',
      dayOfWeek: 2,
      title: 'Mi Bloque de Dedos y Core',
      exerciseIds: [
        'mob_warmup_progressive_100moves',
        'finger_crimpd_max_hangs_7s_90pct',
        'core_hanging_lsit',
        'prehab_reverse_wrist_curls_horst',
      ],
    };

    const custom = buildCustomRoutineFromSession(ses, byId);
    expect(custom.isCustom).toBe(true);
    expect(custom.title).toBe('Mi Bloque de Dedos y Core');
    expect(custom.steps).toHaveLength(4);
    expect(custom.steps[0].roleLabel).toBe('Calentamiento');
    expect(custom.steps[2].roleLabel).toBe('Core');
    expect(custom.steps[3].roleLabel).toBe('Prehab / Cierre');

    // Mapa muscular conectado a rutinas
    const fingerRoutines = CRIMPD_ROUTINES.filter((rt) =>
      routineTargetsBodyZones(rt, ['fingers_forearms'], byId, true)
    );
    expect(fingerRoutines.length).toBeGreaterThanOrEqual(5);

    const hipRoutines = CRIMPD_ROUTINES.filter((rt) =>
      routineTargetsBodyZones(rt, ['adductors'], byId, true)
    );
    expect(hipRoutines.some((r) => r.id === 'rt_mobility_hips_highsteps')).toBe(true);
    expect(hipRoutines.some((r) => r.id === 'rt_quick_c4hp_home_recruitment')).toBe(false);
  });
});

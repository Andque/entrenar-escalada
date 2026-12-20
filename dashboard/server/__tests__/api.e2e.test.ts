import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Server } from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../index.js';

describe('API End-to-End Flow (Schema v2)', () => {
  let tmpDir = '';
  let server: Server;
  let baseUrl = '';

  beforeAll(async () => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'climbing-e2e-'));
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

  it('runs full personal planning, v2 library, session editing, v2 logging, clinical flags, adaptation, and export flow', async () => {
    const health = await (await fetch(`${baseUrl}/api/health`)).json();
    expect(health.ok).toBe(true);

    // Check v2 library payload
    const lib = await (await fetch(`${baseUrl}/api/library`)).json();
    expect(lib.protocolos.length).toBe(83);
    expect(Object.keys(lib.reglasLesiones).length).toBe(8);
    expect(lib.testsBenchmarks.tests.length).toBeGreaterThanOrEqual(20);
    expect(lib.reglasDecision.rules.length).toBeGreaterThanOrEqual(20);

    const genRes = await fetch(`${baseUrl}/api/plan/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Escalador E2E v2',
        ageCategory: 'adult',
        primaryDiscipline: 'sport_lead',
        preferredDaysOfWeek: [1, 2, 3, 4],
        currentRouteGrade: '7b',
        currentBoulderGrade: '7A',
        goalType: 'sport_lead',
        planWeeks: 12,
        daysPerWeek: 4,
        minutesPerSession: 90,
        yearsClimbing: 4,
        bodyWeightKg: 70,
        includeGeneralStrength: true,
        includeMobilityWork: true,
        equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
        injuries: [],
        limiters: ['mobility_flexibility'],
        externalLoad: {
          otherSports: [{ name: 'Bici', hoursPerWeek: 3, intensity: 'low' }],
          sleepHoursAvg: 7.5,
          lifeStressLevel: 2,
        },
        mentalProfile: {
          fallComfortLevel: 3,
          mainMentalLimiter: 'lectura_visualizacion',
        },
      }),
    });
    expect(genRes.status).toBe(200);
    const gen = await genRes.json();
    expect(gen.plan.schemaVersion).toBe(2);
    expect(gen.plan.totalWeeks).toBe(12);
    expect(gen.profile.schemaVersion).toBe(2);

    // Edit session w1_d1
    const firstSession = gen.plan.microcycles[0].sessions[0];
    const editRes = await fetch(`${baseUrl}/api/plan/session/${firstSession.id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...firstSession, title: 'Sesión Editada E2E' }),
    });
    expect(editRes.status).toBe(200);

    // Add benchmarks (v1 + v2 types)
    const bm1 = await fetch(`${baseUrl}/api/benchmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: 'personal',
        recordedAt: '2026-11-20',
        testType: 'max_hang_20mm_7s_pct_bw',
        value: 148,
        unit: '%PC',
      }),
    });
    expect(bm1.status).toBe(201);
    const bm1Json = await bm1.json();
    expect(bm1Json.benchmark.axis).toBe('fingers');

    const bm2 = await fetch(`${baseUrl}/api/benchmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: 'personal',
        recordedAt: '2026-11-20',
        testType: 'hip_mobility_score_1_5',
        value: 2,
        unit: '1-5',
      }),
    });
    expect(bm2.status).toBe(201);

    const bm3 = await fetch(`${baseUrl}/api/benchmarks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        profileId: 'personal',
        recordedAt: '2026-11-20',
        testType: 'max_bw_pullups',
        value: 18,
        unit: 'reps',
      }),
    });
    expect(bm3.status).toBe(201);
    expect((await bm3.json()).benchmark.axis).toBe('pull_strength');

    // Add v2 logs including tendon pain >= 4, 24h pain >= 3, and fatigue grade D
    await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: gen.plan.id,
        sessionId: firstSession.id,
        sessionType: 'climbing',
        weekNumber: 1,
        loggedAt: '2026-11-25T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 90,
        rpe: 8,
        addedWeightKg: 15,
        edgeSizeMm: 18,
        fingerPain: 4,
        elbowPain: 0,
        shoulderPain: 0,
        lowerBackKneePain: 0,
        fatigueScore: 4,
        sessionGrade: 'D',
        pain24hFollowUp: 3,
        painBackToBaseline24h: false,
      }),
    });

    await fetch(`${baseUrl}/api/logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        planId: gen.plan.id,
        sessionId: 'w1_d3',
        sessionType: 'strength_conditioning',
        weekNumber: 1,
        loggedAt: '2026-11-26T18:00:00Z',
        status: 'completed',
        actualDurationMinutes: 75,
        rpe: 7,
        mobilityMinutes: 20,
        fingerPain: 0,
        elbowPain: 0,
        shoulderPain: 0,
        fatigueScore: 3,
        sessionGrade: 'B',
      }),
    });

    const state = await (await fetch(`${baseUrl}/api/state`)).json();
    expect(state.analytics.areaProfile.length).toBe(6);
    expect(state.analytics.acwrSeries.length).toBe(12);
    expect(state.analytics.fingerLoadSeries.length).toBe(1);
    const flagIds = state.analytics.clinicalFlags.map((f: { id: string }) => f.id);
    expect(flagIds).toContain('tendon_pain_alert');
    expect(flagIds).toContain('pain_24h_baseline_alert');
    expect(flagIds).toContain('fatigue_grade_af_alert');

    // Apply clinical adaptation
    const adaptRes = await fetch(`${baseUrl}/api/plan/adapt`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ flagId: 'pain_24h_baseline_alert', fromWeek: 1 }),
    });
    expect(adaptRes.status).toBe(200);
    const adapted = await adaptRes.json();
    expect(adapted.plan.adaptationHistory.length).toBe(1);

    // Exports
    const brief = await (await fetch(`${baseUrl}/api/plan/export?format=brief`)).text();
    const md = await (await fetch(`${baseUrl}/api/plan/export?format=md`)).text();
    expect(brief).toContain('Diagnóstico por 6 Áreas');
    expect(md).toContain('Sesión Editada E2E');
    expect(md).toContain('Historial de Ajustes Aplicados');
    expect(md).toContain('Schema v2');
  });
});

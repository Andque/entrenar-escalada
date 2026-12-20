import express from 'express';
import cors from 'cors';
import { computeTrainingAnalytics } from './analytics.js';
import { exportCoachingBrief, exportPlanToMarkdown } from './exporter.js';
import {
  applyClinicalAdjustmentToPlan,
  applyOutdoorTripToPlan,
  generateDraftPlan,
} from './planDraft.js';
import { computeProgressionReport } from './progression.js';
import { computePyramidDiagnostics } from './pyramidDiagnostics.js';
import {
  buildSyncBundle,
  ensureTrainingInitialized,
  loadLibrary,
  loadTrainingState,
  mergeSyncBundle,
  readCheckIns,
  readSends,
  saveBenchmarks,
  saveLogs,
  savePlan,
  saveProfile,
  writeCheckIns,
  writeSends,
} from './storage.js';
import {
  BENCHMARK_DEFAULT_AXIS,
  BenchmarkEntrySchema,
  ClimberProfileSchema,
  ClimbingSendEntrySchema,
  MacrocyclePlanSchema,
  OutdoorTripRequestSchema,
  PlannedSessionSchema,
  SessionLogSchema,
  WeeklyCheckInSchema,
} from './types.js';

export function createApp() {
  ensureTrainingInitialized();
  const app = express();
  app.use(
    cors({
      origin: '*',
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, service: 'climbing-personal-planner' });
  });

  app.get('/api/state', (_req, res) => {
    const { profile, plan, logs, benchmarks } = loadTrainingState();
    const sends = readSends();
    const checkins = readCheckIns();
    const { protocolos } = loadLibrary();
    const analytics = computeTrainingAnalytics(plan, profile, logs, benchmarks, {
      sends,
      checkins,
      protocolos,
    });
    res.json({
      profile,
      plan,
      logs,
      benchmarks,
      sends,
      checkins,
      latestCheckIn: analytics.latestCheckIn ?? null,
      pyramidDiagnostics: analytics.pyramidDiagnostics,
      progressionByProtocol: analytics.progressionByProtocol ?? {},
      analytics,
    });
  });

  app.put('/api/profile', (req, res) => {
    try {
      const parsed = ClimberProfileSchema.parse({ ...req.body, isTemplate: false });
      const saved = saveProfile(parsed);
      res.json({ profile: saved });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.put('/api/plan', (req, res) => {
    try {
      const parsed = MacrocyclePlanSchema.parse(req.body);
      const saved = savePlan(parsed);
      res.json({ plan: saved });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.put('/api/plan/session/:sessionId', (req, res) => {
    try {
      const { sessionId } = req.params;
      const updatedSession = PlannedSessionSchema.parse(req.body);
      const { profile, plan, logs, benchmarks } = loadTrainingState();
      let found = false;
      for (const wk of plan.microcycles) {
        const idx = wk.sessions.findIndex((s) => s.id === sessionId);
        if (idx !== -1) {
          wk.sessions[idx] = {
            ...updatedSession,
            plannedLoad: Math.round(updatedSession.durationMinutes * updatedSession.targetRpe),
          };
          wk.targetLoad = wk.sessions.reduce((sum, s) => sum + s.plannedLoad, 0);
          found = true;
          break;
        }
      }
      if (!found) {
        res.status(404).json({ error: `Session ${sessionId} not found` });
        return;
      }
      const saved = savePlan(plan);
      const { protocolos } = loadLibrary();
      const analytics = computeTrainingAnalytics(saved, profile, logs, benchmarks, {
        sends: readSends(),
        checkins: readCheckIns(),
        protocolos,
      });
      res.json({ plan: saved, analytics });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/plan/adapt', (req, res) => {
    try {
      const flagId = String(req.body?.flagId ?? '');
      const { profile, plan, logs, benchmarks } = loadTrainingState();
      const checkins = readCheckIns();
      const sends = readSends();
      const planLogs = logs.filter((l) => !l.planId || l.planId === 'active_plan' || l.planId === plan.id);
      const maxLoggedWeek = planLogs.reduce((m, l) => Math.max(m, l.weekNumber), 1);
      const fromWeek = Number(req.body?.fromWeek ?? maxLoggedWeek);
      const { protocolos } = loadLibrary();
      const latestCheckIn = checkins.length > 0 ? checkins[checkins.length - 1] : null;
      const adapted = applyClinicalAdjustmentToPlan(plan, flagId, fromWeek, protocolos, {
        joint: req.body?.joint,
        logs,
        latestCheckIn,
      });
      const saved = savePlan(adapted);
      const analytics = computeTrainingAnalytics(saved, profile, logs, benchmarks, {
        sends,
        checkins,
        protocolos,
      });
      res.json({ plan: saved, analytics });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/plan/outdoor-trip', (req, res) => {
    try {
      const trip = OutdoorTripRequestSchema.parse(req.body);
      const { profile, plan, logs, benchmarks } = loadTrainingState();
      const { protocolos } = loadLibrary();
      const result = applyOutdoorTripToPlan(plan, trip, protocolos);
      const saved = savePlan(result.plan);
      const analytics = computeTrainingAnalytics(saved, profile, logs, benchmarks, {
        sends: readSends(),
        checkins: readCheckIns(),
        protocolos,
      });
      res.json({
        plan: saved,
        analytics,
        affectedWeeks: result.affectedWeeks,
        affectedSessionIds: result.affectedSessionIds,
        summary: result.summary,
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/plan/generate', (req, res) => {
    try {
      const { profile: currentProfile, plan: previousPlan, logs, benchmarks } = loadTrainingState();
      const targetProfile =
        req.body && Object.keys(req.body).length > 0
          ? saveProfile(ClimberProfileSchema.parse({ ...req.body, isTemplate: false }))
          : currentProfile;
      const sends = readSends();
      const pyramidDiagnostics = computePyramidDiagnostics(sends, targetProfile);
      const { protocolos, reglasLesiones } = loadLibrary();
      const plan = generateDraftPlan(targetProfile, protocolos, reglasLesiones, {
        benchmarks,
        sends,
        pyramidDiagnostics,
        previousPlan: previousPlan && !previousPlan.isDraftTemplate ? previousPlan : null,
        recentLogs: logs,
      });
      const saved = savePlan(plan);
      res.json({ profile: targetProfile, plan: saved });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.get('/api/plan/export', (req, res) => {
    const format = String(req.query.format ?? 'md');
    const { profile, plan, logs, benchmarks } = loadTrainingState();
    if (format === 'json') {
      res.json({ exportedAt: new Date().toISOString(), profile, plan, logs, benchmarks });
      return;
    }
    if (format === 'brief') {
      const analytics = computeTrainingAnalytics(plan, profile, logs, benchmarks);
      res.type('text/markdown').send(exportCoachingBrief(profile, plan, logs, benchmarks, analytics));
      return;
    }
    res.type('text/markdown').send(exportPlanToMarkdown(plan, profile, logs));
  });

  app.post('/api/logs', (req, res) => {
    try {
      const parsed = SessionLogSchema.parse(req.body);
      const entry = {
        ...parsed,
        schemaVersion: 2 as const,
        id: parsed.id ?? `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        srpeLoad: parsed.srpeLoad ?? Math.round(parsed.rpe * parsed.actualDurationMinutes),
      };
      const { logs } = loadTrainingState();
      const updated = saveLogs([...logs, entry]);
      res.status(201).json({ log: entry, logs: updated });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/logs/:id', (req, res) => {
    const { logs } = loadTrainingState();
    const updated = saveLogs(logs.filter((l) => l.id !== req.params.id));
    res.json({ logs: updated });
  });

  app.post('/api/benchmarks', (req, res) => {
    try {
      const parsed = BenchmarkEntrySchema.parse(req.body);
      const entry = {
        ...parsed,
        schemaVersion: 2 as const,
        axis: parsed.axis ?? BENCHMARK_DEFAULT_AXIS[parsed.testType],
        id: parsed.id ?? `bm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const { benchmarks } = loadTrainingState();
      const updated = saveBenchmarks([...benchmarks, entry]);
      res.status(201).json({ benchmark: entry, benchmarks: updated });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/benchmarks/:id', (req, res) => {
    const { benchmarks } = loadTrainingState();
    const updated = saveBenchmarks(benchmarks.filter((b) => b.id !== req.params.id));
    res.json({ benchmarks: updated });
  });

  app.get('/api/library', (_req, res) => {
    res.json(loadLibrary());
  });

  // --- Coach Sync v2.1 API Routes ---

  app.get('/api/sync/bundle', (_req, res) => {
    try {
      const bundle = buildSyncBundle('dashboard');
      res.json(bundle);
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.post('/api/sync/bundle', (req, res) => {
    try {
      const result = mergeSyncBundle(req.body);
      res.json({
        merged: true,
        counts: result.counts,
        profileUpdated: result.profileUpdated,
        planUpdated: result.planUpdated,
        bundle: result.bundle,
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.get('/api/sends', (_req, res) => {
    const { profile } = loadTrainingState();
    const sends = readSends();
    const pyramidDiagnostics = computePyramidDiagnostics(sends, profile);
    res.json({ sends, pyramidDiagnostics });
  });

  app.post('/api/sends', (req, res) => {
    try {
      const raw = {
        ...req.body,
        id:
          typeof req.body?.id === 'string' && req.body.id.trim().length > 0
            ? req.body.id.trim()
            : `send_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      };
      const entry = ClimbingSendEntrySchema.parse(raw);
      const current = readSends();
      const updated = writeSends([...current.filter((s) => s.id !== entry.id), entry]);
      const { profile } = loadTrainingState();
      const pyramidDiagnostics = computePyramidDiagnostics(updated, profile);
      res.status(201).json({ send: entry, sends: updated, pyramidDiagnostics });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/sends/:id', (req, res) => {
    const updated = writeSends(readSends().filter((s) => s.id !== req.params.id));
    const { profile } = loadTrainingState();
    const pyramidDiagnostics = computePyramidDiagnostics(updated, profile);
    res.json({ sends: updated, pyramidDiagnostics });
  });

  app.get('/api/checkins', (_req, res) => {
    const checkins = readCheckIns();
    const latestCheckIn = checkins.length > 0 ? checkins[checkins.length - 1] : null;
    res.json({ checkins, latestCheckIn });
  });

  app.post('/api/checkins', (req, res) => {
    try {
      const raw = {
        ...req.body,
        id:
          typeof req.body?.id === 'string' && req.body.id.trim().length > 0
            ? req.body.id.trim()
            : `checkin_w${req.body?.weekNumber ?? 1}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        recordedAt:
          typeof req.body?.recordedAt === 'string' && req.body.recordedAt.trim().length > 0
            ? req.body.recordedAt
            : new Date().toISOString(),
      };
      const entry = WeeklyCheckInSchema.parse(raw);
      const current = readCheckIns();
      const updated = writeCheckIns([...current.filter((c) => c.id !== entry.id), entry]);
      const latestCheckIn = updated.length > 0 ? updated[updated.length - 1] : null;
      res.status(201).json({ checkin: entry, checkins: updated, latestCheckIn });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.delete('/api/checkins/:id', (req, res) => {
    const updated = writeCheckIns(readCheckIns().filter((c) => c.id !== req.params.id));
    const latestCheckIn = updated.length > 0 ? updated[updated.length - 1] : null;
    res.json({ checkins: updated, latestCheckIn });
  });

  app.get('/api/progression', (_req, res) => {
    const { profile, plan, logs } = loadTrainingState();
    const { protocolos } = loadLibrary();
    const report = computeProgressionReport(plan, logs, protocolos, profile.bodyWeightKg ?? 70);
    res.json(report);
  });

  return app;
}

const isMain = process.argv[1]?.endsWith('index.ts') || process.argv[1]?.endsWith('index.js');
if (isMain) {
  const PORT = Number(process.env.PORT ?? 3001);
  const HOST = process.env.HOST ?? '0.0.0.0';
  const app = createApp();
  app.listen(PORT, HOST, () => {
    console.log(
      `Climbing Personal Planner API listening on http://${HOST}:${PORT} (local: http://localhost:${PORT})`
    );
  });
}

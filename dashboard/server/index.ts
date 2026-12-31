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
  assertMacrocycleLimitsUnchanged,
  closeMacrocycleAndCalibrateNext,
  type RetestResultInput,
} from './annualPlan.js';
import {
  buildSyncBundle,
  ensureTrainingInitialized,
  loadLibrary,
  loadTrainingState,
  mergeSyncBundle,
  readAnnualPlan,
  readCheckIns,
  readPendingProposal,
  readSends,
  saveBenchmarks,
  saveLogs,
  savePlan,
  saveProfile,
  writeAnnualPlan,
  writeCheckIns,
  writePendingProposal,
  writeSends,
} from './storage.js';
import {
  AnnualPlanSchema,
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
import {
  pullBundleFromGitHubCloud,
  pushBundleToGitHubCloud,
} from './githubCloudSync.js';
import {
  createCoachSyncAuthMiddleware,
  detectRemoteSyncEndpoints,
  isOriginAllowed,
} from './remoteSyncSecurity.js';
import { runPlanValidator } from './validatorRunner.js';
import {
  fetchIntervalsWatchMetrics,
  mergeWatchMetricsIntoTrainingState,
  parseFitActivityBuffer,
  parseWatchCsvOrJson,
  type WatchImportSource,
} from './watchImport.js';
import { generateWeeklyAdjustmentProposal } from './weeklyProposal.js';

export function createApp() {
  ensureTrainingInitialized();
  const app = express();
  app.use(
    cors({
      origin: (origin, callback) => {
        if (isOriginAllowed(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization', 'X-Coach-Token'],
    })
  );
  app.use(express.json({ limit: '10mb' }));
  app.use(createCoachSyncAuthMiddleware());

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'climbing-personal-planner',
      remoteAuthEnabled: Boolean((process.env.COACH_SYNC_TOKEN ?? '').trim()),
    });
  });

  app.get('/api/state', (_req, res) => {
    const { profile, plan, logs, benchmarks } = loadTrainingState();
    const sends = readSends();
    const checkins = readCheckIns();
    const pendingProposal = readPendingProposal();
    const annualPlan = readAnnualPlan();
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
      pendingProposal,
      annualPlan,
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
      const { protocolos } = loadLibrary();
      // Generate next-week adjustment proposal without mutating training/plan.json
      const generatedProposal = generateWeeklyAdjustmentProposal(
        result.state.plan,
        result.state.profile,
        result.state.logs,
        result.state.checkins,
        protocolos
      );
      const proposal = generatedProposal ? writePendingProposal(generatedProposal) : null;
      res.json({
        merged: true,
        counts: result.counts,
        profileUpdated: result.profileUpdated,
        planUpdated: result.planUpdated,
        bundle: result.bundle,
        proposal,
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  // --- Phase 3: Weekly Adjustment Proposal Review & Approval Gate ---

  app.get('/api/proposals/pending', (_req, res) => {
    res.json({ proposal: readPendingProposal() });
  });

  app.post('/api/proposals/generate', (req, res) => {
    try {
      const { profile, plan, logs } = loadTrainingState();
      const checkins = readCheckIns();
      const { protocolos } = loadLibrary();
      const refRaw = typeof req.body?.asOf === 'string' ? req.body.asOf : undefined;
      const refDate = refRaw && Number.isFinite(Date.parse(refRaw)) ? new Date(refRaw) : undefined;
      const generated = generateWeeklyAdjustmentProposal(plan, profile, logs, checkins, protocolos, {
        referenceDate: refDate,
      });
      const proposal = generated ? writePendingProposal(generated) : null;
      res.json({ proposal });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/proposals/:id/approve', (req, res) => {
    try {
      const pending = readPendingProposal();
      if (!pending || pending.id !== req.params.id) {
        res.status(404).json({ error: `Propuesta '${req.params.id}' no encontrada.` });
        return;
      }
      if (pending.status !== 'pending') {
        res.status(409).json({
          error: `La propuesta '${pending.id}' ya tiene estado '${pending.status}'.`,
          proposal: pending,
        });
        return;
      }

      const { profile, logs, benchmarks } = loadTrainingState();
      const sends = readSends();
      const checkins = readCheckIns();
      const { protocolos } = loadLibrary();

      // Mandatory hard gate: run scripts/validar_plan.py against candidatePlan before saving
      const latestLogDate = logs
        .map((l) => l.loggedAt)
        .filter((d) => typeof d === 'string' && d.length >= 10)
        .sort()
        .slice(-1)[0];
      const asOf =
        typeof req.body?.asOf === 'string' && req.body.asOf.trim()
          ? req.body.asOf.trim()
          : latestLogDate?.slice(0, 10);

      const validation = runPlanValidator(pending.candidatePlan, profile, logs, { asOf });
      if (!validation.passed) {
        const updatedInvalid = writePendingProposal({
          ...pending,
          validation,
        });
        res.status(422).json({
          approved: false,
          error:
            'La propuesta no pasó scripts/validar_plan.py (exit 1); training/plan.json NO se ha modificado.',
          validation,
          proposal: updatedInvalid,
        });
        return;
      }

      const affectedWeeks = Array.from(
        new Set(
          pending.changes.length > 0
            ? pending.changes.map((c) => c.weekNumber)
            : [pending.targetWeekNumber]
        )
      ).sort((a, b) => a - b);

      const nextPlan = {
        ...pending.candidatePlan,
        adaptationHistory: [
          ...(pending.candidatePlan.adaptationHistory ?? []),
          {
            id: `adapt_${pending.id}`,
            appliedAt: new Date().toISOString(),
            flagId: pending.triggers.map((t) => t.code).join('+') || 'WEEKLY_REVIEW',
            summary: `Aprobada propuesta ${pending.id} (${pending.changes.length} cambio(s) en Sem ${pending.targetWeekNumber}; validada por scripts/validar_plan.py).`,
            affectedWeeks,
            citations: [
              {
                sourceId: 'book_01_climbing_bible_technical',
                chapter: 'Ch. 5: Pain Monitoring & Load Regulation',
                pages: '523-524, 534',
                rationale: 'Revisión semanal aprobada por el escalador y validada por validar_plan.py',
              },
            ],
          },
        ],
      };

      const savedPlan = savePlan(nextPlan);
      const approvedProposal = writePendingProposal({
        ...pending,
        status: 'approved',
        approvedAt: new Date().toISOString(),
        validation,
      });
      const analytics = computeTrainingAnalytics(savedPlan, profile, logs, benchmarks, {
        sends,
        checkins,
        protocolos,
      });
      res.json({
        approved: true,
        plan: savedPlan,
        proposal: approvedProposal,
        validation,
        analytics,
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/proposals/:id/reject', (req, res) => {
    try {
      const pending = readPendingProposal();
      if (!pending || pending.id !== req.params.id) {
        res.status(404).json({ error: `Propuesta '${req.params.id}' no encontrada.` });
        return;
      }
      const rejected = writePendingProposal({
        ...pending,
        status: 'rejected',
        rejectedAt: new Date().toISOString(),
      });
      res.json({ rejected: true, proposal: rejected });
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

  // --- Phase 4: 12-Month Annual Plan Layer & Macrocycle Close-Out ---

  app.get('/api/annual-plan', (_req, res) => {
    try {
      res.json({ annualPlan: readAnnualPlan() });
    } catch (err) {
      res.status(500).json({ error: String(err) });
    }
  });

  app.put('/api/annual-plan', (req, res) => {
    try {
      const current = readAnnualPlan();
      const parsed = AnnualPlanSchema.parse(req.body);
      if (req.query.allowLimitReset !== 'true') {
        assertMacrocycleLimitsUnchanged(current, parsed);
      }
      const saved = writeAnnualPlan(parsed);
      res.json({ annualPlan: saved });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  app.post('/api/annual-plan/macrocycles/:id/close', (req, res) => {
    try {
      const retestResults = Array.isArray(req.body?.retestResults)
        ? (req.body.retestResults as RetestResultInput[])
        : [];
      const currentAnnual = readAnnualPlan();
      const { profile, plan, logs, benchmarks } = loadTrainingState();
      const sends = readSends();
      const { protocolos, reglasLesiones } = loadLibrary();

      const result = closeMacrocycleAndCalibrateNext(
        currentAnnual,
        req.params.id,
        retestResults,
        benchmarks,
        profile
      );

      const savedBenchmarks = saveBenchmarks([...benchmarks, ...result.newBenchmarks]);
      const savedAnnual = writeAnnualPlan(result.annualPlan);

      // Optional validated draft preview for the next macrocycle (never overwrites plan.json unless applyNextPlan=true AND validator passes)
      let nextPlanPreview: {
        plan: typeof plan;
        validation: ReturnType<typeof runPlanValidator>;
        applied: boolean;
      } | null = null;

      if (result.nextMacrocycle && req.body?.generateNextPlanDraft === true) {
        const VALID_PROFILE_LIMITERS = new Set<
          | 'finger_strength'
          | 'power_endurance'
          | 'aerobic_endurance'
          | 'pull_power'
          | 'general_strength'
          | 'mobility_flexibility'
          | 'technique'
          | 'mental'
        >([
          'finger_strength',
          'power_endurance',
          'aerobic_endurance',
          'pull_power',
          'general_strength',
          'mobility_flexibility',
          'technique',
          'mental',
        ]);
        const LIMITER_ALIAS: Record<
          string,
          | 'finger_strength'
          | 'power_endurance'
          | 'aerobic_endurance'
          | 'pull_power'
          | 'general_strength'
          | 'mobility_flexibility'
          | 'technique'
          | 'mental'
        > = {
          pull_strength: 'pull_power',
          aerobic_capacity: 'aerobic_endurance',
          mobility_posture: 'mobility_flexibility',
          mental_tactics: 'mental',
        };
        const mappedLimiters = Array.from(
          new Set(
            result.nextMacrocycle.targetLimiters
              .map((l) => LIMITER_ALIAS[l] ?? l)
              .filter((l): l is NonNullable<typeof profile.limiters>[number] =>
                VALID_PROFILE_LIMITERS.has(l as NonNullable<typeof profile.limiters>[number])
              )
          )
        );
        const nextProfile = {
          ...profile,
          planWeeks: result.nextMacrocycle.totalWeeks,
          limiters: mappedLimiters.length > 0 ? mappedLimiters : profile.limiters,
        };
        const pyramidDiagnostics = computePyramidDiagnostics(sends, nextProfile);
        const draft = generateDraftPlan(nextProfile, protocolos, reglasLesiones, {
          benchmarks: savedBenchmarks,
          sends,
          pyramidDiagnostics,
          previousPlan: plan && !plan.isDraftTemplate ? plan : null,
          recentLogs: logs,
        });
        draft.startDate = result.nextMacrocycle.startDate;
        const validation = runPlanValidator(draft, nextProfile, logs);
        let applied = false;
        if (req.body?.applyNextPlan === true && validation.passed) {
          const savedDraft = savePlan(draft);
          const linkedAnnual = writeAnnualPlan({
            ...savedAnnual,
            macrocycles: savedAnnual.macrocycles.map((m) =>
              m.id === result.nextMacrocycle!.id ? { ...m, linkedPlanId: savedDraft.id } : m
            ),
          });
          applied = true;
          nextPlanPreview = { plan: savedDraft, validation, applied };
          res.json({
            annualPlan: linkedAnnual,
            closingEvaluation: result.closingEvaluation,
            nextMacrocycle: result.nextMacrocycle,
            savedBenchmarks,
            nextPlanPreview,
          });
          return;
        }
        nextPlanPreview = { plan: draft, validation, applied };
      }

      res.json({
        annualPlan: savedAnnual,
        closingEvaluation: result.closingEvaluation,
        nextMacrocycle: result.nextMacrocycle,
        savedBenchmarks,
        nextPlanPreview,
      });
    } catch (err) {
      res.status(400).json({ error: String(err) });
    }
  });

  // --- Phase 5: Remote Sync (GitHub Cloud / Tailscale) Info & Watch Metrics Import ---

  app.get('/api/remote-sync/info', (_req, res) => {
    const info = detectRemoteSyncEndpoints();
    res.json({
      ...info,
      intervalsEnvConfigured: Boolean(
        (process.env.INTERVALS_ATHLETE_ID ?? '').trim() &&
          (process.env.INTERVALS_API_KEY ?? '').trim()
      ),
      githubCloudEnvConfigured: Boolean(
        (process.env.GITHUB_SYNC_REPO ?? '').trim() &&
          (process.env.GITHUB_SYNC_TOKEN ?? '').trim()
      ),
      githubCloudRepo: (process.env.GITHUB_SYNC_REPO ?? '').trim() || null,
    });
  });

  app.post('/api/sync/cloud/github', async (req, res) => {
    try {
      const repoFullName = String(
        req.body?.repoFullName ?? process.env.GITHUB_SYNC_REPO ?? ''
      ).trim();
      const token = String(req.body?.token ?? process.env.GITHUB_SYNC_TOKEN ?? '').trim();
      const branch = String(
        req.body?.branch ?? process.env.GITHUB_SYNC_BRANCH ?? 'main'
      ).trim();
      const filePath = String(
        req.body?.filePath ?? process.env.GITHUB_SYNC_PATH ?? 'coach-sync-bundle.json'
      ).trim();

      const cfg = { repoFullName, token, branch, filePath };
      const pulled = await pullBundleFromGitHubCloud(cfg);

      let counts = null;
      let proposal = null;
      let bundleToPush = buildSyncBundle('dashboard');

      if (pulled.remoteBundle) {
        const merged = mergeSyncBundle(pulled.remoteBundle);
        counts = merged.counts;
        bundleToPush = merged.bundle;
        const { protocolos } = loadLibrary();
        const generated = generateWeeklyAdjustmentProposal(
          merged.state.plan,
          merged.state.profile,
          merged.state.logs,
          merged.state.checkins,
          protocolos
        );
        proposal = generated ? writePendingProposal(generated) : null;
      }

      const pushed = await pushBundleToGitHubCloud(
        cfg,
        bundleToPush,
        pulled.sha,
        `sync(dashboard): ${new Date().toISOString().slice(0, 16)} (${bundleToPush.logs.length} logs, ${bundleToPush.sends.length} sends)`
      );

      res.json({
        synced: true,
        repoFullName,
        repoPrivate: pulled.repoPrivate,
        hadRemoteBundle: Boolean(pulled.remoteBundle),
        counts,
        commitSha: pushed.commitSha,
        proposal,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/watch/import/intervals', async (req, res) => {
    try {
      const athleteId = String(
        req.body?.athleteId ?? process.env.INTERVALS_ATHLETE_ID ?? ''
      ).trim();
      const apiKey = String(req.body?.apiKey ?? process.env.INTERVALS_API_KEY ?? '').trim();
      const days = Math.max(1, Math.min(60, Number(req.body?.days ?? 14) || 14));
      const newestYmd =
        typeof req.body?.newest === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.newest)
          ? req.body.newest
          : new Date().toISOString().slice(0, 10);
      const oldestDate = new Date(`${newestYmd}T00:00:00.000Z`);
      oldestDate.setUTCDate(oldestDate.getUTCDate() - days);
      const oldestYmd =
        typeof req.body?.oldest === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.oldest)
          ? req.body.oldest
          : oldestDate.toISOString().slice(0, 10);

      const imported = await fetchIntervalsWatchMetrics({
        athleteId,
        apiKey,
        oldestYmd,
        newestYmd,
      });

      const { profile, plan, logs } = loadTrainingState();
      const checkins = readCheckIns();
      const merged = mergeWatchMetricsIntoTrainingState({
        source: 'intervals_icu',
        wellness: imported.wellness,
        activities: imported.activities,
        logs,
        checkins,
        plan,
        overwriteExisting: Boolean(req.body?.overwriteExisting),
      });

      const savedLogs = saveLogs(merged.logs);
      const savedCheckIns = writeCheckIns(merged.checkins);
      const { protocolos } = loadLibrary();
      const generatedProposal = generateWeeklyAdjustmentProposal(
        plan,
        profile,
        savedLogs,
        savedCheckIns,
        protocolos
      );
      const proposal = generatedProposal ? writePendingProposal(generatedProposal) : null;

      res.json({
        summary: merged.summary,
        logs: savedLogs,
        checkins: savedCheckIns,
        proposal,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
  });

  app.post('/api/watch/import/file', (req, res) => {
    try {
      const filename = String(req.body?.filename ?? 'watch_export.json').trim();
      const contentBase64 = typeof req.body?.contentBase64 === 'string' ? req.body.contentBase64 : '';
      const contentText = typeof req.body?.contentText === 'string' ? req.body.contentText : '';
      const sourceOverride = req.body?.source as WatchImportSource | undefined;

      let source: WatchImportSource = sourceOverride ?? 'csv_json_file';
      let wellness = [] as ReturnType<typeof parseWatchCsvOrJson>['wellness'];
      let activities = [] as ReturnType<typeof parseWatchCsvOrJson>['activities'];

      const isFit = filename.toLowerCase().endsWith('.fit');
      if (isFit) {
        if (!contentBase64) {
          throw new Error('Los archivos .FIT deben enviarse codificados en contentBase64.');
        }
        const buf = Buffer.from(contentBase64, 'base64');
        source = 'fit_file';
        activities = [parseFitActivityBuffer(buf, filename)];
      } else {
        const text = contentText || (contentBase64 ? Buffer.from(contentBase64, 'base64').toString('utf-8') : '');
        const parsed = parseWatchCsvOrJson(text, source);
        wellness = parsed.wellness;
        activities = parsed.activities;
      }

      const { profile, plan, logs } = loadTrainingState();
      const checkins = readCheckIns();
      const merged = mergeWatchMetricsIntoTrainingState({
        source,
        wellness,
        activities,
        logs,
        checkins,
        plan,
        overwriteExisting: Boolean(req.body?.overwriteExisting),
      });

      const savedLogs = saveLogs(merged.logs);
      const savedCheckIns = writeCheckIns(merged.checkins);
      const { protocolos } = loadLibrary();
      const generatedProposal = generateWeeklyAdjustmentProposal(
        plan,
        profile,
        savedLogs,
        savedCheckIns,
        protocolos
      );
      const proposal = generatedProposal ? writePendingProposal(generatedProposal) : null;

      res.json({
        summary: merged.summary,
        logs: savedLogs,
        checkins: savedCheckIns,
        proposal,
      });
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : String(err) });
    }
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

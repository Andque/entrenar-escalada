import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { z } from 'zod';
import { createDefaultAnnualPlan } from './annualPlan.js';
import { exportPlanToMarkdown } from './exporter.js';
import { generateDraftPlan } from './planDraft.js';
import {
  AnnualPlanSchema,
  BENCHMARK_DEFAULT_AXIS,
  BenchmarkEntrySchema,
  ClimberProfileSchema,
  ClimbingSendEntrySchema,
  CoachSyncBundleSchema,
  CoachSyncSourceSchema,
  MacrocyclePlanSchema,
  SessionLogSchema,
  WeeklyAdjustmentProposalSchema,
  WeeklyCheckInSchema,
  type AnnualPlan,
  type BenchmarkEntry,
  type ClimberProfile,
  type ClimbingSendEntry,
  type CoachSyncBundleV2,
  type CoachSyncSource,
  type InjuryRuleV2,
  type MacrocyclePlan,
  type ProtocolV2,
  type SessionLog,
  type WeeklyAdjustmentProposal,
  type WeeklyCheckIn,
} from './types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const PROJECT_ROOT = path.resolve(__dirname, '..', '..');
export const BIBLIOTECA_DIR = path.join(PROJECT_ROOT, 'biblioteca');

export function getTrainingDir(): string {
  return process.env.CLIMBING_TRAINING_DIR || path.join(PROJECT_ROOT, 'training');
}

export const TRAINING_DIR = getTrainingDir();

function readJson<T>(filePath: string): T {
  return JSON.parse(fs.readFileSync(filePath, 'utf-8')) as T;
}

function readJsonIfExists<T>(filePath: string, fallback: T): T {
  if (!fs.existsSync(filePath)) return fallback;
  return readJson<T>(filePath);
}

function writeJsonAtomic(filePath: string, data: unknown): void {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmp = `${filePath}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmp, filePath);
}

export interface DecisionRulesFile {
  schemaVersion?: number;
  description?: string;
  rules: Array<{
    id: string;
    domain: string;
    severity: string;
    condition: string;
    triggerMetrics: string[];
    action: string;
    appliesTo: string[];
    citations: Array<{ sourceId: string; pages: string; note?: string }>;
  }>;
  forbiddenCombinations: Array<{
    id: string;
    rule: string;
    rationale: string;
    validatorCheckHint?: string;
    citations: Array<{ sourceId: string; pages: string; note?: string }>;
  }>;
}

export interface TestsBenchmarksFile {
  schemaVersion?: number;
  description?: string;
  axes: string[];
  tests: Array<{
    id: string;
    name: string;
    axis: string;
    testType: string | null;
    whatItMeasures: string;
    protocol: string;
    unit: string;
    thresholds: Record<string, string>;
    bottleneckIfLow: string;
    ageOrInjuryRestrictions: string;
    citations: Array<{ sourceId: string; pages: string; note?: string }>;
  }>;
}

export function loadLibrary() {
  const fuentes = readJson<unknown[]>(path.join(BIBLIOTECA_DIR, 'fuentes.json'));
  const protocolos = readJson<ProtocolV2[]>(path.join(BIBLIOTECA_DIR, 'protocolos.json'));
  const reglasLesiones = readJson<Record<string, InjuryRuleV2>>(
    path.join(BIBLIOTECA_DIR, 'reglas_lesiones.json')
  );
  const testsBenchmarks = readJsonIfExists<TestsBenchmarksFile>(
    path.join(BIBLIOTECA_DIR, 'motor', 'tests_benchmarks.json'),
    { schemaVersion: 2, axes: [], tests: [] }
  );
  const reglasDecision = readJsonIfExists<DecisionRulesFile>(
    path.join(BIBLIOTECA_DIR, 'motor', 'reglas_decision.json'),
    { schemaVersion: 2, rules: [], forbiddenCombinations: [] }
  );
  return { fuentes, protocolos, reglasLesiones, testsBenchmarks, reglasDecision };
}

export function getDefaultTemplateProfile(): ClimberProfile {
  return ClimberProfileSchema.parse({
    schemaVersion: 2,
    id: 'personal',
    name: 'Plantilla de Referencia (Configura tus datos en Mi Perfil o en el chat)',
    isTemplate: true,
    routeScale: 'french',
    boulderScale: 'font',
    currentRouteGrade: '6c',
    currentBoulderGrade: '6B+',
    goalType: 'general_improvement',
    planWeeks: 12,
    daysPerWeek: 4,
    minutesPerSession: 90,
    yearsClimbing: 3,
    bodyWeightKg: 70,
    includeGeneralStrength: true,
    includeMobilityWork: true,
    equipment: ['boulder_gym', 'lead_wall', 'hangboard', 'weights_rings'],
    injuries: [],
    limiters: [],
    ageYears: null,
    ageCategory: 'adult',
    sex: 'unspecified',
    primaryDiscipline: 'sport_lead',
    preferredDaysOfWeek: [1, 3, 5, 6],
    outdoorCalendar: {
      typicalWeekendOutdoor: false,
      upcomingTrips: [],
    },
    externalLoad: {
      otherSports: [],
      sleepHoursAvg: 7.5,
      lifeStressLevel: 3,
    },
    mentalProfile: {
      fallComfortLevel: 3,
      mainMentalLimiter: '',
    },
  });
}

export function ensureTrainingInitialized(): void {
  const dir = getTrainingDir();
  fs.mkdirSync(dir, { recursive: true });
  const profilePath = path.join(dir, 'profile.json');
  const planPath = path.join(dir, 'plan.json');
  const logsPath = path.join(dir, 'logs.json');
  const benchPath = path.join(dir, 'benchmarks.json');
  const planMdPath = path.join(dir, 'plan.md');

  let profile: ClimberProfile;
  if (!fs.existsSync(profilePath)) {
    profile = getDefaultTemplateProfile();
    writeJsonAtomic(profilePath, profile);
  } else {
    profile = ClimberProfileSchema.parse(readJson(profilePath));
  }

  let logs: SessionLog[] = [];
  if (!fs.existsSync(logsPath)) {
    writeJsonAtomic(logsPath, []);
  } else {
    logs = readJson<unknown[]>(logsPath).map((l) => SessionLogSchema.parse(l));
  }

  if (!fs.existsSync(benchPath)) {
    writeJsonAtomic(benchPath, []);
  }

  if (!fs.existsSync(planPath)) {
    const { protocolos, reglasLesiones } = loadLibrary();
    const plan = generateDraftPlan(profile, protocolos, reglasLesiones);
    writeJsonAtomic(planPath, plan);
    fs.writeFileSync(planMdPath, exportPlanToMarkdown(plan, profile, logs), 'utf-8');
  } else if (!fs.existsSync(planMdPath)) {
    const plan = MacrocyclePlanSchema.parse(readJson(planPath));
    fs.writeFileSync(planMdPath, exportPlanToMarkdown(plan, profile, logs), 'utf-8');
  }
}

export function loadTrainingState(): {
  profile: ClimberProfile;
  plan: MacrocyclePlan;
  logs: SessionLog[];
  benchmarks: BenchmarkEntry[];
} {
  ensureTrainingInitialized();
  const dir = getTrainingDir();
  const profile = ClimberProfileSchema.parse(readJson(path.join(dir, 'profile.json')));
  const plan = MacrocyclePlanSchema.parse(readJson(path.join(dir, 'plan.json')));
  const logsRaw = readJson<unknown[]>(path.join(dir, 'logs.json'));
  const logs = logsRaw.map((l) => SessionLogSchema.parse(l));
  const benchRaw = readJson<unknown[]>(path.join(dir, 'benchmarks.json'));
  const benchmarks = benchRaw.map((b) => {
    const parsed = BenchmarkEntrySchema.parse(b);
    return {
      ...parsed,
      axis: parsed.axis ?? BENCHMARK_DEFAULT_AXIS[parsed.testType],
    };
  });
  return { profile, plan, logs, benchmarks };
}

export function saveProfile(profile: ClimberProfile): ClimberProfile {
  const dir = getTrainingDir();
  const parsed = ClimberProfileSchema.parse({ ...profile, schemaVersion: 2 });
  writeJsonAtomic(path.join(dir, 'profile.json'), parsed);
  return parsed;
}

export function savePlan(plan: MacrocyclePlan): MacrocyclePlan {
  const dir = getTrainingDir();
  const parsed = MacrocyclePlanSchema.parse({ ...plan, schemaVersion: 2 });
  const { profile, logs } = loadTrainingState();
  writeJsonAtomic(path.join(dir, 'plan.json'), parsed);
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    exportPlanToMarkdown(parsed, profile, logs),
    'utf-8'
  );
  return parsed;
}

export function saveLogs(logs: SessionLog[]): SessionLog[] {
  const dir = getTrainingDir();
  const parsed = logs.map((l) => SessionLogSchema.parse({ ...l, schemaVersion: 2 }));
  writeJsonAtomic(path.join(dir, 'logs.json'), parsed);
  const { profile, plan } = loadTrainingState();
  fs.writeFileSync(
    path.join(dir, 'plan.md'),
    exportPlanToMarkdown(plan, profile, parsed),
    'utf-8'
  );
  return parsed;
}

export function saveBenchmarks(benchmarks: BenchmarkEntry[]): BenchmarkEntry[] {
  const dir = getTrainingDir();
  const parsed = benchmarks.map((b) => {
    const entry = BenchmarkEntrySchema.parse({ ...b, schemaVersion: 2 });
    return {
      ...entry,
      axis: entry.axis ?? BENCHMARK_DEFAULT_AXIS[entry.testType],
    };
  });
  writeJsonAtomic(path.join(dir, 'benchmarks.json'), parsed);
  return parsed;
}

export function readSends(): ClimbingSendEntry[] {
  const dir = getTrainingDir();
  const filePath = path.join(dir, 'sends.json');
  const raw = readJsonIfExists<unknown[]>(filePath, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => ClimbingSendEntrySchema.parse(item));
}

export function writeSends(sends: ClimbingSendEntry[]): ClimbingSendEntry[] {
  const dir = getTrainingDir();
  const parsed = sends
    .map((item) => ClimbingSendEntrySchema.parse(item))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  writeJsonAtomic(path.join(dir, 'sends.json'), parsed);
  return parsed;
}

export function readCheckIns(): WeeklyCheckIn[] {
  const dir = getTrainingDir();
  const filePath = path.join(dir, 'checkins.json');
  const raw = readJsonIfExists<unknown[]>(filePath, []);
  if (!Array.isArray(raw)) return [];
  return raw.map((item) => WeeklyCheckInSchema.parse(item));
}

export function writeCheckIns(checkins: WeeklyCheckIn[]): WeeklyCheckIn[] {
  const dir = getTrainingDir();
  const parsed = checkins
    .map((item) => WeeklyCheckInSchema.parse(item))
    .sort((a, b) => compareTimestamps(a.recordedAt, b.recordedAt) || a.id.localeCompare(b.id));
  writeJsonAtomic(path.join(dir, 'checkins.json'), parsed);
  return parsed;
}

export function buildSyncBundle(source: CoachSyncSource = 'dashboard'): CoachSyncBundleV2 {
  const { profile, plan, logs, benchmarks } = loadTrainingState();
  const sends = readSends();
  const checkins = readCheckIns();
  return CoachSyncBundleSchema.parse({
    schemaVersion: 2,
    bundleVersion: '2.1',
    exportedAt: new Date().toISOString(),
    source,
    profile,
    benchmarks,
    plan,
    logs,
    sends,
    checkins,
  });
}

export interface MergeEntityCounts {
  added: number;
  updated: number;
  unchanged: number;
  total: number;
}

export interface SyncMergeResult {
  counts: {
    logs: MergeEntityCounts;
    sends: MergeEntityCounts;
    checkins: MergeEntityCounts;
    benchmarks: MergeEntityCounts;
  };
  profileUpdated: boolean;
  planUpdated: boolean;
  state: {
    profile: ClimberProfile;
    plan: MacrocyclePlan;
    logs: SessionLog[];
    benchmarks: BenchmarkEntry[];
    sends: ClimbingSendEntry[];
    checkins: WeeklyCheckIn[];
  };
  bundle: CoachSyncBundleV2;
}

function stableJson(val: unknown): string {
  if (val === null || typeof val !== 'object') return JSON.stringify(val);
  if (Array.isArray(val)) return `[${val.map(stableJson).join(',')}]`;
  const obj = val as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined)
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${stableJson(obj[k])}`).join(',')}}`;
}

function mergeDefinedFields<T extends Record<string, unknown>>(existing: T, incoming: T): T {
  const merged: Record<string, unknown> = { ...existing };
  for (const [key, value] of Object.entries(incoming)) {
    if (value !== undefined) {
      merged[key] = value;
    }
  }
  return merged as T;
}

function compareTimestamps(incomingTs: string, existingTs: string): number {
  const incMs = Date.parse(incomingTs);
  const extMs = Date.parse(existingTs);
  if (Number.isFinite(incMs) && Number.isFinite(extMs)) {
    if (incMs < extMs) return -1;
    if (incMs > extMs) return 1;
    return 0;
  }
  return incomingTs.localeCompare(existingTs);
}

function mergeById<T extends Record<string, unknown>>(
  existingList: T[],
  incomingList: T[],
  getId: (item: T) => string,
  getTimestamp: (item: T) => string
): { merged: T[]; counts: MergeEntityCounts } {
  const byId = new Map<string, T>();
  for (const item of existingList) {
    byId.set(getId(item), item);
  }

  let added = 0;
  let updated = 0;
  let unchanged = 0;

  for (const rawIncoming of incomingList) {
    const id = getId(rawIncoming);
    const current = byId.get(id);
    if (!current) {
      byId.set(id, rawIncoming);
      added++;
    } else {
      const tsCmp = compareTimestamps(getTimestamp(rawIncoming), getTimestamp(current));
      if (tsCmp < 0) {
        // v2.1 merge contract: newest timestamp wins; older incoming record never overwrites newer local record
        unchanged++;
        continue;
      }
      const candidate = mergeDefinedFields(current, rawIncoming);
      if (stableJson(current) === stableJson(candidate)) {
        unchanged++;
      } else {
        byId.set(id, candidate);
        updated++;
      }
    }
  }

  const merged = Array.from(byId.values());
  return {
    merged,
    counts: {
      added,
      updated,
      unchanged,
      total: merged.length,
    },
  };
}

const IncomingSyncEnvelopeSchema = z.object({
  schemaVersion: z.literal(2),
  bundleVersion: z.string().default('2.1'),
  exportedAt: z.string().min(1),
  source: CoachSyncSourceSchema,
  profile: z.unknown().optional(),
  plan: z.unknown().optional(),
  benchmarks: z.array(z.unknown()).optional(),
  logs: z.array(SessionLogSchema).default([]),
  sends: z.array(ClimbingSendEntrySchema).default([]),
  checkins: z.array(WeeklyCheckInSchema).default([]),
});

export function mergeSyncBundle(rawBundle: unknown): SyncMergeResult {
  const incoming = IncomingSyncEnvelopeSchema.parse(rawBundle);
  const currentState = loadTrainingState();
  const currentSends = readSends();
  const currentCheckIns = readCheckIns();

  let profile = currentState.profile;
  let profileUpdated = false;
  if (incoming.profile !== undefined) {
    const parsedProfile = ClimberProfileSchema.safeParse(incoming.profile);
    if (parsedProfile.success && currentState.profile.isTemplate && !parsedProfile.data.isTemplate) {
      profile = saveProfile(parsedProfile.data);
      profileUpdated = true;
    }
  }

  let plan = currentState.plan;
  let planUpdated = false;
  if (incoming.plan !== undefined) {
    const parsedPlan = MacrocyclePlanSchema.safeParse(incoming.plan);
    if (parsedPlan.success) {
      const incPlan = parsedPlan.data;
      const replacesTemplate = Boolean(currentState.plan.isDraftTemplate) && !incPlan.isDraftTemplate;
      const isNewerMacrocycle =
        !incPlan.isDraftTemplate &&
        incPlan.id !== currentState.plan.id &&
        (compareTimestamps(incPlan.createdAt, currentState.plan.createdAt) > 0 ||
          compareTimestamps(incPlan.startDate, currentState.plan.startDate) > 0);
      const isNewerSamePlan =
        !incPlan.isDraftTemplate &&
        incPlan.id === currentState.plan.id &&
        compareTimestamps(incPlan.createdAt, currentState.plan.createdAt) > 0;
      if (replacesTemplate || isNewerMacrocycle || isNewerSamePlan) {
        plan = savePlan(incPlan);
        planUpdated = true;
      }
    }
  }

  const normalizedIncomingLogs = (incoming.logs ?? []).map((l, idx) => ({
    ...l,
    schemaVersion: 2 as const,
    planId: l.planId && l.planId !== 'active_plan' ? l.planId : plan.id,
    id: l.id ?? `sync_log_${l.loggedAt}_${l.sessionId}_${idx}`,
    srpeLoad: l.srpeLoad ?? Math.round(l.rpe * l.actualDurationMinutes),
  }));

  const existingLogsWithId = currentState.logs.map((l, idx) => ({
    ...l,
    id: l.id ?? `local_log_${l.loggedAt}_${l.sessionId}_${idx}`,
  }));

  const logsMerged = mergeById(
    existingLogsWithId,
    normalizedIncomingLogs,
    (l) => l.id!,
    (l) => l.loggedAt
  );
  const savedLogs = saveLogs(
    logsMerged.merged.sort((a, b) => a.loggedAt.localeCompare(b.loggedAt))
  );

  const sendsMerged = mergeById(
    currentSends,
    incoming.sends ?? [],
    (s) => s.id,
    (s) => s.date
  );
  const savedSends = writeSends(sendsMerged.merged);

  const checkinsMerged = mergeById(
    currentCheckIns,
    incoming.checkins ?? [],
    (c) => c.id,
    (c) => c.recordedAt
  );
  const savedCheckIns = writeCheckIns(checkinsMerged.merged);

  const existingBenchWithId = currentState.benchmarks.map((b, idx) => ({
    ...b,
    id: b.id ?? `local_bm_${b.recordedAt}_${b.testType}_${idx}`,
  }));
  const validIncomingBenchmarks: BenchmarkEntry[] = [];
  for (const rawItem of incoming.benchmarks ?? []) {
    const parsed = BenchmarkEntrySchema.safeParse(rawItem);
    if (parsed.success) {
      validIncomingBenchmarks.push(parsed.data);
    }
  }
  const incomingBenchWithId = validIncomingBenchmarks.map((b, idx) => ({
    ...b,
    schemaVersion: 2 as const,
    axis: b.axis ?? BENCHMARK_DEFAULT_AXIS[b.testType],
    id: b.id ?? `sync_bm_${b.recordedAt}_${b.testType}_${b.value}_${idx}`,
  }));
  const benchMerged = mergeById(
    existingBenchWithId,
    incomingBenchWithId,
    (b) => b.id!,
    (b) => b.recordedAt
  );
  const savedBenchmarks = saveBenchmarks(
    benchMerged.merged.sort((a, b) => a.recordedAt.localeCompare(b.recordedAt))
  );

  const bundle = CoachSyncBundleSchema.parse({
    schemaVersion: 2,
    bundleVersion: '2.1',
    exportedAt: new Date().toISOString(),
    source: 'dashboard',
    profile,
    benchmarks: savedBenchmarks,
    plan,
    logs: savedLogs,
    sends: savedSends,
    checkins: savedCheckIns,
  });

  return {
    counts: {
      logs: logsMerged.counts,
      sends: sendsMerged.counts,
      checkins: checkinsMerged.counts,
      benchmarks: benchMerged.counts,
    },
    profileUpdated,
    planUpdated,
    state: {
      profile,
      plan,
      logs: savedLogs,
      benchmarks: savedBenchmarks,
      sends: savedSends,
      checkins: savedCheckIns,
    },
    bundle,
  };
}

export function readPendingProposal(): WeeklyAdjustmentProposal | null {
  const dir = getTrainingDir();
  const filePath = path.join(dir, 'pending_proposal.json');
  if (!fs.existsSync(filePath)) return null;
  try {
    const raw = readJson<unknown>(filePath);
    if (!raw || typeof raw !== 'object') return null;
    const parsed = WeeklyAdjustmentProposalSchema.safeParse(raw);
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function writePendingProposal(
  proposal: WeeklyAdjustmentProposal
): WeeklyAdjustmentProposal {
  const dir = getTrainingDir();
  const parsed = WeeklyAdjustmentProposalSchema.parse({ ...proposal, schemaVersion: 2 });
  writeJsonAtomic(path.join(dir, 'pending_proposal.json'), parsed);
  return parsed;
}

export function clearPendingProposal(): void {
  const dir = getTrainingDir();
  const filePath = path.join(dir, 'pending_proposal.json');
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

export function readAnnualPlan(): AnnualPlan {
  const dir = getTrainingDir();
  const filePath = path.join(dir, 'annual_plan.json');
  if (!fs.existsSync(filePath)) {
    const initial = createDefaultAnnualPlan();
    writeJsonAtomic(filePath, initial);
    return initial;
  }
  return AnnualPlanSchema.parse(readJson<unknown>(filePath));
}

export function writeAnnualPlan(annualPlan: AnnualPlan): AnnualPlan {
  const dir = getTrainingDir();
  const parsed = AnnualPlanSchema.parse({
    ...annualPlan,
    schemaVersion: 2,
    updatedAt: new Date().toISOString(),
  });
  writeJsonAtomic(path.join(dir, 'annual_plan.json'), parsed);
  return parsed;
}



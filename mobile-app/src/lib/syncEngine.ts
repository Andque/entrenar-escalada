import type {
  BenchmarkAxis,
  BenchmarkHistoryEntry,
  BenchmarkTestType,
  ClimbingSendEntry,
  CoachSyncBundleV2,
  CoachSyncSendV2,
  ExerciseCategoryId,
  MasterPlanBlock,
  MasterPlanData,
  MasterPlanSession,
  SendDiscipline,
  SendEnvironment,
  SendStyle,
  SessionGradeId,
  TerrainStyle,
  TimerPreset,
  TimerQueueItem,
  UserBenchmarksState,
  WeeklyAdjustmentProposalSummary,
  WeeklyCheckIn,
  WorkoutExerciseLogEntry,
  WorkoutLogEntry,
} from '../types.ts';
import { inferBenchmarkAxis } from './loadCalculator.ts';
import {
  computeLiveProgressionAdvice,
  formatSignedKg,
  isNonLoadProtocol,
} from './progressionEngine.ts';

const CANONICAL_BENCHMARK_TEST_TYPES = new Set<BenchmarkTestType>([
  'max_hang_20mm_7s_pct_bw',
  'hang_14mm_bw_seconds',
  'weighted_pullup_pct_bw',
  'repeater_7_3_sets',
  'deadlift_pct_bw',
  'front_lever_seconds',
  'hip_mobility_score_1_5',
  'shoulder_mobility_score_1_5',
  'max_boulder_grade',
  'max_route_grade',
  'max_hang_10mm_5s_pct_bw',
  'hang_20mm_continuous_seconds',
  'intermittent_10_3_hang_seconds',
  'max_bw_pullups',
  'continuous_20min_route_grade',
  'four_by_four_boulder_grade',
  'aet_nasal_hr_bpm',
  'alpine_1000ft_step_minutes',
  'horst_self_assessment_mental',
  'horst_self_assessment_technique',
  'horst_self_assessment_physical',
]);

const MOBILE_METRIC_TO_V2_BENCHMARK: Partial<
  Record<
    BenchmarkHistoryEntry['metric'],
    { testType: BenchmarkTestType; axis: BenchmarkAxis; unit: string }
  >
> = {
  max_hang_20mm_pct: {
    testType: 'max_hang_20mm_7s_pct_bw',
    axis: 'fingers',
    unit: '%BW',
  },
  weighted_pullup_pct: {
    testType: 'weighted_pullup_pct_bw',
    axis: 'pull_strength',
    unit: '%BW',
  },
  continuous_20mm_sec: {
    testType: 'hang_20mm_continuous_seconds',
    axis: 'fingers',
    unit: 's',
  },
  continuous_14mm_sec: {
    testType: 'hang_14mm_bw_seconds',
    axis: 'fingers',
    unit: 's',
  },
  max_bw_pullups: {
    testType: 'max_bw_pullups',
    axis: 'pull_strength',
    unit: 'reps',
  },
  route_grade: {
    testType: 'max_route_grade',
    axis: 'endurance_pyramid',
    unit: 'grade',
  },
  boulder_grade: {
    testType: 'max_boulder_grade',
    axis: 'power_rfd',
    unit: 'grade',
  },
};

function clampInt(val: number | undefined, min: number, max: number, fallback: number): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function mapMobileBenchmarkToV2(
  entry: BenchmarkHistoryEntry,
  profileId: string
): Record<string, unknown> | null {
  if (typeof entry.numericValue !== 'number' || !Number.isFinite(entry.numericValue)) {
    return null;
  }

  let testType: BenchmarkTestType | undefined;
  let axis: BenchmarkAxis | undefined = entry.axis;
  let unit = entry.valueLabel || 'unit';

  if (entry.testType && CANONICAL_BENCHMARK_TEST_TYPES.has(entry.testType)) {
    testType = entry.testType;
    axis = axis || inferBenchmarkAxis(testType);
  } else {
    const mapped = MOBILE_METRIC_TO_V2_BENCHMARK[entry.metric];
    if (!mapped) return null;
    testType = mapped.testType;
    axis = axis || mapped.axis;
    unit = mapped.unit;
  }

  return {
    schemaVersion: 2,
    id: entry.id,
    profileId,
    recordedAt: entry.recordedAt,
    testType,
    axis,
    value: entry.numericValue,
    unit,
    notes: entry.notes || entry.valueLabel || undefined,
  };
}

export interface MobileSyncStateSnapshot {
  user: UserBenchmarksState;
  workoutLogs: WorkoutLogEntry[];
  climbingSends: ClimbingSendEntry[];
  weeklyCheckIns: WeeklyCheckIn[];
  benchmarkHistory?: BenchmarkHistoryEntry[];
  masterPlan?: MasterPlanData | null;
}

export interface MobileSyncMergeResult {
  workoutLogs: WorkoutLogEntry[];
  climbingSends: ClimbingSendEntry[];
  weeklyCheckIns: WeeklyCheckIn[];
  masterPlan: MasterPlanData | null;
  stats: {
    addedLogs: number;
    addedSends: number;
    addedCheckins: number;
    updatedPlan: boolean;
  };
}

function toIsoDateYmd(value?: string): string {
  if (!value) return new Date().toISOString().slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return value.trim();
  const parsed = Date.parse(value);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString().slice(0, 10);
  return new Date().toISOString().slice(0, 10);
}

function toIsoTimestamp(value?: string): string {
  if (!value) return new Date().toISOString();
  if (/^\d{4}-\d{2}-\d{2}$/.test(value.trim())) return `${value.trim()}T12:00:00.000Z`;
  const parsed = Date.parse(value);
  if (Number.isFinite(parsed)) return new Date(parsed).toISOString();
  return new Date().toISOString();
}

function inferSessionTypeFromCategory(
  category?: ExerciseCategoryId
): 'climbing' | 'strength_conditioning' | 'mobility_recovery' | 'hybrid' {
  if (!category) return 'climbing';
  if (category === 'mobility_prehab') return 'mobility_recovery';
  if (
    category === 'gym_pull_push' ||
    category === 'gym_legs_posterior' ||
    category === 'core_tension'
  ) {
    return 'strength_conditioning';
  }
  return 'climbing';
}

function parseWeekFromSessionId(sessionId?: string): number | undefined {
  if (!sessionId) return undefined;
  const m = sessionId.match(/^w(\d+)_d\d+/i);
  if (!m) return undefined;
  const w = Number(m[1]);
  return Number.isFinite(w) && w >= 1 ? w : undefined;
}

function inferWeekNumber(loggedAt: string, masterPlan?: MasterPlanData | null): number {
  if (!masterPlan?.startDate) return 1;
  const startMs = Date.parse(masterPlan.startDate);
  const logMs = Date.parse(loggedAt);
  if (!Number.isFinite(startMs) || !Number.isFinite(logMs)) return 1;
  const diffWeeks = Math.floor((logMs - startMs) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, Math.min(masterPlan.totalWeeks || 52, diffWeeks));
}

function mapMobileLogToV2(
  log: WorkoutLogEntry,
  masterPlan?: MasterPlanData | null
): Record<string, unknown> {
  const duration = clampInt(log.durationMinutes, 0, 300, 30);
  const rpe = Math.max(1, Math.min(10, Number.isFinite(log.rpe) ? log.rpe : 7));
  const fatigueScore = clampInt(rpe / 2, 1, 5, 3);

  const resolvedPlanId =
    typeof log.planId === 'string' && log.planId.trim()
      ? log.planId.trim()
      : masterPlan?.id || 'mobile_local';
  const resolvedSessionId =
    typeof log.sessionId === 'string' && log.sessionId.trim()
      ? log.sessionId.trim()
      : log.exerciseId || 'free_session';
  const resolvedWeekNumber =
    typeof log.weekNumber === 'number' && Number.isFinite(log.weekNumber) && log.weekNumber >= 1
      ? Math.round(log.weekNumber)
      : parseWeekFromSessionId(resolvedSessionId) ?? inferWeekNumber(log.loggedAt, masterPlan);

  const payload: Record<string, unknown> = {
    schemaVersion: 2,
    id: log.id,
    planId: resolvedPlanId,
    sessionId: resolvedSessionId,
    sessionType: inferSessionTypeFromCategory(log.category),
    weekNumber: resolvedWeekNumber,
    loggedAt: log.loggedAt,
    status: 'completed',
    actualDurationMinutes: duration,
    durationMinutes: duration,
    rpe,
    srpeLoad: Math.round(duration * rpe),
    fingerPain: clampInt(log.fingerPain, 0, 10, 0),
    elbowPain: clampInt(log.elbowPain, 0, 10, 0),
    shoulderPain: clampInt(log.shoulderPain, 0, 10, 0),
    lowerBackKneePain: clampInt(log.lowerBackKneePain, 0, 10, 0),
    fatigueScore,
    sessionGrade: log.sessionGrade,
    pain24hFollowUp:
      typeof log.pain24hFollowUp === 'number'
        ? clampInt(log.pain24hFollowUp, 0, 10, 0)
        : undefined,
    painBackToBaseline24h: log.painBackToBaseline24h,
    morningRhrBpm:
      typeof log.morningRhrBpm === 'number' && log.morningRhrBpm >= 30 && log.morningRhrBpm <= 140
        ? log.morningRhrBpm
        : undefined,
    sleepHoursLastNight:
      typeof log.sleepHoursLastNight === 'number' &&
      log.sleepHoursLastNight >= 0 &&
      log.sleepHoursLastNight <= 16
        ? log.sleepHoursLastNight
        : undefined,
    addedWeightKg:
      typeof log.addedWeightKg === 'number' && Number.isFinite(log.addedWeightKg)
        ? Math.max(-40, Math.min(80, Math.round(log.addedWeightKg * 2) / 2))
        : undefined,
    highTendonLoad: log.highTendonLoad,
    notes: log.notes,
    // Mobile-preserved fields for lossless roundtrip
    sessionTitle: log.sessionTitle,
    exerciseId: log.exerciseId,
    category: log.category,
    loadUsed: log.loadUsed,
    exerciseEntries: log.exerciseEntries?.map((e) => ({
      protocolId: e.exerciseId,
      exerciseId: e.exerciseId,
      title: e.title,
      completed: e.completed,
      loadUsed: e.loadUsed,
    })),
  };

  return payload;
}

function mapIncomingLogToMobile(raw: Record<string, unknown>): WorkoutLogEntry | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;

  const loggedAt = toIsoTimestamp(
    typeof raw.loggedAt === 'string' ? raw.loggedAt : undefined
  );
  const durationMinutes =
    typeof raw.actualDurationMinutes === 'number'
      ? raw.actualDurationMinutes
      : typeof raw.durationMinutes === 'number'
        ? raw.durationMinutes
        : 45;
  const rpe = typeof raw.rpe === 'number' ? raw.rpe : 7;

  const sessionTitle =
    typeof raw.sessionTitle === 'string' && raw.sessionTitle.trim()
      ? raw.sessionTitle.trim()
      : typeof raw.sessionId === 'string' && raw.sessionId !== 'free_session'
        ? `Sesión ${raw.sessionId}`
        : 'Sesión sincronizada';

  const rawEntries = Array.isArray(raw.exerciseEntries) ? raw.exerciseEntries : [];
  const exerciseEntries: WorkoutExerciseLogEntry[] = rawEntries
    .map((item): WorkoutExerciseLogEntry | null => {
      if (!item || typeof item !== 'object') return null;
      const obj = item as Record<string, unknown>;
      const exId =
        typeof obj.exerciseId === 'string'
          ? obj.exerciseId
          : typeof obj.protocolId === 'string'
            ? obj.protocolId
            : '';
      if (!exId) return null;
      return {
        exerciseId: exId,
        title: typeof obj.title === 'string' ? obj.title : exId,
        completed: obj.completed !== false,
        loadUsed: typeof obj.loadUsed === 'string' ? obj.loadUsed : undefined,
      };
    })
    .filter((x): x is WorkoutExerciseLogEntry => x !== null);

  const validGrades: SessionGradeId[] = ['A', 'B', 'C', 'D', 'F'];
  const sessionGrade =
    typeof raw.sessionGrade === 'string' &&
    validGrades.includes(raw.sessionGrade as SessionGradeId)
      ? (raw.sessionGrade as SessionGradeId)
      : undefined;

  const incomingSessionId =
    typeof raw.sessionId === 'string' && raw.sessionId.trim() && raw.sessionId !== 'free_session'
      ? raw.sessionId.trim()
      : undefined;

  return {
    schemaVersion: 2,
    id,
    loggedAt,
    planId: typeof raw.planId === 'string' && raw.planId.trim() ? raw.planId.trim() : undefined,
    sessionId: incomingSessionId,
    weekNumber:
      typeof raw.weekNumber === 'number' && Number.isFinite(raw.weekNumber) && raw.weekNumber >= 1
        ? Math.round(raw.weekNumber)
        : parseWeekFromSessionId(incomingSessionId),
    exerciseId:
      typeof raw.exerciseId === 'string'
        ? raw.exerciseId
        : incomingSessionId,
    sessionTitle,
    category: typeof raw.category === 'string' ? (raw.category as ExerciseCategoryId) : undefined,
    durationMinutes: Math.max(5, Math.round(durationMinutes)),
    rpe: Math.max(1, Math.min(10, rpe)),
    sessionGrade,
    fingerPain: typeof raw.fingerPain === 'number' ? raw.fingerPain : 0,
    elbowPain: typeof raw.elbowPain === 'number' ? raw.elbowPain : 0,
    shoulderPain: typeof raw.shoulderPain === 'number' ? raw.shoulderPain : undefined,
    lowerBackKneePain:
      typeof raw.lowerBackKneePain === 'number' ? raw.lowerBackKneePain : undefined,
    pain24hFollowUp: typeof raw.pain24hFollowUp === 'number' ? raw.pain24hFollowUp : undefined,
    painBackToBaseline24h:
      typeof raw.painBackToBaseline24h === 'boolean' ? raw.painBackToBaseline24h : undefined,
    morningRhrBpm: typeof raw.morningRhrBpm === 'number' ? raw.morningRhrBpm : undefined,
    sleepHoursLastNight:
      typeof raw.sleepHoursLastNight === 'number' ? raw.sleepHoursLastNight : undefined,
    addedWeightKg:
      typeof raw.addedWeightKg === 'number' && Number.isFinite(raw.addedWeightKg)
        ? raw.addedWeightKg
        : undefined,
    loadUsed: typeof raw.loadUsed === 'string' ? raw.loadUsed : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
    highTendonLoad: typeof raw.highTendonLoad === 'boolean' ? raw.highTendonLoad : undefined,
    exerciseEntries: exerciseEntries.length > 0 ? exerciseEntries : undefined,
  };
}

function mapMobileSendToV2(send: ClimbingSendEntry): CoachSyncSendV2 {
  return {
    id: send.id,
    date: toIsoDateYmd(send.date || send.sentAt),
    discipline: send.discipline,
    grade: send.grade,
    style: send.style,
    terrainStyle: send.terrainStyle,
    routeName: send.routeName,
    cragOrGym: send.cragOrGym,
    attempts: clampInt(send.attempts, 1, 200, 1),
    notes: send.notes,
    sentAt: send.sentAt,
    environment: send.environment,
  };
}

function mapIncomingSendToMobile(raw: Record<string, unknown>): ClimbingSendEntry | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  const grade = typeof raw.grade === 'string' && raw.grade.trim() ? raw.grade.trim() : '';
  if (!id || !grade) return null;

  const discipline: SendDiscipline = raw.discipline === 'boulder' ? 'boulder' : 'route';
  const validStyles: SendStyle[] = ['onsight', 'flash', 'redpoint', 'repeat'];
  const style: SendStyle =
    typeof raw.style === 'string' && validStyles.includes(raw.style as SendStyle)
      ? (raw.style as SendStyle)
      : 'redpoint';

  const validTerrains: TerrainStyle[] = ['slab', 'vertical', 'overhang', 'dynamic', 'mixed'];
  const terrainStyle =
    typeof raw.terrainStyle === 'string' &&
    validTerrains.includes(raw.terrainStyle as TerrainStyle)
      ? (raw.terrainStyle as TerrainStyle)
      : undefined;

  const rawDate = typeof raw.date === 'string' ? raw.date : undefined;
  const rawSentAt = typeof raw.sentAt === 'string' ? raw.sentAt : undefined;
  const sentAt = toIsoTimestamp(rawSentAt || rawDate);
  const date = toIsoDateYmd(rawDate || rawSentAt);
  const environment: SendEnvironment =
    raw.environment === 'indoor' ? 'indoor' : 'outdoor';

  return {
    id,
    sentAt,
    date,
    discipline,
    grade,
    style,
    terrainStyle,
    attempts:
      typeof raw.attempts === 'number' && raw.attempts >= 1 ? Math.round(raw.attempts) : 1,
    environment,
    routeName: typeof raw.routeName === 'string' ? raw.routeName : undefined,
    cragOrGym: typeof raw.cragOrGym === 'string' ? raw.cragOrGym : undefined,
    notes: typeof raw.notes === 'string' ? raw.notes : undefined,
  };
}

function mapIncomingCheckIn(raw: Record<string, unknown>): WeeklyCheckIn | null {
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim() : '';
  if (!id) return null;

  const validGrades: SessionGradeId[] = ['A', 'B', 'C', 'D', 'F'];
  const overallGradeAF: SessionGradeId =
    typeof raw.overallGradeAF === 'string' &&
    validGrades.includes(raw.overallGradeAF as SessionGradeId)
      ? (raw.overallGradeAF as SessionGradeId)
      : 'B';

  return {
    id,
    weekNumber:
      typeof raw.weekNumber === 'number' && raw.weekNumber >= 1
        ? Math.round(raw.weekNumber)
        : 1,
    recordedAt: toIsoTimestamp(
      typeof raw.recordedAt === 'string' ? raw.recordedAt : undefined
    ),
    overallGradeAF,
    adherencePct: typeof raw.adherencePct === 'number' ? raw.adherencePct : undefined,
    sleepAvgHours: typeof raw.sleepAvgHours === 'number' ? raw.sleepAvgHours : undefined,
    stressLevel1to5: typeof raw.stressLevel1to5 === 'number' ? raw.stressLevel1to5 : undefined,
    skinCondition1to5:
      typeof raw.skinCondition1to5 === 'number' ? raw.skinCondition1to5 : undefined,
    persistentPainNotes:
      typeof raw.persistentPainNotes === 'string' ? raw.persistentPainNotes : undefined,
    pain24hIssues: typeof raw.pain24hIssues === 'boolean' ? raw.pain24hIssues : undefined,
    keySendOrCrux: typeof raw.keySendOrCrux === 'string' ? raw.keySendOrCrux : undefined,
    outdoorOrExternalNotes:
      typeof raw.outdoorOrExternalNotes === 'string' ? raw.outdoorOrExternalNotes : undefined,
    videoClips: Array.isArray(raw.videoClips)
      ? (raw.videoClips as WeeklyCheckIn['videoClips'])
      : undefined,
    corosMetrics:
      raw.corosMetrics && typeof raw.corosMetrics === 'object'
        ? (raw.corosMetrics as WeeklyCheckIn['corosMetrics'])
        : undefined,
    coachActionsApplied: Array.isArray(raw.coachActionsApplied)
      ? (raw.coachActionsApplied as string[])
      : undefined,
  };
}

function isValidMasterPlan(plan: unknown): plan is MasterPlanData {
  if (!plan || typeof plan !== 'object') return false;
  const p = plan as Record<string, unknown>;
  return (
    typeof p.id === 'string' &&
    typeof p.title === 'string' &&
    Array.isArray(p.microcycles) &&
    p.microcycles.length > 0
  );
}

/**
 * Produces a Shared Contract v2.1 CoachSyncBundleV2 from mobile app state.
 * Note: `profile` is intentionally omitted because mobile-app only stores a partial
 * `UserBenchmarksState` rather than the full canonical `ClimberProfileV2`.
 * `benchmarks` emits only entries mapped to canonical v2 `BenchmarkTestType` values.
 */
export function buildMobileSyncBundle(
  snapshot: MobileSyncStateSnapshot,
  nowIso: string = new Date().toISOString()
): CoachSyncBundleV2 {
  const { workoutLogs, climbingSends, weeklyCheckIns, benchmarkHistory = [], masterPlan } =
    snapshot;

  const profileId = masterPlan?.profileId || 'personal';
  const benchmarksPayload = benchmarkHistory
    .map((b) => mapMobileBenchmarkToV2(b, profileId))
    .filter((item): item is Record<string, unknown> => item !== null);

  const bundle: CoachSyncBundleV2 = {
    schemaVersion: 2,
    bundleVersion: '2.1',
    exportedAt: nowIso,
    source: 'mobile-app',
    logs: workoutLogs.map((l) => mapMobileLogToV2(l, masterPlan)),
    sends: climbingSends.map(mapMobileSendToV2),
    checkins: weeklyCheckIns,
  };

  if (benchmarksPayload.length > 0) {
    bundle.benchmarks = benchmarksPayload;
  }
  if (masterPlan) {
    bundle.plan = masterPlan;
  }

  return bundle;
}

/**
 * Idempotently merges an incoming CoachSyncBundleV2 (from LAN or offline JSON file)
 * into the current mobile app state, deduplicating logs, sends, and check-ins by ID
 * and importing/updating the Master Plan when present.
 */
export function mergeIncomingSyncBundle(
  current: Pick<
    MobileSyncStateSnapshot,
    'workoutLogs' | 'climbingSends' | 'weeklyCheckIns' | 'masterPlan'
  >,
  incomingRaw: unknown
): MobileSyncMergeResult {
  if (!incomingRaw || typeof incomingRaw !== 'object') {
    throw new Error('El archivo o respuesta no contiene un objeto JSON válido.');
  }

  // Unwrap `{ bundle: ... }` envelope if returned by a REST endpoint
  const rawObj = incomingRaw as Record<string, unknown>;
  const bundleObj =
    rawObj.bundle && typeof rawObj.bundle === 'object'
      ? (rawObj.bundle as Record<string, unknown>)
      : rawObj;

  if (
    bundleObj.schemaVersion !== 2 &&
    !Array.isArray(bundleObj.logs) &&
    !Array.isArray(bundleObj.sends) &&
    !Array.isArray(bundleObj.checkins) &&
    !isValidMasterPlan(bundleObj.plan)
  ) {
    throw new Error(
      'Formato incompatible: se esperaba un CoachSyncBundle v2.1 (schemaVersion: 2).'
    );
  }

  // 1. Merge logs by id (idempotent)
  const logMap = new Map<string, WorkoutLogEntry>();
  for (const log of current.workoutLogs) {
    logMap.set(log.id, log);
  }
  let addedLogs = 0;
  if (Array.isArray(bundleObj.logs)) {
    for (const item of bundleObj.logs) {
      if (!item || typeof item !== 'object') continue;
      const mapped = mapIncomingLogToMobile(item as Record<string, unknown>);
      if (!mapped) continue;
      if (!logMap.has(mapped.id)) {
        logMap.set(mapped.id, mapped);
        addedLogs += 1;
      }
    }
  }
  const workoutLogs = Array.from(logMap.values()).sort(
    (a, b) => Date.parse(b.loggedAt) - Date.parse(a.loggedAt)
  );

  // 2. Merge sends by id (idempotent)
  const sendMap = new Map<string, ClimbingSendEntry>();
  for (const send of current.climbingSends) {
    sendMap.set(send.id, send);
  }
  let addedSends = 0;
  if (Array.isArray(bundleObj.sends)) {
    for (const item of bundleObj.sends) {
      if (!item || typeof item !== 'object') continue;
      const mapped = mapIncomingSendToMobile(item as Record<string, unknown>);
      if (!mapped) continue;
      if (!sendMap.has(mapped.id)) {
        sendMap.set(mapped.id, mapped);
        addedSends += 1;
      }
    }
  }
  const climbingSends = Array.from(sendMap.values()).sort(
    (a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt)
  );

  // 3. Merge weekly check-ins by id (idempotent; update coachActionsApplied if enriched)
  const checkinMap = new Map<string, WeeklyCheckIn>();
  for (const c of current.weeklyCheckIns) {
    checkinMap.set(c.id, c);
  }
  let addedCheckins = 0;
  if (Array.isArray(bundleObj.checkins)) {
    for (const item of bundleObj.checkins) {
      if (!item || typeof item !== 'object') continue;
      const mapped = mapIncomingCheckIn(item as Record<string, unknown>);
      if (!mapped) continue;
      const existing = checkinMap.get(mapped.id);
      if (!existing) {
        checkinMap.set(mapped.id, mapped);
        addedCheckins += 1;
      } else if (
        (mapped.coachActionsApplied?.length || 0) > (existing.coachActionsApplied?.length || 0) ||
        (mapped.corosMetrics && !existing.corosMetrics)
      ) {
        checkinMap.set(mapped.id, { ...existing, ...mapped });
      }
    }
  }
  const weeklyCheckIns = Array.from(checkinMap.values()).sort(
    (a, b) => Date.parse(b.recordedAt) - Date.parse(a.recordedAt)
  );

  // 4. Master Plan import/update
  let masterPlan = current.masterPlan || null;
  let updatedPlan = false;
  if (isValidMasterPlan(bundleObj.plan)) {
    const incomingPlan = bundleObj.plan;
    const isDifferent =
      !masterPlan ||
      masterPlan.id !== incomingPlan.id ||
      masterPlan.createdAt !== incomingPlan.createdAt ||
      (masterPlan.adaptationHistory?.length || 0) !== (incomingPlan.adaptationHistory?.length || 0);
    masterPlan = incomingPlan;
    updatedPlan = isDifferent;
  }

  return {
    workoutLogs,
    climbingSends,
    weeklyCheckIns,
    masterPlan,
    stats: {
      addedLogs,
      addedSends,
      addedCheckins,
      updatedPlan,
    },
  };
}

export function normalizeLanBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!trimmed) {
    throw new Error('Introduce la URL del Dashboard en tu red Wi-Fi (ej. http://192.168.1.50:3001).');
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return trimmed;
}

export interface LanSyncDetailedResult {
  bundle: CoachSyncBundleV2;
  proposal: WeeklyAdjustmentProposalSummary | null;
}

/**
 * Vía A (Wi-Fi LAN) detailed: POSTs CoachSyncBundleV2 and returns both
 * the merged bundle AND any pending next-week adjustment proposal generated by the server.
 */
export async function syncWithDashboardLanDetailed(
  baseUrl: string,
  outgoingBundle: CoachSyncBundleV2,
  fetchImpl: typeof fetch = fetch,
  authToken?: string
): Promise<LanSyncDetailedResult> {
  const cleanBase = normalizeLanBaseUrl(baseUrl);
  const endpoint = `${cleanBase}/api/sync/bundle`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 8000);

  const trimmedToken = authToken?.trim();
  let response: Response;
  try {
    response = await fetchImpl(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(trimmedToken ? { 'X-Coach-Token': trimmedToken } : {}),
      },
      body: JSON.stringify(outgoingBundle),
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timeoutId);
    const isAbort = err instanceof Error && err.name === 'AbortError';
    throw new Error(
      isAbort
        ? `Tiempo de espera agotado conectando a ${cleanBase}. Comprueba que el PC esté encendido y accesible (Wi-Fi/Tailscale) o usa el modo Offline-First (.json).`
        : `No se pudo conectar con ${cleanBase}. Verifica la IP (LAN o Tailscale), que el Dashboard esté corriendo en el puerto 3001 o usa el modo Offline-First (.json).`
    );
  }
  clearTimeout(timeoutId);

  if (response.status === 401) {
    throw new Error(
      'Token de sincronización inválido o ausente (HTTP 401). Configura X-Coach-Token con el valor de COACH_SYNC_TOKEN del servidor.'
    );
  }

  if (!response.ok) {
    throw new Error(
      `El servidor respondió con HTTP ${response.status} en ${endpoint}. Revisa que el Dashboard v2.1 esté actualizado.`
    );
  }

  let data: unknown;
  try {
    data = await response.json();
  } catch {
    throw new Error('La respuesta del servidor LAN no es un JSON válido.');
  }

  const obj = data as Record<string, unknown>;
  const bundle = (obj.bundle && typeof obj.bundle === 'object' ? obj.bundle : obj) as CoachSyncBundleV2;
  if (!bundle || typeof bundle !== 'object' || bundle.schemaVersion !== 2) {
    throw new Error('El servidor LAN devolvió un bundle con formato inesperado (se esperaba schemaVersion: 2).');
  }

  const proposal =
    obj.proposal && typeof obj.proposal === 'object'
      ? (obj.proposal as WeeklyAdjustmentProposalSummary)
      : null;

  return { bundle, proposal };
}

/**
 * Vía A (Wi-Fi LAN / Tailscale): POSTs the mobile CoachSyncBundleV2 to `<baseUrl>/api/sync/bundle`
 * and returns the merged bundle from the local Dashboard PC server.
 */
export async function syncWithDashboardLan(
  baseUrl: string,
  outgoingBundle: CoachSyncBundleV2,
  fetchImpl: typeof fetch = fetch,
  authToken?: string
): Promise<CoachSyncBundleV2> {
  const { bundle } = await syncWithDashboardLanDetailed(
    baseUrl,
    outgoingBundle,
    fetchImpl,
    authToken
  );
  return bundle;
}

export async function approveProposalViaLan(
  baseUrl: string,
  proposalId: string,
  fetchImpl: typeof fetch = fetch,
  authToken?: string
): Promise<{
  approved: boolean;
  plan?: MasterPlanData;
  proposal?: WeeklyAdjustmentProposalSummary;
  error?: string;
}> {
  const cleanBase = normalizeLanBaseUrl(baseUrl);
  const trimmedToken = authToken?.trim();
  const res = await fetchImpl(
    `${cleanBase}/api/proposals/${encodeURIComponent(proposalId)}/approve`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(trimmedToken ? { 'X-Coach-Token': trimmedToken } : {}),
      },
      body: JSON.stringify({}),
    }
  );
  const data = (await res.json()) as Record<string, unknown>;
  if (!res.ok) {
    throw new Error(
      typeof data.error === 'string'
        ? data.error
        : `La propuesta fue rechazada por el validador (HTTP ${res.status}).`
    );
  }
  return {
    approved: Boolean(data.approved),
    plan: data.plan as MasterPlanData | undefined,
    proposal: data.proposal as WeeklyAdjustmentProposalSummary | undefined,
  };
}

export async function rejectProposalViaLan(
  baseUrl: string,
  proposalId: string,
  fetchImpl: typeof fetch = fetch,
  authToken?: string
): Promise<void> {
  const cleanBase = normalizeLanBaseUrl(baseUrl);
  const trimmedToken = authToken?.trim();
  const res = await fetchImpl(
    `${cleanBase}/api/proposals/${encodeURIComponent(proposalId)}/reject`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        ...(trimmedToken ? { 'X-Coach-Token': trimmedToken } : {}),
      },
    }
  );
  if (!res.ok) {
    throw new Error(`No se pudo descartar la propuesta (HTTP ${res.status}).`);
  }
}

function parseRepsPerSet(repsText?: string, fallback: number = 1): number {
  if (!repsText) return fallback;
  const match = repsText.match(/(\d+)/);
  if (!match) return fallback;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) && parsed >= 1 && parsed <= 30 ? parsed : fallback;
}

export function buildTimerPresetForMasterBlock(block: MasterPlanBlock): TimerPreset {
  const sets = Math.max(1, block.sets || 1);
  const workSeconds = block.workSeconds;
  const restBetweenRepsSeconds = block.restBetweenRepsSeconds;
  const restBetweenSetsSeconds = block.restBetweenSetsSeconds ?? 180;

  if (typeof workSeconds === 'number' && workSeconds > 0) {
    if (typeof restBetweenRepsSeconds === 'number' && restBetweenRepsSeconds > 0) {
      return {
        mode: 'hang_repeaters',
        prepSeconds: 5,
        sets,
        repsPerSet: parseRepsPerSet(block.reps, 6),
        workSeconds,
        restBetweenRepsSeconds,
        restBetweenSetsSeconds,
      };
    }
    return {
      mode: 'max_hang',
      prepSeconds: 5,
      sets,
      repsPerSet: 1,
      workSeconds,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds,
    };
  }

  if (sets > 1 && typeof block.restBetweenSetsSeconds === 'number' && block.restBetweenSetsSeconds > 0) {
    const estWorkPerSet = Math.max(
      30,
      Math.min(
        300,
        Math.round(((block.durationMinutes || 10) * 60) / sets - block.restBetweenSetsSeconds / 2)
      )
    );
    return {
      mode: 'interval',
      prepSeconds: 5,
      sets,
      repsPerSet: 1,
      workSeconds: estWorkPerSet,
      restBetweenRepsSeconds: 0,
      restBetweenSetsSeconds: block.restBetweenSetsSeconds,
    };
  }

  return {
    mode: 'continuous',
    prepSeconds: 5,
    sets: 1,
    repsPerSet: 1,
    workSeconds: Math.max(60, (block.durationMinutes || 10) * 60),
    restBetweenRepsSeconds: 0,
    restBetweenSetsSeconds: 0,
  };
}

/**
 * Extracts a concise, chalky-hand-friendly load hint (<= 20 chars) for a Master Plan block
 * instead of stuffing a 95-char intensityPrescription prose string into a narrow input box.
 */
export function extractShortBlockLoadHint(
  block: MasterPlanBlock,
  workoutLogs: WorkoutLogEntry[] = [],
  bodyWeightKg: number = 68
): string {
  if (isNonLoadProtocol(block)) return '';
  const advice = computeLiveProgressionAdvice(block, workoutLogs, bodyWeightKg);
  if (advice.suggestedTargetLabel) return advice.suggestedTargetLabel;
  if (advice.lastLoadUsed && advice.lastLoadUsed.length <= 20) return advice.lastLoadUsed;
  if (typeof block.addedWeightKg === 'number' && Number.isFinite(block.addedWeightKg)) {
    return formatSignedKg(block.addedWeightKg);
  }
  if (block.targetGradeHint && block.targetGradeHint.trim().length <= 20) {
    return block.targetGradeHint.trim();
  }
  if (typeof block.edgeSizeMm === 'number' && block.edgeSizeMm > 0) {
    return `${block.edgeSizeMm}mm`;
  }
  return '';
}

function isKgAdjustableBlock(block: MasterPlanBlock): boolean {
  const cat = (block.category || '').toLowerCase();
  const id = block.protocolId.toLowerCase();
  return (
    cat === 'finger_max' ||
    cat === 'finger_pe' ||
    cat === 'pull_max' ||
    id.includes('max_hang') ||
    id.includes('weighted_pullup') ||
    id.includes('repeater')
  );
}

/**
 * Adapts any `training/plan.json` Master Plan session into playable TimerQueueItem[]
 * so the climber can run the real timer on their Master Plan sessions at the gym.
 */
export function adaptMasterPlanSessionToTimerQueue(
  session: MasterPlanSession,
  workoutLogs: WorkoutLogEntry[] = [],
  bodyWeightKg: number = 68
): TimerQueueItem[] {
  return session.blocks.map((block) => {
    const advice = computeLiveProgressionAdvice(block, workoutLogs, bodyWeightKg);
    const loadParts = [
      advice.suggestedTargetLabel ? `Objetivo: ${advice.suggestedTargetLabel}` : '',
      block.targetGradeHint ? `Grado: ${block.targetGradeHint}` : '',
      typeof block.edgeSizeMm === 'number' ? `Regleta ${block.edgeSizeMm}mm` : '',
      !advice.suggestedTargetLabel && !block.targetGradeHint ? block.intensityPrescription : '',
      advice.action !== 'baseline' && advice.action !== 'routine'
        ? `[${advice.badgeLabel}: ${advice.deltaSummary}]`
        : '',
    ].filter(Boolean);

    const howToPerform: string[] = [];
    if (block.sets || block.reps) {
      howToPerform.push(
        `Estructura: ${block.sets ? `${block.sets} series` : 'Bloque continuo'}${
          block.reps ? ` × ${block.reps}` : ''
        }`
      );
    }
    if (block.gripTypes && block.gripTypes.length > 0) {
      howToPerform.push(`Agarres: ${block.gripTypes.join(' · ')}`);
    }
    if (block.stopCriterion) {
      howToPerform.push(`Criterio de parada: ${block.stopCriterion}`);
    }

    const kgAdjustable = isKgAdjustableBlock(block);
    const isFingerBlock = (block.category || '').toLowerCase().includes('finger') || block.protocolId.toLowerCase().includes('hang');

    return {
      exerciseId: block.protocolId,
      title: block.name,
      loadLabel: loadParts.join(' · ') || block.intensityPrescription,
      preset: buildTimerPresetForMasterBlock(block),
      autoregCue: block.stopCriterion || block.intensityPrescription,
      adjustKind: kgAdjustable ? 'kg' : 'none',
      stepKg: kgAdjustable ? (isFingerBlock ? 1 : 2.5) : undefined,
      coachingCues: block.coachingCues || [],
      howToPerform,
      durationMinutes: block.durationMinutes,
      highTendonLoad:
        session.highTendonLoad ||
        block.category === 'finger_max' ||
        block.category === 'campus' ||
        block.category === 'finger_pe',
    };
  });
}

export interface MasterSessionTimerMeta {
  planId?: string;
  sessionId: string;
  weekNumber: number;
  durationMinutes: number;
  highTendonLoad: boolean;
  category?: ExerciseCategoryId;
}

export function inferCategoryFromMasterSession(
  session: MasterPlanSession
): ExerciseCategoryId {
  if (session.sessionType === 'mobility_recovery') return 'mobility_prehab';
  if (session.sessionType === 'strength_conditioning') return 'gym_pull_push';
  const cats = session.blocks.map((b) => (b.category || '').toLowerCase());
  if (cats.some((c) => c.includes('finger') || c === 'campus')) return 'finger_strength';
  if (cats.some((c) => c.includes('power_boulder') || c === 'power_rfd')) return 'power_rfd';
  if (cats.some((c) => c.includes('endurance') || c === 'power_endurance')) return 'endurance';
  return 'finger_strength';
}

export function detectCurrentMasterPlanWeek(
  masterPlan: MasterPlanData | null | undefined,
  nowMs: number = Date.now()
): number {
  if (!masterPlan) return 1;
  const maxWeek = masterPlan.totalWeeks || masterPlan.microcycles.length || 1;
  if (!masterPlan.startDate) return 1;
  const startMs = Date.parse(masterPlan.startDate);
  if (!Number.isFinite(startMs)) return 1;
  const diffWeeks = Math.floor((nowMs - startMs) / (7 * 24 * 60 * 60 * 1000)) + 1;
  return Math.max(1, Math.min(maxWeek, diffWeeks));
}

export function isMasterPlanSessionCompleted(
  sessionId: string,
  planId: string | undefined,
  workoutLogs: WorkoutLogEntry[]
): boolean {
  return workoutLogs.some((log) => {
    const matchesSession = log.sessionId === sessionId || log.exerciseId === sessionId;
    if (!matchesSession) return false;
    if (planId && log.planId && log.planId !== planId) return false;
    return true;
  });
}

export function formatBidirectionalLanSyncSummary(
  uploaded: { logs: number; sends: number; checkins: number },
  received: { addedLogs: number; addedSends: number; addedCheckins: number; updatedPlan: boolean }
): string {
  const uploadedPart = `Subidos al PC: ${uploaded.logs} logs · ${uploaded.sends} encadenes · ${uploaded.checkins} check-ins`;
  const receivedPart = `Recibidos: +${received.addedLogs} / +${received.addedSends} / +${received.addedCheckins}${
    received.updatedPlan ? ' · Plan Maestro actualizado' : ''
  }`;
  return `Sincronización LAN completada · ${uploadedPart} | ${receivedPart}`;
}

export function resolveTimerFinishedMetadata(params: {
  masterSessionMeta?: MasterSessionTimerMeta;
  queue?: TimerQueueItem[];
  resolvedCatalogExercises: Array<{ id: string; category: ExerciseCategoryId; durationMinutes: number; highTendonLoad: boolean }>;
  singleCatalogExercise?: { id: string; category: ExerciseCategoryId; durationMinutes: number; highTendonLoad: boolean };
  estimateCatalogDuration: (exs: Array<{ durationMinutes: number }>) => number;
  sessionTitle?: string;
  fallbackTitle: string;
  draftLoadUsed?: string;
  timerLoadLabel?: string;
}): {
  planId?: string;
  sessionId?: string;
  weekNumber?: number;
  exerciseId?: string;
  sessionTitle: string;
  category?: ExerciseCategoryId;
  durationMinutes: number;
  loadUsed?: string;
  highTendonLoad?: boolean;
} {
  const {
    masterSessionMeta,
    queue = [],
    resolvedCatalogExercises,
    singleCatalogExercise,
    estimateCatalogDuration,
    sessionTitle,
    fallbackTitle,
    draftLoadUsed,
    timerLoadLabel,
  } = params;

  const queueBlockDurationSum = queue.reduce(
    (sum, item) => sum + (typeof item.durationMinutes === 'number' && item.durationMinutes > 0 ? item.durationMinutes : 0),
    0
  );

  const durationMinutes =
    masterSessionMeta && masterSessionMeta.durationMinutes > 0
      ? masterSessionMeta.durationMinutes
      : resolvedCatalogExercises.length > 0
        ? estimateCatalogDuration(resolvedCatalogExercises)
        : queueBlockDurationSum > 0
          ? queueBlockDurationSum
          : singleCatalogExercise?.durationMinutes || 20;

  const category =
    masterSessionMeta?.category ||
    resolvedCatalogExercises.find((e) => e.category !== 'mobility_prehab')?.category ||
    singleCatalogExercise?.category;

  const highTendonLoad =
    typeof masterSessionMeta?.highTendonLoad === 'boolean'
      ? masterSessionMeta.highTendonLoad
      : resolvedCatalogExercises.length > 0
        ? resolvedCatalogExercises.some((e) => e.highTendonLoad)
        : queue.some((q) => q.highTendonLoad === true)
          ? true
          : singleCatalogExercise?.highTendonLoad;

  const resolvedLoadUsed = draftLoadUsed?.trim()
    ? draftLoadUsed.trim()
    : masterSessionMeta
      ? undefined
      : timerLoadLabel;

  return {
    planId: masterSessionMeta?.planId,
    sessionId: masterSessionMeta?.sessionId,
    weekNumber: masterSessionMeta?.weekNumber,
    exerciseId:
      masterSessionMeta
        ? undefined
        : resolvedCatalogExercises.length > 1
          ? undefined
          : singleCatalogExercise?.id,
    sessionTitle: sessionTitle || fallbackTitle,
    category,
    durationMinutes,
    loadUsed: resolvedLoadUsed,
    highTendonLoad,
  };
}

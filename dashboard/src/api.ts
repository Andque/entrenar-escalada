import type {
  AnnualMacrocycle,
  AnnualPlan,
  BenchmarkEntry,
  BenchmarkTestType,
  ClimberProfile,
  ClimbingSendEntry,
  CoachSyncBundleV2,
  InjuryRuleV2,
  MacrocycleClosingEvaluation,
  MacrocyclePlan,
  OutdoorTripRequest,
  PlannedSession,
  PlanValidationReport,
  ProtocolProgressionSuggestion,
  ProtocolV2,
  PyramidDiagnostics,
  SessionLog,
  TrainingAnalytics,
  WeeklyAdjustmentProposal,
  WeeklyCheckIn,
} from '../server/types.js';
import type { DetectedSyncEndpoint } from '../server/remoteSyncSecurity.js';
import type { DecisionRulesFile, MergeEntityCounts, TestsBenchmarksFile } from '../server/storage.js';
import type { ProgressionReport } from '../server/progression.js';
import type { WatchImportSummary } from '../server/watchImport.js';

export interface RemoteSyncInfoResponse {
  authTokenEnabled: boolean;
  corsMode: 'explicit_allowlist' | 'private_lan_and_tailscale';
  endpoints: DetectedSyncEndpoint[];
  tailscaleDetected: boolean;
  intervalsEnvConfigured: boolean;
  githubCloudEnvConfigured?: boolean;
  githubCloudRepo?: string | null;
}

export interface GitHubCloudSyncResponse {
  synced: boolean;
  repoFullName: string;
  repoPrivate: boolean;
  hadRemoteBundle: boolean;
  counts: {
    logs: MergeEntityCounts;
    sends: MergeEntityCounts;
    checkins: MergeEntityCounts;
    benchmarks: MergeEntityCounts;
  } | null;
  commitSha: string | null;
  proposal?: WeeklyAdjustmentProposal | null;
}

export interface WatchImportResponse {
  summary: WatchImportSummary;
  logs: SessionLog[];
  checkins: WeeklyCheckIn[];
  proposal?: WeeklyAdjustmentProposal | null;
}

export interface AppStateResponse {
  profile: ClimberProfile;
  plan: MacrocyclePlan;
  logs: SessionLog[];
  benchmarks: BenchmarkEntry[];
  sends: ClimbingSendEntry[];
  checkins: WeeklyCheckIn[];
  latestCheckIn: WeeklyCheckIn | null;
  pyramidDiagnostics: PyramidDiagnostics;
  progressionByProtocol: Record<string, ProtocolProgressionSuggestion>;
  pendingProposal?: WeeklyAdjustmentProposal | null;
  annualPlan?: AnnualPlan;
  analytics: TrainingAnalytics;
}

export interface SyncMergeResponse {
  merged: boolean;
  counts: {
    logs: MergeEntityCounts;
    sends: MergeEntityCounts;
    checkins: MergeEntityCounts;
    benchmarks: MergeEntityCounts;
  };
  profileUpdated: boolean;
  planUpdated: boolean;
  bundle: CoachSyncBundleV2;
  proposal?: WeeklyAdjustmentProposal | null;
}

export interface LibraryResponse {
  fuentes: Array<{
    id: string;
    kind: 'book' | 'paper';
    title: string;
    authors: string;
    year: number;
    publisherOrJournal: string;
    identifier: string;
    url?: string;
    focusAreas: string[];
  }>;
  protocolos: ProtocolV2[];
  reglasLesiones: Record<string, InjuryRuleV2>;
  testsBenchmarks?: TestsBenchmarksFile;
  reglasDecision?: DecisionRulesFile;
}

export type NewSessionLogInput = Omit<SessionLog, 'id' | 'srpeLoad' | 'schemaVersion' | 'lowerBackKneePain'> & {
  schemaVersion?: 1 | 2;
  lowerBackKneePain?: number;
};

export type NewBenchmarkInput = Omit<BenchmarkEntry, 'id' | 'schemaVersion'> & {
  schemaVersion?: 1 | 2;
};

export type NewSendInput = Omit<ClimbingSendEntry, 'id'> & { id?: string };

export type NewCheckInInput = Omit<WeeklyCheckIn, 'id' | 'recordedAt'> & {
  id?: string;
  recordedAt?: string;
};

const DASHBOARD_TOKEN_KEY = 'climbing_dashboard_sync_token_v1';

export function getStoredDashboardSyncToken(): string {
  try {
    return typeof localStorage !== 'undefined' ? (localStorage.getItem(DASHBOARD_TOKEN_KEY) ?? '') : '';
  } catch {
    return '';
  }
}

export function setStoredDashboardSyncToken(token: string): void {
  try {
    if (typeof localStorage === 'undefined') return;
    if (token.trim()) localStorage.setItem(DASHBOARD_TOKEN_KEY, token.trim());
    else localStorage.removeItem(DASHBOARD_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(url: string, options?: RequestInit): Promise<T> {
  const token = getStoredDashboardSyncToken();
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { 'X-Coach-Token': token } : {}),
      ...(options?.headers ?? {}),
    },
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(text || `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  getState: () => request<AppStateResponse>('/api/state'),
  saveProfile: (profile: ClimberProfile) =>
    request<{ profile: ClimberProfile }>('/api/profile', {
      method: 'PUT',
      body: JSON.stringify(profile),
    }),
  generatePlan: (profile?: ClimberProfile) =>
    request<{ profile: ClimberProfile; plan: MacrocyclePlan }>('/api/plan/generate', {
      method: 'POST',
      body: JSON.stringify(profile ?? {}),
    }),
  updateSession: (sessionId: string, session: PlannedSession) =>
    request<{ plan: MacrocyclePlan; analytics: TrainingAnalytics }>(
      `/api/plan/session/${encodeURIComponent(sessionId)}`,
      {
        method: 'PUT',
        body: JSON.stringify(session),
      }
    ),
  applyAdaptation: (flagId: string, fromWeek?: number) =>
    request<{ plan: MacrocyclePlan; analytics: TrainingAnalytics }>('/api/plan/adapt', {
      method: 'POST',
      body: JSON.stringify({ flagId, fromWeek }),
    }),
  applyOutdoorTrip: (trip: OutdoorTripRequest) =>
    request<{
      plan: MacrocyclePlan;
      analytics: TrainingAnalytics;
      affectedWeeks: number[];
      affectedSessionIds: string[];
      summary: string;
    }>('/api/plan/outdoor-trip', {
      method: 'POST',
      body: JSON.stringify(trip),
    }),
  addLog: (log: NewSessionLogInput) =>
    request<{ log: SessionLog; logs: SessionLog[] }>('/api/logs', {
      method: 'POST',
      body: JSON.stringify({ schemaVersion: 2, lowerBackKneePain: 0, ...log }),
    }),
  deleteLog: (id: string) =>
    request<{ logs: SessionLog[] }>(`/api/logs/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  addBenchmark: (bm: NewBenchmarkInput) =>
    request<{ benchmark: BenchmarkEntry; benchmarks: BenchmarkEntry[] }>('/api/benchmarks', {
      method: 'POST',
      body: JSON.stringify({ schemaVersion: 2, ...bm }),
    }),
  deleteBenchmark: (id: string) =>
    request<{ benchmarks: BenchmarkEntry[] }>(`/api/benchmarks/${encodeURIComponent(id)}`, {
      method: 'DELETE',
    }),
  getSends: () =>
    request<{ sends: ClimbingSendEntry[]; pyramidDiagnostics: PyramidDiagnostics }>('/api/sends'),
  addSend: (send: NewSendInput) =>
    request<{ send: ClimbingSendEntry; sends: ClimbingSendEntry[]; pyramidDiagnostics: PyramidDiagnostics }>(
      '/api/sends',
      {
        method: 'POST',
        body: JSON.stringify(send),
      }
    ),
  deleteSend: (id: string) =>
    request<{ sends: ClimbingSendEntry[]; pyramidDiagnostics: PyramidDiagnostics }>(
      `/api/sends/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    ),
  getCheckIns: () =>
    request<{ checkins: WeeklyCheckIn[]; latestCheckIn: WeeklyCheckIn | null }>('/api/checkins'),
  addCheckIn: (checkin: NewCheckInInput) =>
    request<{ checkin: WeeklyCheckIn; checkins: WeeklyCheckIn[]; latestCheckIn: WeeklyCheckIn | null }>(
      '/api/checkins',
      {
        method: 'POST',
        body: JSON.stringify(checkin),
      }
    ),
  deleteCheckIn: (id: string) =>
    request<{ checkins: WeeklyCheckIn[]; latestCheckIn: WeeklyCheckIn | null }>(
      `/api/checkins/${encodeURIComponent(id)}`,
      {
        method: 'DELETE',
      }
    ),
  getProgression: () => request<ProgressionReport>('/api/progression'),
  getSyncBundle: () => request<CoachSyncBundleV2>('/api/sync/bundle'),
  postSyncBundle: (bundle: unknown) =>
    request<SyncMergeResponse>('/api/sync/bundle', {
      method: 'POST',
      body: JSON.stringify(bundle),
    }),
  getPendingProposal: () =>
    request<{ proposal: WeeklyAdjustmentProposal | null }>('/api/proposals/pending'),
  generateProposal: (asOf?: string) =>
    request<{ proposal: WeeklyAdjustmentProposal | null }>('/api/proposals/generate', {
      method: 'POST',
      body: JSON.stringify(asOf ? { asOf } : {}),
    }),
  approveProposal: (id: string, asOf?: string) =>
    request<{
      approved: boolean;
      plan: MacrocyclePlan;
      proposal: WeeklyAdjustmentProposal;
      validation: PlanValidationReport;
      analytics: TrainingAnalytics;
    }>(`/api/proposals/${encodeURIComponent(id)}/approve`, {
      method: 'POST',
      body: JSON.stringify(asOf ? { asOf } : {}),
    }),
  rejectProposal: (id: string) =>
    request<{ rejected: boolean; proposal: WeeklyAdjustmentProposal }>(
      `/api/proposals/${encodeURIComponent(id)}/reject`,
      {
        method: 'POST',
      }
    ),
  getAnnualPlan: () => request<{ annualPlan: AnnualPlan }>('/api/annual-plan'),
  saveAnnualPlan: (annualPlan: AnnualPlan) =>
    request<{ annualPlan: AnnualPlan }>('/api/annual-plan', {
      method: 'PUT',
      body: JSON.stringify(annualPlan),
    }),
  closeAnnualMacrocycle: (
    macrocycleId: string,
    payload: {
      retestResults: Array<{
        testType: BenchmarkTestType;
        value: number;
        unit?: string;
        notes?: string;
      }>;
      generateNextPlanDraft?: boolean;
      applyNextPlan?: boolean;
    }
  ) =>
    request<{
      annualPlan: AnnualPlan;
      closingEvaluation: MacrocycleClosingEvaluation;
      nextMacrocycle: AnnualMacrocycle | null;
      savedBenchmarks: BenchmarkEntry[];
      nextPlanPreview: {
        plan: MacrocyclePlan;
        validation: PlanValidationReport;
        applied: boolean;
      } | null;
    }>(`/api/annual-plan/macrocycles/${encodeURIComponent(macrocycleId)}/close`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getRemoteSyncInfo: () => request<RemoteSyncInfoResponse>('/api/remote-sync/info'),
  syncCloudGitHub: (payload: {
    repoFullName?: string;
    token?: string;
    branch?: string;
    filePath?: string;
  }) =>
    request<GitHubCloudSyncResponse>('/api/sync/cloud/github', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importWatchIntervals: (payload: {
    athleteId?: string;
    apiKey?: string;
    days?: number;
    overwriteExisting?: boolean;
  }) =>
    request<WatchImportResponse>('/api/watch/import/intervals', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  importWatchFile: (payload: {
    filename: string;
    contentBase64?: string;
    contentText?: string;
    overwriteExisting?: boolean;
  }) =>
    request<WatchImportResponse>('/api/watch/import/file', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getLibrary: () => request<LibraryResponse>('/api/library'),
  exportText: async (format: 'md' | 'brief' | 'json') => {
    const token = getStoredDashboardSyncToken();
    const res = await fetch(`/api/plan/export?format=${format}`, {
      headers: token ? { 'X-Coach-Token': token } : undefined,
    });
    return await res.text();
  },
};

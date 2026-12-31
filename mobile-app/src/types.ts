export type ExerciseCategoryId =
  | 'gym_pull_push'
  | 'gym_legs_posterior'
  | 'core_tension'
  | 'finger_strength'
  | 'power_rfd'
  | 'endurance'
  | 'footwork'
  | 'movement_tactics'
  | 'mobility_prehab';

export type MacrocyclePhaseId =
  | 'base_accumulation'
  | 'hypertrophy_conditioning'
  | 'max_strength'
  | 'power_rfd'
  | 'power_endurance_pe'
  | 'peak_taper'
  | 'all_year_prehab_mobility';

export type EnvironmentId = 'gym_weights_rings' | 'hangboard_campus' | 'wall' | 'home_mat';

export type EquipmentId =
  | 'hangboard'
  | 'campus_board'
  | 'boulder_gym'
  | 'lead_wall'
  | 'spray_wall'
  | 'system_board'
  | 'weights_rings'
  | 'outdoor_rock';

export type SchemaVersion = 2;

export type InjuryId =
  | 'pulley_a2_a4'
  | 'elbow_tendinopathy'
  | 'shoulder_impingement'
  | 'finger_synovitis'
  | 'wrist_strain'
  | 'skin_overuse'
  | 'youth_epiphysis_growth_plate'
  | 'lower_back_knee_overuse';

export type InjuryType = InjuryId;

export type InjuryStatus = 'active' | 'recovering' | 'history';

export type AgeCategory =
  | 'youth_under_16'
  | 'youth_16_18'
  | 'adult'
  | 'masters_50_plus';

export type BiologicalSex = 'female' | 'male' | 'unspecified';

export type Discipline =
  | 'boulder'
  | 'sport_lead'
  | 'trad_multipitch'
  | 'alpine'
  | 'competition';

export type BenchmarkAxis =
  | 'fingers'
  | 'pull_strength'
  | 'endurance_pyramid'
  | 'power_rfd'
  | 'general_strength_core'
  | 'mobility_posture'
  | 'mental_tactics';

export type BenchmarkTestType =
  | 'max_hang_20mm_7s_pct_bw'
  | 'hang_14mm_bw_seconds'
  | 'weighted_pullup_pct_bw'
  | 'repeater_7_3_sets'
  | 'deadlift_pct_bw'
  | 'front_lever_seconds'
  | 'hip_mobility_score_1_5'
  | 'shoulder_mobility_score_1_5'
  | 'max_boulder_grade'
  | 'max_route_grade'
  | 'max_hang_10mm_5s_pct_bw'
  | 'hang_20mm_continuous_seconds'
  | 'intermittent_10_3_hang_seconds'
  | 'max_bw_pullups'
  | 'continuous_20min_route_grade'
  | 'four_by_four_boulder_grade'
  | 'aet_nasal_hr_bpm'
  | 'alpine_1000ft_step_minutes'
  | 'horst_self_assessment_mental'
  | 'horst_self_assessment_technique'
  | 'horst_self_assessment_physical';

export interface BenchmarkEntryV2 {
  schemaVersion?: SchemaVersion;
  id: string;
  profileId: string;
  recordedAt: string;
  testType: BenchmarkTestType;
  axis?: BenchmarkAxis;
  value: number;
  unit: string;
  notes?: string;
  protocolRefId?: string;
}

export interface OutdoorTrip {
  name: string;
  startDate: string;
  endDate?: string;
  discipline?: Discipline;
  priority?: 'A' | 'B' | 'C';
}

export interface OutdoorCalendarProfile {
  typicalWeekendOutdoor: boolean;
  upcomingTrips: OutdoorTrip[];
}

export interface ExternalSportLoad {
  name: string;
  hoursPerWeek: number;
  intensity: 'low' | 'moderate' | 'high';
  notes?: string;
}

export interface ExternalLoadProfile {
  otherSports: ExternalSportLoad[];
  sleepHoursAvg: number;
  lifeStressLevel: 1 | 2 | 3 | 4 | 5;
}

export interface MentalProfile {
  fallComfortLevel: 1 | 2 | 3 | 4 | 5;
  mainMentalLimiter: string;
}

export type ClimberTier = 'novice' | 'intermediate' | 'advanced' | 'elite';

export type DiagramType =
  | 'none'
  | 'grip_half_crimp'
  | 'grip_open_drag'
  | 'grip_full_crimp_warning'
  | 'grip_pinch_nohang'
  | 'scapula_hang_posture'
  | 'footwork_precision_edging';

export type LoadModel =
  | 'pct_total_hang'
  | 'pct_one_arm_hang'
  | 'pct_1rm_pull'
  | 'pct_one_arm_pull'
  | 'pct_total_dip'
  | 'pct_bw_external'
  | 'relative_route_grade'
  | 'relative_boulder_grade'
  | 'rpe_velocity_loss'
  | 'pain_rom_threshold';

export interface TimerPhaseDef {
  label: string;
  seconds: number;
}

export interface TimerPreset {
  mode: 'hang_repeaters' | 'max_hang' | 'emom' | 'interval' | 'pnf_crac' | 'continuous';
  prepSeconds: number;
  sets: number;
  repsPerSet: number;
  workSeconds: number;
  restBetweenRepsSeconds: number;
  restBetweenSetsSeconds: number;
  phases?: TimerPhaseDef[];
}

export interface LoadAdjustmentDef {
  model: LoadModel;
  targetPctRange?: [number, number];
  gradeOffsetRange?: [number, number];
  targetRpe: string;
  stopCriterion: string;
  howToAdjust: string;
}

export interface ProgressionStep {
  level: number;
  name: string;
  prescription: string;
  unlockCriteria: string;
}

export interface CitationRef {
  sourceId: string;
  chapter: string;
  pages: string;
  rationale: string;
}

export type CrimpdSubcategoryId =
  | 'aerobic_capacity'
  | 'regeneration'
  | 'aerobic_power'
  | 'anaerobic_capacity'
  | 'bouldering'
  | 'finger_strength'
  | 'power'
  | 'antagonist_lower'
  | 'core'
  | 'flexibility'
  | 'upper_body'
  | 'technique'
  | 'assessment_test'
  | 'open_crosstraining';

export type EffortRatingId = 'easy' | 'moderate' | 'hard' | 'very_hard' | 'max_effort';

export interface ExerciseItem {
  id: string;
  name: string;
  shortSummary: string;
  category: ExerciseCategoryId;
  subcategory: string;
  crimpdSubcategory?: CrimpdSubcategoryId;
  effortRating?: EffortRatingId;
  environment: EnvironmentId;
  primaryMacrocyclePhase: MacrocyclePhaseId;
  macrocyclePhases: MacrocyclePhaseId[];
  domain: 'climbing' | 'strength' | 'mobility' | 'prehab_mental';
  energySystem: string;
  sourceOriginTags: string[];
  durationMinutes: number;
  sets?: number;
  reps?: string;
  workSeconds?: number;
  restBetweenRepsSeconds?: number;
  restBetweenSetsSeconds?: number;
  edgeSizeMm?: number;
  gripTypes: string[];
  timerPreset: TimerPreset;
  requiredEquipment: EquipmentId[];
  equipmentText: string[];
  howToPerform: string[];
  minTier: ClimberTier;
  minYearsClimbing: number;
  contraindicatedInjuries: InjuryId[];
  highTendonLoad: boolean;
  sessionTimingRule: string;
  loadAdjustment: LoadAdjustmentDef;
  progressionLadder: ProgressionStep[];
  diagramType: DiagramType;
  coachingCues: string[];
  commonMistakes: string[];
  citations: CitationRef[];
  primaryMuscles: string[];
  secondaryMuscles: string[];
}

export interface TaxonomyData {
  version: string;
  categories: Array<{
    id: ExerciseCategoryId;
    label: string;
    shortLabel: string;
    isGym: boolean;
    description: string;
  }>;
  macrocyclePhases: Array<{
    id: MacrocyclePhaseId;
    order: number;
    label: string;
    shortLabel: string;
    bookEquivalents: string[];
    physiologicalGoal: string;
  }>;
  environments: Array<{
    id: EnvironmentId;
    label: string;
  }>;
}

export interface SourceItem {
  id: string;
  kind: string;
  title: string;
  authors: string;
  year: number;
  publisherOrJournal: string;
  identifier: string;
  url?: string;
}

export interface InjuryRule {
  schemaVersion?: SchemaVersion;
  injuryType: InjuryId;
  label: string;
  forbiddenCategories?: Partial<Record<InjuryStatus, string[]>>;
  forbiddenProtocolIds?: Partial<Record<InjuryStatus, string[]>>;
  gripRestrictions: Partial<Record<InjuryStatus, string>>;
  requiredPrehabProtocolIds?: Partial<Record<InjuryStatus, string[]>>;
  safetyMessage: Partial<Record<InjuryStatus, string>>;
  maxAcceptablePainScale0to10?: number;
  rule24hCheck?: string;
  deloadTrigger?: string;
  returnToClimbCriteria?: string[];
  citations?: CitationRef[];
}

export type ProgressionLevelCode = 'A' | 'B' | 'C';

export type AssessmentAreaId = 'fingers' | 'pull' | 'endurance' | 'core' | 'mobility';

export type SessionGradeId = 'A' | 'B' | 'C' | 'D' | 'F';

export interface UserAssessmentProfile {
  completedAt?: string;
  skippedAt?: string;
  ageYears?: number;
  yearsClimbing?: number;
  fingerTestMethod?: 'max_hang_20mm_7s' | 'continuous_20mm' | 'continuous_14mm';
  maxHang20mmContinuousSec?: number;
  maxHang14mmContinuousSec?: number;
  maxHang10mm5sPctBw?: number;
  pullTestMethod?: 'weighted_1rm' | 'brzycki_reps' | 'max_bw_pullups';
  maxBwPullups?: number;
  twoHandLockoffSec?: number;
  continuous20MinRouteGrade?: string;
  fourByFourBoulderGrade?: string;
  peTestReps60Pct?: number;
  hollowBodySec?: number;
  frontLeverStage?: 'none' | 'quarter' | 'tuck' | 'one_leg' | 'full';
  shoulderOverheadPass?: boolean;
  deepSquatPass?: boolean;
  hipMobilityLevel?: ProgressionLevelCode;
}

export interface SavedExerciseLoadOverride {
  pctOverride?: number;
  kgDeltaOffset?: number;
  gradeOffsetDelta?: number;
  customSets?: number;
  updatedAt: string;
}

export interface UserBenchmarksState {
  schemaVersion?: SchemaVersion;
  bodyWeightKg: number;
  maxHang20mmPctBw: number;
  weightedPullupPctBw: number;
  currentRouteGrade: string;
  currentBoulderGrade: string;
  equipment: EquipmentId[];
  activeInjuries: InjuryId[];
  assessment?: UserAssessmentProfile;
  // Unified Schema v2 profile & 5-axis benchmark integration
  ageCategory?: AgeCategory;
  ageYears?: number | null;
  sex?: BiologicalSex;
  primaryDiscipline?: Discipline;
  preferredDaysOfWeek?: number[];
  externalLoad?: ExternalLoadProfile;
  mentalProfile?: MentalProfile;
  outdoorCalendar?: OutdoorCalendarProfile;
  benchmarksByAxis?: Partial<Record<BenchmarkAxis, BenchmarkEntryV2[]>>;
}

export interface CalculatedPrescription {
  headline: string;
  detail: string;
  subDetail?: string;
  adjustKind?: 'kg' | 'grade' | 'none';
  stepKg?: number;
  baseDeltaKg?: number;
  isModified?: boolean;
  sliderConfig?: {
    min: number;
    max: number;
    step: number;
    unit: string;
    defaultValue: number;
  };
}

export type MacrocycleTemplateType = 'linear_4321' | 'atr_blocks' | 'custom';

export interface PlannedWorkoutSession {
  id: string;
  dayOfWeek: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  title: string;
  exerciseIds: string[];
  notes?: string;
  completedIds?: string[];
  overrides?: Record<string, { customPrescription?: string }>;
}

export interface MesocycleBlock {
  id: string;
  name: string;
  phaseId: MacrocyclePhaseId | 'deload';
  weeksCount: number;
  isDeload?: boolean;
  sessions: PlannedWorkoutSession[];
}

export interface MacrocyclePlanMobile {
  id: string;
  name: string;
  templateType: MacrocycleTemplateType;
  activeMesocycleId: string;
  mesocycles: MesocycleBlock[];
  createdAt: string;
  startDate?: string; // YYYY-MM-DD
  targetDate?: string; // YYYY-MM-DD (planificación hacia atrás para viaje/proyecto)
  targetName?: string; // Ej. "Viaje a Rodellar"
}

export type PhysiologicalWarningCode =
  | 'missing_warmup_high_tendon'
  | 'static_stretch_before_load'
  | 'mtor_ampk_interference'
  | 'suboptimal_order'
  | 'injury_contraindicated';

export interface PhysiologicalWarning {
  code: PhysiologicalWarningCode;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  canAutoFixOrder?: boolean;
}

export interface WeeklySpacingWarning {
  dayA: number;
  dayB: number;
  sessionTitleA: string;
  sessionTitleB: string;
  detail: string;
}

export interface TimerQueueItem {
  exerciseId: string;
  title: string;
  loadLabel: string;
  preset: TimerPreset;
  routineId?: string;
  autoregCue?: string;
  adjustKind?: 'kg' | 'grade' | 'none';
  stepKg?: number;
  coachingCues?: string[];
  howToPerform?: string[];
  durationMinutes?: number;
  highTendonLoad?: boolean;
}

export type SendDiscipline = 'route' | 'boulder';
export type SendStyle = 'onsight' | 'flash' | 'redpoint' | 'repeat';
export type SendEnvironment = 'outdoor' | 'indoor';
export type TerrainStyle = 'slab' | 'vertical' | 'overhang' | 'dynamic' | 'mixed';

export interface ClimbingSendEntry {
  id: string;
  sentAt: string; // ISO date (mobile-app native)
  date?: string; // YYYY-MM-DD (v2.1 shared contract)
  discipline: SendDiscipline;
  grade: string;
  style: SendStyle;
  terrainStyle?: TerrainStyle;
  attempts: number;
  environment: SendEnvironment;
  routeName?: string;
  cragOrGym?: string;
  notes?: string;
}

export interface WorkoutExerciseLogEntry {
  exerciseId: string;
  title: string;
  completed: boolean;
  loadUsed?: string;
}

export interface WorkoutLogEntry {
  schemaVersion?: SchemaVersion;
  id: string;
  loggedAt: string; // ISO string
  planId?: string;
  sessionId?: string;
  weekNumber?: number;
  exerciseId?: string;
  sessionTitle: string;
  category?: ExerciseCategoryId;
  durationMinutes: number;
  rpe: number; // 1-10
  sessionGrade?: SessionGradeId; // A-F (House & Johnston pp. 95-96)
  fingerPain: number; // 0-10
  elbowPain: number; // 0-10
  shoulderPain?: number; // 0-10 (v2)
  lowerBackKneePain?: number; // 0-10 (v2)
  pain24hFollowUp?: number; // 0-10 pain at +24h (Climbing Bible p. 534)
  painBackToBaseline24h?: boolean; // true if pain returned to baseline <=24h
  morningRhrBpm?: number; // morning resting HR (House & Johnston pp. 94-95)
  sleepHoursLastNight?: number; // 0..16
  addedWeightKg?: number;
  loadUsed?: string;
  notes?: string;
  highTendonLoad?: boolean;
  exerciseEntries?: WorkoutExerciseLogEntry[];
}

export interface BenchmarkHistoryEntry {
  id: string;
  recordedAt: string; // ISO string
  metric:
    | 'max_hang_20mm_pct'
    | 'weighted_pullup_pct'
    | 'route_grade'
    | 'boulder_grade'
    | 'continuous_20mm_sec'
    | 'continuous_14mm_sec'
    | 'max_bw_pullups'
    | 'hollow_body_sec';
  axis?: BenchmarkAxis;
  testType?: BenchmarkTestType;
  valueLabel: string;
  numericValue?: number;
  notes?: string;
}

// --- Shared Contract v2.1 (Living Coach Loop & Hybrid Sync) ---

export interface WeeklyCheckInVideoClip {
  label: string;
  clipType: 'warmup' | 'onsight' | 'project';
  pathOrUrl: string;
  focusQuestion?: string;
}

export interface CorosWeeklyMetrics {
  avgSleepHours?: number;
  avgOvernightHrvMs?: number;
  restingHrBpm?: number;
  trainingLoadScore?: number;
  recoveryPct?: number;
  externalActivitiesSummary?: string;
}

export interface WeeklyCheckIn {
  id: string;
  weekNumber: number;
  recordedAt: string;
  overallGradeAF: SessionGradeId;
  adherencePct?: number;
  sleepAvgHours?: number;
  stressLevel1to5?: number;
  skinCondition1to5?: number;
  persistentPainNotes?: string;
  pain24hIssues?: boolean;
  keySendOrCrux?: string;
  outdoorOrExternalNotes?: string;
  videoClips?: WeeklyCheckInVideoClip[];
  corosMetrics?: CorosWeeklyMetrics;
  coachActionsApplied?: string[];
}

export interface MasterPlanBlock {
  protocolId: string;
  name: string;
  domain: 'climbing' | 'strength' | 'mobility' | 'prehab_mental';
  category: string;
  energySystem: string;
  durationMinutes: number;
  sets?: number;
  reps?: string;
  workSeconds?: number;
  restBetweenRepsSeconds?: number;
  restBetweenSetsSeconds?: number;
  intensityPrescription: string;
  addedWeightKg?: number;
  edgeSizeMm?: number;
  gripTypes: string[];
  targetGradeHint?: string;
  coachingCues: string[];
  citations: CitationRef[];
  sessionPlacement?: string;
  stopCriterion?: string;
}

export interface MasterPlanSession {
  id: string;
  dayOfWeek: number;
  dayLabel: string;
  sessionType: 'climbing' | 'strength_conditioning' | 'mobility_recovery' | 'hybrid';
  title: string;
  focus: string;
  durationMinutes: number;
  targetRpe: number;
  plannedLoad: number;
  highTendonLoad: boolean;
  warmupCues: string[];
  blocks: MasterPlanBlock[];
  safetyNotes: string[];
}

export interface MasterPlanMicrocycle {
  weekNumber: number;
  mesocycleId: string;
  isDeload: boolean;
  targetLoad: number;
  volumeMultiplier: number;
  intensityFocus: string;
  sessions: MasterPlanSession[];
}

export interface MasterPlanMesocycle {
  id: string;
  order: number;
  name: string;
  phaseType: string;
  startWeek: number;
  endWeek: number;
  primaryFocus: string;
  description: string;
  citations: CitationRef[];
}

export interface MasterPlanData {
  schemaVersion?: SchemaVersion;
  id: string;
  profileId: string;
  title: string;
  isDraftTemplate?: boolean;
  createdAt: string;
  startDate: string;
  totalWeeks: number;
  climberTier: ClimberTier;
  primaryDiscipline?: Discipline;
  periodizationModelId: string;
  periodizationModelName: string;
  periodizationRationale: string;
  safetyConstraintsApplied: string[];
  externalLoadNotes?: string[];
  taperStrategy?: string;
  mesocycles: MasterPlanMesocycle[];
  microcycles: MasterPlanMicrocycle[];
  modelCitations?: CitationRef[];
  adaptationHistory?: Array<{
    id: string;
    appliedAt: string;
    flagId: string;
    summary: string;
    affectedWeeks: number[];
    citations?: CitationRef[];
  }>;
}

export interface CoachSyncSendV2 {
  id: string;
  date: string; // YYYY-MM-DD
  discipline: SendDiscipline;
  grade: string;
  style: SendStyle;
  terrainStyle?: TerrainStyle;
  routeName?: string;
  cragOrGym?: string;
  attempts?: number;
  notes?: string;
  // Optional mobile-app metadata preserved across roundtrips
  sentAt?: string;
  environment?: SendEnvironment;
}

export interface CoachSyncBundleV2 {
  schemaVersion: 2;
  bundleVersion: '2.1';
  exportedAt: string;
  source: 'mobile-app' | 'dashboard' | 'cli';
  profile?: Record<string, unknown>;
  benchmarks?: unknown[];
  plan?: MasterPlanData | null;
  logs: Record<string, unknown>[];
  sends: CoachSyncSendV2[];
  checkins: WeeklyCheckIn[];
}

export type LiveProgressionAction =
  | 'progress'
  | 'maintain'
  | 'deload'
  | 'rotate_stimulus'
  | 'baseline'
  | 'routine';

export interface LiveProgressionAdvice {
  action: LiveProgressionAction;
  badgeLabel: string;
  deltaSummary: string;
  rationale: string;
  citation: string;
  basedOnLogAt?: string;
  lastRpe?: number;
  lastPain?: number;
  lastLoadUsed?: string;
  suggestedTargetKg?: number;
  suggestedTargetLabel?: string;
  consolidationPending?: boolean;
  ceilingReached?: boolean;
  consecutivePainDeloads?: number;
  rotationRecommended?: boolean;
  sessionCount?: number;
  reacclimatizationPending?: boolean;
  deloadExpired?: boolean;
}

export type PyramidBottleneck =
  | 'narrow_base'
  | 'flat_ceiling'
  | 'onsight_mental_gap'
  | 'style_asymmetry'
  | 'balanced'
  | 'insufficient_data';

export interface PyramidDiagnosticTier {
  label: 'top' | '-1' | '-2' | '-3';
  grade: string;
  targetCount: number;
  actualCount: number;
  deficit: number;
  onsightOrFlashCount: number;
}

export interface PyramidDiagnosticReport {
  discipline: SendDiscipline;
  targetGrade: string | null;
  topGrade: string | null;
  totalSends: number;
  tiers: PyramidDiagnosticTier[];
  onsightGrade: string | null;
  redpointGrade: string | null;
  onsightVsRedpointGap: number | null;
  terrainStyleCounts: Record<TerrainStyle, number>;
  dominantStyle: TerrainStyle | null;
  weakestStyle: TerrainStyle | null;
  bottleneck: PyramidBottleneck;
  bottleneckTitle: string;
  coachingInsight: string;
  recommendedFocus: string;
  citation: string;
}

export interface WeeklyProposalChangeItem {
  id: string;
  weekNumber: number;
  sessionId: string;
  sessionTitle: string;
  protocolId?: string;
  field: string;
  before: string;
  after: string;
  reason: string;
  citations: string[];
}

export interface WeeklyProposalValidationSummary {
  passed: boolean;
  exitCode: number;
  errors: Array<{
    severity: 'ERROR' | 'WARNING';
    code: string;
    location: string;
    message: string;
    citation: string;
  }>;
  warnings: Array<{
    severity: 'ERROR' | 'WARNING';
    code: string;
    location: string;
    message: string;
    citation: string;
  }>;
  checkedAt: string;
}

export interface WeeklyAdjustmentProposalSummary {
  id: string;
  planId: string;
  generatedAt: string;
  sourceWeekNumber: number;
  targetWeekNumber: number;
  status: 'pending' | 'approved' | 'rejected';
  summary: string;
  metricsSnapshot: {
    logsAnalyzed7d: number;
    maxFingerPain7d: number;
    maxElbowPain7d: number;
    maxShoulderPain7d: number;
    maxOtherPain7d: number;
    avgSleepHours7d: number | null;
    minSleepHours7d: number | null;
    pain24hFailed: boolean;
    recentGradesAF: string[];
    acwr: number | null;
  };
  triggers: Array<{
    code: string;
    severity: 'danger' | 'warning' | 'info';
    title: string;
    evidence: string;
    citations: string[];
  }>;
  changes: WeeklyProposalChangeItem[];
  validation?: WeeklyProposalValidationSummary;
}


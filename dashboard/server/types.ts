import { z } from 'zod';

export const SchemaVersionSchema = z.union([z.literal(1), z.literal(2)]);
export type SchemaVersion = z.infer<typeof SchemaVersionSchema>;

export const GradeScaleSchema = z.enum(['french', 'font', 'vscale', 'yds']);
export type GradeScale = z.infer<typeof GradeScaleSchema>;

export const ClimberTierSchema = z.enum(['novice', 'intermediate', 'advanced', 'elite']);
export type ClimberTier = z.infer<typeof ClimberTierSchema>;

export const DisciplineSchema = z.enum([
  'boulder',
  'sport_lead',
  'trad_multipitch',
  'alpine',
  'competition',
]);
export type Discipline = z.infer<typeof DisciplineSchema>;

export const GoalTypeSchema = z.enum([
  'boulder',
  'sport_lead',
  'specific_project',
  'multipitch_endurance',
  'general_improvement',
]);
export type GoalType = z.infer<typeof GoalTypeSchema>;

export const ProjectStyleSchema = z.enum([
  'overhang_power',
  'vertical_crimps',
  'endurance_resistance',
  'slab_technical',
  'mixed',
]);
export type ProjectStyle = z.infer<typeof ProjectStyleSchema>;

export const EquipmentSchema = z.enum([
  'hangboard',
  'campus_board',
  'boulder_gym',
  'lead_wall',
  'spray_wall',
  'system_board',
  'weights_rings',
  'outdoor_rock',
]);
export type Equipment = z.infer<typeof EquipmentSchema>;

export const InjuryTypeSchema = z.enum([
  'pulley_a2_a4',
  'elbow_tendinopathy',
  'shoulder_impingement',
  'finger_synovitis',
  'wrist_strain',
  'skin_overuse',
  'youth_epiphysis_growth_plate',
  'lower_back_knee_overuse',
]);
export type InjuryType = z.infer<typeof InjuryTypeSchema>;

export const InjuryStatusSchema = z.enum(['active', 'recovering', 'history']);
export type InjuryStatus = z.infer<typeof InjuryStatusSchema>;

export const InjuryRecordSchema = z.object({
  type: InjuryTypeSchema,
  status: InjuryStatusSchema,
  notes: z.string().optional(),
});
export type InjuryRecord = z.infer<typeof InjuryRecordSchema>;

export const LimiterIdSchema = z.enum([
  'finger_strength',
  'power_endurance',
  'aerobic_endurance',
  'pull_power',
  'general_strength',
  'mobility_flexibility',
  'technique',
  'mental',
]);
export type LimiterId = z.infer<typeof LimiterIdSchema>;

export const AgeCategorySchema = z.enum([
  'youth_under_16',
  'youth_16_18',
  'adult',
  'masters_50_plus',
]);
export type AgeCategory = z.infer<typeof AgeCategorySchema>;

export const BiologicalSexSchema = z.enum(['female', 'male', 'unspecified']);
export type BiologicalSex = z.infer<typeof BiologicalSexSchema>;

export const OutdoorTripSchema = z.object({
  name: z.string().min(1),
  startDate: z.string(),
  endDate: z.string().optional(),
  discipline: DisciplineSchema.optional(),
  priority: z.enum(['A', 'B', 'C']).optional(),
});
export type OutdoorTrip = z.infer<typeof OutdoorTripSchema>;

export const ExternalSportLoadSchema = z.object({
  name: z.string().min(1),
  hoursPerWeek: z.number().min(0).max(40),
  intensity: z.enum(['low', 'moderate', 'high']),
  notes: z.string().optional(),
});
export type ExternalSportLoad = z.infer<typeof ExternalSportLoadSchema>;

export const OutdoorCalendarSchema = z.object({
  typicalWeekendOutdoor: z.boolean().default(false),
  upcomingTrips: z.array(OutdoorTripSchema).default([]),
});

export const ExternalLoadSchema = z.object({
  otherSports: z.array(ExternalSportLoadSchema).default([]),
  sleepHoursAvg: z.number().min(4).max(12).default(7.5),
  lifeStressLevel: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
    .default(3),
});

export const MentalProfileSchema = z.object({
  fallComfortLevel: z
    .union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)])
    .default(3),
  mainMentalLimiter: z.string().default(''),
});

export const ClimberProfileSchema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  id: z.string().default('personal'),
  name: z.string().min(1),
  isTemplate: z.boolean().optional(),
  routeScale: GradeScaleSchema.default('french'),
  boulderScale: GradeScaleSchema.default('font'),
  currentRouteGrade: z.string().min(1),
  currentBoulderGrade: z.string().min(1),
  goalType: GoalTypeSchema,
  projectName: z.string().optional(),
  projectTargetGrade: z.string().optional(),
  projectStyle: ProjectStyleSchema.optional(),
  targetDate: z.string().optional(),
  planWeeks: z.number().int().min(6).max(20).default(12),
  daysPerWeek: z.number().int().min(2).max(6),
  minutesPerSession: z.number().int().min(45).max(180),
  yearsClimbing: z.number().min(0).max(50),
  bodyWeightKg: z.number().min(30).max(150).optional(),
  includeGeneralStrength: z.boolean().default(true),
  includeMobilityWork: z.boolean().default(true),
  equipment: z.array(EquipmentSchema).min(1),
  injuries: z.array(InjuryRecordSchema).default([]),
  limiters: z.array(LimiterIdSchema).default([]),
  // --- v2 fields ---
  ageYears: z.number().int().min(6).max(95).nullable().optional(),
  ageCategory: AgeCategorySchema.default('adult'),
  sex: BiologicalSexSchema.default('unspecified'),
  primaryDiscipline: DisciplineSchema.default('sport_lead'),
  preferredDaysOfWeek: z.array(z.number().int().min(1).max(7)).default([]),
  outdoorCalendar: OutdoorCalendarSchema.default({
    typicalWeekendOutdoor: false,
    upcomingTrips: [],
  }),
  externalLoad: ExternalLoadSchema.default({
    otherSports: [],
    sleepHoursAvg: 7.5,
    lifeStressLevel: 3,
  }),
  mentalProfile: MentalProfileSchema.default({
    fallComfortLevel: 3,
    mainMentalLimiter: '',
  }),
});
export type ClimberProfile = z.infer<typeof ClimberProfileSchema>;

export const CitationRefSchema = z.object({
  sourceId: z.string(),
  chapter: z.string(),
  pages: z.string(),
  rationale: z.string(),
});
export type CitationRef = z.infer<typeof CitationRefSchema>;

export const ProtocolDomainSchema = z.enum(['climbing', 'strength', 'mobility', 'prehab_mental']);
export type ProtocolDomain = z.infer<typeof ProtocolDomainSchema>;

export const ProtocolCategorySchema = z.enum([
  'warmup',
  'finger_max',
  'finger_pe',
  'finger_aerobic',
  'power_boulder',
  'campus',
  'endurance_aerobic',
  'power_endurance',
  'aerobic_general',
  'pull_max',
  'general_strength',
  'core',
  'mobility_flexibility',
  'antagonist_prehab',
  'technique_drill',
  'mental_drill',
  'rehab',
  'assessment',
]);
export type ProtocolCategory = z.infer<typeof ProtocolCategorySchema>;

export const SessionPlacementSchema = z.enum([
  'warmup',
  'early_fresh',
  'main_strength',
  'main_endurance',
  'cooldown',
  'off_day',
]);
export type SessionPlacement = z.infer<typeof SessionPlacementSchema>;

export const ConsensusDomainSchema = z.enum([
  'warmup_activation',
  'finger_strength_grip',
  'power_campus_board',
  'endurance_pe',
  'technique_movement',
  'strength_pull_core',
  'mobility_prehab_rehab',
  'mental_fall_practice',
  'diagnostics_assessment',
]);
export type ConsensusDomain = z.infer<typeof ConsensusDomainSchema>;

export const EvidencePrioritySchema = z.enum(['primary', 'alternative']);
export type EvidencePriority = z.infer<typeof EvidencePrioritySchema>;

export const AgeRestrictionsSchema = z.object({
  minAge: z.number().int().min(0).default(0),
  youthForbidden: z.boolean().default(false),
  notes: z.string().optional(),
});
export type AgeRestrictions = z.infer<typeof AgeRestrictionsSchema>;

export const ProtocolV2Schema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  id: z.string(),
  name: z.string(),
  domain: ProtocolDomainSchema,
  category: ProtocolCategorySchema,
  energySystem: z.string(),
  durationMinutes: z.number(),
  sets: z.number().optional(),
  reps: z.string().optional(),
  workSeconds: z.number().optional(),
  restBetweenRepsSeconds: z.number().optional(),
  restBetweenSetsSeconds: z.number().optional(),
  intensityPrescription: z.string(),
  edgeSizeMm: z.number().optional(),
  gripTypes: z.array(z.string()).default([]),
  requiredEquipment: z.array(EquipmentSchema).default([]),
  minTier: ClimberTierSchema,
  minYearsClimbing: z.number(),
  contraindicatedInjuries: z.array(InjuryTypeSchema).default([]),
  highTendonLoad: z.boolean(),
  progressionRule: z.string(),
  coachingCues: z.array(z.string()).default([]),
  citations: z.array(CitationRefSchema).min(1),
  // --- v2 fields ---
  disciplines: z.array(DisciplineSchema).default(['sport_lead', 'boulder']),
  sessionPlacement: SessionPlacementSchema.default('main_strength'),
  incompatibleWithCategories: z.array(ProtocolCategorySchema).default([]),
  stopCriterion: z.string().default(''),
  ageRestrictions: AgeRestrictionsSchema.default({ minAge: 0, youthForbidden: false }),
  consensusDomain: ConsensusDomainSchema.default('technique_movement'),
  evidencePriority: EvidencePrioritySchema.default('primary'),
  sourceBookIds: z.array(z.string()).default([]),
});
export type ProtocolV2 = z.infer<typeof ProtocolV2Schema>;

export const InjuryRuleV2Schema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  injuryType: InjuryTypeSchema,
  label: z.string(),
  forbiddenCategories: z.record(z.string(), z.array(z.string())).default({}),
  forbiddenProtocolIds: z.record(z.string(), z.array(z.string())).default({}),
  gripRestrictions: z.record(z.string(), z.string()).default({}),
  requiredPrehabProtocolIds: z.record(z.string(), z.array(z.string())).default({}),
  safetyMessage: z.record(z.string(), z.string()).default({}),
  citations: z.array(CitationRefSchema).min(1),
  // --- v2 fields ---
  maxAcceptablePainScale0to10: z.number().min(0).max(10).default(2),
  rule24hCheck: z.string().default(''),
  deloadTrigger: z.string().default(''),
  returnToClimbCriteria: z.array(z.string()).default([]),
});
export type InjuryRuleV2 = z.infer<typeof InjuryRuleV2Schema>;

export const SessionTypeSchema = z.enum([
  'climbing',
  'strength_conditioning',
  'mobility_recovery',
  'hybrid',
]);
export type SessionType = z.infer<typeof SessionTypeSchema>;

export const SessionGradeIdSchema = z.enum(['A', 'B', 'C', 'D', 'F']);
export type SessionGradeId = z.infer<typeof SessionGradeIdSchema>;

export const SessionBlockSchema = z.object({
  protocolId: z.string(),
  name: z.string(),
  domain: ProtocolDomainSchema.default('climbing'),
  category: z.string(),
  energySystem: z.string(),
  durationMinutes: z.number(),
  sets: z.number().optional(),
  reps: z.string().optional(),
  workSeconds: z.number().optional(),
  restBetweenRepsSeconds: z.number().optional(),
  restBetweenSetsSeconds: z.number().optional(),
  intensityPrescription: z.string(),
  addedWeightKg: z.number().optional(),
  edgeSizeMm: z.number().optional(),
  gripTypes: z.array(z.string()).default([]),
  targetGradeHint: z.string().optional(),
  coachingCues: z.array(z.string()),
  citations: z.array(CitationRefSchema).min(1),
  // --- v2 enrichments ---
  sessionPlacement: SessionPlacementSchema.optional(),
  stopCriterion: z.string().optional(),
});
export type SessionBlock = z.infer<typeof SessionBlockSchema>;

export const PlannedSessionSchema = z.object({
  id: z.string(),
  dayOfWeek: z.number().int().min(1).max(7),
  dayLabel: z.string(),
  sessionType: SessionTypeSchema.default('climbing'),
  title: z.string(),
  focus: z.string(),
  durationMinutes: z.number(),
  targetRpe: z.number().min(1).max(10),
  plannedLoad: z.number(),
  highTendonLoad: z.boolean(),
  warmupCues: z.array(z.string()),
  blocks: z.array(SessionBlockSchema),
  safetyNotes: z.array(z.string()),
});
export type PlannedSession = z.infer<typeof PlannedSessionSchema>;

export const MicrocycleSchema = z.object({
  weekNumber: z.number().int().min(1),
  mesocycleId: z.string(),
  isDeload: z.boolean(),
  targetLoad: z.number(),
  volumeMultiplier: z.number(),
  intensityFocus: z.string(),
  sessions: z.array(PlannedSessionSchema),
});
export type Microcycle = z.infer<typeof MicrocycleSchema>;

export const MesocycleSchema = z.object({
  id: z.string(),
  order: z.number().int().min(1),
  name: z.string(),
  phaseType: z.enum([
    'base_aerobic_skill',
    'max_strength',
    'power_pe',
    'peak_taper',
    'rehab_foundation',
  ]),
  startWeek: z.number().int(),
  endWeek: z.number().int(),
  primaryFocus: z.string(),
  description: z.string(),
  citations: z.array(CitationRefSchema).min(1),
});
export type Mesocycle = z.infer<typeof MesocycleSchema>;

export const AdaptationEntrySchema = z.object({
  id: z.string(),
  appliedAt: z.string(),
  flagId: z.string(),
  summary: z.string(),
  affectedWeeks: z.array(z.number()),
  citations: z.array(CitationRefSchema).default([]),
});
export type AdaptationEntry = z.infer<typeof AdaptationEntrySchema>;

export const MacrocyclePlanSchema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  id: z.string(),
  profileId: z.string(),
  title: z.string(),
  isDraftTemplate: z.boolean().optional(),
  createdAt: z.string(),
  startDate: z.string(),
  totalWeeks: z.number().int(),
  climberTier: ClimberTierSchema,
  primaryDiscipline: DisciplineSchema.optional(),
  periodizationModelId: z.string(),
  periodizationModelName: z.string(),
  periodizationRationale: z.string(),
  safetyConstraintsApplied: z.array(z.string()),
  externalLoadNotes: z.array(z.string()).optional(),
  taperStrategy: z.string().optional(),
  mesocycles: z.array(MesocycleSchema),
  microcycles: z.array(MicrocycleSchema),
  modelCitations: z.array(CitationRefSchema).min(1),
  adaptationHistory: z.array(AdaptationEntrySchema).default([]),
});
export type MacrocyclePlan = z.infer<typeof MacrocyclePlanSchema>;

export const LoggedBlockEntrySchema = z.object({
  protocolId: z.string(),
  title: z.string(),
  completed: z.boolean(),
  loadUsed: z.string().optional(),
});
export type LoggedBlockEntry = z.infer<typeof LoggedBlockEntrySchema>;

export const SessionLogSchema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  id: z.string().optional(),
  planId: z.string().default('active_plan'),
  sessionId: z.string().default('free_session'),
  sessionType: SessionTypeSchema.default('climbing'),
  weekNumber: z.number().int().min(1),
  loggedAt: z.string(),
  status: z.enum(['completed', 'partial', 'skipped']),
  actualDurationMinutes: z.number().min(0).max(300),
  rpe: z.number().min(1).max(10),
  srpeLoad: z.number().optional(),
  addedWeightKg: z.number().min(-40).max(80).optional(),
  edgeSizeMm: z.number().min(4).max(60).optional(),
  completedSets: z.number().int().min(0).max(50).optional(),
  strengthNotes: z.string().optional(),
  mobilityMinutes: z.number().min(0).max(180).optional(),
  fingerPain: z.number().int().min(0).max(10).default(0),
  elbowPain: z.number().int().min(0).max(10).default(0),
  shoulderPain: z.number().int().min(0).max(10).default(0),
  lowerBackKneePain: z.number().int().min(0).max(10).default(0),
  fatigueScore: z.number().int().min(1).max(5).default(3),
  notes: z.string().optional(),
  // --- v2 monitoring & mobile unification fields ---
  sessionGrade: SessionGradeIdSchema.optional(),
  pain24hFollowUp: z.number().int().min(0).max(10).optional(),
  painBackToBaseline24h: z.boolean().optional(),
  morningRhrBpm: z.number().min(30).max(140).optional(),
  sleepHoursLastNight: z.number().min(0).max(16).optional(),
  highTendonLoad: z.boolean().optional(),
  exerciseEntries: z.array(LoggedBlockEntrySchema).optional(),
  externalActivityNotes: z.string().optional(),
  outdoorRockSession: z.boolean().optional(),
});
export type SessionLog = z.infer<typeof SessionLogSchema>;

export const BenchmarkAxisSchema = z.enum([
  'fingers',
  'pull_strength',
  'endurance_pyramid',
  'power_rfd',
  'general_strength_core',
  'mobility_posture',
  'mental_tactics',
]);
export type BenchmarkAxis = z.infer<typeof BenchmarkAxisSchema>;

export const BenchmarkTestTypeSchema = z.enum([
  // v1 preserved (10)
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
  // v2 audited additions (11)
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
export type BenchmarkTestType = z.infer<typeof BenchmarkTestTypeSchema>;

export const BENCHMARK_DEFAULT_AXIS: Record<BenchmarkTestType, BenchmarkAxis> = {
  max_hang_20mm_7s_pct_bw: 'fingers',
  hang_14mm_bw_seconds: 'fingers',
  max_hang_10mm_5s_pct_bw: 'fingers',
  hang_20mm_continuous_seconds: 'fingers',
  intermittent_10_3_hang_seconds: 'fingers',
  repeater_7_3_sets: 'fingers',
  weighted_pullup_pct_bw: 'pull_strength',
  max_bw_pullups: 'pull_strength',
  deadlift_pct_bw: 'general_strength_core',
  front_lever_seconds: 'general_strength_core',
  hip_mobility_score_1_5: 'mobility_posture',
  shoulder_mobility_score_1_5: 'mobility_posture',
  max_boulder_grade: 'power_rfd',
  max_route_grade: 'endurance_pyramid',
  continuous_20min_route_grade: 'endurance_pyramid',
  four_by_four_boulder_grade: 'power_rfd',
  aet_nasal_hr_bpm: 'endurance_pyramid',
  alpine_1000ft_step_minutes: 'endurance_pyramid',
  horst_self_assessment_mental: 'mental_tactics',
  horst_self_assessment_technique: 'mental_tactics',
  horst_self_assessment_physical: 'general_strength_core',
};

export const BenchmarkEntrySchema = z.object({
  schemaVersion: SchemaVersionSchema.default(2),
  id: z.string().optional(),
  profileId: z.string().default('personal'),
  recordedAt: z.string(),
  testType: BenchmarkTestTypeSchema,
  axis: BenchmarkAxisSchema.optional(),
  value: z.number(),
  unit: z.string(),
  notes: z.string().optional(),
  protocolRefId: z.string().optional(),
});
export type BenchmarkEntry = z.infer<typeof BenchmarkEntrySchema>;

// --- Coach Sync v2.1: Sends, Weekly Check-Ins, Bundle, Progression & Pyramid ---

export const SendDisciplineSchema = z.enum(['route', 'boulder']);
export type SendDiscipline = z.infer<typeof SendDisciplineSchema>;

export const SendStyleSchema = z.enum(['onsight', 'flash', 'redpoint', 'repeat']);
export type SendStyle = z.infer<typeof SendStyleSchema>;

export const TerrainStyleSchema = z.enum(['slab', 'vertical', 'overhang', 'dynamic', 'mixed']);
export type TerrainStyle = z.infer<typeof TerrainStyleSchema>;

export const ClimbingSendEntrySchema = z.object({
  id: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Expected YYYY-MM-DD date'),
  discipline: SendDisciplineSchema,
  grade: z.string().min(1),
  style: SendStyleSchema,
  terrainStyle: TerrainStyleSchema.optional(),
  routeName: z.string().optional(),
  cragOrGym: z.string().optional(),
  attempts: z.number().int().min(1).max(200).optional(),
  notes: z.string().optional(),
});
export type ClimbingSendEntry = z.infer<typeof ClimbingSendEntrySchema>;

export const CheckInVideoClipSchema = z.object({
  label: z.string().min(1),
  clipType: z.enum(['warmup', 'onsight', 'project']),
  pathOrUrl: z.string().min(1),
  focusQuestion: z.string().optional(),
});
export type CheckInVideoClip = z.infer<typeof CheckInVideoClipSchema>;

export const CorosMetricsSchema = z.object({
  avgSleepHours: z.number().min(0).max(16).optional(),
  avgOvernightHrvMs: z.number().min(0).max(300).optional(),
  restingHrBpm: z.number().min(25).max(140).optional(),
  trainingLoadScore: z.number().min(0).max(5000).optional(),
  recoveryPct: z.number().min(0).max(100).optional(),
  externalActivitiesSummary: z.string().optional(),
});
export type CorosMetrics = z.infer<typeof CorosMetricsSchema>;

export const WeeklyCheckInSchema = z.object({
  id: z.string().min(1),
  weekNumber: z.number().int().min(1),
  recordedAt: z.string().min(1),
  overallGradeAF: SessionGradeIdSchema,
  adherencePct: z.number().min(0).max(100).optional(),
  sleepAvgHours: z.number().min(0).max(16).optional(),
  stressLevel1to5: z.number().min(1).max(5).optional(),
  skinCondition1to5: z.number().min(1).max(5).optional(),
  persistentPainNotes: z.string().optional(),
  pain24hIssues: z.boolean().optional(),
  keySendOrCrux: z.string().optional(),
  outdoorOrExternalNotes: z.string().optional(),
  videoClips: z.array(CheckInVideoClipSchema).optional(),
  corosMetrics: CorosMetricsSchema.optional(),
  coachActionsApplied: z.array(z.string()).optional(),
});
export type WeeklyCheckIn = z.infer<typeof WeeklyCheckInSchema>;

export const CoachSyncSourceSchema = z.enum(['mobile-app', 'dashboard', 'cli']);
export type CoachSyncSource = z.infer<typeof CoachSyncSourceSchema>;

export const CoachSyncBundleSchema = z.object({
  schemaVersion: z.literal(2),
  bundleVersion: z.string().default('2.1'),
  exportedAt: z.string().min(1),
  source: CoachSyncSourceSchema,
  profile: ClimberProfileSchema.optional(),
  benchmarks: z.array(BenchmarkEntrySchema).optional(),
  plan: MacrocyclePlanSchema.optional(),
  logs: z.array(SessionLogSchema).default([]),
  sends: z.array(ClimbingSendEntrySchema).default([]),
  checkins: z.array(WeeklyCheckInSchema).default([]),
});
export type CoachSyncBundleV2 = z.infer<typeof CoachSyncBundleSchema>;

export type ProgressionAction =
  | 'progress'
  | 'maintain'
  | 'deload'
  | 'rotate_stimulus'
  | 'baseline'
  | 'routine';

export interface ProtocolProgressionSuggestion {
  protocolId: string;
  protocolName: string;
  category: string;
  domain: ProtocolDomain;
  action: ProgressionAction;
  badgeLabel: string;
  deltaSummary: string;
  recommendedLoadKg?: number;
  previousLoadKg?: number;
  previousEdgeSizeMm?: number;
  previousRpe?: number;
  previousMaxPain?: number;
  previousSessionGrade?: SessionGradeId;
  lastLoggedAt?: string;
  sampleCount: number;
  rationale: string;
  consolidationNote?: string;
  citations: CitationRef[];
}

export type PyramidBottleneck =
  | 'narrow_base'
  | 'flat_ceiling'
  | 'onsight_mental_gap'
  | 'style_asymmetry'
  | 'balanced'
  | 'insufficient_data';

export interface PyramidTierRow {
  tierOffset: 0 | -1 | -2 | -3;
  gradeIndex: number;
  gradeLabel: string;
  targetCount: number;
  actualCount: number;
  deficit: number;
}

export interface PyramidRecommendation {
  title: string;
  detail: string;
  suggestedProtocolIds: string[];
  citations: CitationRef[];
}

export interface DisciplinePyramidDiagnostic {
  discipline: SendDiscipline;
  scale: GradeScale;
  totalSends: number;
  topGrade: string | null;
  topGradeIndex: number | null;
  bestRedpointGrade: string | null;
  bestRedpointIndex: number | null;
  bestOnsightOrFlashGrade: string | null;
  bestOnsightOrFlashIndex: number | null;
  onsightVsRedpointGap: number | null;
  onsightMentalFlag: boolean;
  tiers: PyramidTierRow[];
  baseCompletionPct: number;
  terrainStyleDistribution: Record<TerrainStyle, number>;
  underrepresentedStyles: TerrainStyle[];
  bottleneck: PyramidBottleneck;
  summary: string;
  recommendations: PyramidRecommendation[];
}

export interface PyramidDiagnostics {
  route: DisciplinePyramidDiagnostic;
  boulder: DisciplinePyramidDiagnostic;
  primaryDiscipline: SendDiscipline;
  primaryBottleneck: PyramidBottleneck;
  totalSends: number;
  lastSendDate: string | null;
}

export interface AreaScore {
  id:
    | 'finger_strength'
    | 'pull_strength'
    | 'aerobic_endurance'
    | 'power_pe'
    | 'general_strength'
    | 'mobility_flexibility';
  label: string;
  score: number; // 0..100
  status: 'strong' | 'balanced' | 'limiter';
  measuredValue: string;
  referenceTarget: string;
  recommendation: string;
  citation: CitationRef;
}

export interface ClinicalFlag {
  id: string;
  severity: 'info' | 'warning' | 'critical';
  title: string;
  detail: string;
  action: string;
  citations: CitationRef[];
}

export const OutdoorTripRequestSchema = z.object({
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Expected YYYY-MM-DD date'),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Expected YYYY-MM-DD date'),
  tripType: z.enum(['outdoor_rock', 'ski_touring', 'travel']),
  intensity: z.enum(['moderate', 'high']).default('moderate'),
  label: z.string().optional(),
});
export type OutdoorTripRequest = z.infer<typeof OutdoorTripRequestSchema>;

export interface ExternalLoadSummary {
  totalHoursPerWeek: number;
  weightedLoadHours: number;
  estimatedWeeklyLoadUa?: number;
  loadLevel: 'low' | 'moderate' | 'high';
  sports: Array<{ name: string; hoursPerWeek: number; intensity: 'low' | 'moderate' | 'high' }>;
  advice: string;
}

export interface PlanDraftContext {
  benchmarks?: BenchmarkEntry[];
  pyramidDiagnostics?: PyramidDiagnostics | null;
  previousPlan?: MacrocyclePlan | null;
  sends?: ClimbingSendEntry[];
  recentLogs?: SessionLog[];
}

export interface TrainingAnalytics {
  acuteLoad7d: number;
  chronicLoad28d: number;
  acwr: number;
  acwrZone: 'underload' | 'optimal' | 'caution' | 'high_risk';
  systemicAcwr?: number;
  systemicAcwrZone?: 'underload' | 'optimal' | 'caution' | 'high_risk';
  estimatedExternalWeeklyLoad?: number;
  adherencePct: number;
  completedSessions: number;
  plannedSessionsToDate: number;
  domainMinutes: {
    climbing: number;
    strength: number;
    mobility: number;
    total: number;
    climbingPct: number;
    strengthPct: number;
    mobilityPct: number;
  };
  weeklyLoadSeries: Array<{
    weekNumber: number;
    plannedLoad: number;
    actualLoad: number;
    maxFingerPain: number;
    maxJointPain: number;
  }>;
  acwrSeries: Array<{
    weekNumber: number;
    acwr: number;
    acuteLoad: number;
    chronicLoad: number;
    maxFingerPain: number;
    maxJointPain: number;
  }>;
  fingerLoadSeries: Array<{
    date: string;
    addedWeightKg: number;
    edgeSizeMm: number;
    rpe: number;
  }>;
  benchmarkHistoryByType: Partial<Record<BenchmarkTestType, Array<{ date: string; value: number }>>>;
  areaProfile: AreaScore[];
  strongAreas: string[];
  limiterAreas: string[];
  clinicalFlags: ClinicalFlag[];
  benchmarkDeltas: Array<{
    testType: BenchmarkTestType;
    label: string;
    unit: string;
    initialValue: number;
    latestValue: number;
    delta: number;
    count: number;
  }>;
  pyramidDiagnostics?: PyramidDiagnostics;
  progressionByProtocol?: Record<string, ProtocolProgressionSuggestion>;
  latestCheckIn?: WeeklyCheckIn | null;
  externalLoadSummary?: ExternalLoadSummary;
}

// --- Phase 3: Weekly Adjustment Proposal & Validator Gate ---

export const ValidatorFindingSchema = z.object({
  severity: z.enum(['ERROR', 'WARNING']),
  code: z.string(),
  location: z.string(),
  message: z.string(),
  citation: z.string().default(''),
});
export type ValidatorFinding = z.infer<typeof ValidatorFindingSchema>;

export const PlanValidationReportSchema = z.object({
  passed: z.boolean(),
  exitCode: z.number().int(),
  errors: z.array(ValidatorFindingSchema).default([]),
  warnings: z.array(ValidatorFindingSchema).default([]),
  checkedAt: z.string(),
});
export type PlanValidationReport = z.infer<typeof PlanValidationReportSchema>;

export const WeeklyProposalChangeSchema = z.object({
  id: z.string().min(1),
  weekNumber: z.number().int().min(1),
  sessionId: z.string().min(1),
  sessionTitle: z.string().min(1),
  protocolId: z.string().optional(),
  field: z.string().min(1),
  before: z.string(),
  after: z.string(),
  reason: z.string().min(1),
  citations: z.array(z.string()).default([]),
});
export type WeeklyProposalChange = z.infer<typeof WeeklyProposalChangeSchema>;

export const WeeklyProposalTriggerSchema = z.object({
  code: z.string().min(1),
  severity: z.enum(['danger', 'warning', 'info']),
  title: z.string().min(1),
  evidence: z.string().min(1),
  citations: z.array(z.string()).default([]),
});
export type WeeklyProposalTrigger = z.infer<typeof WeeklyProposalTriggerSchema>;

export const WeeklyAdjustmentProposalSchema = z.object({
  schemaVersion: z.literal(2).default(2),
  id: z.string().min(1),
  planId: z.string().min(1),
  generatedAt: z.string().min(1),
  sourceWeekNumber: z.number().int().min(1),
  targetWeekNumber: z.number().int().min(1),
  status: z.enum(['pending', 'approved', 'rejected']),
  approvedAt: z.string().optional(),
  rejectedAt: z.string().optional(),
  summary: z.string().min(1),
  metricsSnapshot: z.object({
    logsAnalyzed7d: z.number().int().min(0),
    maxFingerPain7d: z.number().min(0).max(10),
    maxElbowPain7d: z.number().min(0).max(10),
    maxShoulderPain7d: z.number().min(0).max(10),
    maxOtherPain7d: z.number().min(0).max(10),
    avgSleepHours7d: z.number().nullable(),
    minSleepHours7d: z.number().nullable(),
    pain24hFailed: z.boolean(),
    recentGradesAF: z.array(z.string()),
    acwr: z.number().nullable(),
  }),
  triggers: z.array(WeeklyProposalTriggerSchema).default([]),
  changes: z.array(WeeklyProposalChangeSchema).default([]),
  candidatePlan: MacrocyclePlanSchema,
  validation: PlanValidationReportSchema.optional(),
});
export type WeeklyAdjustmentProposal = z.infer<typeof WeeklyAdjustmentProposalSchema>;

// --- Phase 4: 12-Month Annual Plan Layer & Macrocycle Close-Out Re-Testing ---

export const AnnualGoalPrioritySchema = z.enum(['A', 'B', 'C']);
export type AnnualGoalPriority = z.infer<typeof AnnualGoalPrioritySchema>;

export const AnnualGoalSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  priority: AnnualGoalPrioritySchema,
  discipline: DisciplineSchema.default('sport_lead'),
  targetDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD'),
  targetGrade: z.string().optional(),
  location: z.string().optional(),
  notes: z.string().optional(),
});
export type AnnualGoal = z.infer<typeof AnnualGoalSchema>;

export const AnnualPhaseKindSchema = z.enum([
  'transition',
  'base_accumulation',
  'strength_power',
  'specific_pe',
  'peak_taper',
]);
export type AnnualPhaseKind = z.infer<typeof AnnualPhaseKindSchema>;

export const AnnualPhaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  phaseKind: AnnualPhaseKindSchema,
  macrocycleId: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startWeek: z.number().int().min(1).max(53),
  endWeek: z.number().int().min(1).max(53),
  primaryFocus: z.string().min(1),
  citations: z.array(CitationRefSchema).min(1),
});
export type AnnualPhase = z.infer<typeof AnnualPhaseSchema>;

export const AnnualDeloadWeekSchema = z.object({
  weekNumber: z.number().int().min(1).max(53),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  macrocycleId: z.string().min(1),
  kind: z.enum(['deload_3_1', 'taper_peak', 'transition_retest']),
  volumeCutPct: z.number().min(20).max(70),
  rationale: z.string().min(1),
  citations: z.array(CitationRefSchema).min(1),
});
export type AnnualDeloadWeek = z.infer<typeof AnnualDeloadWeekSchema>;

export const AnnualMacrocycleLimitsSchema = z.object({
  totalWeeks: z.number().int().min(4).max(20),
  maxConsecutivePeakPeWeeks: z.number().int().min(1).max(3).default(3),
  minHighTendonRestHours: z.number().int().min(48).default(48),
  maxFingerAddedPctBw: z.number().max(60).default(60),
  maxFingerAddedKg: z.number().max(50).default(50),
  maxPullAddedPctBw: z.number().max(75).default(75),
  maxPullAddedKg: z.number().max(60).default(60),
});
export type AnnualMacrocycleLimits = z.infer<typeof AnnualMacrocycleLimitsSchema>;

export const AnnualRetestItemSchema = z.object({
  axis: BenchmarkAxisSchema,
  testType: BenchmarkTestTypeSchema,
  label: z.string().min(1),
  unit: z.string().min(1),
  protocolNote: z.string().min(1),
  citations: z.array(CitationRefSchema).min(1),
});
export type AnnualRetestItem = z.infer<typeof AnnualRetestItemSchema>;

export const RetestDeltaSchema = z.object({
  axis: BenchmarkAxisSchema,
  testType: BenchmarkTestTypeSchema,
  label: z.string(),
  unit: z.string(),
  previousValue: z.number().nullable(),
  newValue: z.number(),
  delta: z.number().nullable(),
  pctChange: z.number().nullable(),
  direction: z.enum(['improved', 'flat', 'declined', 'baseline']),
});
export type RetestDelta = z.infer<typeof RetestDeltaSchema>;

export const MacrocycleAdjustmentItemSchema = z.object({
  field: z.string().min(1),
  before: z.string(),
  after: z.string(),
  reason: z.string().min(1),
  citations: z.array(z.string()).default([]),
});
export type MacrocycleAdjustmentItem = z.infer<typeof MacrocycleAdjustmentItemSchema>;

export const MacrocycleClosingEvaluationSchema = z.object({
  closedAt: z.string().min(1),
  recordedBenchmarks: z.array(BenchmarkEntrySchema).default([]),
  deltas: z.array(RetestDeltaSchema).default([]),
  identifiedLimiters: z.array(z.string()).default([]),
  summary: z.string().min(1),
  nextMacrocycleId: z.string().nullable().default(null),
  nextMacrocycleAdjustments: z.array(MacrocycleAdjustmentItemSchema).default([]),
  limitsPreserved: z.literal(true).default(true),
});
export type MacrocycleClosingEvaluation = z.infer<typeof MacrocycleClosingEvaluationSchema>;

export const AnnualMacrocycleSchema = z.object({
  id: z.string().min(1),
  order: z.number().int().min(1).max(6),
  name: z.string().min(1),
  status: z.enum(['planned', 'active', 'completed']),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  startWeek: z.number().int().min(1).max(53),
  endWeek: z.number().int().min(1).max(53),
  totalWeeks: z.number().int().min(4).max(20),
  linkedPlanId: z.string().nullable().default(null),
  periodizationModelId: z.string().min(1),
  focus: z.string().min(1),
  targetLimiters: z.array(z.string()).default([]),
  goalIds: z.array(z.string()).default([]),
  limits: AnnualMacrocycleLimitsSchema,
  retestBattery: z.array(AnnualRetestItemSchema).min(1),
  calibrationNotes: z.string().optional(),
  closingEvaluation: MacrocycleClosingEvaluationSchema.optional(),
});
export type AnnualMacrocycle = z.infer<typeof AnnualMacrocycleSchema>;

export const AnnualPlanSchema = z.object({
  schemaVersion: z.literal(2).default(2),
  id: z.string().min(1),
  profileId: z.string().default('personal'),
  seasonName: z.string().min(1),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  totalWeeks: z.number().int().min(48).max(53).default(52),
  updatedAt: z.string().min(1),
  rationale: z.string().min(1),
  goals: z.array(AnnualGoalSchema).default([]),
  phases: z.array(AnnualPhaseSchema).min(1),
  deloadWeeks: z.array(AnnualDeloadWeekSchema).min(1),
  macrocycles: z.array(AnnualMacrocycleSchema).min(2),
  citations: z.array(CitationRefSchema).min(1),
});
export type AnnualPlan = z.infer<typeof AnnualPlanSchema>;



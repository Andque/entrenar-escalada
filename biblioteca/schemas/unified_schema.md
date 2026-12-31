# Unified Training & Library Schema Contract — v2 (`schemaVersion: 2`)

Canonical JSON & TypeScript data contract for **Entrenar Escalada**.
All Wave 2 consumers (`dashboard-migrator`, `mobile-migrator`, `agent-tooling`) MUST validate and emit these exact types and enum values.

**Backward-compatibility guarantee:**
- Every v1 field across `protocolos.json`, `reglas_lesiones.json`, `profile.json`, `benchmarks.json`, `logs.json`, and `plan.json` is preserved intact.
- Consumers reading legacy v1 records (missing `schemaVersion`) MUST treat `schemaVersion` as `1` and apply the documented defaults below.
- All 44 pre-existing protocol IDs and all 6 pre-existing injury keys remain unchanged.

---

## 1. Shared Primitives & Enums

```ts
export type SchemaVersion = 2;

export type GradeScale = 'french' | 'font' | 'vscale' | 'yds';

export type ClimberTier = 'novice' | 'intermediate' | 'advanced' | 'elite';

export type Discipline =
  | 'boulder'
  | 'sport_lead'
  | 'trad_multipitch'
  | 'alpine'
  | 'competition';

export type GoalType =
  | 'boulder'
  | 'sport_lead'
  | 'specific_project'
  | 'multipitch_endurance'
  | 'general_improvement';

export type ProjectStyle =
  | 'overhang_power'
  | 'vertical_crimps'
  | 'endurance_resistance'
  | 'slab_technical'
  | 'mixed';

export type EquipmentId =
  | 'hangboard'
  | 'campus_board'
  | 'boulder_gym'
  | 'lead_wall'
  | 'spray_wall'
  | 'system_board'
  | 'weights_rings'
  | 'outdoor_rock';

export type InjuryType =
  | 'pulley_a2_a4'
  | 'elbow_tendinopathy'
  | 'shoulder_impingement'
  | 'finger_synovitis'
  | 'wrist_strain'
  | 'skin_overuse'
  | 'youth_epiphysis_growth_plate'   // NEW v2
  | 'lower_back_knee_overuse';       // NEW v2

export type InjuryStatus = 'active' | 'recovering' | 'history';

export type LimiterId =
  | 'finger_strength'
  | 'power_endurance'
  | 'aerobic_endurance'
  | 'pull_power'
  | 'general_strength'
  | 'mobility_flexibility'
  | 'technique'
  | 'mental';

export type ProtocolDomain =
  | 'climbing'
  | 'strength'
  | 'mobility'
  | 'prehab_mental';

export type ProtocolCategory =
  | 'warmup'
  | 'finger_max'
  | 'finger_pe'
  | 'finger_aerobic'
  | 'power_boulder'
  | 'campus'
  | 'endurance_aerobic'
  | 'power_endurance'
  | 'aerobic_general'
  | 'pull_max'
  | 'general_strength'
  | 'core'
  | 'mobility_flexibility'
  | 'antagonist_prehab'
  | 'technique_drill'
  | 'mental_drill'
  | 'rehab'
  | 'assessment';

export type SessionPlacement =
  | 'warmup'
  | 'early_fresh'
  | 'main_strength'
  | 'main_endurance'
  | 'cooldown'
  | 'off_day';

export type ConsensusDomain =
  | 'warmup_activation'
  | 'finger_strength_grip'
  | 'power_campus_board'
  | 'endurance_pe'
  | 'technique_movement'
  | 'strength_pull_core'
  | 'mobility_prehab_rehab'
  | 'mental_fall_practice'
  | 'diagnostics_assessment';

export type EvidencePriority = 'primary' | 'alternative';

export type SessionType =
  | 'climbing'
  | 'strength_conditioning'
  | 'mobility_recovery'
  | 'hybrid';

export type SessionGradeId = 'A' | 'B' | 'C' | 'D' | 'F';

export interface CitationRef {
  sourceId: string;   // MUST match an `id` in biblioteca/fuentes.json
  chapter: string;
  pages: string;      // Audited 1-based PDF page range or DOI
  rationale: string;
}
```

---

## 2. `biblioteca/protocolos.json` (`ProtocolV2[]`)

Root JSON type: **Array** of `ProtocolV2`.

```ts
export interface AgeRestrictions {
  minAge: number;            // e.g. 0, 14, 16, 18
  youthForbidden: boolean;   // true if forbidden for <16–18 (open epiphysis)
  notes?: string;
}

export interface ProtocolV2 {
  schemaVersion: 2;

  // --- v1 core fields (all preserved) ---
  id: string;
  name: string;
  domain: ProtocolDomain;
  category: ProtocolCategory;
  energySystem: string;
  durationMinutes: number;
  sets?: number;
  reps?: string;
  workSeconds?: number;
  restBetweenRepsSeconds?: number;
  restBetweenSetsSeconds?: number;
  intensityPrescription: string;
  edgeSizeMm?: number;
  gripTypes: string[];
  requiredEquipment: EquipmentId[];
  minTier: ClimberTier;
  minYearsClimbing: number;
  contraindicatedInjuries: InjuryType[];
  highTendonLoad: boolean;
  progressionRule: string;
  coachingCues: string[];
  citations: CitationRef[]; // min 1, verified against fuentes.json

  // --- v2 fields ---
  disciplines: Discipline[];
  sessionPlacement: SessionPlacement;
  incompatibleWithCategories: ProtocolCategory[];
  stopCriterion: string;
  ageRestrictions: AgeRestrictions;
  consensusDomain: ConsensusDomain;
  evidencePriority: EvidencePriority;
  sourceBookIds: string[];  // book_01..book_08 IDs from fuentes.json
}
```

### Ordering & Interference Rules (encoded via `sessionPlacement` & `incompatibleWithCategories`)
- `warmup` -> `early_fresh` (technique, campus/RFD, max hangs) -> `main_strength` -> `main_endurance` -> `cooldown` / `off_day`.
- Static forearm stretching >8 s is `cooldown` / `off_day` only (never `warmup`).
- `finger_max`, `campus`, `power_boulder`, and `pull_max` are mTOR-dominant and incompatible with prior `endurance_aerobic` / `power_endurance` (AMPK interference).
- Any protocol with `ageRestrictions.youthForbidden === true` MUST be blocked when `profile.ageCategory === 'youth_under_16'` (or `ageYears < ageRestrictions.minAge`).

---

## 3. `biblioteca/reglas_lesiones.json` (`Record<InjuryType, InjuryRuleV2>`)

Root JSON type: **Object** keyed by `InjuryType` (8 keys: 6 legacy + `youth_epiphysis_growth_plate` + `lower_back_knee_overuse`).

```ts
export interface InjuryRuleV2 {
  schemaVersion: 2;

  // --- v1 fields (all preserved) ---
  injuryType: InjuryType;
  label: string;
  forbiddenCategories: Partial<Record<InjuryStatus, ProtocolCategory[]>>;
  forbiddenProtocolIds: Partial<Record<InjuryStatus, string[]>>; // every ID MUST exist in protocolos.json
  gripRestrictions: Partial<Record<InjuryStatus, string>>;
  requiredPrehabProtocolIds: Partial<Record<InjuryStatus, string[]>>; // every ID MUST exist in protocolos.json
  safetyMessage: Partial<Record<InjuryStatus, string>>;
  citations: CitationRef[];

  // --- v2 fields ---
  maxAcceptablePainScale0to10: number; // e.g. 0 for youth epiphysis, 2 for pulley, 3 for tendinopathy
  rule24hCheck: string;                // 24h pain return-to-baseline rule (Climbing Bible p. 534)
  deloadTrigger: string;               // explicit condition forcing immediate load cut / stop
  returnToClimbCriteria: string[];     // objective milestones before full return
}
```

---

## 4. `training/profile.json` (`ClimberProfileV2`)

Root JSON type: **Object** (`ClimberProfileV2`).

```ts
export type AgeCategory =
  | 'youth_under_16'
  | 'youth_16_18'
  | 'adult'
  | 'masters_50_plus';

export type BiologicalSex = 'female' | 'male' | 'unspecified';

export interface InjuryRecord {
  type: InjuryType;
  status: InjuryStatus;
  notes?: string;
}

export interface OutdoorTrip {
  name: string;
  startDate: string;          // YYYY-MM-DD
  endDate?: string;           // YYYY-MM-DD
  discipline?: Discipline;
  priority?: 'A' | 'B' | 'C';
}

export interface ExternalSportLoad {
  name: string;
  hoursPerWeek: number;
  intensity: 'low' | 'moderate' | 'high';
  notes?: string;
}

export interface ClimberProfileV2 {
  schemaVersion: 2;

  // --- v1 fields (all preserved) ---
  id: string;
  name: string;
  isTemplate?: boolean;
  routeScale: GradeScale;
  boulderScale: GradeScale;
  currentRouteGrade: string;
  currentBoulderGrade: string;
  goalType: GoalType;
  projectName?: string;
  projectTargetGrade?: string;
  projectStyle?: ProjectStyle;
  targetDate?: string;         // YYYY-MM-DD
  planWeeks: number;           // 6..20
  daysPerWeek: number;         // 2..6
  minutesPerSession: number;   // 45..180
  yearsClimbing: number;       // 0..50
  bodyWeightKg?: number;       // 30..150
  includeGeneralStrength: boolean;
  includeMobilityWork: boolean;
  equipment: EquipmentId[];
  injuries: InjuryRecord[];
  limiters: LimiterId[];

  // --- v2 fields (defaults applied when reading v1) ---
  ageYears?: number | null;    // null when user has not specified exact age
  ageCategory: AgeCategory;    // default: 'adult'
  sex: BiologicalSex;          // default: 'unspecified'
  primaryDiscipline: Discipline; // default derived from goalType ('sport_lead' | 'boulder' | ...)
  preferredDaysOfWeek: number[]; // 1=Mon .. 7=Sun
  outdoorCalendar: {
    typicalWeekendOutdoor: boolean;
    upcomingTrips: OutdoorTrip[];
  };
  externalLoad: {
    otherSports: ExternalSportLoad[];
    sleepHoursAvg: number;       // 4..12
    lifeStressLevel: 1 | 2 | 3 | 4 | 5;
  };
  mentalProfile: {
    fallComfortLevel: 1 | 2 | 3 | 4 | 5; // 1=high fear, 5=fully comfortable
    mainMentalLimiter: string;
  };
}
```

---

## 5. `training/benchmarks.json` (`BenchmarkEntryV2[]`)

Root JSON type: **Array** of `BenchmarkEntryV2`.

```ts
export type BenchmarkAxis =
  | 'fingers'
  | 'pull_strength'
  | 'endurance_pyramid'
  | 'power_rfd'
  | 'general_strength_core'
  | 'mobility_posture'
  | 'mental_tactics';

export type BenchmarkTestType =
  // v1 preserved (10)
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
  // v2 audited additions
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
  schemaVersion: 2;
  id: string;
  profileId: string;
  recordedAt: string;       // YYYY-MM-DD or ISO-8601
  testType: BenchmarkTestType;
  axis: BenchmarkAxis;      // NEW v2
  value: number;
  unit: string;
  notes?: string;
  protocolRefId?: string;   // optional protocol id from protocolos.json
}
```

---

## 6. `training/logs.json` (`SessionLogV2[]`)

Root JSON type: **Array** of `SessionLogV2`.

```ts
export interface LoggedBlockEntry {
  protocolId: string;
  title: string;
  completed: boolean;
  loadUsed?: string;
}

export interface SessionLogV2 {
  schemaVersion?: 2;         // optional on legacy reads, set to 2 on new writes
  id: string;
  planId: string;
  sessionId: string;         // default: 'free_session'
  sessionType: SessionType;  // default: 'climbing'
  weekNumber: number;        // >= 1
  loggedAt: string;          // YYYY-MM-DD or ISO-8601
  status: 'completed' | 'partial' | 'skipped';
  actualDurationMinutes: number; // 0..300
  rpe: number;               // 1..10
  srpeLoad?: number;         // actualDurationMinutes * rpe
  addedWeightKg?: number;    // -40..80
  edgeSizeMm?: number;       // 4..60
  completedSets?: number;    // 0..50
  strengthNotes?: string;
  mobilityMinutes?: number;  // 0..180
  fingerPain: number;        // 0..10 (default 0)
  elbowPain: number;         // 0..10 (default 0)
  shoulderPain: number;      // 0..10 (default 0)
  lowerBackKneePain?: number;// 0..10 (NEW v2, default 0)
  fatigueScore: number;      // 1..5 (default 3)
  notes?: string;

  // --- v2 monitoring & mobile unification fields ---
  sessionGrade?: SessionGradeId;       // House & Johnston A-F daily rating (pp. 95-96)
  pain24hFollowUp?: number;            // 0..10 pain at +24h (Climbing Bible p. 534)
  painBackToBaseline24h?: boolean;     // true if pain returned to baseline within 24h
  morningRhrBpm?: number;              // morning resting HR (House & Johnston pp. 94-95)
  sleepHoursLastNight?: number;        // 0..16
  highTendonLoad?: boolean;
  exerciseEntries?: LoggedBlockEntry[];
}
```

### Clinical Triggers on `logs.json` (shared across Dashboard, Mobile & Agent)
- **Pain > 2/10 (pulley) or > 3/10 (tendinopathy)** or `painBackToBaseline24h === false` -> trigger immediate deload / load modification (*Climbing Bible* p. 534).
- **Session Grade A–F**: `>2 consecutive 'C'` OR `'C' + 'D'` within 2 days -> mandatory fatigue evaluation / deload (*New Alpinism* p. 96).
- **Morning RHR**: `>10%` above baseline for `2+` consecutive days -> autonomic fatigue / illness alert (*New Alpinism* pp. 94–95).
- **ACWR (sRPE 7d / 28d)**: `<0.8` underload, `0.8–1.3` optimal, `1.3–1.5` caution, `>1.5` high risk (*Gabbett 2016*).

---

## 7. `training/plan.json` (`MacrocyclePlanV2`)

Root JSON type: **Object** (`MacrocyclePlanV2`). Fully backward-compatible with existing `training/plan.json`.

```ts
export interface SessionBlockV2 {
  protocolId: string;        // MUST match an `id` in biblioteca/protocolos.json
  name: string;
  domain: ProtocolDomain;
  category: ProtocolCategory;
  energySystem: string;
  durationMinutes: number;
  sets?: number;
  reps?: string;
  workSeconds?: number;
  restBetweenRepsSeconds?: number;
  restBetweenSetsSeconds?: number;
  intensityPrescription: string;
  addedWeightKg?: number;    // External added/assisted load in kg for weighted finger/pull blocks (negative = assisted)
  edgeSizeMm?: number;
  gripTypes: string[];
  targetGradeHint?: string;
  coachingCues: string[];
  citations: CitationRef[];  // min 1
  // v2 optional enrichments
  sessionPlacement?: SessionPlacement;
  stopCriterion?: string;
}

export interface PlannedSessionV2 {
  id: string;
  dayOfWeek: number;         // 1=Mon .. 7=Sun
  dayLabel: string;
  sessionType: SessionType;
  title: string;
  focus: string;
  durationMinutes: number;
  targetRpe: number;         // 1..10
  plannedLoad: number;       // durationMinutes * targetRpe
  highTendonLoad: boolean;
  warmupCues: string[];
  blocks: SessionBlockV2[];
  safetyNotes: string[];
}

export interface MicrocycleV2 {
  weekNumber: number;
  mesocycleId: string;
  isDeload: boolean;
  targetLoad: number;
  volumeMultiplier: number;
  intensityFocus: string;
  sessions: PlannedSessionV2[];
}

export interface MesocycleV2 {
  id: string;
  order: number;
  name: string;
  phaseType:
    | 'base_aerobic_skill'
    | 'max_strength'
    | 'power_pe'
    | 'peak_taper'
    | 'rehab_foundation';
  startWeek: number;
  endWeek: number;
  primaryFocus: string;
  description: string;
  citations: CitationRef[];
}

export interface AdaptationEntryV2 {
  id: string;
  appliedAt: string;
  flagId: string;
  summary: string;
  affectedWeeks: number[];
  citations: CitationRef[];
}

export interface MacrocyclePlanV2 {
  schemaVersion?: 2;         // optional on existing plans, set to 2 on newly generated plans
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
  mesocycles: MesocycleV2[];
  microcycles: MicrocycleV2[];
  modelCitations: CitationRef[];
  adaptationHistory: AdaptationEntryV2[];
}
```

---

## 8. Cross-File Integrity Invariants (Checked by CI / Agent Tooling)

1. Every `citations[].sourceId` in `protocolos.json`, `reglas_lesiones.json`, and `plan.json` MUST exist in `biblioteca/fuentes.json`.
2. Every `sourceBookIds[]` entry in `protocolos.json` MUST exist in `biblioteca/fuentes.json` with `kind === 'book'`.
3. Every ID inside `reglas_lesiones.json` (`forbiddenProtocolIds.*[]` and `requiredPrehabProtocolIds.*[]`) MUST exist in `biblioteca/protocolos.json`.
4. Every `protocolId` in `training/plan.json` (`microcycles[].sessions[].blocks[].protocolId`) MUST exist in `biblioteca/protocolos.json`.
5. Every `contraindicatedInjuries[]` entry in `protocolos.json` and `injuries[].type` in `profile.json` MUST be a key in `biblioteca/reglas_lesiones.json`.
6. `training/logs.json`, `training/benchmarks.json`, `training/sends.json`, and `training/checkins.json` always keep a JSON array root (`[]`) for zero-friction append/filter compatibility.

---

## 9. v2.1 Living Coach & Sync Contract (`bundleVersion: "2.1"`)

Extends v2 with backward-compatible send tracking (1-2-4-8 pyramid diagnostics), structured weekly check-ins (including optional COROS biometric summaries and 3-clip technical video review metadata), an idempotent cross-device sync bundle (`coach-sync-bundle.json`), and deterministic progression rules shared across CLI, Dashboard, Mobile App, and Coaching Agent.

### 9.1 `training/sends.json` (`ClimbingSendEntry[]`)

Root JSON type: **Array** of `ClimbingSendEntry` (initialized as `[]`).

```ts
export type SendDiscipline = 'route' | 'boulder';

export type SendStyle = 'onsight' | 'flash' | 'redpoint' | 'repeat';

export type TerrainStyle = 'slab' | 'vertical' | 'overhang' | 'dynamic' | 'mixed';

export interface ClimbingSendEntry {
  id: string;
  date: string;                 // YYYY-MM-DD
  discipline: SendDiscipline;   // 'route' | 'boulder'
  grade: string;                // e.g. '7a+', '6C+', '5.12a', 'V6'
  style: SendStyle;             // 'onsight' | 'flash' | 'redpoint' | 'repeat'
  terrainStyle?: TerrainStyle;  // 'slab' | 'vertical' | 'overhang' | 'dynamic' | 'mixed'
  routeName?: string;
  cragOrGym?: string;
  attempts?: number;            // >= 1 (1 for onsight/flash)
  notes?: string;
}
```

### 9.2 `training/checkins.json` (`WeeklyCheckIn[]`)

Root JSON type: **Array** of `WeeklyCheckIn` (initialized as `[]`).

```ts
export interface CheckInVideoClip {
  label: string;
  clipType: 'warmup' | 'onsight' | 'project';
  pathOrUrl: string;
  focusQuestion?: string;
}

export interface CorosMetricsSummary {
  avgSleepHours?: number;
  avgOvernightHrvMs?: number;
  restingHrBpm?: number;
  trainingLoadScore?: number;
  recoveryPct?: number;
  externalActivitiesSummary?: string;
}

export interface WeeklyCheckIn {
  id: string;
  weekNumber: number;           // >= 1
  recordedAt: string;           // ISO-8601 or YYYY-MM-DD
  overallGradeAF: SessionGradeId; // 'A' | 'B' | 'C' | 'D' | 'F'
  adherencePct?: number;        // 0..100
  sleepAvgHours?: number;       // 0..16
  stressLevel1to5?: number;     // 1..5
  skinCondition1to5?: number;   // 1..5
  persistentPainNotes?: string;
  pain24hIssues?: boolean;
  keySendOrCrux?: string;
  outdoorOrExternalNotes?: string;
  videoClips?: CheckInVideoClip[];
  corosMetrics?: CorosMetricsSummary;
  coachActionsApplied?: string[];
}
```

### 9.3 `coach-sync-bundle.json` (`CoachSyncBundleV2`)

Portable JSON exchange envelope produced and consumed by `scripts/sync_coach_bundle.py`, the local Dashboard, and the Mobile App.

```ts
export interface CoachSyncBundleV2 {
  schemaVersion: 2;
  bundleVersion: '2.1';
  exportedAt: string;           // ISO-8601 UTC timestamp
  source: 'mobile-app' | 'dashboard' | 'cli';
  profile?: ClimberProfileV2;
  benchmarks?: BenchmarkEntryV2[];
  plan?: MacrocyclePlanV2;
  logs: SessionLogV2[];
  sends: ClimbingSendEntry[];
  checkins: WeeklyCheckIn[];
}
```

#### Idempotent Merge Contract
Every importer (`scripts/sync_coach_bundle.py import`, Dashboard, Mobile App) MUST obey these merge invariants:
1. **Deduplication key:** Match records by `id` (trimmed non-empty string). If `id` is missing, fall back to a deterministic composite key:
   - `logs`: `(planId, sessionId, weekNumber, loggedAt, status, actualDurationMinutes, rpe)`
   - `sends`: `(date, discipline, grade, style, routeName, cragOrGym)`
   - `checkins`: `(weekNumber, recordedAt, overallGradeAF)`
   - `benchmarks`: `(profileId, recordedAt, testType, value)`
2. **Collision resolution:** Compare record timestamps (`recordedAt` → `loggedAt` → `date`). Newest timestamp wins. If two records are structurally identical, mark as `unchanged` (ensuring strict idempotency on repeated imports). Never overwrite a strictly newer record with an older one.
3. **Zero silent data loss:** Existing local records absent from an incoming bundle MUST be preserved untouched — an import is strictly additive/updating, never truncating.
4. **Profile & Plan protection:** `training/profile.json` and `training/plan.json` are NOT overwritten during a standard data import unless explicitly requested (`--apply-profile` / `--apply-plan`).

### 9.4 Deterministic Session-to-Session Progression Rules

Shared progression logic used by `scripts/sync_coach_bundle.py progression-report`, Dashboard, Mobile App, and Phase 6 Coaching reviews (grounded in `book_01_climbing_bible_technical` p. 534, `book_02_beastmaking` pp. 105–131, `book_04_science_of_climbing` pp. 31–32, 94, 139–155, and `book_07_new_alpinism` pp. 94–96, 267–277):

| Condition (Evaluated in Priority Order) | Action | Concrete Load / Volume Adjustment | Clinical / Methodological Basis |
| :--- | :--- | :--- | :--- |
| **1. Deload / Load Cut** | `DELOAD` | **`-2.5 kg` / `-10%` load / `-1` set** (or drop `highTendonLoad` if pain `≥4/10` or pulley rule active) | Any joint pain `≥3/10` (`fingerPain`, `elbowPain`, `shoulderPain`, `lowerBackKneePain`, or `pain24hFollowUp ≥ 3`), OR `painBackToBaseline24h === false`, OR `sessionGrade` in `('D', 'F')`, OR weekly check-in `overallGradeAF` in `('D', 'F')` / `pain24hIssues === true` (`book_01` p. 534; `book_07` pp. 95–96). |
| **2. Technical Overshoot Cap** | `HOLD_TRIM` | **Hold load, trim `-1` set** (restore `VL20` / `RIR 2–3`) | `rpe > 9.5` (approaching muscular or form failure) with pain `≤2/10`; preserves neural quality and tendon safety (`book_04` pp. 31–32, 94; `book_07` pp. 267–277). |
| **3. Consolidate** | `HOLD` | **Hold load & sets steady**, refine crisp execution (`±15°` finger angle / clean tempo) | `rpe` in `9.0–9.5`, OR `maxPain === 2`, OR `status === 'partial'`, OR `sessionGrade === 'C'` (`book_02` pp. 105, 130–131; `book_04`). |
| **4. Progress** | `PROGRESS` | **Fingers (`finger_max`/`finger_pe`):** `+1–2 kg` added weight<br>**Gym pull/strength (`pull_max`/`general_strength`/`core`):** `+2.5 kg` (keep `VL20` / `RIR 2–3`)<br>**Wall climbing (`power_boulder`/`endurance_aerobic`/`power_endurance`):** `+1` subgrade / denser problem<br>**Technique/Mobility:** increase wall angle, hold subtlety, or ROM control | `status === 'completed'` (and prescribed sets completed), `rpe <= 8.5`, `maxPain <= 1`, `painBackToBaseline24h !== false`, and `sessionGrade` not in `('C', 'D', 'F')` (`book_01`, `book_02`, `book_04`, `book_07`). |

### 9.5 1-2-4-8 Pyramid & Style Diagnostic Rules

Grounded in *The Self-Coached Climber* (`book_08_self_coached_climber` pp. 295–298, 304–306) and *The Rock Warrior's Way* (`book_06_rock_warriors_way`):

1. **1-2-4-8 Base Structure (rolling 12 months, per discipline):**
   - Tiers relative to highest grade sent (`peak`): `1 × peak`, `2 × (peak-1)`, `4 × (peak-2)`, `8 × (peak-3)`.
   - **Steep / Gapped pyramid** (missing base slots or zero-count intermediate tier, e.g. `1-1-2-3` or `1-0-2-8`): insufficient consolidation → **do NOT push peak grade**; backfill `peak-2` and `peak-3` volume first.
   - **Flat pyramid + low attempts** (base full, avg attempts on upper tiers `≤8–10`): consolidated → **ready to step up `+1` subgrade** and project a new peak.
   - **Flat pyramid + high attempts** (base full, avg attempts `>8–10`): plateau → diagnose hidden style, endurance, or mental limiters rather than repeating the same grade.
2. **Onsight vs. Redpoint Gap (`book_06_rock_warriors_way`, `book_08` pp. 304–306):**
   - Balanced benchmark: `2–3` French/YDS subgrades (routes) or `1–2` Font/V grades (boulder).
   - **Wide gap (`≥4` route subgrades / `≥3` boulder grades):** route-reading, pacing, hesitation, or fall-fear bottleneck → prioritize `drill_redpoint_onsight_tactics`, `mental_visualization_dual_mode`, `mental_progressive_falling`, and `mental_rock_warrior_7_steps`.
   - **Narrow gap (`≤1` subgrade) with minimal redpoint attempts:** under-projecting → add structured redpoint projecting and limit bouldering blocks.
3. **Terrain Style Asymmetry (`slab`, `vertical`, `overhang`, `dynamic`):**
   - Flag any style with `<10%` share (or `0` sends when `total ≥ 5`) as an avoidance blind spot, and any style `>60%` as over-specialization; route directly to targeted `query_coach_kb.py` technique/strength queries.

---

## 10. Annual Layer (`training/annual_plan.json` — `AnnualPlanV2`)

Provides a 12-month (52-week) multi-peak season calendar chaining macrocycles (`M1..M4`) without altering each macrocycle's temporal or physiological limits (`startDate`, `endDate`, `totalWeeks`, `maxConsecutivePeakPeWeeks <= 3`, `minHighTendonRestHours >= 48`, finger load `<= +60% BW / 50 kg`, pull load `<= +75% BW / 60 kg`). Grounded in Consuegra (`book_04` pp. 236–252), Mobråten & Christophersen (`book_01` pp. 594–613, 642), House & Johnston (`book_07` pp. 76–82, 294–324), Hörst (`book_05` pp. 229, 386–387, 454–460), López-Rivera (`lopez_rivera_2022`), and Giles (`giles_2021`).

- `goals[]`: Priority `A`/`B`/`C` goals with `targetDate`, `discipline`, `targetGrade`, `location`.
- `phases[]`: Contiguous macro-phases (`transition`, `base_accumulation`, `strength_power`, `specific_pe`, `peak_taper`) across 52 weeks.
- `deloadWeeks[]`: Explicit 3:1 deloads, pre-peak tapers (`41–60%` volume cut), and closing transition/re-test weeks.
- `macrocycles[]`: Chained macrocycles with immutable `limits`, 5-axis `retestBattery[]`, and `closingEvaluation` populated on close-out (`POST /api/annual-plan/macrocycles/:id/close`), which saves new measurements to `training/benchmarks.json` and recalibrates the next macrocycle's `targetLimiters` and `focus` while strictly preserving all macrocycle limits.


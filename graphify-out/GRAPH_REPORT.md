# Graph Report - Entrenar Escalada - copia  (2026-12-02)

## Corpus Check
- Large corpus: 179 files · ~1,090,747 words. Semantic extraction will be expensive (many Claude tokens). Consider running on a subfolder.

## Summary
- 819 nodes · 1847 edges · 45 communities (34 shown, 11 thin omitted)
- Extraction: 98% EXTRACTED · 2% INFERRED · 0% AMBIGUOUS · INFERRED: 38 edges (avg confidence: 0.87)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- Dashboard Backend & Analytics
- 12-Week Climbing Macrocycle Plan
- Catalog, Body Map & Guidance UI
- Dashboard Package Dependencies
- Mobile App Package Dependencies
- Physiological Plan Engine & Tests
- Exercise Library Generator Modules
- Load Calculator & Benchmarks
- Mobile App State & Logbook
- Dashboard Schemas & Profile
- Mobile App Handlers & Guide
- Interval Timer & Audio Haptics
- Grade Conversion & Area Metrics
- Exercise Catalog Validator Script
- Dashboard React UI Views
- Mobile App TypeScript Config
- Dashboard API & Markdown Export
- Routine Modal & Session Controls
- Dashboard TypeScript Config
- Crimpd Library & Assessment Tests
- Dashboard Library & Session Drawer
- Workspace Root Scripts
- Android Capacitor Java Tests
- Crimpd Routines & Shared Types
- Mental Training & Self-Coached Books
- Climbing Bible Technical & Practical
- Periodization, Taper & Beastmaking
- Custom Multi-Week Plan Assistant
- Coach Rules & App Entrypoints
- PDF Book Extraction Script
- Physiology Guardrails & Rehab Science
- Biomechanical Exercise Diagrams
- Horst Protocols & Daily Mobility
- Body Map SVG Interaction Handlers
- Hangboard & Finger RFD Research
- VBT Strength & Aerobic Alpinism
- Android MainActivity Bridge

## God Nodes (most connected - your core abstractions)
1. `App()` - 29 edges
2. `ExerciseItem` - 29 edges
3. `SessionView()` - 25 edges
4. `computeExerciseLoad()` - 20 edges
5. `UserBenchmarksState` - 17 edges
6. `TimerPreset` - 16 edges
7. `ExerciseDetailModal()` - 15 edges
8. `compilerOptions` - 15 edges
9. `book_04_science_of_climbing` - 15 edges
10. `createApp()` - 14 edges

## Surprising Connections (you probably didn't know these)
- `Strict Physiological Guardrails` --references--> `Standardized Warm-Up & >100-Move Ramp`  [INFERRED]
  .agent/rules/climbing-coach.md → biblioteca/libros/book_03_climbing_bible_practical.md
- `Dashboard HTML Entrypoint (Cuaderno Técnico de Entrenamiento)` --semantically_similar_to--> `Mobile App HTML Entrypoint (Atlas Escalada)`  [INFERRED] [semantically similar]
  dashboard/index.html → mobile-app/index.html
- `Strict Physiological Guardrails` --references--> `Hangboard Prerequisites, RFD & Campus Physiology`  [INFERRED]
  .agent/rules/climbing-coach.md → biblioteca/libros/book_04_science_of_climbing.md
- `Strict Physiological Guardrails` --references--> `mTOR vs. AMPK Concurrent Training Interference`  [INFERRED]
  .agent/rules/climbing-coach.md → biblioteca/libros/book_04_science_of_climbing.md
- `Strict Physiological Guardrails` --references--> `Autogenic Inhibition, Dynamic Warm-Up & PNF Stretching`  [INFERRED]
  .agent/rules/climbing-coach.md → biblioteca/libros/book_04_science_of_climbing.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Eight-Book Climbing Knowledge Base Curriculum** — biblioteca_guia_lectura_four_block_curriculum, biblioteca_libros_book_01_climbing_bible_technical_book, biblioteca_libros_book_02_beastmaking_book, biblioteca_libros_book_03_climbing_bible_practical_book, biblioteca_libros_book_04_science_of_climbing_book, biblioteca_libros_book_05_training_for_climbing_book, biblioteca_libros_book_06_rock_warriors_way_book, biblioteca_libros_book_07_new_alpinism_book, biblioteca_libros_book_08_self_coached_climber_book [EXTRACTED 1.00]
- **Physiological Safety & Anti-Interference Guardrails** — agent_rules_climbing_coach_physiological_rules, biblioteca_libros_book_01_climbing_bible_technical_mobility_flexibility, biblioteca_libros_book_02_beastmaking_tendon_adaptation_rule, biblioteca_libros_book_04_science_of_climbing_mtor_ampk_interference, biblioteca_libros_book_04_science_of_climbing_pnf_autogenic_inhibition, biblioteca_libros_book_05_training_for_climbing_smr_mobility_sequence, biblioteca_libros_book_08_self_coached_climber_session_ordering [INFERRED 0.95]
- **Cross-Author Tapering Consensus (40-60% Volume Cut, Constant Intensity)** — biblioteca_libros_book_01_climbing_bible_technical_periodization_tapering, biblioteca_libros_book_02_beastmaking_tapering, biblioteca_libros_book_04_science_of_climbing_atr_periodization_tapering, biblioteca_libros_book_05_training_for_climbing_periodization_4321_dup, biblioteca_libros_book_07_new_alpinism_aerobic_zones_periodization [INFERRED 0.85]
- **ATR Block-Conjugate 4-Mesocycle & Deload Progression** — training_plan_meso1_accumulation, training_plan_meso2_transformation1, training_plan_meso3_transformation2, training_plan_meso4_realization, training_plan_deload_weeks [EXTRACTED 1.00]
- **Tuesday Off-Wall Gym, Prehab & PNF Mobility Day (48h Tendon Buffer)** — training_plan_tendon_48h_rule, training_plan_vl20_rir_rule, training_plan_proto_general_strength, training_plan_proto_max_strength_gym, training_plan_proto_weighted_pullups, training_plan_proto_functional_core, training_plan_proto_scapular_prehab, training_plan_proto_hip_mobility, training_plan_proto_thoracic_pnf [EXTRACTED 1.00]
- **RFD & Dynamic Power to 7b Lead Transfer Pathway** — training_plan_limiters_and_strengths, training_plan_proto_boulder_pyramids, training_plan_proto_campus_board, training_plan_proto_limit_bouldering, training_plan_proto_system_board, training_plan_proto_4x4_boulder, training_plan_proto_lead_series [INFERRED 0.85]

## Communities (45 total, 11 thin omitted)

### Community 0 - "Dashboard Backend & Analytics"
Cohesion: 0.07
Nodes (55): clampScore(), computeSixAreaProfile(), computeTrainingAnalytics(), latestBenchmark(), blockFrom(), buildPlan(), { protocolos }, exportCoachingBrief() (+47 more)

### Community 1 - "12-Week Climbing Macrocycle Plan"
Cohesion: 0.08
Nodes (49): Climber Profile (Advanced, 7a Lead / 6B+ Boulder -> 7b All-Styles), Deload & Tapering Microcycles (Weeks 4, 8, 11, 12; Vol x0.5-0.65), External Activities: Ski Mountaineering & Bicycle Commuting (Fri-Sun Finger Deload), 12-Week Climbing Macrocycle Plan (7b All-Styles, Mon-Thu), Mesocycle 1: Accumulation — Footwork, Reading & Dynamic Boulder Transition (Weeks 1-4), Mesocycle 2: Transformation I — Explosive Strength (RFD), Dynos & Max Strength (Weeks 5-8), Mesocycle 3: Transformation II — Power-Endurance (7b) & Dynamic Lead Transfer (Weeks 9-10), Mesocycle 4: Realization & Tapering — 7b All-Styles Consolidation (Weeks 11-12) (+41 more)

### Community 2 - "Catalog, Body Map & Guidance UI"
Cohesion: 0.07
Nodes (43): BodyMapSvg(), DisplayProps, FilterProps, Props, CatalogView(), matchesCoreFilters(), ScopeMode, ExerciseDetailModal() (+35 more)

### Community 3 - "Dashboard Package Dependencies"
Cohesion: 0.06
Nodes (49): dependencies, cors@^2.8.5, express@^5.1.0, lucide-react@^0.483.0, react@^19.1.0, react-dom@^19.1.0, recharts@^2.15.2, zod@^3.24.2 (+41 more)

### Community 4 - "Mobile App Package Dependencies"
Cohesion: 0.05
Nodes (46): dependencies, @capacitor/core@^6.2.4, @capacitor/haptics@^6.0.3, @capacitor/status-bar@^6.0.3, lucide-react@^0.483.0, react@^19.1.0, react-dom@^19.1.0, devDependencies (+38 more)

### Community 5 - "Physiological Plan Engine & Tests"
Cohesion: 0.11
Nodes (37): PlanSubTab, createMacrocycleFromTemplate(), estimateSessionDurationMinutes(), getPhysiologicalPriority(), isStaticOrPostMobility(), isWarmupOrDynamicActivation(), makeId(), sortSessionPhysiologically() (+29 more)

### Community 6 - "Exercise Library Generator Modules"
Cohesion: 0.10
Nodes (28): GYM_PULL, GYM_PUSH_ANTAGONIST, GYM_LEGS_POSTERIOR, CORE_TENSION, FINGER_STRENGTH, POWER_RFD, ENDURANCE, FOOTWORK (+20 more)

### Community 7 - "Load Calculator & Benchmarks"
Cohesion: 0.08
Nodes (32): UnlockedPlanTemplate, CATEGORY_THEMES, CategoryTheme, ENV_BADGES, EQUIPMENT_LABELS, computeExerciseLoad(), estimateBrzycki1RM(), FONT_GRADES (+24 more)

### Community 8 - "Mobile App State & Logbook"
Cohesion: 0.14
Nodes (24): DEFAULT_TIMER_PRESET, initMacrocyclePlans(), MainTab, readStorage(), STORAGE_KEYS, formatShortDate(), LogbookView(), LogSubTab (+16 more)

### Community 9 - "Dashboard Schemas & Profile"
Cohesion: 0.08
Nodes (26): AdaptationEntry, AdaptationEntrySchema, BenchmarkTestTypeSchema, CitationRefSchema, ClimberTierSchema, Equipment, EquipmentSchema, GoalType (+18 more)

### Community 10 - "Mobile App Handlers & Guide"
Cohesion: 0.09
Nodes (14): App(), handleCreatePlan(), handleInsertCustomPlan(), handleStartRoutine(), handleStartSessionTimer(), handleToggleSessionFromCatalog(), toggleExerciseInSession(), GUIDE_SECTIONS (+6 more)

### Community 11 - "Interval Timer & Audio Haptics"
Cohesion: 0.17
Nodes (23): formatClock(), QUICK_TIMER_PRESETS, QuickTimerDrawer(), applyQuickPreset(), handleAdvancePhase(), resetIntervals(), startQuickRest(), updateCustomField() (+15 more)

### Community 12 - "Grade Conversion & Area Metrics"
Cohesion: 0.14
Nodes (17): BENCHMARK_META, convertGrade(), getGradeOptions(), GRADE_TABLE, GradeRow, indexToGrade(), AreaScore, BenchmarkEntry (+9 more)

### Community 13 - "Exercise Catalog Validator Script"
Cohesion: 0.09
Nodes (21): BIB, byCategory, byOrigin, byPhase, __dirname, ejercicios, errors, fuentes (+13 more)

### Community 14 - "Dashboard React UI Views"
Cohesion: 0.15
Nodes (6): App(), Tab, LibraryView(), LogView(), PlanView(), ProfileView()

### Community 15 - "Mobile App TypeScript Config"
Cohesion: 0.12
Nodes (16): compilerOptions, allowImportingTsExtensions, isolatedModules, jsx, lib, module, moduleResolution, noEmit (+8 more)

### Community 16 - "Dashboard API & Markdown Export"
Cohesion: 0.32
Nodes (11): SESSION_TYPE_LABELS, ClimberProfile, MacrocyclePlan, PlannedSession, SessionLog, SessionType, api, AppStateResponse (+3 more)

### Community 17 - "Routine Modal & Session Controls"
Cohesion: 0.20
Nodes (11): RoutineDetailModal(), buildTimerQueue(), SessionView(), handleAddEmptySession(), handleAddReadySession(), handleLaunchSessionTimer(), moveExercise(), toggleCompletedExercise() (+3 more)

### Community 18 - "Dashboard TypeScript Config"
Cohesion: 0.14
Nodes (13): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, jsx, lib, module, moduleResolution, noEmit (+5 more)

### Community 19 - "Crimpd Library & Assessment Tests"
Cohesion: 0.19
Nodes (11): AssessmentTestDef, CRIMPD_PILLARS, CrimpdPillarDef, CrimpdPillarId, CrimpdRoutineCategoryMeta, makeCustomPlan(), makePlanId(), UNLOCKED_ASSESSMENT_TESTS (+3 more)

### Community 20 - "Dashboard Library & Session Drawer"
Cohesion: 0.19
Nodes (7): LibraryResponse, EXTRA_BOOKS, Props, READING_ORDER, DOMAIN_BADGE, Props, SessionDrawer()

### Community 21 - "Workspace Root Scripts"
Cohesion: 0.15
Nodes (12): name, private, scripts, build, dev, mobile:apk, mobile:build, mobile:dev (+4 more)

### Community 23 - "Crimpd Routines & Shared Types"
Cohesion: 0.24
Nodes (11): Props, Props, DAYS, Props, ROLE_STYLES, CRIMPD_ROUTINE_CATEGORIES, CrimpdRoutineDef, CrimpdRoutineStepRole (+3 more)

### Community 24 - "Mental Training & Self-Coached Books"
Cohesion: 0.20
Nodes (11): Four-Block Reading Progression (8 Core Books), Recommended Reading Guide for Climbing Plan Design, Recommended Supplementary Literature (8 Additional Books), The Rock Warrior's Way, Deliberate Breathing & Soft-Eyes Focus, Crux Commitment Drills & Objective Risk Assessment, 3-Stage Progressive Fall Practice, The Self-Coached Climber (+3 more)

### Community 25 - "Climbing Bible Technical & Practical"
Cohesion: 0.25
Nodes (9): The Climbing Bible (Technical), 5-Level Pump Scale, Endurance & Power-Endurance, Off-the-Wall General Strength & Antagonists, Load Tracking, A2/A4 Pulley & Elbow Rehabilitation, The Climbing Bible: Practical Exercises, Practical Hangboard, Lock-Off & Pulling Catalog, Practical Wall Strength, Power & RIR <= 5 Dosage, Standardized Warm-Up & >100-Move Ramp (+1 more)

### Community 26 - "Periodization, Taper & Beastmaking"
Cohesion: 0.22
Nodes (9): Linear-Conjugated Periodization (80/20) & 2-Week Taper, Pulling Cycles & Steep-Wall/Bar Core Tension, Board Climbing & Campus/Footless Prerequisites, Beastmaking, Beastmaking Hangboard Protocols, Beastmaking 2-Week Taper, Tendon Adaptation, ±15° Grip Rule & 10-Session Consolidation, ATR Block Periodization & Evidence-Based Tapering (+1 more)

### Community 27 - "Custom Multi-Week Plan Assistant"
Cohesion: 0.31
Nodes (9): handleGenerateGuided(), filterSafeIds(), generateCustomMultiWeekPlan(), buildPhaseSessions(), makeSes(), mkMeso(), trimByDuration(), generateGuidedWeeklyRoutine() (+1 more)

### Community 28 - "Coach Rules & App Entrypoints"
Cohesion: 0.25
Nodes (8): Holistic Training Balance & Zero-Gamification Tone, Plan Synchronization & Scientific Traceability, Climbing Coach & Evidence-Based Training Rule, Single Source of Truth (training/ and biblioteca/), Dashboard HTML Entrypoint (Cuaderno Técnico de Entrenamiento), Dashboard React Entry Script (/src/main.tsx), Mobile App HTML Entrypoint (Atlas Escalada), Mobile App React Entry Script (/src/main.tsx)

### Community 29 - "PDF Book Extraction Script"
Cohesion: 0.46
Nodes (3): extract_book(), find_pdf(), main()

### Community 30 - "Physiology Guardrails & Rehab Science"
Cohesion: 0.33
Nodes (7): Strict Physiological Guardrails, Hip, Shoulder & Thoracic Mobility Timing, The Science of Climbing Training, Lateral Epicondylitis Eccentric Loading Protocol, mTOR vs. AMPK Concurrent Training Interference, Autogenic Inhibition, Dynamic Warm-Up & PNF Stretching, VBT Pulling, Posterior Chain & Climber's Back Rebalancing

### Community 31 - "Biomechanical Exercise Diagrams"
Cohesion: 0.43
Nodes (6): ArrowDefs(), ExerciseDiagram(), Props, renderDiagramSvg(), TITLES, DiagramType

### Community 32 - "Horst Protocols & Daily Mobility"
Cohesion: 0.33
Nodes (6): 10 Daily Stretches & Hand/Wrist/Shoulder Maintenance, ARC, Threshold & 4x4 Bouldering Protocols, Training for Climbing (3rd ed.), 4-3-2-1, 3-2-1 & In-Season DUP Periodization, SMR (Self-Myofascial Release) & Daily Mobility, Stabilizers & Antagonists Routine (2x/Week)

### Community 35 - "Hangboard & Finger RFD Research"
Cohesion: 0.40
Nodes (5): Eva López MAW-MED Fingerboard Study, Half-Crimp & Hangboard Strength Protocols, Hangboard Prerequisites, RFD & Campus Physiology, Levernier & Laffaye Single-Arm RFD Hangboard Study, Hörst Hangboard, Campus, G-Tox & 10mm/20mm Benchmarks

### Community 36 - "VBT Strength & Aerobic Alpinism"
Cohesion: 0.40
Nodes (5): VL20 Velocity Loss & Non-Failure Strength, Heart-Rate Zones (Z1-Z5), Base Periodization & Muscular Endurance, Training for the New Alpinism, AeT/HRmax Tests & Overtraining Monitoring (A-F Scale), Non-Failure Max Strength (85-90% 1RM) & Integrated Mobility

## Ambiguous Edges - Review These
- `2-Week Cap on Anaerobic Lactic Phase (Weeks 9-10)` → `Series de Vias / Circuitos Lacticos (Onsight 6c-7a / Quality 7a+-7b / 1x4 / Redpoint 7b)`  [AMBIGUOUS]
  training/plan.md · relation: conceptually_related_to
- `Deload & Tapering Microcycles (Weeks 4, 8, 11, 12; Vol x0.5-0.65)` → `Series de Vias / Circuitos Lacticos (Onsight 6c-7a / Quality 7a+-7b / 1x4 / Redpoint 7b)`  [AMBIGUOUS]
  training/plan.md · relation: references

## Knowledge Gaps
- **20 isolated node(s):** `Single Source of Truth (training/ and biblioteca/)`, `Holistic Training Balance & Zero-Gamification Tone`, `Recommended Supplementary Literature (8 Additional Books)`, `Tendon Adaptation, ±15° Grip Rule & 10-Session Consolidation`, `Board Climbing & Campus/Footless Prerequisites` (+15 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 267 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **11 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `recharts` connect `Dashboard Package Dependencies` to `Grade Conversion & Area Metrics`?**
  _High betweenness centrality (0.044) - this node is a cross-community bridge._
- **What connects `Single Source of Truth (training/ and biblioteca/)`, `Holistic Training Balance & Zero-Gamification Tone`, `Recommended Supplementary Literature (8 Additional Books)` to the rest of the system?**
  _20 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Dashboard Backend & Analytics` be split into smaller, more focused modules?**
  _Cohesion score 0.0733162830349531 - nodes in this community are weakly interconnected._
- **Why does `@capacitor/core` connect `Mobile App Package Dependencies` to `Interval Timer & Audio Haptics`?**
  _High betweenness centrality (0.037) - this node is a cross-community bridge._
- **Should `12-Week Climbing Macrocycle Plan` be split into smaller, more focused modules?**
  _Cohesion score 0.08441558441558442 - nodes in this community are weakly interconnected._

### Low-confidence Hints
_AMBIGUOUS edges — the extractor was unsure. Verify before acting on these._

- **What is the exact relationship between `2-Week Cap on Anaerobic Lactic Phase (Weeks 9-10)` and `Series de Vias / Circuitos Lacticos (Onsight 6c-7a / Quality 7a+-7b / 1x4 / Redpoint 7b)`?**
  _Edge tagged AMBIGUOUS (relation: conceptually_related_to) - confidence is low._
- **What is the exact relationship between `Deload & Tapering Microcycles (Weeks 4, 8, 11, 12; Vol x0.5-0.65)` and `Series de Vias / Circuitos Lacticos (Onsight 6c-7a / Quality 7a+-7b / 1x4 / Redpoint 7b)`?**
  _Edge tagged AMBIGUOUS (relation: references) - confidence is low._
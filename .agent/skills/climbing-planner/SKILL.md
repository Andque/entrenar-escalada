---
name: climbing-planner
description: End-to-end evidence-based climbing training planner, diagnostic coach, and live weekly adjuster using the 3-layer audited knowledge base (8 climbing manuals + 13 studies), query_coach_kb.py CLI, and mandatory validar_plan.py physiological/clinical gate. Use whenever designing, reviewing, regenerating, or adjusting a climbing training plan or running a 5-axis climber assessment.
---

# Climbing Planner — 6-Phase Evidence-Based Coaching Workflow

Operates on **any climber profile** (novice to elite; youth `<16`, adult, female, masters `>50`; boulder, sport lead, trad/multipitch, alpine, competition; healthy or injured) strictly grounded in the audited 3-layer KB.

> **Context Discipline Rule:** NEVER load all 8 manuals (`biblioteca/libros/book_01..08.md`, ~1.5 MB) into context. Always query Layer 2 & Layer 3 via `scripts/query_coach_kb.py` and pull verbatim Layer 1 protocol slices only via `query_coach_kb.py show <canonicalId>`.

All commands use the project venv Python:
```powershell
.\.venv\Scripts\python.exe scripts/build_coach_context.py [--profile training/profile.json] [--benchmarks training/benchmarks.json] [--logs training/logs.json] [--sends training/sends.json] [--checkins training/checkins.json] [--format json|markdown] [--out <path>]
.\.venv\Scripts\python.exe scripts/query_coach_kb.py <subcommand> [flags]
.\.venv\Scripts\python.exe scripts/validar_plan.py [--plan training/plan.json] [--profile training/profile.json] [--logs training/logs.json]
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py <export|import|pyramid-report|progression-report> [flags]
```

---

## Phase 1 — Structured Intake & Clinical Traffic Light

1. **Build the deterministic Context Packet first** (prevents LLM math errors on `% BW` / `% MVC` loads, surfaces the Clinical Traffic Light, log telemetry, eligible 4-pillar protocols, and applicable KB rules in one compact ~3–6 KB packet):
   ```powershell
   .\.venv\Scripts\python.exe scripts/build_coach_context.py --format markdown
   ```
   (Use `--format json` when programmatic inspection is needed, or pass explicit `--profile` / `--benchmarks` / `--logs` / `--sends` / `--checkins` paths.)
   Also read current raw state (`training/profile.json`, `training/benchmarks.json`, `training/logs.json`, and `training/plan.json` if active) when editing or auditing fields directly.
2. **Collect / verify missing v2 profile fields** (see `biblioteca/schemas/unified_schema.md` §4):
   - **Grades & tier:** `currentRouteGrade`, `currentBoulderGrade`, `yearsClimbing`, `primaryDiscipline`, `goalType`, `projectStyle`, `targetDate`.
   - **Demographics & safety gates:** `ageYears`, `ageCategory` (`youth_under_16` | `youth_16_18` | `adult` | `masters_50_plus`), `sex`, `bodyWeightKg`.
   - **Schedule & calendar:** `planWeeks` (6–20), `daysPerWeek` (2–6), `minutesPerSession`, `preferredDaysOfWeek`, `outdoorCalendar` (`typicalWeekendOutdoor`, `upcomingTrips[]`), `equipment[]`.
   - **External load & recovery:** `externalLoad.otherSports[]` (cycling, running, ski touring, hiking), `sleepHoursAvg`, `lifeStressLevel` (1–5), `mentalProfile` (`fallComfortLevel`, `mainMentalLimiter`).
   - **Injuries & pain:** `injuries[]` (`type`, `status`: `active` | `recovering` | `history`).
3. **Apply the Clinical Traffic Light** (`biblioteca/motor/arbol_decision.md` §1.3):
   - **RED (medical stop):** acute finger pop/bowstringing, PIP pain/swelling in `<18` years, shoulder night pain/catching (SLAP red flag), knee locking, or fever/illness → **block normal plan** and recommend medical/physio evaluation.
   - **AMBER (active/recovering injury or pain `>=4/10` or failed 24h rule):** inspect exact clinical constraints before selecting any protocol:
     ```powershell
     .\.venv\Scripts\python.exe scripts/query_coach_kb.py injuries --type <injuryType>
     ```
     Switch to `rehab_foundation` or injury-filtered plan and mandate all `requiredPrehabProtocolIds`.
   - **GREEN (healthy or cleared `history`):** proceed to Phase 2 while retaining history maintenance prehab.
4. **Apply mandatory population filters** (`arbol_decision.md` §1.1):
   - **Youth `<16`:** ZERO `campus`, ZERO `MAW/MED`/weighted hangboard, ZERO full crimp, ZERO caloric deficit. Always pass `--age-under-16` to `query_coach_kb.py protocols`.
   - **Masters `>50`:** mandatory `>=30 min` warmup; avoid campus, 1-arm hangs, and consecutive intense days.
   - **Female athletes:** prioritize max strength; note menstrual phase optimization and RED-S / energy deficit screening.

---

## Phase 2 — 5-Axis Diagnostic Assessment & Bottleneck Ranking

1. Query the 26 audited tests in `biblioteca/motor/tests_benchmarks.json` by axis without guessing thresholds:
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis fingers
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis pull_strength
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis endurance_pyramid
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis mobility_core
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis mental_tactics
   ```
2. Map existing `training/benchmarks.json` records (or prescribe a safe baseline testing week if missing, respecting `ageOrInjuryRestrictions`) across the 5 axes:
   - **Axis 1 (`fingers`):** 14 mm BW hang (`0–30 s` Low / `30–50 s` Med / `50+ s` High), MAW/MED prereq screen (`>=16y`, `>=2y`, `>=35 s` 20 mm), weighted max hang, overhang core-vs-fingers test.
   - **Axis 2 (`pull_strength`):** strict pull-ups (`<10` blocks campus/footless; `>=3x12` unlocks weighted `4x4`), weighted pull-up 1RM/5RM, deadlift/general strength.
   - **Axis 3 (`endurance_pyramid`):** 1-2-4-8 pyramid vs boulder grade, 20 min continuous test, 4x4 gap, 20 mm continuous hang, intermittent 10:3, nasal `AeT` / ADS check.
   - **Axis 4 (`mobility_core`):** supine shoulder/thoracic test, deep squat heel-down, Front Lever, climber's back (*sway-back*) posture screen.
   - **Axis 5 (`mental_tactics`):** Rock Warrior's Way 7-question screen, Hörst 30-item self-assessment, indoor vs outdoor grade gap, fall comfort.
3. **Rank the top 1–2 real bottlenecks** (Anti-Bias Rule: verify technique/balance/mobility before concluding "needs more finger strength") and record them in `profile.limiters`.

---

## Phase 3 — Periodization Model & Protocol Selection (Zero Context Bloat)

1. **Select ONE active periodization model** from `biblioteca/motor/plantillas_periodizacion.json` (8 reusable master templates with `mesocycles[]`, `weeklyArchitecture` with/without weekend rock, `fourPillarTargets`, and `youthUnder16ClinicalFilter`) and `biblioteca/motor/arbol_decision.md` §Paso 3:
   - Active/recovering A2/A4 pulley injury → `rehab_pulley_a2_a4_3phases` (`rehab_foundation`)
   - Novice (`<1y`) → `novice_under_1y_foundation` (`book_08` / `book_05`)
   - Masters `>50` → `masters_over_50_longevity` (`book_05` / `book_01`)
   - Advanced/Elite or multiple annual peaks / 8–12 weeks → `atr_conjugate_80_20` (**ATR by Blocks + 80/20 Conjugate**, `book_04` + `book_01`)
   - Continuous outdoor rock season (weekends) → `dup_weekend_rock_zero_warnings` (**DUP + Weekend Rock Protection**, `book_05` + `book_01`)
   - Clean 10w sport lead or 6w boulder pre-trip → `cycle_4_3_2_1_sport` or `cycle_3_2_1_boulder` (`book_05` / `book_02`)
   - 14–16w sport endurance trip → `base_peak_feehally_14_16w` (`book_02` + `giles_2021`)
   - Multipitch / Alpine / severe ADS (`>=16w`) → **Transition → Base (`>=12w`) → Specific → Taper** (`book_07`)
2. **Resolve any methodological conflict** via the consensus matrix before prescribing:
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py conflicts --topic <keyword>
   ```
   (e.g., `max hangs`, `crimp`, `repeaters`, `campus`, `taper`, `stretch`, `youth`, `aerobic`, `pain`).
3. **Query executable v2 protocols** (`biblioteca/protocolos.json`) filtered to the climber's exact constraints:
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --discipline <disc> --only-equipment <eq1,eq2> --exclude-injury <inj> [--age-under-16]
   ```
4. **Inspect exact audited source fichas** whenever you need granular sets, reps, cues, or progression tables from the 8 books (444 indexed fichas):
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --search "<topic>" --book book_04
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py show <canonicalId>
   ```
5. **Check hard forbidden combinations** before assembling sessions:
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --forbidden
   ```

---

## Phase 4 — Plan Generation & Mandatory Validation Gate

1. **Assemble `training/plan.json`** conforming strictly to `MacrocyclePlanV2` (`schemaVersion: 2`) in `biblioteca/schemas/unified_schema.md` §7:
   - Every `block.protocolId` MUST exist in `biblioteca/protocolos.json`.
   - Every `citation.sourceId` (plan, mesocycles, blocks) MUST exist in `biblioteca/fuentes.json` with audited chapter & pages.
   - **Mandatory 4-Pillar Balance (`rule_four_pillar_balance_and_active_rests`):** every macrocycle `>=4` weeks MUST balance all **4 pillars**:
     1. **Fuerza / Dedos** (`finger_max`, `pull_max`, `general_strength` at `VL20`/RIR 2–3, never to failure; includes portable `finger_recruitment_pulls_nohang` and `finger_pinch_block_strength` when appropriate).
     2. **Técnica en fresco** (`technique_drill` in `early_fresh`, `book_08`/`book_03` — never after fatigue).
     3. **Movilidad / Prehab — Método Pau Bañón + Sergio Consuegra (`rule_mobility_active_end_range_banon_consuegra`):** (`mobility_flexibility` / `antagonist_prehab`, e.g. `mobility_loaded_hip_thoracic`, `book_04`/`book_02`/`book_01`) — priorizar siempre **movilidad activa y fuerza en rango final (*end-range strength* estilo Pau Bañón / Enso Movers / FRC: CARs, 90/90 PAILs/RAILs, *liftoffs*, *Frog* isométrico, *Swimmers* y *Cossack* con pausa activa)** + secuencia **Sergio Consuegra (`book_04` pp. 42, 108, 198, 215–217)**: dinámica `<8 s` pre-sesión (0 estático pasivo pre-escalada), *sway-back* (1.º inhibir hipertónicos → 2.º activar inhibidos), contracciones al `50–70%` post-escalada y `80–90%` / PNF en días sin escalada.
     4. **Psicología / Mental** (`mental_drill`, `book_06` — breathing, commitment, progressive falling, ThinkBox/PlayBox).
     - For **sport lead `>20 m`**, also include explicit active wall rests (`endurance_active_wall_rests_gtox`: *G-Tox*, `4"–6"` nasal breathing, knee bars/heel hooks).
   - **6 Mandatory Operational Guardrails (`reglas_decision.json`):**
     - **Deterministic load & duration budget (`rule_deterministic_load_and_duration_budget`):** take exact precalculated `kg` / `% BW` / `% MVC` loads (`±2%`) from `build_coach_context.py` and enforce `sum(blocks.durationMinutes) <= minutesPerSession` (`book_01` p. 540, `book_04` p. 124).
     - **A2 pulley clinical safeguard (`rule_pulley_a2_h_taping_and_lumbricals`):** for active/recovering A2 pulley injury, mandate H-taping (`2–6` months), lumbrical screening/work (`tendon_glides_lumbricals`), measurable scale/Tindeq open-hand loading on `>25 mm` edge, and **total veto of `full_crimp`** across the entire macrocycle (`book_01` p. 540, `book_02` pp. 71, 302, `book_05` p. 567, `ehiogu_2023`).
     - **Travel equipment & post-trip ramp (`rule_travel_equipment_and_post_trip_ramp`):** during `>=4–5` day trips without gym/hangboard (`tripType == 'travel'`), use ONLY travel-compatible protocols (`requiredEquipment: []`, e.g., `finger_recruitment_pulls_nohang`, `mobility_loaded_hip_thoracic`, core/Z1); in the first week back, forbid weighted hangs on `<16 mm` and finger load jumps `>+15%` (`book_07` pp. 99–100, `book_01` p. 642).
     - **Objective stop criteria & Amber fallback (`rule_block_stop_criteria_and_amber_fallback`):** every intense block (`HTL`, `PE`, `pull_max`) MUST declare an objective stop criterion (`>5%` warmup force drop, `-15–20%` velocity/height VL20, move-3 technical fail, or pain `>2/10`) plus an Amber fallback when sleep `<6.5 h` (`book_04` pp. 128–129, `book_02`).
     - **24 h post-rock audit gate (`rule_24h_post_rock_audit_gate`):** Monday after weekend outdoor rock MUST have `0 HTL`, and every load-increase or Plan B decision is evaluated at 24 h post-rock (`book_01` p. 534, `book_05` pp. 454, 470).
   - **Respect strict session & weekly architecture:**
     - **Availability window ≠ consecutive climbing days (mandatory rest & max spacing):** Treat `preferredDaysOfWeek` as an availability window, NOT an order to stack back-to-back climbing sessions. NEVER schedule `>= 3` consecutive climbing days (`CONSECUTIVE_CLIMBING_3PLUS`, hard error in `validar_plan.py`), and avoid `>= 4` consecutive hard days (`RPE >= 6`) without a full rest day or low-RPE `mobility_recovery` (`<= 4`). On a contiguous 4-day window (e.g., Mon–Thu `[1, 2, 3, 4]`):
       - **Without weekend outdoor rock:** default to **3 real sessions + 1 full rest day** (`Mon Climbing · Tue Gym VL20+PNF · Wed FULL REST · Thu Climbing` → 72 h between climbing sessions + 1 rest day between gym and hard climbing, `book_01 p. 515`, `book_04 p. 137`, `book_05 pp. 366, 452`); if 4 active days are explicitly required, Day 3 (Wed) MUST be gentle `mobility_recovery` (`30–40 min`, `RPE <= 4`, 0 wall, 0 weights).
       - **With weekend outdoor rock (`typicalWeekendOutdoor: true`):** invert to protect BOTH 48 h post-rock and 48 h pre-rock (`book_05 pp. 454, 470, 476`) → **`Mon Gym/PNF (0 HTL, 0 hard wall) · Tue Fresh Fingers/Power/PE · Wed FULL REST · Thu Light ARC/Technique/Mental (RPE <= 6, 0 HTL, 0 hard PE)`**.
       - Whenever available days exceed `daysPerWeek`, always maximize rest spacing (e.g., 2 days in L–J → `[1, 4]`, NEVER `[1, 2]`).
     - **Real limiter dosing, zero junk combinations & realistic adaptations:**
       - `>=48 h` between any two `highTendonLoad` sessions (including Sun→Mon week wrap!), PE `<= 2x/wk` never back-to-back (`book_02 p. 231`), anti-detraining gaps (`finger_max <= 14 d`, aerobic `<= 21 d`, `pull_max` maintenance `>=1x/10–14 d` in healthy M1→M2 transitions, `book_07 p. 274`), zero heavy weights in `peak_taper` (`book_04 pp. 237–239`), and physiological minimums (`arc_aerobic_cap >= 20 min`, `max_hang`/`min_edge >= 20 min`).
       - When `power_endurance` is limiter #1, allocate real PE volume (`>=8–12%` of active macrocycle time using full `lead_route_intervals` 45–50 m / `horst_repeaters_10_5` / `boulder_4x4_pe`), NEVER slicing PE short and tacking on `20 m ARC` junk afterwards.
       - NEVER stack `one_arm_lunging` after `min_edge_hang` (`<=14 mm`) in the same session, and NEVER stack heavy `nordic_posterior_chain` on top of `>=4 h/wk` ski touring.
       - Rotate finger stimulus (`MAW → MED → Long Max`) ONLY after actually completing `>=10` real sessions (`book_02 p. 146`), not after 4–6 sessions.
       - **Live adaptations must be coherent (zero "fantasy taper"):** log every adjustment in `adaptationHistory[]`; NEVER increase hangboard load the week after `fingerPain == 3/10` or a missed week; after `>=3` weeks of injury rehab (`rehab_foundation`) without fingers/overhang, **postpone the peak** (rebuild progressively instead of labeling W11–W12 `peak_taper`); after a `>=4 d` outdoor trip, count real trip sRPE in ACWR, hold `HTL` until skin `>=3/5`, and remove redundant nearby deloads so post-trip return never jumps `>50%`.
     - Mandatory progressive warmup (`>=100` moves) as `blocks[0]` in every intense/high-tendon/dynamic session.
     - Zero static/PNF mobility blocks before main climbing/strength blocks.
     - Strict intra-session order: `warmup` → `early_fresh` (max fingers/campus/RFD or short `<=20 min` fresh technique drill) → `main_strength` → `main_endurance` → `cooldown` (never endurance/AMPK before max strength/power/technique, and NEVER `finger_max`/`campus`/`max_hang*` after a `>=25 min` climbing block such as `drill_redpoint_onsight_tactics` — enforced as hard error `MAX_FINGERS_AFTER_FATIGUING_CLIMB`).
     - Smooth weekly load ramps (non-deload jump `<= +35%` recommended; `> +65%` is hard error `WEEKLY_LOAD_SPIKE`, exempt only when transitioning out of `rehab_foundation`), exact session duration sync (`abs(session.durationMinutes - sum(b.durationMinutes)) <= 10`), peak lactic (`power_pe`) capped at `<=3` consecutive non-deload weeks, deload weeks (2:1 or 3:1 rhythm), and genuine progressive taper (`>=30%` drop below peak non-deload load; literature target `-41–60%` volume with progressive multi-week cut, constant intensity).
     - Integrate external sports cleanly (Z1 aerobic AM >=6–8 h before PM climbing, never reversed; avoid leg failure before ski touring/mountain days).
2. **Regenerate `training/plan.md`** immediately after writing `training/plan.json` so dashboard, mobile app, and Markdown remain 100% synchronized.
3. **MANDATORY VALIDATION & REPAIR LOOP (`Generate → validar_plan.py → Repair` — NON-NEGOTIABLE):**
   Run `scripts/validar_plan.py` BEFORE presenting the plan to the user:
   ```powershell
   .\.venv\Scripts\python.exe scripts/validar_plan.py --plan training/plan.json --profile training/profile.json --logs training/logs.json
   ```
   - **Exit code MUST be `0` (0 hard errors).**
   - **Repair loop:** If exit code is `1` (or if actionable warnings appear such as `FOUR_PILLAR_MISSING_*`, `SESSION_OVER_BUDGET`, `A2_PULLEY_FULL_CRIMP_FORBIDDEN`, `A2_PULLEY_MISSING_HTAPING_OR_LUMBRICALS`, or `TRAVEL_EQUIPMENT_MISMATCH`), repair `training/plan.json` directly against the exact error/warning codes, regenerate `training/plan.md`, and re-run `scripts/validar_plan.py` until it exits `0` with no unintended warnings.

---

## Phase 5 — Live Weekly Re-Adjustment Loop (`training/logs.json`)

At the end of each microcycle (or when the user logs pain, fatigue, an unplanned rock trip, or a plateau):

1. Inspect `training/logs.json` and run `scripts/validar_plan.py` to surface automatic clinical triggers.
2. Query matching decision rules for exact prescriptive actions:
   ```powershell
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain injury_pain
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain fatigue_monitoring
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain load_management
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain weekend_rock
   .\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain plateaus
   ```
3. Evaluate the **5 Cascading Sensors** (`arbol_decision.md` §Paso 5):
   - **Sensor 1 — Pain (0–10 + 24h rule):** `fingerPain == 3/10` exceeds the `<=2/10` pulley safety threshold (`LOG_FINGER_PAIN_3`, `book_01`/`ehiogu_2023`) → deload finger/HTL blocks and enforce strict 24 h monitoring; pain `>=4/10` (`LOG_PAIN_HIGH`), `pain24hFollowUp >= 3`, or `painBackToBaseline24h == false` → immediately cut load/intensity, remove `highTendonLoad`, activate `reglas_lesiones.json` prehab/rehab.
   - **Sensor 2 — Autonomic fatigue & illness (`A–F`, RHR, HRV):** fever/illness → full stop + 1:1 easy return days; `>2` consecutive `C`, `C+D` in 2 days, any `D`/`F`, or morning RHR `>+10%` for 2+ days → cancel limit session, downgrade to easy mileage/rest.
   - **Sensor 3 — Load spike (`ACWR`):** `ACWR > 1.35` or `>25%` weekly load jump → cut next week volume 25–40% (deload); if `>10%` monthly volume was missed, repeat prior step rather than cramming.
   - **Sensor 4 — Outdoor Rock / Ski Trip Mode, DOMS & Layoff:**
     - For planned outdoor rock trips, ski touring weekends, or travel, apply **Modo Salida a Roca / Esquí** (`POST /api/plan/outdoor-trip` / `applyOutdoorTripToPlan` with `{ startDate, endDate, tripType: "outdoor_rock" | "ski_touring" | "travel", intensity: "moderate" | "high", label? }`): inserts a 48 h pre-trip micro-taper & skin protection (strips campus/abrasive board, trims volume ~35%) + 48 h post-trip tendon deload, logs an `adaptationHistory[]` entry, persists `plan.json` + `plan.md`, and keeps `validar_plan.py` clean.
     - For unplanned outdoor rock, substitute (never stack) outdoor rock for the equivalent training day while preserving `>=48 h` tendon gap; if layoff `>14 d`, ramp back gradually.
   - **Sensor 5 — Plateau (bi-weekly review):** rule out hidden fatigue with 1–2w deload first, rotate finger stimulus every 4–8w (`MAW → MED → Repeaters`), and re-run relevant Phase 2 axis tests.
4. Record every plan modification in `plan.adaptationHistory[]` with citations, update `training/plan.json` + `training/plan.md`, and re-pass `scripts/validar_plan.py` (exit `0`).

---

## Phase 6 — Living Coach Weekly Loop (Sync, COROS MCP, 3-Clip Video Analysis & Progression)

Run this structured weekly review loop whenever the climber completes a microcycle, drops a `coach-sync-bundle.json` from the phone/dashboard, shares weekly check-in data, or uploads technical climbing video clips.

### Step 6.1 — Sync Ingestion, Pyramid & Progression Reports
1. **Ingest sync bundle (if provided)** using the idempotent CLI (never drops existing records; preserves `profile.json` and `plan.json` unless `--apply-profile` / `--apply-plan` is explicitly requested):
   ```powershell
   .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import <path-to-coach-sync-bundle.json>
   ```
2. **Read current weekly state:**
   - `training/checkins.json` (`WeeklyCheckIn[]`)
   - `training/logs.json` (`SessionLogV2[]`)
   - `training/sends.json` (`ClimbingSendEntry[]`)
3. **Run quantitative diagnostic reports:**
   ```powershell
   .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py pyramid-report
   .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py progression-report
   ```
   - Use `pyramid-report` (`book_08` pp. 304–306; `book_06`; defaults to a **12-month rolling window** `--months 12`, pass `--months 0` for all-time; 100% verified protocol IDs against `biblioteca/protocolos.json`) to check 1-2-4-8 base deficits, onsight-vs-redpoint gap, and terrain style avoidance (`slab` / `vertical` / `overhang` / `dynamic`) and execute its recommended `query_coach_kb.py` commands.
   - Use `progression-report` (`unified_schema.md` §9.4; `book_01/02/04/07`) to determine per-protocol next-session loads (`ROUTINE` for non-load warmup/mobility/prehab/rehab/mental/technique blocks, or `DELOAD`, `HOLD_TRIM`, `HOLD`, `PROGRESS` with real 2-session consolidation and `<= +60% BW` / `<= 60 kg` physiological ceilings).
   - Note: Mobile LAN sync (`POST /api/sync/bundle`) now works directly from the Android APK (`usesCleartextTraffic="true"` + `@xml/network_security_config`) on private Wi-Fi networks, with offline `coach-sync-bundle.json` as fallback.

### Step 6.2 — Optional COROS MCP Integration (Graceful Fallback)
When the `coros` MCP server is connected and authenticated, enrich the weekly check-in with objective 7–14 day recovery & external-sport metrics using these exact `coros` MCP tools:
- `querySleepOverview` → flag average sleep **`<6.5 h`** or fragmented sleep efficiency.
- `querySleepHrv` → flag sustained overnight **HRV drop** below baseline.
- `queryRestingHeartRate` → flag morning **RHR `>+10%`** above baseline for `2+` consecutive days (`rule_fatigue_af_and_autonomic`).
- `queryTrainingLoadAssessment` → quantify cumulative load from climbing + external endurance sports (cycling commuting, ski touring, trail running).
- `queryRecoveryStatus` → check recovery % readiness prior to `highTendonLoad` / limit sessions.
- `queryDailyHealthData` → spot hidden non-climbing volume spikes or elevated daily stress.

Cross-check every COROS anomaly against `biblioteca/motor/reglas_decision.json` (`query_coach_kb.py rules --domain fatigue_monitoring` and `--domain load_management`) and store summarized values in `WeeklyCheckIn.corosMetrics`.

> **Mandatory Graceful Fallback:** If the `coros` MCP server is unavailable, not signed in, or returns empty data, **never block or abort the review** — fall back seamlessly to the climber's manual `training/checkins.json` (`sleepAvgHours`, `stressLevel1to5`, `overallGradeAF`, `outdoorOrExternalNotes`) and `training/logs.json` (`morningRhrBpm`, `sleepHoursLastNight`, `sessionGrade`).

### Step 6.3 — 3-Clip Technical Video Analysis Protocol
Request (or inspect from `WeeklyCheckIn.videoClips[]`) up to **3 standardized clips** per review cycle:
1. **Clip 1 (`warmup`):** Easy traverse or warm-up climb (`30–60 s`, full body head-to-toe in frame, steady camera) — exposes baseline movement defaults without pump or fear.
2. **Clip 2 (`onsight`):** Onsight-level climb on the climber's target terrain style — exposes route-reading, pacing, hesitation, and live decision-making.
3. **Clip 3 (`project`):** Limit project attempt or crux sequence — exposes technical breakdown under high physical/mental load.

Evaluate clips systematically against the **6-Axis Biomechanical Rubric** (`book_08_self_coached_climber`, `book_03_climbing_bible_practical`, `book_06_rock_warriors_way`) and map every observed fault directly to KB drills inserted into the next microcycle's **`early_fresh`** slot (never after fatigue/AMPK work):

| Axis | Primary Sources | Observed Fault Signals | KB Query & Executable Drills for Next Microcycle |
| :--- | :--- | :--- | :--- |
| **1. Quiet/precise feet & weight transfer** | `book_08`, `book_03` | Stomping, double-tapping, looking away before contact, weight staying on hands | `query_coach_kb.py protocols --category technique --search foot` → `drill_silent_feet_glue_hands`, `drill_footwork_precision_edging` |
| **2. Center of gravity, hip-to-wall & flagging** | `book_08`, `book_01` | Square hips on steep terrain, barn-dooring, weak flagging/drop-knee, low hip drive | `query_coach_kb.py protocols --category technique --search flag` → `drill_twist_flag_dropknee` |
| **3. Straight arms & grip economy** | `book_08`, `book_01` | Chronic bent-arm hanging, over-gripping jugs, regripping/adjusting hands, excessive full crimp | `query_coach_kb.py protocols --category technique --search arm` → `drill_straight_arms_press`, `drill_hover_lockoff_control` |
| **4. Inward arcs, initiation centers & dynamics** | `book_08`, `book_03` | Outward swing on deadpoints, late hip initiation, cutting feet uncontrollably, poor momentum absorption | `query_coach_kb.py protocols --category technique --search arc` → `drill_inward_arcs_dynos` |
| **5. Breathing, pacing & active rests** | `book_06`, `book_03`, `book_01` | Breath-holding in crux, rushing clips, skipping subtle shake-outs, erratic tempo | `query_coach_kb.py protocols --category technique --search rest` + `--category mental` → `drill_find_rest_clipping_efficiency`, `mental_breath_soft_eyes` |
| **6. Route-reading, hesitation & commitment** | `book_06`, `book_08`, `book_01` | Stalling mid-sequence, fear-chalking, backing off committal moves, forgetting beta | `query_coach_kb.py protocols --category technique --search onsight` + `--category mental` → `drill_redpoint_onsight_tactics`, `mental_visualization_dual_mode`, `mental_thinkbox_playbox_routines`, `mental_progressive_falling` |

### Step 6.4 — Apply Microcycle Adjustments, Validate & Export Bundle
1. Combine findings from `progression-report`, `pyramid-report`, COROS/manual fatigue sensors, and the 3-clip technical audit into concrete edits to the upcoming microcycle in `training/plan.json` (preserving `>=48 h` tendon spacing, warmup `>=100` moves, and `early_fresh` order).
2. Append a cited entry to `plan.adaptationHistory[]` and record applied actions in the latest check-in's `coachActionsApplied[]` in `training/checkins.json`.
3. Regenerate `training/plan.md`.
4. **Run the mandatory validation gate** (MUST exit `0`):
   ```powershell
   .\.venv\Scripts\python.exe scripts/validar_plan.py --plan training/plan.json --profile training/profile.json --logs training/logs.json
   ```
5. **Optionally export a fresh portable bundle** for the mobile app or local dashboard:
   ```powershell
   .\.venv\Scripts\python.exe scripts/sync_coach_bundle.py export --out training/coach-sync-bundle.json
   ```

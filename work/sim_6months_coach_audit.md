# Elite Coaching Audit & 6-Month (24-Week / 2-Macrocycle) Stress-Test Report

**Auditor Persona:** Skeptical Elite Climbing Performance Coach (Tom Randall / Eva López / Sergio Consuegra / Steve Bechtel lens)  
**Scope:** Full audit of `training/plan.json` + `training/plan.md` (12w, 48 sessions, 237 blocks), 5-profile synthetic stress test of `dashboard/server/planDraft.ts` & `mobile-app/src/lib/planEngine.ts` validated via `scripts/validar_plan.py`, and a live 24-week (2-macrocycle) simulation against all real TypeScript & Python engines (`analytics.ts`, `progression.ts`, `pyramidDiagnostics.ts`, `planDraft.ts`, `storage.ts`, `progressionEngine.ts`, `analyticsEngine.ts`, `pyramidEngine.ts`, `syncEngine.ts`, `sync_coach_bundle.py`, `validar_plan.py`).

> **Bottom-Line Verdict (No Sugarcoating):**  
> The knowledge base citations look impressive on paper, and `validar_plan.py` proudly prints `PASS (0 errors, 0 warnings)` on `training/plan.json`. **In reality, if a real 7a climber ran this system unmodified for 6 months, they would face high pulley/elbow injury risk in Weeks 5–10, get spammed with false-positive CRITICAL ACWR alerts on Week 1 Day 4, have their entire Macrocycle 2 analytics and check-in alerts silently corrupted for 11 consecutive weeks, and receive physically impossible hangboard/pull-up load prescriptions (+82 kg hang / +135 kg pull-up) that crash the app's own Zod schema.**  
> Even worse, the automated draft generator (`dashboard/server/planDraft.ts`) **fails its own validator (`validar_plan.py`) on 2 of 5 test profiles** — prescribing 3×/week `boulder_4x4_pe` to an active A2 pulley tear (9 hard errors) and dropping mandatory prehab protocols on every multi-prehab injury — while generating dangerous or empty plans for novices, youth `<16`, masters `>50`, and elite boulderers.

---

## Executive Summary of Biggest Findings

| Severity | Finding | Concrete Evidence | Primary Code Location |
|---|---|---|---|
| **P0** | **Active A2 Pulley Tear prescribed 3×/wk `boulder_4x4_pe` (9 hard validator errors)** | `isProtocolAllowed()` ignores `protocol.contraindicatedInjuries`; `validar_plan.py` fails with 10 hard errors on Profile C | `dashboard/server/planDraft.ts:63-102` |
| **P0** | **Macrocycle 2 check-in clinical alerts black-holed for 11 straight weeks** | `analytics.ts` sorts check-ins by `weekNumber` before `recordedAt` → `ci_m1_w12` hides M2 W1–W11; W18 skin alert & W21 elbow 24h alert silently never fire | `dashboard/server/analytics.ts:647-650` |
| **P0** | **Macrocycle 1 + Macrocycle 2 loads & adherence corrupted on rollover** | `weeklyLoadSeries` sums M1+M2 by `weekNumber` ignoring `planId` (W18 shows 10,808 vs 6,960); `adherencePct` permanently frozen at 100%; mobile roundtrip clamps 53/98 logs to `weekNumber: 1` | `dashboard/server/analytics.ts:345-405`, `mobile-app/src/lib/syncEngine.ts:188-195` |
| **P0** | **6× `max_hang_7_10s` placed AFTER 44–55 min of hard lead climbing in `training/plan.json`** | `w1_d3`–`w3_d3` (4 onsight 6c–7a) and `w5_d3`–`w7_d3` (55m 7a+/7b RP burns) placed BEFORE 18mm MAW max hangs; invisible to `validar_plan.py` because `drill_redpoint_onsight_tactics` is tagged `technique_drill` | `dashboard/server/buildUserPlan.ts:423-478`, `scripts/validar_plan.py:72-81` |
| **P0** | **Unbounded linear progression runway (+82 kg hang / +135 kg pull-up) + cross-exercise load bleed** | No ceiling, no %BW cap, text-only consolidation rule; exceeds `SessionLogSchema` `max(80)` Zod limit; `addedWeightKg` from Tuesday pull-ups bleeds into `nordic_posterior_chain` (+30.5 kg Nordic curls!) | `dashboard/server/progression.ts:63-76,172-215`, `scripts/sync_coach_bundle.py:676-678` |
| **P0** | **Cold-start & 8-day ACWR math bug causes CRITICAL false alerts in W1–W3 and W19** | `diffDays <= 7` counts 8 days (double-counting last Thursday); dividing 1–2 weeks by 4 yields W1 ACWR `2.16` (dash) / `4.00` (mobile) at 100% plan adherence | `dashboard/server/analytics.ts:378,387`, `mobile-app/src/lib/analyticsEngine.ts:117` |
| **P0** | **Clinical plan auto-adjuster silently no-ops on all check-in flags & is joint-blind** | `applyClinicalAdjustmentToPlan()` ignores `checkin_pain_24h_alert`, `checkin_fatigue_af_alert`, `checkin_skin_alert`, `checkin_coros_recovery_alert`, `youth_u16_guardrail` (0 weeks modified); on elbow flare leaves `weighted_pullups_max` untouched | `dashboard/server/planDraft.ts:788-902` |
| **P0** | **Multi-prehab injuries drop required protocols (`[0]`-only bug)** | `const prehabId = [...requiredPrehabIds][0]` drops `tendon_glides_lumbricals` (Profile C) & `antagonist_wrist_forearm` (Profile D) — causing `INJURY_MISSING_PREHAB` hard errors | `dashboard/server/planDraft.ts:666` |
| **P1** | **Youth `<16` (14yo) prescribed 7× HTL `limit_bouldering` + `boulder_4x4_pe` + `lockoff_isometric`** | `meso_3` (`power_pe`) isn't youth-guarded; W8→W9 load jumps +183% (`1,119 → 3,172 → 3,812`) with 3 consecutive days (Mon–Wed) | `dashboard/server/planDraft.ts:355,485,610-637` |
| **P1** | **Novice (5c, 6 mo) has ZERO main climbing block in Weeks 9–11** | All 5 `power_pe` candidates fail `minTier`/`minYearsClimbing` → `pickBest()` returns `undefined`; Mon & Sat become warmup+drill+rings+stretch rated RPE 8 | `dashboard/server/planDraft.ts:625-633` |
| **P1** | **5/8 `suggestedProtocolIds` in `pyramidDiagnostics.ts` do not exist + no 12m rolling window** | Hallucinated IDs (`pyramid_volume_session`, `arc_aerobic_base`, etc.); a 2024 8a send permanently corrupts 2027 7b diagnostics (while mobile `computeSendPyramid` filters 12m, disagreeing with `diagnosePyramid` in the same file) | `dashboard/server/pyramidDiagnostics.ts:59,101-279`, `mobile-app/src/lib/pyramidEngine.ts:64,186` |
| **P1** | **`mergeSyncBundle()` refuses Macrocycle 2 plan updates for non-template users** | Only accepts incoming `plan` if `currentState.plan.isDraftTemplate === true`; real users rolling over M1→M2 via sync bundle silently keep M1 | `dashboard/server/storage.ts:456` |

---

## Part 1A — Skeptical Coaching Audit of `training/plan.json` & `training/plan.md`

**Climber Profile (`training/profile.json` + `training/benchmarks.json`):**  
- **Current grades:** `7a` sport lead (6c+ OS, 7a in 2–3 tries) | `6B+` boulder  
- **Benchmarks:** 18 strict bodyweight pull-ups (~138% BW — **major strength**), ~40s 20mm hang (~128% BW — **adequate for 7a, ~10% shy of 7b**)  
- **Declared limiters:** `power_endurance`, `technique`, `mobility_flexibility` | Mental: `lectura_visualizacion` (fall comfort 3/5)  
- **Goal:** `7b` in all styles (slab, vertical, overhang, dynamic)  
- **Schedule & External Load:** 4 days/wk **Mon–Thu consecutive (`[1,2,3,4]`)**, 150 min cap, **+3h/wk daily bike commuting + 4h/wk weekend ski touring**  
- **Validator Status:** `scripts/validar_plan.py` outputs **`PASS (0 errors) | 0 warning(s)`** across 12 weeks, 48 sessions, 237 blocks, 14 HTL sessions.

### 1. Weekly sRPE Load Trajectory, Implied ACWR, Deload & Taper Audit

| Week | Meso (`phaseType`) | Deload | `volMult` | Planned sRPE | WoW Δ% | Total Min | Implied ACWR (4w inc / 3w prior) | HTL Days | Coaching Diagnosis |
|---:|---|:---:|---:|---:|---:|---:|---:|:---:|---|
| W1 | `meso_1` (`base_aerobic_skill`) | No | 0.85 | 3,121 | — | 423 | 1.00 / — | `[3]` | `w1_d3` puts 44m onsight lead BEFORE `max_hang_7_10s` |
| W2 | `meso_1` (`base_aerobic_skill`) | No | 0.95 | 3,223 | +3.3% | 437 | 1.02 / — | `[3]` | `w2_d3` puts 49m onsight lead BEFORE `max_hang_7_10s` |
| W3 | `meso_1` (`base_aerobic_skill`) | No | 1.05 | 3,326 | +3.2% | 451 | 1.03 / — | `[3]` | `w3_d3` puts 55m onsight lead BEFORE `max_hang_7_10s` |
| W4 | `meso_1` (`base_aerobic_skill`) | **Yes** | 0.60 | 1,879 | **-43.5%** | 349 | 0.65 / 0.58 | `[]` | Reasonable deload depth (-43.5%), sets up sharp rebound |
| **W5** | `meso_2` (`max_strength`) | No | 0.85 | **3,805** | **+102.5%** | **482** | **1.24 / 1.35** | **`[1, 3]`** | **DANGER SPIKE:** +102.5% WoW + introduces Campus+Limit Boulder (Mon), Heavy 90% 1RM DL + Weighted Pull-ups (Tue), AND 55m 7a+/7b + 5×MAW 18mm (Wed) simultaneously! |
| W6 | `meso_2` (`max_strength`) | No | 0.95 | 3,848 | +1.1% | 487 | 1.20 / 1.28 | `[1, 3]` | Campus Bumps + 40° Board stacked on Mon; 124m heavy gym Tue; 55m 7a+/7b → MAW 18mm Wed |
| W7 | `meso_2` (`max_strength`) | No | 1.05 | **3,882** | +0.9% | **491** | 1.16 / 1.22 | `[1, 3]` | **Peak injury window:** 6 sets Campus Laddering (1-3-5) + 47m Limit Boulder Mon → Tue heavy pull-ups/DL → Wed 55m 7a+/7b → 5×MAW 18mm |
| W8 | `meso_2` (`max_strength`) | **Yes** | 0.60 | 1,850 | **-52.3%** | 331 | 0.55 / 0.48 | `[1]` | **Misplaced max re-test:** maximal `assessment_battery` on **Monday (`w8_d1`)** immediately after W7 peak with zero deload rest first! |
| **W9** | `meso_3` (`power_pe`) | No | 0.85 | **3,463** | **+87.2%** | 444 | 1.06 / 1.08 | `[3]` | **+87.2% WoW jump**; stacks `horst_repeaters_10_5` BEFORE 55m `lead_route_intervals` (1×4 7a+/7b) on Wed (`w9_d3`: 131m, 1,114 sRPE) |
| W10 | `meso_3` (`power_pe`) | No | 0.95 | **3,463** | **0.0%** | **444** | 1.09 / 1.13 | `[3]` | **Dead `volumeMultiplier`:** `vol=0.95` vs `0.85` produces **0% change** (identical 444m / 3,463 load) because `buildUserPlan.ts` never multiplies `vol` in `power_pe` |
| W11 | `meso_4` (`peak_taper`) | **Yes** | 0.60 | **2,125** | -38.6% | 332 | 0.78 / 0.73 | `[1]` | Taper cut from W10 is only -38.6% (below literature's 41–60% target) |
| W12 | `meso_4` (`peak_taper`) | **Yes** | 0.50 | **2,125** | **0.0%** | **332** | 0.76 / 0.70 | `[1]` | **Flat broken taper:** `vol=0.50` vs `0.60` produces **0% further cut**; still runs 4 consecutive days Mon–Thu including 85m Tue gym & 82m Thu ARC right before peak weekend |

### 2. Every Intra-Session Ordering, Interference, Recovery & Specificity Flaw Across All 48 Sessions

1. **6× Catastrophic `max_hang_7_10s` Placement AFTER 44–55 min of Lead Climbing (`w1_d3`, `w2_d3`, `w3_d3`, `w5_d3`, `w6_d3`, `w7_d3`):**
   - `buildUserPlan.ts:423-478` places `drill_redpoint_onsight_tactics` (44–55 min of 4× 6c–7a onsight routes in W1–W3; 55 min of 3–4 near-limit 7a+/7b redpoint burns in W5–W7) at `block[2]` and `max_hang_7_10s` (MAW 18mm, 3–5 sets) at `block[3]`.
   - **Physiological reality:** Performing maximal neural finger recruitment (MAW 18mm) AFTER an hour of forearm-pumping lead climbing destroys force output (-15–25% MVC), causes premature technical failure (>15° DIP opening), and maximizes A2/A4 pulley rupture risk.
   - **Why `validar_plan.py` passed it:** `drill_redpoint_onsight_tactics` has `category: "technique_drill"`, which is NOT in `ENDURANCE_AMPK_CATEGORIES` (`validar_plan.py:72-81`), even though the session prescribes 55 minutes of 7a+/7b lead climbing! `validar_plan.py` has a **semantic category blind spot**.

2. **3× Stacked Dual-HTL Sessions on Monday (`w5_d1`, `w6_d1`, `w7_d1`) for a 6B+ Boulderer:**
   - Each session stacks `warmup_dynamic_activation_board` (22m) → `drill_inward_arcs_dynos` (15m) → **`campus_bumps_vl20` / `campus_laddering` 1-3-5 (20m, 4–6 sets, HTL)** → **`limit_bouldering` / `board_hard_session` 40° (38–47m, HTL)**.
   - **Coaching critique (Randall / López / MacLeod):** First, prescribing **Campus Laddering (1-3-5)** and **6C–7A limit bouldering (+2–3 Font grades above max)** to a climber whose max boulder is only **6B+ (V4)** and whose limiters are PE/technique/mobility is wildly premature and injury-provoking. Second, stacking 4–6 sets of maximal campus board BEFORE 47 minutes of limit bouldering/40° board in the same session blows past acute finger/elbow tendon load limits.

3. **4-Day Consecutive Mon–Thu CNS/Tendon Grind (`w5`–`w7`) + Misallocated Pull-Up Work:**
   - Tuesday (`w5_d2`–`w7_d2`, 124 min!) is labeled *"48h recuperación tendinosa"*, yet prescribes **4–5×3–4 @ 85–90% 1RM Deadlifts + Bulgarian Split Squats** AND **4×3–4 `weighted_pullups_max`** — **24h after Monday Campus + Limit Boulder and 24h before Wednesday 7a+/7b + 5×MAW 18mm**!
   - Even though `weighted_pullups_max` is flagged `highTendonLoad: false` in `protocolos.json`, heavy weighted pull-ups load the exact same medial elbow (flexor-pronator origin), biceps brachii, and lats 24h post-campus and 24h pre-7b lead! Worse, the climber **already does 18 strict pull-ups (138% BW)** — spending prime Tuesday CNS recovery on weighted pull-ups for an already-dominant attribute is poor resource allocation.

4. **2× Forearm Obliteration on `w9_d3` & `w10_d3` (131 min, 1,114 sRPE):**
   - Places `horst_repeaters_10_5` (4×4–5 reps on 11mm/edge, `finger_pe`, HTL) **directly BEFORE 55 min of `lead_route_intervals` (1×4 sustained 7a+/7b routes)**. In real life, after 4 true sets of López-Rivera 10:5 repeaters, your forearms are so metabolically trashed that attempting 4 sustained 7a+/7b lead routes produces sloppy survival climbing (or falls at bolt 3), not quality 7b PE transfer.

5. **2× `drill_inward_arcs_dynos` Incompatible with `boulder_4x4_pe` (`w9_d1`, `w10_d1`):**
   - `protocolos.json` marks `power_endurance` inside `drill_inward_arcs_dynos.incompatibleWithCategories`, yet `validar_plan.py:584` explicitly skips this check when the drill precedes PE. Even so, combining explosive dyno arcs + 35m 4×4 bouldering + 20m `active_wall_rest_intervals` (55m pure glycolytic PE!) on Monday is overly dense.

6. **Duplicate Exercises & Bloated Mobility/Prehab Padding Across All 12 Weeks:**
   - **Domain breakdown (237 blocks, 5,003 raw block min):** Climbing `55.1%` (2,759m — *including* 710m of warmups, leaving only **40.9% actual climbing!**), Mobility `18.9%` (948m), Strength `14.5%` (725m), Prehab/Mental `11.4%` (571m). Spending **30.3% of gym time (1,519 min)** on stretching/prehab/mental drills while only getting 6 (botched!) max-hang sessions in 12 weeks is misaligned for a 7a→7b progression.
   - **Duplicate Tuesday exercises (`w1_d2`, `w3_d2`, `w5_d2`, `w7_d2`, `w9_d2`, `w11_d2`):** `general_strength_weights` (RDL, Bulgarian Split Squat, Arnold Press, Pallof) → `core_climbing_tension` (Planks 12–15s) → `climbers_back_postural_correction` (**Planks ≤15s AND RDL AGAIN!**), followed by **36 minutes of back-to-back stretching** (`18m hip` + `18m thoracic PNF`) pushing Tuesday to 104–124 minutes.
   - **Zero numerical external load integration:** The climber's **7h/wk external aerobic/leg load** (3h daily bike + 4h weekend ski touring ≈ 1,200–1,800 extra sRPE/wk!) is strictly decorative text (`externalLoadNotes`). Heavy lower-body 85–90% 1RM Deadlifts + Bulgarian Split Squats on Tuesday (48h after 4h ski touring) ignore leg/CNS fatigue math.
   - **Tier mismatch (`plan.md` vs `planDraft.ts`):** `buildUserPlan.ts:676` hardcodes `climberTier: 'advanced'`, whereas `classifyClimberTier()` (`planDraft.ts:34`) classifies `7a`/`6B+` (`idx=12`) as `'intermediate'`.
   - **W8 Monday Max Testing (`w8_d1`):** Scheduling maximal finger + pull-up re-tests on Day 1 of a deload week after 3 consecutive peak weeks tests accumulated fatigue, not true adaptation. Move re-testing to **end of deload week (W8 Thu/Sat)** or **W9 Mon**.

---

## Part 1B — 5-Profile Automated Generator Audit (`planDraft.ts` & `planEngine.ts`)

All 5 synthetic profiles were run through the REAL `generateDraftPlan()` (`dashboard/server/planDraft.ts`) and validated with `scripts/validar_plan.py`.

### Summary Matrix Across All 5 Synthetic Profiles

| Profile | Tier Assigned | Model Selected | Days Scheduled | HTL Sess | Unique Protos | Dur Mismatches (≥15m) | `validar_plan.py` Result | Most Critical Flaws Found |
|---|---|---|---|---:|---:|---:|---|---|
| **A: Novice** (5c, 6 mo, 3d/wk) | `novice` | `foundation_skill` | `[1,3,6]` | 0 | 11 | 19/36 | **PASS** (0 err, 0 warn) | **W9–W11 have ZERO main climbing block** (all 5 `power_pe` candidates filtered out → `pickBest()` returns `undefined`!); `drill_inward_arcs_dynos` prescribed on Week 1 to a 6-month 5c climber; 1-week taper (`W12`) contradicts `taperStrategy` ("2 semanas") |
| **B: Youth `<16`** (14yo, 7a, wants 5d + campus/hangboard) | `intermediate` | `foundation_skill` | `[1,2,3,5]` (capped to 4) | **7** | 15 | 22/48 | **PASS** (0 err, 0 warn) | **Dangerous W9–W11:** `meso_3` (`power_pe`) prescribes **50m `limit_bouldering` (HTL, RPE 8.5) 2×/wk + `boulder_4x4_pe` + `lockoff_isometric`** to a 14yo! W8→W9 load explodes **+183% (`1,119 → 3,172 → 3,812`)**; W1–W4 and W5–W8 are 100% copy-paste identical |
| **C: Active A2 Pulley Tear** (7b, 4d/wk) | `advanced` | `foundation_skill` | `[1,3,5,6]` | 0 | 15 | 13/48 | **FAIL (10 HARD ERRORS!)** | **9× `INJURY_CONTRAINDICATION`:** prescribes `boulder_4x4_pe` **3×/wk (including back-to-back Fri+Sat!)** in W9–W11 because `isProtocolAllowed()` ignores `p.contraindicatedInjuries`! **1× `INJURY_MISSING_PREHAB`:** drops `tendon_glides_lumbricals` (`[0]`-only bug). **Duplicate block bug** in W1–W4 (`pulley_progressive_rehab` added TWICE back-to-back in same session!). Still prescribes `weighted_pullups_max` every Wed! |
| **D: Master 55yo + Recovering Elbow** (6c+, 4d/wk `[1,2,4,6]`) | `intermediate` | `linear_hybrid` | `[1,2,4,6]` | 7 | 18 | 27/48 | **FAIL (1 HARD ERROR!)** | **1× `INJURY_MISSING_PREHAB`:** drops `antagonist_wrist_forearm` (`[0]`-only bug). **Violates its own safety constraints:** claims *"calentamiento ≥30 min, sin días intensos consecutivos"*, yet warmup stays 20m AND W5–W7 runs Day 1 (`max_hang_7_10s` + `limit_bouldering`, RPE 8.5) → Day 2 (`max_strength` + **`weighted_pullups_max`**, RPE 7.5) consecutively with recovering medial epicondylitis! Zero lead routes in 12 weeks for a sport lead climber |
| **E: Elite Boulderer** (8A Font, 5d/wk) | **`advanced`** *(wrong!)* | `block_conjugate` | `[1,2,4,5,7]` | 13 | 21 | 19/60 | **PASS** (0 err, 0 warn) | **Misclassified tier:** Font `8A` (V11) classified as `advanced`, not `elite` (`idx <= 18`). **Cookie-cutter:** 4 weeks of `arc_aerobic_cap` 2×/wk + `drill_silent_feet`; W9–W11 Mon/Thu are **25m `campus_bumps_vl20` only (zero bouldering!)**; NEVER uses `system_board`, `spray_wall`, `one_arm_hang_prog`, `min_edge_hang`, or `rfd_one_arm_levernier`; W4→W5 jump is **+204.6%** (`1,164 → 3,545 → 4,385`) |

### Cross-Cutting `planDraft.ts` & Mobile `planEngine.ts` Architectural Weaknesses

1. **1-Week Taper Bug vs "2-Week Taper" Claim (`planDraft.ts:305-308, 780`):** For `totalWeeks = 12`, `w1 = round(12*0.3) = 4`, `w2 = 4`, `w3 = round(12*0.25) = 3`, leaving `w4 = 12 - 11 = 1` week (`W12-W12`), right after a peak `vol=1.05` Week 11 — directly contradicting `taperStrategy` (*"Tapering estándar de 2 semanas"*).
2. **`session.durationMinutes` vs `sum(blocks.durationMinutes)` Desync (`planDraft.ts:695-699`):** `durationMinutes` is scaled by `volumeMultiplier` and clamped to `minutesPerSession` **without scaling individual block durations** — producing 13 to 27 mismatched sessions per plan (e.g., `w5_d1` in Profile D has **140 min** of blocks inside a **105 min** session; `w4_d3` has **104 min** of blocks inside a **62 min** deload session).
3. **`sport_lead` Climbers Never Get Lead Climbing (`planDraft.ts:627`):** `pickBest()` puts `'boulder_4x4_pe'` ahead of `'lead_route_intervals'` regardless of `profile.primaryDiscipline`, so sport lead climbers (Profiles C & D) get 3×/wk `boulder_4x4_pe` and **zero lead protocols** in 12 weeks.
4. **Mobile `planEngine.ts` Templates (`mobile-app/src/lib/planEngine.ts:249-580`):**
   - `linear_4321` and `atr_blocks` are completely static (1–3 sessions/wk hardcoded, ignoring user frequency, age, equipment, grade, and injuries — when checked against active `pulley_a2_a4`, `atr_blocks` triggers **7 critical injury contraindication warnings**).
   - **Self-contradicting validator:** BOTH templates fail their own `validateSession()` on healthy athletes in Mesocycle 4 (`suboptimal_order` warning: `power_pap_post_activation` / `finger_short_and_hard_3_5s` placed before `move_redpoint_onsight_tactics` / `move_route_reading_making_map`, because `getPhysiologicalPriority()` lines 62–69 ranks `movement_tactics = 2` ahead of `finger_strength / power_rfd = 3` — the exact ordering anti-pattern that caused the `w1_d3`–`w7_d3` lead-before-hangboard bug!).

---

## Part 2 — 6-Month (24-Week / 2-Macrocycle) Stress-Test Simulation Results

**Simulation Dataset Executed Against Real Engines (isolated in temp dir, `training/*.json` untouched):**  
- **Duration:** 24 consecutive weeks (`2026-12-07` → `2027-05-23`) across **Macrocycle 1** (`plan_7b_personal_v2_20261207`, W1–W12) and **Macrocycle 2** (`plan_m2_7bplus_20270301`, W13–W24 = M2 W1–W12).
- **Volume:** **98 session logs** (97 completed, 1 skipped), **57 sends** (36 route, 21 boulder), **24 weekly check-ins**, **17 benchmark records** (initial + 6 re-tests at W4/W8/W12/W16/W20/W24).
- **Injected Real-Life Events:** W1–W4 accumulation + bike/ski touring; W5 missed Tue gym + Saturday outdoor crag trip (180m, RPE 8.5, skin 2/5); W7 Wed left ring finger niggle (`fingerPain: 3`, `pain24hFollowUp: 3`, `painBackToBaseline24h: false`); W9–W10 anaerobic PE overload (3× `C` → `D`, RHR 53→60/61 bpm, COROS recovery 42%, sleep 6.0h); W11–W12 taper + 7b sends; W13 Macrocycle 2 rollover; W18 5-day outdoor trip (5 days, 6,960 sRPE, 10 sends, skin 2/5); W21 mild medial elbow flare (`elbowPain: 3` Mon+Tue, `painBackToBaseline24h: false`).

### 1. Full 24-Week Telemetry Table (Real Engine Outputs)

| AbsW | M | PlanW | Plan sRPE | Real Act sRPE | `weeklyLoadSeries` Act *(Bug!)* | ACWR (Dash / Mob) | Adh% | `latestCheckIn` Seen | Hang Next (kg) | Pull Next (kg) | Clinical Flags Fired by `analytics.ts` |
|---:|---:|---:|---:|---:|---:|:---:|---:|---|---:|---:|---|
| W1 | 1 | 1 | 3,121 | 3,121 | 3,121 | **2.16 / 4.00** | 100% | `ci_m1_w1` | +13.5 | — | `acwr_spike_alert(critical)` *(FALSE POS!)* |
| W2 | 1 | 2 | 3,223 | 3,223 | 3,223 | **2.50 / 2.03** | 100% | `ci_m1_w2` | +15.0 | — | `acwr_spike_alert(critical)` *(FALSE POS!)* |
| W3 | 1 | 3 | 3,326 | 3,326 | 3,326 | **1.69 / 1.38** | 100% | `ci_m1_w3` | +16.5 | — | `acwr_spike_alert(critical)` *(FALSE POS!)* |
| W4 | 1 | 4 | 1,879 | 1,879 | 1,879 | 0.92 / 0.65 | 100% | `ci_m1_w4` | +16.5 | — | *(none)* |
| W5 | 1 | 5 | 3,805 | 4,405 | 4,405 | 1.37 / 1.37 | 100% | `ci_m1_w5` | +18.0 | — | `acwr_spike_alert(warn)`, `checkin_skin_alert(warn)` |
| W6 | 1 | 6 | 3,848 | 3,848 | 3,848 | **1.73 / 1.14** | 100% | `ci_m1_w6` | +19.5 | +20.5 | `acwr_spike_alert(critical)` *(anchor shift bug)* |
| **W7** | 1 | 7 | 3,882 | 3,638 | 3,638 | 1.21 / 1.06 | 100% | `ci_m1_w7` | **+17.0** | +23.0 | `pain_24h_baseline_alert(crit)`, `checkin_pain_24h_alert(crit)` |
| W8 | 1 | 8 | 1,850 | 1,850 | 1,850 | 0.68 / 0.54 | 100% | `ci_m1_w8` | +17.0 | +23.0 | *(none)* |
| W9 | 1 | 9 | 3,463 | 3,684 | 3,684 | 1.07 / 1.13 | 100% | `ci_m1_w9` | +17.0 | +23.0 | `fatigue_grade_af_alert(warn)` |
| **W10** | 1 | 10 | 3,463 | 3,750 | 3,750 | 1.31 / 1.16 | 100% | `ci_m1_w10` | +17.0 | +23.0 | `fatigue_grade_af_alert(crit)`, `morning_rhr_spike_alert(warn)`, `checkin_fatigue_af_alert(crit)`, `checkin_coros_recovery_alert(warn)` |
| W11 | 1 | 11 | 2,125 | 2,125 | 2,125 | 0.99 / 0.75 | 100% | `ci_m1_w11` | +17.0 | +23.0 | *(none)* |
| W12 | 1 | 12 | 2,125 | 2,125 | 2,125 | 0.84 / 0.73 | 100% | `ci_m1_w12` | +17.0 | +23.0 | *(none)* |
| **W13** | **2** | **1** | 2,182 | 2,182 | **5,303** | 0.95 / 0.86 | **100%** | **`ci_m1_w12`** | +17.0 | +23.0 | *(M1+M2 summed; M2 check-in invisible!)* |
| W14 | 2 | 2 | 2,438 | 2,438 | **5,661** | 1.23 / 1.10 | 100% | **`ci_m1_w12`** | +17.0 | +25.5 | *(M1+M2 summed; M2 check-in invisible!)* |
| W15 | 2 | 3 | 2,695 | 2,695 | **6,021** | 1.35 / 1.14 | 100% | **`ci_m1_w12`** | +17.0 | +28.0 | *(M1+M2 summed; M2 check-in invisible!)* |
| W16 | 2 | 4 | 1,089 | 1,089 | **2,968** | 0.80 / 0.52 | 100% | **`ci_m1_w12`** | +17.0 | +28.0 | *(M1+M2 summed; M2 check-in invisible!)* |
| W17 | 2 | 5 | 3,400 | 3,400 | **7,805** | 1.45 / 1.41 | 100% | **`ci_m1_w12`** | +20.0 | +30.5 | `acwr_spike_alert(warn)` |
| **W18** | 2 | 6 | 3,800 | **6,960** | **10,808** | **1.97 / 1.97** | 100% | **`ci_m1_w12`** | +20.0 | +30.5 | `acwr_spike_alert(crit)` — **`checkin_skin_alert` MISSED!** |
| W19 | 2 | 7 | 4,199 | 4,199 | **7,837** | **1.98 / 1.07** | 100% | **`ci_m1_w12`** | +23.0 | +33.0 | `acwr_spike_alert(crit)` *(8-day anchor bug!)* |
| W20 | 2 | 8 | 1,224 | 1,224 | **3,074** | 0.49 / 0.31 | 100% | **`ci_m1_w12`** | +23.0 | +33.0 | *(none)* |
| **W21** | 2 | 9 | 2,648 | 2,648 | **6,332** | 0.76 / 0.70 | 100% | **`ci_m1_w12`** | +23.0 | **+30.5** | `tendon_pain_alert(crit)`, `pain_24h_baseline_alert(crit)` — **`checkin_pain_24h_alert` MISSED!** |
| W22 | 2 | 10 | 2,955 | 2,955 | **6,705** | 0.97 / 1.07 | 100% | **`ci_m1_w12`** | +23.0 | +33.0 | *(none)* |
| W23 | 2 | 11 | 3,270 | 3,270 | **5,395** | 1.49 / 1.30 | 100% | **`ci_m1_w12`** | +23.0 | +35.5 | `acwr_spike_alert(warn)` |
| W24 | 2 | 12 | 1,126 | 1,126 | **3,251** | 0.76 / 0.45 | 100% | `ci_m2_w12` | +23.0 | +35.5 | *(finally sees M2 check-in on the last day of M2!)* |

---

### 2. Exact Failure Modes Discovered Over 6 Months (With File + Line Citations)

#### A. Progression Runway, Ceiling, Deload Floor & Load-Bleed Bugs
1. **Unbounded Linear Runaway (`dashboard/server/progression.ts:172-209`, `mobile-app/src/lib/progressionEngine.ts:185-211`):**
   - Simulating 48 clean sessions (2×/wk for 24 weeks at RPE 8.0, pain 0, grade B) for a 68 kg climber:
     - `max_hang_7_10s`: `+10 kg` → `+28 kg` (12 sess) → `+46 kg` (24 sess) → **`+82 kg` (221% BW on an 18mm edge!!)**.
     - `weighted_pullups_max`: `+15 kg` → `+45 kg` (12 sess) → `+75 kg` (24 sess) → **`+135 kg` added weight (299% BW!!)**.
   - **Schema Crash:** `SessionLogSchema` (`dashboard/server/types.ts:435`) enforces `addedWeightKg: z.number().min(-40).max(80)`. By session 27 of pull-ups (`+82.5 kg`) or session 47 of max hangs (`+80.5 kg`), the progression engine prescribes loads that **fail Zod validation and crash `POST /api/logs`!**
2. **Fake Consolidation Enforcement (`dashboard/server/progression.ts:211-214`):**
   - Prints *"Nota Feehally/López: consolidar al menos 2 sesiones limpias en la nueva carga"* while **still returning `action: 'progress'` and adding `+1.5 kg` / `+2.5 kg` on EVERY SINGLE SESSION**, never checking whether the climber completed ≥2 consecutive sessions at `previousLoadKg`!
3. **Unbounded Negative Deload Floor (`dashboard/server/progression.ts:141-145`):**
   - 10 consecutive pain-triggered deloads subtract `-2.5 kg` blindly every time: `+5 → +2.5 → 0 → -2.5 → -5 → ... → -20 kg`, with no `-10% total load` proportional math and no escalation to *"STOP & refer to physiotherapist after ≥2 consecutive pain deloads"*.
4. **Cross-Exercise `addedWeightKg` Contamination (`dashboard/server/progression.ts:70-71`, `scripts/sync_coach_bundle.py:676-678`):**
   - When a Tuesday gym session logs `addedWeightKg: 30.5` for `weighted_pullups_max` and leaves `loadUsed` blank on `nordic_posterior_chain` (or `core_climbing_tension`), BOTH TypeScript and Python fall back to session-level `log.addedWeightKg`, telling the climber: **`nordic_posterior_chain: lastLoad=+30.5 kg → Progress +2.5 kg (+33 kg Nordic Curls)`**!
5. **Progression Noise on Warmups & Assessments (`scripts/sync_coach_bundle.py:780-784`, `dashboard/server/progression.ts:375-384`):**
   - Both engines issue `[PROGRESS]` suggestions for `warmup_progressive_standard`, `warmup_dynamic_activation_board`, and `assessment_battery`!

#### B. Macrocycle 1 → Macrocycle 2 Rollover Catastrophe
1. **`weeklyLoadSeries` Sums M1 + M2 Together (`dashboard/server/analytics.ts:345-346`):**
   - Filters `sortedLogs.filter((l) => l.weekNumber === wk.weekNumber)` without `&& l.planId === plan.id`. Every week bar in Macrocycle 2 is the sum of M1 + M2 (e.g., W13 shows `5,303` instead of `2,182`; W18 shows `10,808` instead of `6,960`).
2. **`latestCheckIn` Stuck on `ci_m1_w12` for 11 Weeks (`dashboard/server/analytics.ts:647-650`):**
   - Sorts by `a.weekNumber - b.weekNumber || a.recordedAt.localeCompare(b.recordedAt)` (and `storage.ts:292` does the same!). Because M1 Week 12 has `weekNumber: 12`, it outranks M2 Weeks 1–11 (`weekNumber: 1..11`) for **77 consecutive days**. Result: **W18 `checkin_skin_alert` and W21 `checkin_pain_24h_alert` silently fail to fire!**
3. **`adherencePct` Frozen at 100% (`dashboard/server/analytics.ts:397-405`):**
   - Counts ALL historical `completedLogs` (52+) against `plan.microcycles` (max 48 sessions) and computes `maxLoggedWeek` across M1+M2 (immediately jumping to `12` on M2 Day 1). Even with 0% adherence in M2 W1–W11, dashboard displays **100% adherence**.
4. **`sessionId` Collision in `progression.ts` (`dashboard/server/progression.ts:305, 354`):**
   - Maps `sessionMap.set(session.id, session)` keyed solely on `w1_d1` (not `${plan.id}::${session.id}`). Historical M1 logs without `exerciseEntries` get attributed to M2's protocols for `w1_d1`, even when M2 changed protocols.
5. **`mergeSyncBundle()` Refuses Non-Template M2 Plan Rollover (`dashboard/server/storage.ts:456`):**
   - `if (parsedPlan.success && currentState.plan.isDraftTemplate && !parsedPlan.data.isDraftTemplate)` — once the user has a real M1 plan (`isDraftTemplate: false`), importing a sync bundle containing Macrocycle 2 silently returns `planUpdated: false` and leaves M1 in place!
6. **Mobile Roundtrip Corrupts Historical `weekNumber` (`mobile-app/src/lib/syncEngine.ts:188-195`):**
   - `inferWeekNumber(log.loggedAt, masterPlan)` clamps any M1 log predating `planM2.startDate` to `Math.max(1, negative)` → **`53/98` logs rewritten to `weekNumber: 1`** on mobile→dashboard sync!

#### C. ACWR & Chronic Load Math Bugs
1. **Cold-Start False Critical Spikes (`dashboard/server/analytics.ts:387`, `mobile-app/src/lib/analyticsEngine.ts:117`):**
   - Both divide 28-day sum by hardcoded `4` even when only 1–2 weeks of history exist. Dashboard's `avgPlannedWeek * 0.5` floor yields **W1 ACWR `2.16` (CRITICAL)** and **W2 `2.50` (CRITICAL)** when following the plan at 100%! Mobile has no floor and produces **W1 ACWR `4.00` (HIGH RISK)**!
2. **8-Day Inclusive Window Bug (`dashboard/server/analytics.ts:378`):**
   - `if (diffDays <= 7)` includes BOTH last Thursday (`diffDays === 7.0`) and this Thursday (`diffDays === 0.0`) — an **8-day window** containing 5 sessions instead of 4! (Compare `scripts/validar_plan.py:774`, which correctly uses strict `< 7`.)
3. **Anchor-to-Last-Log Distortion (`dashboard/server/analytics.ts:367-369`):**
   - Anchoring `latestTime` to `completedLogs[last].loggedAt` (e.g., W19 Thursday) pulls W18's Thu–Sun outdoor trip sessions into W19's acute window → W19 reports **`ACWR = 1.98` (CRITICAL)** while mobile's Sunday-anchored `computeAcwrMetrics()` reports **`1.07` (optimal)**! Also, if a climber takes 2 weeks off (0 sessions), `analytics.ts` stays frozen at their last active ACWR instead of decaying to `0.0` (underload).

#### D. 1-2-4-8 Pyramid Evolution & Stale Send Divergence
- Across 24 weeks of realistic sends (57 total: 36 routes, 21 boulders), `sync_coach_bundle.py pyramid-report` accurately tracked route progression (`6c` → `7a` → `7b` → `7b+` `flat_ready_to_push` with 2×7b+, 5×7b, 10×7a+, 8×7a) and detected boulder `steep_or_gapped` under `7A` (missing +5× `6B+`) plus `underrepresented:vertical (9.5%)`.
- **Stale Send Bug (2.5-year-old `8a` from `2024-06-15` injected):**
  - `dashboard/server/pyramidDiagnostics.ts:59` has **ZERO date-window filter** → reports `topGrade: "8a"`, `bottleneck: "narrow_base"` forever!
  - `mobile-app/src/lib/pyramidEngine.ts:186` (`diagnosePyramid`) ALSO has **ZERO date-window filter** → reports `topGrade: "8a"`, directly contradicting `computeSendPyramid()` (`pyramidEngine.ts:61-68`) in the **exact same file**, which applies a 12-month filter and reports `topGrade: "7b+"`!
- **5/8 Hallucinated Protocol IDs in `dashboard/server/pyramidDiagnostics.ts`:** `pyramid_volume_session`, `arc_aerobic_base`, `onsight_reading_drill`, `progressive_fall_practice`, and `silent_feet_precision` **do not exist** in `biblioteca/protocolos.json`.

#### E. Clinical Safety & Autoregulation Gaps
1. **5 Clinical Flags Silently Ignored by `applyClinicalAdjustmentToPlan()` (`dashboard/server/planDraft.ts:788-902`):**
   - Tested directly in W7 and W10: passing `checkin_pain_24h_alert`, `checkin_fatigue_af_alert`, `checkin_coros_recovery_alert`, `checkin_skin_alert`, or `youth_u16_guardrail` to `POST /api/plan/adapt` returns HTTP 200 with **`affectedWeeks: []` and an unmodified plan**!
2. **Joint-Blind Pain Adjustment (`dashboard/server/planDraft.ts:799-824`):**
   - In **W21 (elbow tendinopathy flare during `weighted_pullups_max`)**, `applyClinicalAdjustmentToPlan(plan, 'tendon_pain_alert', 9, protocolos)` ONLY swaps `def.highTendonLoad === true` blocks (`boulder_4x4_pe` isn't even HTL, `weighted_pullups_max` has `highTendonLoad: false`) — leaving **`weighted_pullups_max` untouched in `w9_d2`**!
   - In **W7 (ring finger A2 niggle)**, it swapped `max_hang_7_10s` → `tendon_hangs_long`, but left **55 min of 7a+/7b redpoint lead climbing** (`drill_redpoint_onsight_tactics`, `highTendonLoad: false`) untouched in `w7_d3`!
3. **No Auto-Triggering:** Even when critical flags (`pain_24h_baseline_alert`, `fatigue_grade_af_alert`, `acwr_spike_alert`) fire, `plan.json` is never auto-protected until the user manually clicks adapt; and `progression.ts` evaluates each protocol in isolation (so W7 finger pain on `w7_d3` deloads `max_hang_7_10s` while still advising `progress` on `limit_bouldering` or `weighted_pullups_max`!).

#### F. Bundle Scaling, Performance & Zero-Duplicate Integrity (The Bright Spot!)
At 6 months (**98 logs + 57 sends + 24 check-ins + 17 benchmarks + full 12-week plan**):
- **Bundle size:** `451.8 KB` (`462,647 bytes` — well within Express's 5 MB limit).
- **Latency:** Dashboard `buildSyncBundle()` = **`29.25 ms`**, Dashboard `mergeSyncBundle()` re-import = **`67.23 ms`** (includes atomic disk writes + Markdown re-export), Mobile `mergeIncomingSyncBundle()` (2 passes) = **`2.65 ms`**.
- **Zero-Duplicate Idempotency:** Verified **100% PASS** across ALL THREE stacks:
  - TypeScript `storage.ts`: `+0 added / ~0 updated / =98 logs, 57 sends, 24 checkins, 17 benchmarks`.
  - Mobile `syncEngine.ts`: 1st pass `+98/+57/+24`, 2nd pass `+0/+0/+0`.
  - Python `scripts/sync_coach_bundle.py import`: `+0 added / ~0 updated / =98 logs, 57 sends, 24 checkins, 17 benchmarks`.

---

## Prioritized Remediation Roadmap (`P0` / `P1` / `P2`)

### P0 — Critical Clinical Safety, Math & Data-Corruption Bugs (Fix Immediately)

1. **Enforce `protocol.contraindicatedInjuries` + ALL `requiredPrehabProtocolIds` in `planDraft.ts`:**
   - File: `dashboard/server/planDraft.ts:63-102, 666`
   - Fix: In `isProtocolAllowed()`, check `profile.injuries.some(i => i.status === 'active' && p.contraindicatedInjuries.includes(i.type))` → `return false`. Replace `[...requiredPrehabIds][0]` with a rotation/inclusion of **all** `requiredPrehabIds` (deduplicating against already-added blocks in `rehab_foundation` so `pulley_progressive_rehab` is never added twice in one session!).
2. **Fix Macrocycle Rollover Scoping Across Analytics, Storage, Progression & Mobile Sync:**
   - Files: `dashboard/server/analytics.ts:345-405, 647-650`, `dashboard/server/storage.ts:292, 456`, `dashboard/server/progression.ts:305, 354`, `mobile-app/src/lib/syncEngine.ts:188-195`
   - Fix:
     - Scope `weeklyLoadSeries`, `adherencePct`, and `maxLoggedWeek` to `l.planId === plan.id` (keep calendar-date ACWR cross-plan!).
     - Sort `checkins` strictly by `recordedAt` (`Date.parse(a.recordedAt) - Date.parse(b.recordedAt)`), NOT `weekNumber` first!
     - Key `sessionMap` by `${plan.id}::${session.id}` or match via `exerciseEntries`.
     - Allow `mergeSyncBundle()` to update `plan` when incoming `plan.createdAt > current.plan.createdAt` (or `plan.id !== current.plan.id` with newer `startDate`), not only when `isDraftTemplate === true`.
     - Preserve original `planId` & `weekNumber` on mobile `WorkoutLogEntry` instead of recomputing/clamping against the newest `masterPlan.startDate`.
3. **Fix ACWR Cold-Start & 8-Day Window Math:**
   - Files: `dashboard/server/analytics.ts:367-395`, `mobile-app/src/lib/analyticsEngine.ts:94-130`
   - Fix: Use strict `diffDays < 7` and `diffDays < 28` (not `<= 7`); anchor to `Math.max(latestLogTime, now)` or explicit `nowMs`; during the first `<21` days of logging (`spanDays < 21`), divide chronic sum by `Math.max(1, ceil(spanDays / 7))` (or report `status: 'insufficient'` / EWMA seeded with planned load) so Week 1–3 at 100% adherence never fires fake CRITICAL spikes!
4. **Fix Intra-Session Lead-Before-Hangboard Order & Validator Blind Spot:**
   - Files: `dashboard/server/buildUserPlan.ts:423-478`, `scripts/validar_plan.py:537-566`, `mobile-app/src/lib/planEngine.ts:60-73`
   - Fix: Move `max_hang_7_10s` **BEFORE** `drill_redpoint_onsight_tactics` (immediately after warmup) in `w1_d3`–`w3_d3` and `w5_d3`–`w7_d3`. In `validar_plan.py`, forbid `finger_max` / `campus` after ANY climbing block `>=25 min` (regardless of `technique_drill` category!). In `planEngine.ts`, rank `finger_max` / `power_rfd` appropriately or distinguish short technical warmup drills (<15m) from 50m redpoint/tactics sessions.
5. **Add Physiological Ceilings, Consolidation State, Deload Floors & Scoped Load Extraction in Progression Engines:**
   - Files: `dashboard/server/progression.ts:63-76, 141-215`, `mobile-app/src/lib/progressionEngine.ts:160-211`, `scripts/sync_coach_bundle.py:676-678`
   - Fix:
     - Enforce **real 2-session consolidation** (check that the last 2 performed logs used the same `loadKg` with `rpe <= 8.5` & `pain <= 1` before bumping!).
     - Cap `recommendedLoadKg` by `%BW` (e.g., max `+60% BW` for 18–20mm hang or `+75% BW` for pull-ups, and hard-clamp to `SessionLogSchema` `[-40, 80]`) and switch to micro-steps (`+0.5–1.0 kg`) or `-2 mm` edge progression above `150% BW`.
     - Replace flat `-2.5 kg` deload with `-10%` of total load (clamped at bodyweight/assisted floor) and escalate to *"Stop & Clinical Review"* after ≥2 consecutive pain deloads.
     - Never fall back to session-level `log.addedWeightKg` for `general_strength`/`core` blocks (prevents pull-up weight bleeding into Nordic curls!), and exclude `warmup` and `assessment` categories from progression suggestions.
6. **Wire ALL Clinical Flags & Joint-Specific Substitutions into `applyClinicalAdjustmentToPlan()`:**
   - File: `dashboard/server/planDraft.ts:788-902`
   - Fix: Handle `checkin_pain_24h_alert`, `checkin_fatigue_af_alert`, `checkin_coros_recovery_alert`, `checkin_skin_alert`, and `youth_u16_guardrail`. Make pain adjustments **joint-aware** (e.g., `elbowPain >= 3` removes `pull_max`/`weighted_pullups_max` & adds `elbow_eccentric_rehab`; `fingerPain >= 3` cuts `finger_max`, `campus`, `limit_bouldering`, `boulder_4x4_pe`, AND hard lead projecting!).

### P1 — High-Impact Coaching Quality & Reliability Fixes

7. **Protect Youth `<16` & Novices in `meso_3` (`power_pe`) and Enforce Master `>50` Rules:**
   - File: `dashboard/server/planDraft.ts:355, 420-427, 485, 610-637`
   - Fix: Keep `youthU16` and `novice` out of `power_pe`/`limit_bouldering`/`lockoff_isometric` (use `base_aerobic_skill` / `volume_mileage_boulders` / `boulder_pyramids` fallbacks so novices never get empty main blocks!). For `master50`, actually set warmup `durationMinutes: 30`, forbid `weighted_pullups_max` on recovering elbow, and prevent consecutive high-RPE days.
8. **Fix 1-Week Taper Math, `volumeMultiplier` Application & Block Duration Sync:**
   - Files: `dashboard/server/planDraft.ts:305-308, 695-699`, `dashboard/server/buildUserPlan.ts:186, 278-315`
   - Fix: Allocate 2 full weeks to `meso_4` (`peak_taper`) for 12-week plans (e.g., 3-4-3-2 or 4-3-3-2), scale individual block durations proportionally so `sum(blocks.durationMinutes) === session.durationMinutes`, and implement progressive W11 (-40%) → W12 (-55–60%) taper cut + 2 rest days before peak.
9. **Fix `pyramidDiagnostics.ts` Hallucinated Protocol IDs & 12-Month Rolling Window Parity:**
   - Files: `dashboard/server/pyramidDiagnostics.ts:59, 101-279`, `mobile-app/src/lib/pyramidEngine.ts:186`
   - Fix: Replace all 5 non-existent protocol IDs with verified IDs from `biblioteca/protocolos.json` (`boulder_pyramids`, `arc_aerobic_cap`, `drill_redpoint_onsight_tactics`, `mental_progressive_falling`, `drill_silent_feet_glue_hands`) and add a configurable 12-month rolling window (matching `computeSendPyramid` and `sync_coach_bundle.py`).
10. **Fix `classifyClimberTier()` Boulder vs Route Scale Equivalence & Discipline Specificity:**
    - File: `dashboard/server/planDraft.ts:28-37, 625-633`
    - Fix: Classify Font `8A` (V11) as `elite` (boulder `>= 7C+` / `8A` ≠ French `7c+` / `8a` route!). Respect `primaryDiscipline === 'sport_lead'` when choosing PE protocols (`lead_route_intervals` first, not `boulder_4x4_pe`) and leverage `system_board`/`spray_wall`/`one_arm_hang_prog` for `elite` boulderers.

### P2 — Coaching Polish & Personal Plan Calibration

11. **Re-calibrate `training/plan.json` (`buildUserPlan.ts`) for the 7a → 7b Ski/Bike Climber:**
    - Smooth W4→W5 transition (e.g., W4 deload -30–35% instead of -43.5%, W5 ramp without simultaneous Campus + Heavy 90% 1RM DL + 5×MAW).
    - Replace premature Campus Laddering (1-3-5) with 40° System Board / dynamic bouldering + properly placed fresh `max_hang_7_10s` (2×/wk or 1×/wk fresh before climbing).
    - Deduplicate Tuesday RDL & Planks (`general_strength_weights` + `climbers_back_postural_correction`), trim Tuesday from 124m → ~75–85m, drop redundant `weighted_pullups_max` during high-climbing weeks (pull-ups are already 138% BW!), and separate `horst_repeaters_10_5` from `lead_route_intervals` in W9–W10.
    - Move W8 max re-testing from Monday (`w8_d1`) to end of deload week (W8 Thu/Sat).
    - Quantify `externalLoad.otherSports` (bike + ski touring) into a visible external-load budget warning when total weekly hours exceed recovery capacity.
12. **Fix Mobile `planEngine.ts` Template Ordering Warning:**
    - File: `mobile-app/src/lib/planEngine.ts:375-386, 540-550`
    - Fix: Align Meso 4 template exercise ordering with `validateSession()` so built-in templates ship with 0 warnings.

# QA Hands-On Field Report & Improvement Roadmap (Climbing Coach & Beta-Tester)

**Evaluator:** `qa-climber-tester` (Pragmatic Climbing Coach & Gym Beta-Tester)  
**Test Persona Simulated:** 7a sport / 6B+ boulder aiming for 7b across all styles, 68 kg, daily bike commuting (3 h/wk) + weekend ski touring (4 h/wk), mild right ring-finger A2 niggle (`3/10`) on Wednesday `w1_d3`.  
**Scope Tested Hands-On:**
1. Layer 1–3 KB & CLIs (`scripts/query_coach_kb.py`, `scripts/validar_plan.py`, `scripts/sync_coach_bundle.py`)
2. Live Dashboard API (`http://127.0.0.1:3001`) + UI code audit (`dashboard/src/components/*`, `dashboard/server/progression.ts`)
3. Mobile App (`Atlas Escalada`) chalky-hands gym UX & end-to-end Master Plan -> Timer -> Log -> Sync -> Progression linkage (`mobile-app/src/*`, `AndroidManifest.xml`)
4. First-time user walkthrough & command verification of `GUIA_USO_SISTEMA.md`

---

## 1. Honest Overall Score & Verdict

| Dimension | Score | Honest Verdict |
| :--- | :---: | :--- |
| **Scientific / Coaching Rigor (KB + Validator + Pyramid)** | **9.0 / 10** | Best-in-class evidence grounding. Zero fluff, deterministic `validar_plan.py` clinical gate, fast verbatim Layer-1 citations, and genuinely useful 1-2-4-8 pyramid + style/onsight gap diagnostics. |
| **PC Dashboard (`dashboard/`)** | **8.0 / 10** | Clean, technical, zero gamification. Live LAN API + CORS work cleanly out of the box. Needs per-block weight entry in `LogView.tsx` and filtering of progression badges on non-load blocks (stretching/warmups). |
| **Mobile App at the Gym (`mobile-app/`)** | **6.5 / 10** | Core timer & Crimpd-style library are strong, **but** the newly integrated Master Plan ("Living Coach") workflow has **3 real P0 end-to-end linkage bugs** (Android cleartext LAN block, dropped `sessionId` -> `"free_session"`, and `20 min` fallback duration / lost `highTendonLoad` when finishing the timer) plus noticeable chalky-hands friction. |
| **Operational Guide (`GUIA_USO_SISTEMA.md`)** | **9.2 / 10** | Exceptionally accurate against the real codebase: every tested CLI command, port (`3001`/`5173`/`5174`), and UI button label matched verbatim, with only 3 minor clarifications needed. |
| **OVERALL SYSTEM SCORE** | **8.1 / 10** | **Production-worthy coaching brain, beta-stage gym execution.** Fix the 4 `P0` linkage/safety bugs below (all small, surgical fixes — ~1–2 hours total!) and this jumps straight to a **9.2/10** daily driver. |

---

## 2. What Works Great (Verified Hands-On)

1. **`scripts/query_coach_kb.py` — Fast, Verbatim, Coach-Grade Lookup:**
   - `injuries --type pulley` returned exact `pulley_a2_a4` active/recovering/history contraindications (14 forbidden protocols), `2/10` max pain, 24 h baseline rule, H-taping cues, and 5 DOI/book citations in <1 s.
   - `show b08__activity_28_creating_inward_and_outward_arcs` pulled the exact verbatim Markdown table from `book_08_self_coached_climber.md#L724-L738` (p. 194).
   - `show pulley_progressive_rehab` pulled full v2 JSON with sets/reps/edge/citations cleanly.
   - `conflicts --topic repeaters` & `--topic taper` surfaced crisp cross-author consensus tables (López-Rivera `10:5`, Hörst `Table 8.6`, Feehally `7:3`, Mobråten `7:3`, Consuegra/Mujika taper) with exact profile switch rules.
   - Invalid protocol ID (`show nonexistent_protocol_xyz`) exited cleanly with `exit 1` and clear error message.
2. **`scripts/validar_plan.py` — Rock-Solid Deterministic Safety Gate:**
   - Clean baseline pass on `training/plan.json`: `PASS (0 errors) | 0 warning(s)` (`12w / 48s / 237b / 14 HTL`).
   - **Scenario B (Pain 4/10 + 24 h rule fail + Grade `D`):** caught all 3 warnings (`LOG_PAIN_HIGH`, `LOG_PAIN_24H_RULE`, `LOG_FATIGUE_GRADE_DF`).
   - **Scenario C (Active `pulley_a2_a4` + back-to-back outdoor HTL session):** exited `1` with **28 hard errors**, catching all 26 contraindicated blocks (`boulder_pyramids`, `max_hang_7_10s`, `campus_*`, `horst_repeaters_10_5`, `limit_bouldering`, etc.), `TENDON_48H_VIOLATION` (`24h < 48h`), `WARMUP_MISSING`, and `INJURY_MISSING_PREHAB` (`['pulley_progressive_rehab', 'tendon_glides_lumbricals']`).
3. **`scripts/sync_coach_bundle.py` — True Idempotency & Actionable Pyramid Report:**
   - Tested on a temp copy of `training/` (`--training-dir`): `export` -> `import --dry-run` (`+4 logs, +8 sends, +1 checkin`) -> real `import` -> second `import` (`+0 added, ~0 updated, =4/=8/=1/=3 unchanged`, `exit 0`).
   - `pyramid-report` on our 8 simulated route sends nailed the coaching call: flagged `steep_or_gapped` under `7a` (`6c need +1`, `6b+ need +7`), detected `[wide_gap]` (`4 steps: 6b OS vs 7a RP`), detected `underrepresented:slab (0.0%)` & `underrepresented:dynamic (0.0%)`, and generated runnable `query_coach_kb.py` follow-up commands (all verified `exit 0`).
4. **Live Dashboard HTTP / LAN Server (`dashboard/server/index.ts`):**
   - Spun up live on port `3001` (`0.0.0.0:3001`) and probed:
     - `GET /api/health` -> `200 OK`
     - `GET /api/state` -> `200 OK` (`analytics, benchmarks, checkins, latestCheckIn, logs, plan, profile, progressionByProtocol, pyramidDiagnostics, sends`)
     - `GET /api/sync/bundle` -> `200 OK` (`schemaVersion: 2`, `bundleVersion: "2.1"`, `source: "dashboard"`, `plan: plan_7b_personal_v2_20261207`)
     - `GET /api/progression` -> `200 OK` (`byProtocol, bySessionBlock, summary`)
     - `OPTIONS /api/sync/bundle` with `Origin: http://192.168.1.50:5173` -> `204 No Content`, `Access-Control-Allow-Origin: *`, `Access-Control-Allow-Methods: GET,POST,PUT,DELETE,OPTIONS`, `Access-Control-Allow-Headers: Content-Type,Authorization`.
5. **Master Plan `protocolId` Match Inside Mobile Timer History:**
   - Verified `mobile-app/src/lib/logbookEngine.ts:194-241` (`getLastExerciseLog`) and `mobile-app/src/lib/progressionEngine.ts:83-116` (`findLatestMatchingLog`): both match `entry.exerciseId === block.protocolId` inside `exerciseEntries[]`. So *if* a climber records `+12 kg` inside `exerciseEntries`, next week's Timer and `CoachSyncModal` do find the prior protocol record.

---

## 3. Real Bugs, Broken Linkages & Friction Points Found

### P0 — Must-Fix Bugs (Break Core End-to-End Loops or Clinical Safety)

#### P0.1 — Android APK Blocks Wi-Fi LAN Sync (`Vía A`) by Default
- **Where:** `mobile-app/android/app/src/main/AndroidManifest.xml:4-10` & `mobile-app/capacitor.config.json:1-12`
- **What happens:** Neither `android:usesCleartextTraffic="true"` nor a LAN `networkSecurityConfig` is present in `AndroidManifest.xml`. On Android 9+ (API 28+), WebView blocks plain `http://192.168.x.x:3001/api/sync/bundle` requests at the OS level, causing 1-tap **«Sincronizar LAN»** to fail in the installed APK despite the PC server and firewall being configured correctly.
- **Note:** `GUIA_USO_SISTEMA.md:340` already warns users about this exact issue in troubleshooting, confirming it is an unpatched manifest gap.

#### P0.2 — Master Plan `sessionId` Is Dropped on Mobile Logging -> Breaks Dashboard Tracking
- **Where:** `mobile-app/src/App.tsx:543-556` (`handleLogMasterSession`), `mobile-app/src/App.tsx:1086-1111` (`QuickTimerDrawer.onLogFinished`), and `mobile-app/src/lib/syncEngine.ts:209` (`mapMobileLogToV2`).
- **What happens:**
  1. `handleLogMasterSession(session)` never passes `session.id` (e.g., `w1_d3`) into `setLogSeed(...)`. Neither does `handleLaunchMasterSession` / `timerState`.
  2. When exporting to the PC Dashboard/CLI, `syncEngine.ts:209` computes `sessionId: log.exerciseId || 'free_session'`. Because `log.exerciseId` is `undefined`, **every Master Plan session logged on the phone exports as `sessionId: "free_session"`**.
  3. On the PC Dashboard (`dashboard/src/components/PlanView.tsx:218`), `const logged = logs.find((l) => l.sessionId === s.id)` **never matches**, so sessions completed on mobile never show the green `Reg. RPE ...` badge on the weekly plan cards!

#### P0.3 — Finishing the Timer on a Master Plan Session Logs `20 min` & Drops `highTendonLoad`
- **Where:** `mobile-app/src/App.tsx:1086-1111` (`QuickTimerDrawer.onLogFinished`) vs `mobile-app/src/data/generated/ejercicios.json`.
- **Verified evidence:** We ran a cross-check across all 37 unique `protocolId`s in `training/plan.json` against `mobile-app/src/data/generated/ejercicios.json`: **`0 / 37` match**.
- **What happens:** In `App.tsx:1087-1100`, `onLogFinished` tries to resolve duration, category, and `highTendonLoad` via `byId.get(q.exerciseId)` (`ejercicios.json`). Because `0/37` Master Plan protocol IDs exist in `byId`, `queueResolved` is always `[]`. Consequently:
  - A **121-minute** Wednesday session (`w1_d3`) pre-fills as **`20 min`** (corrupting sRPE and ACWR if the tired climber taps Save without noticing!).
  - **`highTendonLoad` becomes `undefined`** even on `w1_d3` (`highTendonLoad: true`), blinding mobile tendon-load warnings (`logbookEngine.ts:51`).

#### P0.4 — Cross-Engine Clinical Safety Drift (Grade `C` on Mobile & Finger Pain `3/10` in `validar_plan.py`)
- **Drift A (Mobile Grade `C` Bug):** `mobile-app/src/lib/progressionEngine.ts:186` checks `if (log.rpe <= 8.5 && completed && maxPain <= 1)` and **omits `log.sessionGrade !== 'C'`**, contradicting Dashboard (`dashboard/server/progression.ts:176`) and CLI (`scripts/sync_coach_bundle.py:652`). A climber logging a flat/fatigued Grade `C` session at RPE 8 gets told **`Subir carga (+1–2 kg)`** on their phone while the PC Dashboard tells them **`Mantener carga`**!
- **Drift B (`validar_plan.py` Blind Spot on Finger Pain `3/10`):** `biblioteca/reglas_lesiones.json` (`pulley_a2_a4`) defines max acceptable finger pain as **`2/10`**, and both progression engines trigger `DELOAD` at `maxPain >= 3`. Yet `scripts/validar_plan.py:700` only warns at `>= 4` (`LOG_PAIN_HIGH`). In our hands-on test (Scenario A: `fingerPain: 3`, `pain24hFollowUp: 2`), `validar_plan.py` exited `0` with **`0 warnings`** — completely silent on a Wednesday finger niggle above the `2/10` pulley threshold.

---

### P1 — High-Impact UX & Coaching Upgrades

#### P1.1 — Nonsensical `[DELOAD -2.5 kg / -10%]` Badges on Stretching, Warmups & Mental Drills
- **Where:** `scripts/sync_coach_bundle.py:594-642`, `dashboard/server/progression.ts:128-169`, `dashboard/src/components/PlanView.tsx:245-266`, `mobile-app/src/lib/progressionEngine.ts:161-183`.
- **Observed in live simulation:** Logging `fingerPain: 3` on `w1_d3` caused `progression-report` to emit `DELOAD -2.5 kg / -10% load / -1 set` for **`feehally_10_daily_stretches`**, **`mental_visualization_dual_mode`**, and **`antagonist_wrist_forearm`**. Similarly, `PlanView.tsx` paints red deload chips on warmups and stretches. Only load-bearing climbing/finger/strength blocks should receive mechanical load deloads; warmup/mobility/prehab/mental blocks should show neutral/rehab guidance (or suppress load-delta chips).

#### P1.2 — Chalky-Hands Gym Friction on Mobile App (Tap Count & Tiny Pre-filled Inputs)
Simulating a climber walking into the gym with chalk on their hands:
1. **3–4 taps just to see today's Master Plan session:** App opens on `Entrenos` (catalog), and the home screen's `todaySession` banner (`mobile-app/src/App.tsx:236-244`) **ignores `masterPlan`** and only reads the generic Crimpd template! The climber must tap `Sync` -> select their current week (because `CoachSyncModal.tsx:69` hardcodes `useState<number>(1)` and resets to `S1` every time!) -> scroll to Wednesday -> tap `6 bloques` (just to see progression) -> tap `Entrenar (Cronómetro)`.
2. **No "Completed ✓" badge on Master Plan sessions in `CoachSyncModal.tsx:329-388`:** You can't tell at a glance which days of Week 3 you already did.
3. **95-character text jammed into a 96px input box:** `App.tsx:553` pre-fills `WorkoutLogModal.tsx:190` (`w-24`) with `b.intensityPrescription` (e.g., `"MAW 18–20mm semiarqueo + mano abierta, 10 s con 3 s de margen (EL 3 s), 3 min descanso, regla ±15°"`). Typing `"+12 kg"` with chalky fingers requires selecting & deleting 95 chars inside a 96 px box!
4. **No numeric next-kg target on Mobile & no Timer `+1 kg / -1 kg` nudge for Master Plan:**
   - Dashboard computes exact next kg (`Progresar +1.5 kg (+13.5 kg)`, `dashboard/server/progression.ts:186-188`), whereas `mobile-app/src/lib/progressionEngine.ts:189-198` never parses `lastLoadUsed` and `CoachSyncModal.tsx:424-433` doesn't even display `advice.lastLoadUsed`.
   - `syncEngine.ts:802` sets `adjustKind: 'none'`, disabling live `+1 kg / -1 kg` buttons inside `QuickTimerDrawer` for Master Plan hangs/pull-ups.
5. **`WorkoutLogModal.tsx` missing `shoulderPain`, `pain24h`, and RPE `1–3`:** Lines `274-293` merge `"Dolor codo/hombro"` into `elbowPain` (so shoulder pain is misclassified as elbow pain on Dashboard/CLI sync!), there is no `pain24h` toggle for next-day updates, and RPE buttons `[4..10]` (`line 204`) omit RPE `1–3` for recovery/mobility days.

#### P1.3 — Coaching Order Critique on `training/plan.json` (`w1_d3`) & `validar_plan.py`
- **Where:** `training/plan.json` (`w1_d3` blocks 2 & 3) and `scripts/validar_plan.py:63-70`.
- **Observation as a climbing coach:** On Wednesday (`w1_d3`), the plan schedules `drill_redpoint_onsight_tactics` (**44 min of 4 onsight 6c–7a lead routes at RPE 6–8/10**) **BEFORE** `max_hang_7_10s` (MAW 18–20 mm max hangs). `validar_plan.py` passed it only because `drill_redpoint_onsight_tactics` has `category: "technique_drill"` inside `NEURAL_FRESH_CATEGORIES`. Physiologically, 4 hard onsight lead routes accumulate substantial forearm metabolic fatigue and CNS drain before maximal finger recruitment, lowering force output and raising A2 pulley risk. `max_hang_7_10s` should be placed **before** 44 min of RPE 6–8 lead routes (right after warmup + visualization), and `validar_plan.py` should warn when a `finger_max` block follows any `>=30 min` climbing block with `RPE >= 7`.

#### P1.4 — Dashboard `LogView.tsx` Missing Per-Block `exerciseEntries[]` & Stale State Minor Bugs
- **Where:** `dashboard/src/components/LogView.tsx:31-58, 95-121` & `dashboard/src/components/ProfileView.tsx:58`.
- **Observation:** Dashboard `LogView.tsx` only lets you enter one `addedWeightKg` per session (not per block), so logging a hybrid session (e.g., weighted pull-ups + max hangs) can't store separate kg per protocol. Also, `LogView.tsx` is a 1,139-line mega-file whose `prefillSession` only seeds `useState` on mount (works today only because `App.tsx` unmounts tabs, fragile if tabs ever persist), and `ProfileView.tsx:58` doesn't sync `form` via `useEffect` if `profile` updates externally.

---

### P2 — Nice-to-Have Polish (KB CLI & Guide)

1. **`scripts/query_coach_kb.py` bilingual search & index hygiene:**
   - `--search "quiet feet"` returned **0 matches** (while `"silent feet"` / `"pies silenciosos"` returned `b08__activity_3_silent_feet`). Adding a small bilingual synonym map (`quiet feet <-> silent feet <-> pies silenciosos`, `hangboard <-> multipresa`, `pulley <-> polea`) would improve coach ergonomics.
   - `b01__lesiones_comunes_dedos_articulaciones_codo_hombro` ("Protocolos de Lesiones Comunes... y Menores") is erroneously tagged `YOUTH-FORBIDDEN` in `biblioteca/motor/indice_protocolos.json` (likely regex false-positive from mentioning campus inside the injury reference).
   - `rules` subcommand lacks `--limit` (unlike `protocols`).
2. **`scripts/sync_coach_bundle.py` `progression-report` output clarity:**
   - When `lastLoadUsed` is present (e.g. `"+12 kg"`), compute and display the explicit numeric target (`+12 kg -> +13.5 kg` or `-2.5 kg -> +9.5 kg`) just like `dashboard/server/progression.ts` already does.
3. **`GUIA_USO_SISTEMA.md` — 3 tiny accuracy polish tweaks (out of a very strong guide!):**
   - **Line 345 (`MARKDOWN_SYNC_OUTDATED`):** Clarify that `Mi Plan -> Descargar Plan (.md)` downloads `plan_entrenamiento_<fecha>.md` to the browser's `Downloads/` folder and does **not** overwrite `training/plan.md` automatically (user must move/rename it, or ask the Coach IA to regenerate `training/plan.md`).
   - **Line 147 (Mobile `progress` badge condition):** Note that the documented rule (`sin nota C/D/F`) matches Dashboard/CLI; Mobile App needs P0.4 fixed so Grade `C` stops showing `Subir carga`.
   - **Line 119 (`68kg`):** Minor phrasing — say `(p. ej., 68kg)` since another athlete's profile will show their own body weight.

---

## 4. Prioritized Improvement Roadmap

| Priority | Item | Exact Files | Effort | Value / Impact |
| :---: | :--- | :--- | :---: | :--- |
| **P0** | Enable LAN cleartext traffic for Android 9+ APK (`networkSecurityConfig` for RFC1918 LAN IPs or `usesCleartextTraffic="true"`) | `mobile-app/android/app/src/main/AndroidManifest.xml` (+ `res/xml/network_security_config.xml`) | **15 min** | **Critical** — Unblocks Vía A Wi-Fi LAN 1-tap sync on real Android phones. |
| **P0** | Propagate `masterSessionId`, `durationMinutes`, and `highTendonLoad` from Master Plan -> `QuickTimerDrawer` -> `WorkoutLogModal` -> `syncEngine.ts` | `mobile-app/src/App.tsx`, `types.ts`, `WorkoutLogModal.tsx`, `syncEngine.ts` | **45 min** | **Critical** — Fixes `sessionId: "free_session"` breakage on Dashboard `PlanView` and fixes `20 min` / missing `highTendonLoad` on timer finish. |
| **P0** | Fix Grade `C` progression check on Mobile + add `LOG_FINGER_PAIN_3` warning (`fingerPain >= 3`) in `validar_plan.py` | `mobile-app/src/lib/progressionEngine.ts:186`, `scripts/validar_plan.py:700` | **20 min** | **Critical** — Eliminates unsafe contradictory coaching between phone, PC, and clinical gate. |
| **P1** | Suppress mechanical `-2.5 kg / -10%` deload badges on non-load protocols (`warmup`, `mobility_flexibility`, `antagonist_prehab`, `mental_drill`, `rehab`) | `scripts/sync_coach_bundle.py`, `dashboard/server/progression.ts`, `mobile-app/src/lib/progressionEngine.ts` | **30 min** | **High** — Removes distracting noise from Dashboard, CLI, and Mobile progression views. |
| **P1** | Make Master Plan a first-class gym screen: auto-detect current week from `startDate`, show today's Master Plan card on home tab, show ✓ on logged sessions, fix `loadUsed` prefill (leave empty or use last logged kg instead of 95-char prescription!), parse numeric next kg on Mobile | `mobile-app/src/App.tsx`, `CoachSyncModal.tsx`, `WorkoutLogModal.tsx`, `progressionEngine.ts` | **2–3 h** | **Very High** — Cuts gym tap count from 4 taps to 1 tap and makes chalky-hands logging effortless. |
| **P1** | Reorder `w1_d3` (and similar days) so `max_hang_7_10s` runs BEFORE 44 min of RPE 6–8 lead routes; add `validar_plan.py` warning when `finger_max` follows long/hard wall blocks | `training/plan.json` (+ `plan.md`), `scripts/validar_plan.py` | **30 min** | **High** — Better tendon safety and neural recruitment quality on hangboard days. |
| **P1** | Separate `shoulderPain` slider + optional 24 h follow-up toggle + RPE `1–10` in `WorkoutLogModal.tsx`; add per-block `exerciseEntries` quick-inputs to Dashboard `LogView.tsx` | `mobile-app/src/components/WorkoutLogModal.tsx`, `dashboard/src/components/LogView.tsx` | **1.5 h** | **Medium-High** — Clean clinical signal parity across mobile and PC. |
| **P2** | Bilingual search synonyms in `query_coach_kb.py`, fix `YOUTH-FORBIDDEN` false-positive on `b01__lesiones_comunes_*`, numeric target kg in `sync_coach_bundle.py progression-report`, and 3 small doc clarifications in `GUIA_USO_SISTEMA.md` | `scripts/query_coach_kb.py`, `biblioteca/motor/indice_protocolos.json`, `scripts/sync_coach_bundle.py`, `GUIA_USO_SISTEMA.md` | **45 min** | **Medium** — Extra polish for daily coaching speed. |

---

## 5. Cleanliness Verification

- Temporary test directory `work/qa_tmp/` created for isolated simulations and **completely deleted** after testing.
- SHA-256 hashes of all 6 files in `training/*.json` verified **100% unchanged** before and after QA.
- Production code, `biblioteca/*`, `dashboard/*`, `mobile-app/*`, `scripts/*`, `.agent/*`, and `GUIA_USO_SISTEMA.md` were **not modified**.

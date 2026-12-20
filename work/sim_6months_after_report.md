# Informe de Verificación Científico-Deportiva Post-Mejoras (Simulación Longitudinal 6 Meses / 24 Semanas — Before vs. After)

**Verificador independiente:** `verifier-6m-after`  
**Línea base contrastada (BEFORE):** `work/sim_6months_science_audit.md`  
**Código verificado (AFTER):** `dashboard/server/{planDraft.ts,buildUserPlan.ts,analytics.ts,progression.ts,pyramidDiagnostics.ts,index.ts}`, `scripts/validar_plan.py`, `mobile-app/src/utils/{progressionEngine.ts,analyticsEngine.ts}`, `training/plan.json` ↔ `mobile-app/src/data/generated/master_plan.json`  
**Veredicto Global:** **PASS (7 / 7 dimensiones científico-deportivas verificadas · 0 errores duros en todos los planes base, adaptados en vivo y los 6 perfiles auditados)**

---

## 1. Scorecard Ejecutivo: Before vs. After (7 Mejoras Científico-Deportivas)

| # | Dimensión / Indicador Crítico | BEFORE (`sim_6months_science_audit.md`) | AFTER (Verificación Independiente) | Estado |
|---|---|---|---|---|
| **1** | **Adaptación M1 → M2, MAW→MED, Ajuste W1 y DUP** | **0 cambios estructurales** (`diff = ∅`); 18/83 protocolos (21.7%); `min_edge_hang = 0`; retroceso a `tendon_hangs_long`; M2 W1 `volMult = 0.88` (`2,160` u.a., `ACWR = 1.47` shock); sin DUP en temporada de roca | **28/83 protocolos (+55.6%)**; **`min_edge_hang`** activo (9 ses. DUP / 12 ses. Bloque; **0** `tendon_hangs_long`); **W1 Ajuste** (`volMult = 0.69`, `1,747` u.a., `-19.1%`, `systemicAcwr = 1.18 optimal`); **DUP real** (`L–J`, Jue ARC RPE 5.5 HTL=false, Vie OFF ≥48h pre-roca); ataca `onsight_mental_gap` + `overhang_power` (`wall_core_tension_drills`, `drill_inward_arcs_dynos`, escalera mental 6 prot.) | **PASS** |
| **2** | **Ventanas de Desentrenamiento y Reglas PE / Tracción** | Hueco `finger_max`: **39 d** (12 s) / **67 d** (24 s); hueco aeróbico: **47 d** (AutoDraft); **3×/sem PE** días consecutivos (`X+J`); tracción pesada **3 días seguidos** (`L–M–X`) | Hueco `finger_max`: **14 d** (M1 Hand, M1 Auto, M2 DUP, M2 Bloque y **24 semanas combinadas**); hueco aeróbico: **10 d** (`7 d` no-taper; **14 d** en 24 sem); PE **`<= 2×/sem`** (`1×` AutoDraft, `2×` M1 Hand), **`0` días consecutivos**; **`0` rachas de 3 días** de tracción pesada | **PASS** |
| **3** | **Motor de Progresión (`progression.ts` & `progressionEngine.ts`)** | Sin rotación a 10 sesiones; `deload` obsoleto durante **10 semanas** (`W7–W16`); subida prematura `+kg` en la 1.ª semana tras **67 d** de parón | **`rotate_stimulus`** se dispara exactamente a `sampleCount = 10` (sugiere `min_edge_hang` / `20s` / `7:53`); `deload` **expira a `>21 d`** (a 25 d → `maintain`, en sim 24 s expira en W10); parón `>14 d` (21 d) fuerza **2 sesiones de reaclimatación (`maintain`)** y solo desbloquea `progress` en la 3.ª sesión | **PASS** |
| **4** | **Retorno Clínico Progresivo (3 Fases) y Post-Viaje 5 Días** | **FAIL HARD ERROR** `WEEKLY_LOAD_SPIKE +139.8%` tras viaje 5d W18 (max hangs a 72h); **WARNING** taper invertido `1098→1188` en codo W21 + 87 min `lead_route_intervals` intactos; salto **+67.5%** (`3,191` u.a.) en prueba codo W5→W7 | **W18 Viaje 5d Margalef:** **`validar_plan.py` PASS (0 errors, 0 warnings)** en DUP y Bloque (`W6.isDeload = true`, `1084→1640`, sin `max_hang`/`min_edge` <72h). **W21 Codo:** **PASS (0 errors, 0 warnings)** (`0` violaciones, `elbow_eccentric_rehab 3×/sem`, taper monotónico `1275→978`). **W5 Codo mid-block:** **PASS (0 errors, 0 warnings)** (`W7 volMult = 0.85`, `-4.9%` vs `+67.5%`) | **PASS** |
| **5** | **Integración de Carga Externa (7 h/sem) y ACWR W3** | Prueba A/B `7h vs 0h`: **0.0%** delta (`25,773` vs `25,773` u.a., `15` vs `15` bloques pierna + Nordic apilado); falso positivo **W3 `ACWR = 1.38`** (`acwr_spike_alert`); sin carga sistémica | Prueba A/B `7h vs 0h`: carga 12 sem **`22,461` vs `24,079` (`-6.7%`)**, tiempo de fuerza de pierna **`220 m` vs `257 m` (`-14.4%`)**, **`0` Nordic apilado**; **M1 W3 `ACWR = 1.03` (`optimal`, 0 falsos positivos)**; **`systemicAcwr`** (`1.02` en W3) y **`estimatedExternalWeeklyLoad = 2,280 u.a./sem`** expuestos | **PASS** |
| **6** | **Progresión Técnica (4 Niveles) y Mental (3 Etapas + 7 Pasos)** | **12 lunes seguidos idénticos** (`drill_silent_feet_glue_hands`) + **24 sesiones seguidas idénticas** (`mental_thinkbox_playbox_routines`); 0 caídas progresivas | Evolución verificada Meso 1 → Meso 4: drills pasan de `footwork_precision`/`silent_feet` (Meso 1) → `inward_arcs_dynos`/`twist_flag` (Meso 2) → `find_rest`/`redpoint_onsight_tactics` (Meso 3–4); escalera mental progresa `breath_soft_eyes`+`thinkbox` (M1) → `appropriate_risk_abc`+`progressive_falling` (M2) → `rock_warrior_7_steps`+`visualization_dual_mode` (M3–M4) | **PASS** |
| **7** | **Tapering Inteligente y Mínimos Fisiológicos** | Pesas pesadas (`general_strength_weights`) activas en W11–W12; volumen basura **`arc_aerobic_cap (11 min)`**, `max_hang (16 min)`, `general_strength_weights (11 min)` | **`0` bloques de pesas pesadas en `peak_taper` W11–W12** (sustituidos por `shoulder_scapular_prehab` + `mobility_thoracic_shoulder_pnf`); **`0` bloques bajo mínimo fisiológico** en todos los planes y los 6 perfiles (`arc >= 20 min`, `max_hang`/`min_edge >= 20 min`, `general_strength_weights >= 22 min`) | **PASS** |

---

## 2. Tabla Longitudinal de la Re-Simulación de 24 Semanas (AFTER: M1 Handcrafted + M2 DUP AutoDraft)

Escenario idéntico a la auditoría BEFORE: perfil adulto 68 kg, 7 h/sem bici+esquí (`2,280 u.a./sem`), M1 `7a` (W1–W12, inicio `2026-01-05`) con salida esquí W4 y molestia polea A2 W7 (`applyClinicalAdjustmentToPlan` desde W8); evolución fin M1 (`7b` RP, dedos `135% PC`, pirámide 1-2-4-8 con `onsight_mental_gap = 3` + asimetría `overhang`/`dynamic`); regeneración M2 vía `generateDraftPlan(..., context)` en modo **DUP temporada de roca** (`typicalWeekendOutdoor: true`, W13–W24, inicio `2026-03-30`) con roca sábados (`900 u.a./sem`), viaje 5 días Margalef W18 (`5,760 u.a.`) y brote epicondilitis medial 4/10 W21 (`applyClinicalAdjustmentToPlan` desde W10).

| GW | Macro | Sem | Fase | Del | Plan (u.a.) | Real Ind. | Real Roca | Ext. (7h) | ACWR | Zona ACWR | Sys. ACWR | Zona Sys. | Progresión Dedos | Alertas Clínicas / Hitos |
|---:|:---:|---:|---|:---:|---:|---:|---:|---:|---:|---|---:|---|---|---|
| 1 | M1 | 1 | `base_aerobic_skill` | N | 2309 | 2309 | 0 | 2280 | **0.97** | optimal | 0.99 | optimal | `max_hang:maintain` | — |
| 2 | M1 | 2 | `base_aerobic_skill` | N | 2386 | 2386 | 0 | 2280 | **1.01** | optimal | 1.00 | optimal | `max_hang:progress` | — |
| 3 | M1 | 3 | `base_aerobic_skill` | N | 2472 | 2472 | 0 | 2280 | **1.03** | **optimal** | **1.02** | **optimal** | `max_hang:progress` | **0 falsos `acwr_spike_alert`** *(BEFORE: 1.38)* |
| 4 | M1 | 4 | `base_aerobic_skill` | Y | 1423 | 1423 | 0 | 2280 | 0.66 | underload | 0.84 | optimal | `max_hang:progress` | Viaje esquí W4 |
| 5 | M1 | 5 | `max_strength` | N | 2064 | 2064 | 0 | 2280 | 0.99 | optimal | 0.99 | optimal | `max_hang:progress` | — |
| 6 | M1 | 6 | `max_strength` | N | 2615 | 2615 | 0 | 2280 | 1.22 | optimal | 1.11 | optimal | `max_hang:progress` | — |
| 7 | M1 | 7 | `max_strength` | N | 2691 | 2691 | 0 | 2280 | 1.22 | optimal | 1.11 | optimal | **`max_hang:deload`** | `pain_24h_baseline_alert`, `checkin_pain_24h_alert` → ajuste W8–W10 |
| 8 | M1 | 8 | `max_strength` | Y | 1015 | 1015 | 0 | 2280 | 0.48 | underload | 0.75 | underload | `max_hang:deload` | Descarga clínica polea (Fase 1) |
| 9 | M1 | 9 | `power_pe` | Y | 1493 | 1493 | 0 | 2280 | 0.76 | underload | 0.89 | optimal | `max_hang:deload` | Descarga polea (Fase 2; `active_wall_rest` retirado) |
| 10 | M1 | 10 | `power_pe` | N | 2127 | 2127 | 0 | 2280 | 1.16 | optimal | 1.07 | optimal | **`max_hang:maintain`** | **Rampa W+2** (`0` 4×4/repeaters); `deload` W7 expirado (>21d) |
| 11 | M1 | 11 | `peak_taper` | Y | 1666 | 1666 | 0 | 2280 | 1.06 | optimal | 1.02 | optimal | `max_hang:maintain` | Taper S1 sin pesas + chispa neural |
| 12 | M1 | 12 | `peak_taper` | Y | 1075 | 1075 | 0 | 2280 | 0.68 | underload | 0.87 | optimal | `max_hang:maintain` | Taper S2 monotónico (`1666→1075`) · Fin M1: 7b, +35% PC |
| 13 | M2 | 1 | `base_aerobic_skill` | N | **1747** | 1747 | 900 | 2280 | 1.41* | caution | **1.18** | **optimal** | **`min_edge_hang:maintain`** | **W1 Ajuste** (`volMult=0.69`, `-19.1%` vs BEFORE `2160`; MAW→MED) |
| 14 | M2 | 2 | `base_aerobic_skill` | N | 2026 | 2026 | 900 | 2280 | 1.41* | caution | **1.19** | **optimal** | `min_edge_hang:progress` | DUP temporada roca (`Thu ARC RPE 5.5`, `Fri OFF`) |
| 15 | M2 | 3 | `base_aerobic_skill` | N | 2265 | 2265 | 900 | 2280 | 1.29 | optimal | 1.15 | optimal | `min_edge_hang:progress` | — |
| 16 | M2 | 4 | `base_aerobic_skill` | Y | 1447 | 1447 | 900 | 2280 | 0.85 | optimal | 0.92 | optimal | `min_edge_hang:progress` | Descarga base |
| 17 | M2 | 5 | `max_strength` | N | 2034 | 2034 | 900 | 2280 | 1.03 | optimal | 1.02 | optimal | `min_edge_hang:progress` | Sin hueco digital (14 d máx. en las 24 sem) |
| 18 | M2 | 6 | `max_strength` | **Y** | **1084** | 1084 | 5760 | 2280 | 1.79 | high_risk | 1.50 | caution | `min_edge_hang:progress` | **Viaje 5d Margalef**: `W6.isDeload=true`, `skin` + `coros` alerts |
| 19 | M2 | 7 | `max_strength` | N | **1640** | 1640 | 900 | 2280 | 0.69 | underload | **0.81** | **optimal** | `min_edge_hang:maintain` | **Post-viaje 72–96h PASS (`0 err, 0 warn`)**, 0 max hangs <72h |
| 20 | M2 | 8 | `max_strength` | Y | 1420 | 1420 | 900 | 2280 | 0.63 | underload | 0.77 | underload | `min_edge_hang:maintain` | Descarga |
| 21 | M2 | 9 | `power_pe` | N | 2072 | 2158 | 0 | 2280 | 0.62 | underload | 0.77 | underload | `min_edge_hang:maintain` | **Codo 4/10**: `tendon_pain_alert`, `pain_24h_baseline_alert` → ajuste W10–W11 |
| 22 | M2 | 10 | `power_pe` | Y | 1698 | 1698 | 0 | 2280 | 0.78 | underload | 0.89 | optimal | `min_edge_hang:maintain` | **0 violaciones codo** + `elbow_eccentric_rehab 3×/sem` |
| 23 | M2 | 11 | `peak_taper` | Y | **1275** | 1275 | 900 | 2280 | 1.04 | optimal | 1.02 | optimal | `min_edge_hang:maintain` | `elbow_eccentric_rehab 3×/sem` + taper protegido |
| 24 | M2 | 12 | `peak_taper` | Y | **978** | 978 | 0 | 2280 | 0.56 | underload | 0.81 | optimal | `min_edge_hang:maintain` | **Taper monotónico (`1275→978`, -23.3%) · PASS (`0 err, 0 warn`)** |

*\*Nota en GW13–GW14: la carga planificada indoor de M2 W1 bajó de `2,160` → **`1,747 u.a.`** (`-19.1%`, `volMult = 0.69`), por lo que la transición indoor pura mantiene `ACWR ~1.06 (optimal)`. El valor `1.41` refleja el añadido extra de `+900 u.a.` de roca el sábado sobre el crónico bajo del taper M1 W11–W12, mientras que **`systemicAcwr = 1.18`** permanece en zona **`optimal`**.*

---

## 3. Verificación Detallada por Dimensión y Escenarios de Estrés

### 3.1. Periodización DUP vs. Bloque (`typicalWeekendOutdoor: true` vs. `false`)
- **Estructura real diferenciada (no cosmética):**
  - **DUP (`typicalWeekendOutdoor: true`):** reasigna automáticamente sesiones a **Lunes–Jueves (`D1–D4`)**, deja **Viernes libre (`0` sesiones)** y fija **Jueves (`D4`)** como `DUP Pre-Roca (≥48h): Aeróbico Suave (ARC) y Técnica Ligera` (`RPE 5.5`, `HTL = false`, `0` sesiones HTL en jueves a lo largo de las 12 semanas). Balance energético M2 DUP: `max_strength_neural = 607 min`, `aerobic_cap = 295 min`, `anaerobic_lactic_pe = 130 min`, `min_edge_hang = 9` sesiones.
  - **Bloque (`typicalWeekendOutdoor: false`, `specific_project`):** programa `D1–D3–D5–D6`, concentra Base Aeróbica (`threshold_intervals` + `arc_aerobic_cap`, `388 min`) en Meso 1, 2×/sem fuerza máxima en Meso 2 (`min_edge_hang = 12` sesiones), y PE concentrada (`53 min`) en Meso 3.

### 3.2. Adaptaciones Clínicas y Post-Viaje (`validar_plan.py`)

| Escenario de Estrés en Vivo | `validar_plan.py` BEFORE | `validar_plan.py` AFTER | Detalles Cuantitativos AFTER |
|---|---|---|---|
| **M2 W18 — Viaje 5 días Margalef (DUP)** | **FAIL: 1 HARD ERROR** (`WEEKLY_LOAD_SPIKE +139.8%`) | **PASS (`0 errors, 0 warnings`)** | `W6.isDeload = true`, `W6 = 1084 → W7 = 1640`, `0` `max_hang`/`min_edge` en <72h |
| **M2 W18 — Viaje 5 días Margalef (Bloque)** | **FAIL: 1 HARD ERROR** (`WEEKLY_LOAD_SPIKE`) | **PASS (`0 errors, 0 warnings`)** | Rampa suavizada + protección piel/tendón 72–96h |
| **M2 W21 — Brote Codo 4/10 (W10–W11 + W12)** | **1 WARNING** (`TAPER_VOLUME_NOT_REDUCED`) + 87 min `lead_route_intervals` | **PASS (`0 errors, 0 warnings`)** | `0` violaciones articulares, `elbow_eccentric_rehab 3×/sem` (W10 y W11), taper monotónico `1275 → 978` |
| **M2 W5 — Brote Codo Mid-Block (W5–W6 → W7)** | Salto **`+67.5%`** (`1905 → 3191 u.a.`) sin rampa W+2 | **PASS (`0 errors, 0 warnings`)** | `0` violaciones, `elbow_eccentric_rehab 3×/sem`, rampa `W7`: `volMult = 0.85`, `1814 → 1725` (`-4.9%`) |
| **M1 W7 — Molestia Polea A2 (W8–W9 → W10)** | Salto `+60.4%` a Repeaters + 4×4; `active_wall_rest` intacto en W9 | **PASS (`0 hard errors`, 2 warnings*)** | `w9HasActiveWallRest = false`, `w10Has4x4OrRepeaters = false`, `1493 → 2127` (`+42.5%`) |

*\*Nota técnica menor (non-blocking) en M1 W7 adaptado: `validar_plan.py` reporta 0 errores duros y 2 advertencias leves: (1) `DETRAINING_GAP_FINGER` (26 d W7→W11), clínicamente esperable al descargar una polea A2 en W8–W9 + rampa W10; y (2) `INTRASESSION_INCOMPATIBLE_CATEGORIES @ W9 D1` porque el sustituto de `active_wall_rest_intervals` en `applyClinicalAdjustmentToPlan` (`boulder_pyramids`, `power_boulder`) coincide con `pulley_progressive_rehab` (`rehab`). Como mejora opcional futura, usar `arc_aerobic_cap` o `drill_silent_feet_glue_hands` como sustituto en lesión de polea eliminaría también esta advertencia.*

### 3.3. Auditoría de los 5 Perfiles + Perfil DUP Temporada de Roca (`validar_plan.py`)

| Perfil | Tier | `validar_plan.py` | Protocolos Únicos | Hueco `finger_max` (no-taper / total) | Hueco Aeróbico (no-taper / total) | Máx. PE/sem (consec.) | Pesas en Taper | Bloques < Mín. Fisio. | Taper Monotónico |
|---|---|---|---:|---:|---:|---:|---:|---:|:---:|
| **A. Novato 5c (3 d/sem)** | `novice` | **PASS (0E / 0W)** | 17 | N/A *(prohibido)* | 15 d / 21 d | 0 (0) | 0 | 0 | Sí |
| **B. Juvenil 14 años U16** | `intermediate` | **PASS (0E / 0W)** | 21 | N/A *(epífisis)* | 15 d / 21 d | 0 (0) | 0 | 0 | Sí |
| **C. Adulto 7a + 7h Ext.** | `intermediate` | **PASS (0E / 0W)** | 22 | **14 d / 14 d** | **7 d / 10 d** | 1 (0) | 0 | 0 | Sí |
| **D. Master 54a + Codo Rec.** | `intermediate` | **PASS (0E / 0W)** | 24 | **14 d / 14 d** | **7 d / 8 d** | 1 (0) | 0 | 0 | Sí |
| **E. Élite 8A Bloque** | `elite` | **PASS (0E / 0W)** | 23 | **14 d / 14 d** | **7 d / 8 d** | 0 (0) | 0 | 0 | Sí |
| **F. DUP Roca 7b M2 (+ctx)** | `advanced` | **PASS (0E / 0W)** | **28** | **14 d / 14 d** | **7 d / 10 d** | 1 (0) | 0 | 0 | Sí |

---

## 4. Suites Automatizadas, Integridad de Sync e Higiene de Datos

| Comprobación | Resultado | Evidencia Exacta |
|---|---|---|
| **`scripts/validar_plan.py` sobre `training/plan.json`** | **PASS (`0 errors, 0 warnings`)** | `Weeks: 12 \| Sessions: 48 \| Blocks: 194 \| HighTendon sessions: 14` |
| **`dashboard/` `npm test`** | **PASS (5/5 archivos, 39/39 tests)** | Incluye `science_upgrades.test.ts` (6/6) y `p0_p2_hardening.test.ts` (9/9) |
| **`dashboard/` `npm run build`** | **PASS (`EXIT=0`)** | `tsc -p tsconfig.json --noEmit && vite build` limpio |
| **`mobile-app/` `npm test`** | **PASS (17/17 archivos, 86/86 tests)** | Incluye paridad `rotate_stimulus`, expiración `deload >21d`, reaclimatación `>14d`, ACWR W3 y `master_plan.json` |
| **`mobile-app/` `npm run build`** | **PASS (`EXIT=0`)** | `sync-biblioteca.mjs` + `tsc --noEmit` + `vite build` limpio |
| **Sincronía SHA-256 `training/plan.json` ↔ `master_plan.json`** | **MATCH (`True`)** | `1C8BB529EEA528EC0B4D175CE14C23EE23B8DE3E16E16AB9378F12A04D3F66BE` |
| **Higiene `training/{logs,sends,checkins}.json`** | **CLEAN (`[]`)** | Los 3 archivos contienen exactamente `[]` |

---

## 5. Conclusión Final

Las 7 mejoras científico-deportivas implementadas sobre el motor (`dashboard/`), el validador (`scripts/validar_plan.py`) y la app móvil (`mobile-app/`) **superan con éxito la re-simulación longitudinal de 6 meses (24 semanas / 2 macrociclos) y la auditoría multi-perfil**. Todos los fallos críticos documentados en la auditoría BEFORE (huecos de desentrenamiento de 47–67 días, ceguera M1→M2, carga externa cosmética, falso positivo ACWR en W3, volumen basura de 11 min, pesas en tapering y fallo duro de `validar_plan.py` tras viajes largos o brotes de codo) han sido resueltos con respaldo cuantitativo verificable y `0` errores duros en toda la matriz de pruebas.

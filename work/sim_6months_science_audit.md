# Auditoría Científico-Deportiva de 6 Meses (24 Semanas / 2 Macrociclos) — Motor de Planificación de Escalada

**Auditor:** `scientist-6m-audit` (Fisiología del Ejercicio, Ciencias del Deporte y Entrenamiento de Escalada)  
**Código auditado (post-fix):** `dashboard/server/planDraft.ts`, `dashboard/server/buildUserPlan.ts`, `dashboard/server/analytics.ts`, `dashboard/server/progression.ts`, `dashboard/server/pyramidDiagnostics.ts`, `scripts/validar_plan.py`  
**Base de evidencia contrastada:** 8 manuales auditados (`biblioteca/libros/book_01..08.md`), `biblioteca/motor/matriz_consenso.md`, `biblioteca/motor/reglas_decision.json`, `biblioteca/motor/arbol_decision.md`, `biblioteca/protocolos.json` (83 protocolos v2) y `biblioteca/reglas_lesiones.json`.

---

## 0. Veredicto Ejecutivo (Crítica Escéptica)

El sistema actual es **estructuralmente seguro en condiciones estáticas de laboratorio** (`validar_plan.py` pasa con 0 errores en los planes recién generados), **pero suspende en ciencia del entrenamiento longitudinal a 6 meses**. Mientras que el plan artesanal `buildUserPlan.ts` (M1) corrige manualmente muchos defectos, el motor generativo real (`planDraft.ts`) y los módulos adaptativos (`analytics.ts`, `progression.ts`) presentan **fallos fisiológicos severos** al simular un escalador realista durante 24 semanas con evolución de nivel, temporada de roca, carga externa (7 h/sem bici + esquí), viajes largos y dos episodios lesivos (molestia de polea W7 y epicondilitis medial W21):

| Indicador Crítico (Simulación 24 Semanas) | Valor Medido en Motor Actual | Estándar Científico (8 Manuales) | Veredicto |
|---|---|---|---|
| **Uso real del catálogo v2 (`protocolos.json`)** | **18 / 83 protocolos (21.7%)** en M1 y M2 AutoDraft | Adaptación por nivel, disciplina, pirámide y estilo | **CRÍTICO (Estático)** |
| **Adaptación M1 → M2 (7a→7b, +35% dedos, roca fin de sem, brecha OS 3 gr)** | **0 cambios estructurales** (misma plantilla 4-4-2-2; ignora `benchmarks`, `pyramidDiagnostics`, `outdoorCalendar`, `projectStyle`) | DUP en temporada de roca (`book_05 pp. 457–459`); MAW→MED (`book_04 p. 124`); ataque a cuello de botella (`book_08 pp. 304–306`) | **CRÍTICO (Ciego)** |
| **Brecha máxima sin estímulo aeróbico (`aerobic_climbing`)** | **47 días seguidos** (W4→W11 en AutoDraft 12 sem) | Mantener ≥1–2×/sem; caída -23% mitocondrial a 3 sem / -50% en 7 d (`book_04 pp. 255–256`; `book_05 p. 219`; `book_07 p. 328`) | **CRÍTICO (Desentrenamiento)** |
| **Brecha máxima sin fuerza máx. de dedos (`finger_max`)** | **39 días** (12 sem) / **67 días seguidos** (24 sem: W7→W17) | **≤14 días máx.** sin cargar dedos (`book_01 p. 642`; `book_02 p. 114`; `book_07 p. 274`) | **CRÍTICO (Desentrenamiento + Riesgo tendinoso)** |
| **Impacto de 7 h/sem de carga externa (bici + esquí) en `planDraft.ts`** | **0.0%** (`25,773` vs `25,773` u.a.; `15` vs `15` bloques de pierna; añade *Nordic curls* en W5–W7) | Integración en estrés total y recorte de piernas/volumen (`book_07 pp. 54, 224`; `book_01 pp. 517–519`) | **CRÍTICO (Cosmético)** |
| **Progresión técnica y mental en M2 (12 semanas)** | **12 semanas seguidas** de `drill_silent_feet_glue_hands` (L) + **24 sesiones seguidas** de `mental_thinkbox_playbox` (X/J) | 4 Niveles de Aprendizaje Motor (`book_08 pp. 212–216`); Caídas en 3 etapas (`book_06 pp. 398–402`) | **ALTO (Estancado)** |
| **Validación `validar_plan.py` tras adaptaciones en vivo (Viaje 5d + Codo)** | **FAIL: 1 HARD ERROR** (`WEEKLY_LOAD_SPIKE +139.8%` en M2 W7) + **1 WARNING** (taper invertido W11→W12) + **+67.5% salto abrupto** post-lesión | Retorno gradual progresivo sin saltos >+25–35% (`book_01 pp. 517–519, 540–560`; `book_05 pp. 564–585`; `book_07 p. 525`) | **CRÍTICO (Roto en vivo)** |

---

## 1. Diseño de la Simulación Longitudinal (24 Semanas / 2 Macrociclos)

Se ejecutó una simulación determinista sobre el código real en producción (`generateDraftPlan`, `applyOutdoorTripToPlan`, `applyClinicalAdjustmentToPlan`, `computeTrainingAnalytics`, `computeProgressionReport`, `computePyramidDiagnostics` y `validar_plan.py`) sin modificar `training/*.json`:

- **Perfil Base M1 (`training/profile.json`, Semanas Globales W1–W12, inicio `2026-01-05`):** Adulto 68 kg, 6 años escalando, vía `7a` (6c+ OS), bloque `6B+`, objetivo `specific_project` (`7b en todos los estilos`), 4 días/sem (`L–J`), 150 min/sesión, equipo completo (`hangboard`, `system_board`, `campus_board`, `weights_rings`), limitantes `['power_endurance', 'technique', 'mobility_flexibility']`, carga externa **7 h/sem** (3h bici commuting baja + 4h esquí de travesía moderado ≈ **2,280 u.a./sem**). Benchmarks W0: dedos `128% PC` (+19 kg), tracción `138% PC` (18 dominadas). Se auditó en paralelo el plan artesanal `buildUserPlan.ts` (`M1 Handcrafted`) y el generado por `planDraft.ts` (`M1 AutoDraft`).
- **Eventos Reales Simulados en M1 (W1–W12):**
  - **W4 (Sáb–Dom):** Salida de esquí de travesía (`applyOutdoorTripToPlan`, `ski_touring`).
  - **W7 Miércoles:** Molestia de polea A2 en última serie de `max_hang_7_10s` (`fingerPain=3`, `pain24hFollowUp=3`, `painBackToBaseline24h=false`, Check-In W7 `pain24hIssues=true`) → dispara `pain_24h_baseline_alert` y `checkin_pain_24h_alert` → se aplica `applyClinicalAdjustmentToPlan(..., fromWeek=8)`.
  - **W12 (Fin M1):** Encadene objetivo `7b` (placa). Benchmarks evolucionan a **`135% PC` (+35% PC de lastre)** en 20 mm 7 s. Se registran 15 encadenes en pirámide 1-2-4-8 (`1×7b`, `2×7a+`, `4×7a`, `8×6c+`, todos en placa/vertical; mejor OS `6c+`) → `pyramidDiagnostics.ts` detecta **`onsight_mental_gap` (brecha de 3 grados)** + **`style_asymmetry` (0% desplome, 0% dinámico)**.
- **Regeneración M2 vía `planDraft.ts` (Semanas Globales W13–W24 = M2 W1–W12, inicio `2026-03-30`):** Perfil actualizado a `7b` vía / `6C` bloque (nivel sube de `intermediate` → **`advanced`**), `goalType: 'sport_lead'` (también probado con `specific_project` + `projectStyle: 'overhang_power'`), `outdoorCalendar.typicalWeekendOutdoor = true`, viaje de 5 días en W18 (`2026-05-06`–`2026-05-10`), limitantes `['mental', 'technique', 'power_endurance']`, `fallComfortLevel: 2` (`miedo_caidas_a_vista`), manteniendo 7 h/sem de carga externa.
- **Eventos Reales Simulados en M2 (W13–W24):**
  - Escalada en roca habitual los sábados (`900` u.a./sem).
  - **W18 (M2 W6, Mié–Dom):** Viaje de roca de 5 días a Margalef (`applyOutdoorTripToPlan`, `intensity: 'high'`, 4 días de roca × 180 min × RPE 8 = `5,760` u.a., piel `2/5`, recuperación COROS `48%`).
  - **W21 (M2 W9, Martes):** Brote de epicondilitis medial (`elbowPain=4`, `pain24hFollowUp=3`, `painBackToBaseline24h=false`) → dispara `tendon_pain_alert`, `pain_24h_baseline_alert`, `checkin_pain_24h_alert` → se aplica `applyClinicalAdjustmentToPlan(..., fromWeek=10)`. Se ejecutó además una prueba controlada de brote de codo en **M2 W5** para auditar el retorno en mitad de ciclo (W5–W6 → W7).

---

## 2. Tabla Cuantitativa Maestra de las 24 Semanas (sRPE, ACWR, Carga Externa y Progresión)

| GW | Macro | Sem | Fase | Del | Plan (u.a.) | Real Ind. | Real Roca | Ext. Est. (7h)* | ACWR Motor | Zona ACWR | Progresión `max_hang_7_10s` | Alertas Clínicas Disparadas |
|---:|:---:|---:|---|:---:|---:|---:|---:|---:|---:|---|---|---|
| 1 | M1 | 1 | `base_aerobic_skill` | N | 2358 | 2358 | 0 | 2280 | 1.30 | optimal | `maintain (+18kg)` | — |
| 2 | M1 | 2 | `base_aerobic_skill` | N | 2443 | 2443 | 0 | 2280 | 1.35 | caution | `progress (+19.5kg)` | — |
| 3 | M1 | 3 | `base_aerobic_skill` | N | 2530 | 2530 | 0 | 2280 | **1.38** | **caution** | `maintain (+19.5kg)` | **`acwr_spike_alert` (falso positivo)** |
| 4 | M1 | 4 | `base_aerobic_skill` | Y | 1405 | 1405 | 0 | 2280 | 0.64 | underload | `maintain (+19.5kg)` | — *(viaje esquí W4)* |
| 5 | M1 | 5 | `max_strength` | N | 2070 | 2070 | 0 | 2280 | 0.98 | optimal | `progress (+21kg)` | — |
| 6 | M1 | 6 | `max_strength` | N | 2664 | 2664 | 0 | 2280 | 1.23 | optimal | `maintain (+21kg)` | — |
| 7 | M1 | 7 | `max_strength` | N | 2741 | 2741 | 0 | 2280 | 1.23 | optimal | **`deload (+18kg)`** | **`pain_24h_baseline_alert`, `checkin_pain_24h_alert`** |
| 8 | M1 | 8 | `max_strength` | Y | **957** | 957 | 0 | 2280 | 0.45 | underload | `deload (+18kg)` *(stale)* | — *(ajuste clínico W8–W9)* |
| 9 | M1 | 9 | `power_pe` | Y | 1570 | 1570 | 0 | 2280 | 0.79 | underload | `deload (+18kg)` *(stale)* | — |
| 10 | M1 | 10 | `power_pe` | N | **2518** | 2518 | 0 | 2280 | 1.29 | optimal | `deload (+18kg)` *(stale)* | — *(+60.4% salto post-lesión a Repeaters+4×4)* |
| 11 | M1 | 11 | `peak_taper` | Y | 1632 | 1632 | 0 | 2280 | 0.98 | optimal | `deload (+18kg)` *(stale)* | — |
| 12 | M1 | 12 | `peak_taper` | Y | 1120 | 1120 | 0 | 2280 | 0.65 | underload | `deload (+18kg)` *(stale)* | — *(Fin M1: 7b RP, +35% PC dedos)* |
| 13 | M2 | 1 | `base_aerobic_skill` | N | 2160 | 2160 | 900 | 2280 | **1.47** | **caution** | `deload (+18kg)` *(stale)* | **`acwr_spike_alert` (shock post-taper)** |
| 14 | M2 | 2 | `base_aerobic_skill` | N | 2319 | 2319 | 900 | 2280 | **1.43** | **caution** | `deload (+18kg)` *(stale)* | **`acwr_spike_alert`** |
| 15 | M2 | 3 | `base_aerobic_skill` | N | 2453 | 2453 | 900 | 2280 | 1.25 | optimal | `deload (+18kg)` *(stale)* | — |
| 16 | M2 | 4 | `base_aerobic_skill` | Y | 1469 | 1469 | 900 | 2280 | 0.79 | underload | `deload (+18kg)` *(stale)* | — |
| 17 | M2 | 5 | `max_strength` | N | 2341 | 2341 | 900 | 2280 | 1.06 | optimal | `progress (+19.5kg)` | — *(re-entrada tras 67 d sin max hangs!)* |
| 18 | M2 | 6 | `max_strength` | N | **1000** | 614 | **5760** | 2280 | **1.66** | **high_risk** | `progress (+19.5kg)` | **`acwr_spike_alert`, `checkin_skin_alert`, `checkin_coros_recovery_alert`** |
| 19 | M2 | 7 | `max_strength` | N | **2398** | 2398 | 900 | 2280 | 0.86 | optimal | `maintain (+19.5kg)` | — *(validar_plan ERR: +139.8% spike W6→W7)* |
| 20 | M2 | 8 | `max_strength` | Y | 1436 | 1436 | 900 | 2280 | 0.61 | underload | `maintain (+19.5kg)` | — |
| 21 | M2 | 9 | `power_pe` | N | 2261 | 2357 | 0 | 2280 | 0.66 | underload | `maintain (+19.5kg)` | **`tendon_pain_alert`, `pain_24h_baseline_alert`, `checkin_pain_24h_alert`** |
| 22 | M2 | 10 | `power_pe` | Y | 1983 | 1983 | 0 | 2280 | 0.80 | optimal | `maintain (+19.5kg)` | — *(87 min `lead_route_intervals` intactos con codo 4/10!)* |
| 23 | M2 | 11 | `peak_taper` | Y | **1098** | 1098 | 900 | 2280 | 0.92 | optimal | `maintain (+19.5kg)` | — *(taper invertido W11=1098 → W12=1188)* |
| 24 | M2 | 12 | `peak_taper` | Y | **1188** | 1188 | 0 | 2280 | 0.63 | underload | `maintain (+19.5kg)` | — *(validar_plan WRN: `TAPER_VOLUME_NOT_REDUCED`)* |

*\*`Ext. Est.` = 3 h bici commuting × RPE 4 (720 u.a.) + 4 h esquí/MTB × RPE 6.5 (1,560 u.a.) = 2,280 u.a./sem **completamente invisibles** para el cálculo de ACWR del motor.*

---

## 3. Auditoría Crítica de las 7 Dimensiones Científico-Deportivas

### Dimensión 1 — Inteligencia de Adaptación y Periodización M1 → M2

**Veredicto: SUSPENSO GRAVE.** `planDraft.ts` repite casi verbatim la misma plantilla rígida 4-4-2-2 en M1 y M2 sin inteligencia adaptativa.

1. **`generateDraftPlan()` es estructuralmente ciego al estado evolutivo del escalador (`planDraft.ts:317–321`, `index.ts:186–200`):** Su firma ni siquiera acepta `benchmarks`, `sends`/`pyramidDiagnostics`, `logs` ni `previousPlan`. Al regenerar M2 tras 12 semanas de evolución, toda la telemetría ganada en M1 se descarta.
2. **Selección de modelo de periodización meramente cosmética (`planDraft.ts:414–482`):**
   - Aunque el escalador entra en **temporada de roca continua** (`outdoorCalendar.typicalWeekendOutdoor = true`), el motor **nunca implementa DUP (*Daily Undulating Periodization*)** (`book_05 pp. 457–459, Table 10.1`; `matriz_consenso.md` Conflicto 5) ni deja las 48 h previas libres de alta carga antes del fin de semana en roca (`book_05 pp. 454, 470, 476`; `book_01 p. 598`).
   - Tampoco implementa **Base 8 sem + Peak 6 sem** (`book_02 p. 233`) ni **Transición/Base/Específico** real (`book_07 pp. 76–82, 306`, donde `availableBaseWeeks < 12` exige omitir fase Específica).
   - Peor aún: al cambiar `goalType` de `specific_project` (`block_conjugate`) a `sport_lead` (`linear_hybrid`), **solo cambia el texto del título/racional** — la diferencia de protocolos y sesiones generadas entre ambos modelos es el **conjunto vacío (`diff = ∅`, exactamente los mismos 18 protocolos)** y los mesociclos son siempre `w1=4, w2=4, w3=2, w4=2`.
   - `profile.projectStyle` (`overhang_power`) y `outdoorCalendar.upcomingTrips` **no se leen ni una sola vez** en `planDraft.ts`.
3. **Subutilización masiva del catálogo auditado:** De los **83 protocolos ejecutables v2** en `biblioteca/protocolos.json`, `planDraft.ts` solo emplea **18 protocolos (21.7%)** tanto en M1 como en M2. Al pasar de M1 (intermedio `7a`) a M2 (avanzado `7b`, `fallComfortLevel: 2`, limitante `mental`), únicamente intercambia 2 protocolos (`drill_find_rest` → `mental_thinkbox_playbox` y `feehally_10_daily` → `flexibility_forearm_posterior`).
4. **Shock ACWR en la transición M1 → M2 y bug de arranque en frío (`analytics.ts:415–423`):**
   - Tras el tapering de W11–W12 (`1632 → 1120` u.a.), M2 W1 arranca de golpe a `volMult = 0.88` (`2160` indoor + `900` roca = `3060` u.a.), provocando `ACWR = 1.47` (W13) y `1.43` (W14). Falta un microciclo inicial de **Recuperación/Ajuste** (`book_04 p. 249`, 3–7 días tras estrés biológico; `book_07 pp. 76–82, 547`).
   - **Bug aritmético en `analytics.ts:415–423`:** En W1–W3 con adherencia del 100% (`2358 → 2443 → 2530`), el motor dispara un **falso positivo `acwr_spike_alert` en W3 (`ACWR = 1.38`)** porque `spanDays = 20.2 < 21` da `activeWeeksInWindow = ceil(21.2/7) = 4`, haciendo `missingWeeks = 0` y dividiendo solo **3 semanas** de carga real (`7331`) entre **4** (`chronic28d = 1833` en vez de `2444`)!

---

### Dimensión 2 — Ventanas de Desentrenamiento y Dosis Mínima de Mantenimiento

**Veredicto: FALLO FISIOLÓGICO CRÍTICO.** El reparto en bloques aislados de `planDraft.ts` carece de dosis conjugada de mantenimiento (regla 80/20 de `book_01 p. 596`), generando apagones de 4 a 10 semanas en sistemas que decaen en 7–21 días.

| Cualidad / Sistema | Brecha Máx. M1 Handcrafted (12s) | Brecha Máx. M1 AutoDraft (12s) | Brecha Máx. M2 AutoDraft (12s) | Brecha Máx. 24 Semanas Activas | Límite Científico (8 Manuales) |
|---|---:|---:|---:|---:|---|
| **Aeróbico local (`aerobic_climbing`)** | **10 d** (W11→W12) | **47 d** (W4→W11) | **47 d** (W4→W11) | **29 d** (W19→W23) *(47 d en 2×AutoDraft)* | **≤7–14 d** (flujo basal a 7 d; -50% en 7 d / -100% en 5 sem; -23% mitocondrias en 3 sem; lactato Costill `4.2→9.7 mmol/L` en 4 sem: `book_04 pp. 255–256`; `book_05 p. 219`; `book_07 p. 328`) |
| **Fuerza máx. dedos (`finger_max`)** | **39 d** (W7→W12) | **39 d** (W7→W12) | **39 d** (W7→W12) | **67 d** (W7→W17 = **9.6 sem!**) + **39 d** (W19→W24) | **≤14 d máx.** (`book_01 p. 642`: nunca >2 sem; `book_02 p. 114`: 1×/sem todo el año; `book_07 p. 274`: 15 min c/10–14 d) |
| **Potencia / RFD (`power_rfd`)** | **28 d** (W1→W5) | **41 d** (W7→W12) | **41 d** (W7→W12) | **55 d** (W17→W24) *(69 d en 2×AutoDraft)* | `-10%` potencia a las 6 semanas (`book_04 p. 256`, Kraemer 2002) |
| **Fuerza general (`general_strength`)** | 6 d | 6 d | 6 d | 6 d | OK (incluso excesiva en taper) |
| **Movilidad (`mobility`)** | 3 d | 3 d | 3 d | 3 d | OK (`book_02 p. 285`) |

- **Causa raíz exacta del apagón aeróbico de 47 días en `planDraft.ts:922–933` y `968–994`:** Durante `max_strength` (W5–W8), el día no-HTL (`idx === 3`, Jueves) para `isSportLead` elige siempre el primer candidato `drill_redpoint_onsight_tactics` y nunca cae a `threshold_intervals` o `arc_aerobic_cap`. Luego, en `power_pe` (W9–W10), **los 3 días de escalada** (`L, X, J`) prescriben `lead_route_intervals` sin ningún bloque aeróbico. Resultado: **cero estímulo aeróbico durante 6.7 semanas consecutivas** justo antes del pico.
- **Causa raíz exacta del apagón digital de 67 días:** En `planDraft.ts`, `finger_max` **solo existe en W5–W7** (`meso_2`). Durante W1–W4 (28 días) solo prescribe `tendon_hangs_long` (24 mm submáximo), y de W8 a W12 (39 días) desaparece por completo. Al empalmar M1 (W8–W12 sin dedos) + M2 (W13–W16 sin dedos), el escalador pasa **67 días sin carga máxima digital**, regresando en W17 de golpe a `2×/sem` de `max_hang_7_10s` — el escenario exacto de riesgo tendinoso advertido en `book_01 pp. 515–516, 526, 642`.

---

### Dimensión 3 — Fidelidad y Progresión en Multipresa / Dedos

**Veredicto: DEFICIENTE.** El motor ignora tanto la secuencia **MAW → MED** de Eva López (`book_04 p. 124`; `book_01 p. 230`) como la **regla de consolidación y rotación de 10 sesiones** de Feehally (`book_02 pp. 146, 359`).

1. **Secuencia `MAW (4 sem, 18 mm) → Descanso (2 sem) → MED (4 sem, regleta mínima)` ausente:**
   - La evidencia de López-Rivera (`book_01 p. 230`; `book_04 p. 124`) demuestra **+10% en 15 mm** con `MAW → MED` frente a **+2%** en orden inverso, y `min_edge_hang` ya existe en `biblioteca/protocolos.json` (`minTier: 'advanced'`).
   - Sin embargo, en `planDraft.ts:878–881`, `min_edge_hang` solo aparece en el array de `tier === 'elite'` y **en tercera posición** tras `one_arm_hang_prog` y `rfd_one_arm_levernier`, de modo que `pickBest()` lo convierte en **código muerto** para escaladores `intermediate`, `advanced` (como nuestro 7b con +35% PC en M2) y casi todos los `elite`.
2. **Estancamiento en una plantilla de multipresa idéntica durante 24 semanas:**
   - En M2 AutoDraft, pese a ser `advanced` (`7b`) con `+35% PC` en 20 mm, `planDraft.ts` lo hace retroceder en W13–W16 a `tendon_hangs_long` (24 mm, 30–45 s, protocolo de nivel `novice`) y luego repite exactamente las mismas 6 sesiones de `max_hang_7_10s` (5 series, 18 mm) en W17–W19, comprimiendo su duración a **16 minutos** en W17 por `scaleBlocksToTargetDuration` (5 series × 3 min de descanso = 15 min solo de pausas, físicamente incompatible con 5 series de 10 s!).
3. **Dos fallos en `progression.ts`:**
   - **Consolidación 2 sesiones vs. Rotación 10 sesiones (`book_02 pp. 146, 359`; `book_01 p. 235`):** `progression.ts:350–365` exige 2 sesiones limpias para subir `+1.5 kg` (correcto para microcarga), pero nunca contabiliza `sampleCount >= 10` ni detección de meseta para recomendar rotación de estímulo (`MAW → MED`, `long_max_hangs_20s`, `horst_max_weight_7_53`).
   - **Memoria de descarga obsoleta (`stale deload`) y subida prematura post-parón:** Tras el dolor de W7, `progression.ts` mantiene `max_hang_7_10s` en `deload (+18 kg)` durante **10 semanas seguidas (W7–W16)** sin expiración temporal; y cuando el escalador retoma en W17 (tras **67 días sin colgarse**), al completar D1 y D3 de la misma semana en `+18 kg`, `progression.ts` recomienda subir a `+19.5 kg` en la misma semana de retorno, violando el retorno gradual tendinoso post-parón >2 semanas (`book_01 pp. 515–516, 526`; `book_07 p. 225`).

---

### Dimensión 4 — Equilibrio de Sistemas Energéticos, Especificidad e Interferencia

**Distribución Cuantitativa Real por Sistema Energético (Minutos y % del Total):**

| Sistema / Dominio | M1 Handcrafted + Adapt. (W1–W12) | M1 AutoDraft (W1–W12) | M2 AutoDraft (W13–W24) | M2 Adapted (W13–W24) | Referencia `book_05 Table 10.2` (Interm./Avanz.) |
|---|---:|---:|---:|---:|---|
| **Calentamiento (`warmup`)** | 774 m (21.7%) | 720 m (18.3%) | 720 m (18.6%) | 720 m (20.4%) | ~15–20% |
| **Técnica (`technique`)** | 746 m (20.9%) | 739 m (18.8%) | 435 m (11.2%) | 355 m (10.1%) | Parte del 40–60% escalada real |
| **Aeróbico local (`aerobic_climbing`)** | 449 m (12.6%) | 440 m (11.2%)* | 440 m (11.4%)* | 452 m (12.8%) | Distribuido todo el ciclo (sin huecos >14 d) |
| **Fuerza máx. neural dedos (`max_strength_neural`)** | 120 m (3.4%) | 112 m (2.9%) | 110 m (2.8%) | 53 m (1.5%) | 1–2×/sem continuo (`book_02 p. 114`) |
| **Potencia / RFD (`power_rfd`)** | 137 m (3.8%) | 96 m (2.4%) | 96 m (2.5%) | 27 m (0.8%) | Específico del estilo objetivo |
| **Fuerza-Resistencia (`power_endurance`)** | 129 m (3.6%) | 198 m (5.0%) | 198 m (5.1%) | 177 m (5.0%) | Bloque acotado ≤2–3 sem (`book_05 p. 455`) |
| **Fuerza general (`general_strength`)** | 372 m (10.4%) | **613 m (15.6%)** | **612 m (15.8%)** | **522 m (14.8%)** | **≤10%** (`book_05 pp. 468, 473`; 0% en taper `book_04 p. 238`) |
| **Movilidad (`mobility`)** | 477 m (13.3%) | 618 m (15.7%) | 555 m (14.4%) | 536 m (15.2%) | ≥10–15 min/día (`book_02 p. 285`) |
| **Mental (`mental`)** | 157 m (4.4%) | **0 m (0.0%)** | 308 m (8.0%) | 272 m (7.7%) | Integrado y progresivo |
| **Prehab / Rehab (`prehab_rehab`)** | 213 m (6.0%) | 393 m (10.0%) | 393 m (10.2%) | 414 m (11.7%) | ~5–8% |
| **TOTAL MINUTOS (12 semanas)** | **3,574 min** | **3,929 min** | **3,867 min** | **3,528 min** | — |

*\*En AutoDraft, el 100% del aeróbico se concentra en W1–W4 y W11–W12 (0 min en W5–W10).*

**Cuatro defectos graves de especificidad e interferencia en `planDraft.ts`:**
1. **3 sesiones semanales de PE láctica con días consecutivos (`X + J`) en W9–W10 (`M2 W21–W22`):** `lead_route_intervals` se programa Lunes, Miércoles y **Jueves** seguidos, incumpliendo el día de descanso obligatorio tras PE corta (`book_02 p. 231`) y la regla contra ≥3 sesiones lácticas/sem (`book_05 pp. 229, 386–387`).
2. **Interferencia oculta de tracción 3 días seguidos (L–M–X) en W5–W7 (`planDraft.ts:716–726, 876–912`):** Lunes (`max_hang_7_10s` + `board_hard_session` — doble estímulo HTL en la misma sesión!) → Martes (`max_strength_alpinism_no_fail` + **`weighted_pullups_max`**!) → Miércoles (`max_hang_7_10s` + pegues de vía). Además de ignorar que el escalador ya hace 18 dominadas (`138% PC`, tracción dominante), viola la separación de ≥48 h del mismo grupo muscular/tracción pesada antes de escalar duro (`book_01 p. 515`; `book_05 p. 452`).
3. **Inflación de acondicionamiento no específico + pesas en pleno Tapering:** En M2 AutoDraft, `warmup + general_strength + mobility + prehab` absorben el **59.0%** del tiempo semanal (dejando solo **21.8%** para sistemas energéticos específicos de escalada). Además, mantiene `general_strength_weights` (peso muerto/sentadilla) en **W11 y W12 de Tapering**, contradiciendo directamente `book_04 pp. 237–239` y `reglas_decision.json` (`rule_tapering_protocol`: *"eliminando acondicionamiento general"*).
4. **Volumen basura (*junk volume*) por escalado lineal ciego (`scaleBlocksToTargetDuration`, `planDraft.ts:252–302`):** Al multiplicar todos los bloques por `0.50` con piso de `10 min`, en M2 W12 genera **`arc_aerobic_cap (11 min)`** (ARC necesita **>20–30 min continuos** para estimular capilarización, `book_08 p. 245`; 11 min es fisiológicamente inútil) y **`general_strength_weights (11 min)`** (imposible ejecutar 5 ejercicios compuestos con descansos en 11 min). En taper se deben **eliminar bloques accesorios**, no trocear cada bloque en fragmentos de 11 minutos (`book_04 pp. 237–239`; `book_01 p. 597`).

---

### Dimensión 5 — Integración de Carga Externa (7 h/sem Bici + Esquí) y Estrés Total

**Veredicto: 100% COSMÉTICO (CERO EFECTO ALGORÍTMICO).**

1. **Prueba controlada A/B (`7 h/sem` vs. `0 h/sem` en `planDraft.ts`):**
   - Carga planificada total en 12 semanas: **`25,773 u.a.` (con 7 h/sem)** vs. **`25,773 u.a.` (con 0 h/sem)** — **`identicalWeeklyLoads: true`**.
   - Bloques de fuerza de tren inferior en gimnasio: **`15 bloques` vs. `15 bloques`**.
2. **Doble carga excéntrica de piernas sobre un esquiador de travesía (`planDraft.ts:754–756`):** En W5–W7 (`max_strength`), al cambiar `general_strength_weights` por `max_strength_alpinism_no_fail` (Step-ups + Sentadilla Overhead), la condición `genStrength?.id !== 'general_strength_weights'` dispara automáticamente **`nordic_posterior_chain`** (Nordic curls excéntricos + Zancada Búlgara/Pistol) **el mismo martes**! Es exactamente lo opuesto al principio de estrés total (`book_07 pp. 54, 224`) y al propio texto de consejo que `analytics.ts:839` imprime (*"recorta 15–20% el volumen de piernas"*).
3. **ACWR ciego al 50% de la carga semanal real (`analytics.ts:389–425`):** Las 7 h/sem externas (~`2,280 u.a./sem`) equivalen a casi el 100% de la carga indoor de escalada (~`2,300 u.a./sem`). Aunque `analytics.ts:809–845` calcula `weightedLoadHours` y `loadLevel: 'high'`, **nunca integra esa carga externa (ni su variación por viajes de esquí) en el cómputo de carga sistémica o en un factor de ajuste de volumen** (`book_01 pp. 517–519`: carga total = `horas × intensidad 0–10`; `book_07 p. 224`).

---

### Dimensión 6 — Progresión Técnica y Mental (Aprendizaje Motor)

**Veredicto: ESTANCAMIENTO TOTAL EN `planDraft.ts`.**

| Aspecto | `M1 Handcrafted` (`buildUserPlan.ts`) | `M2 AutoDraft` (`planDraft.ts`, 12 semanas) | Estándar de los 8 Manuales |
|---|---|---|---|
| **Drills técnicos** | Rota 5 drills (`footwork_precision`, `inward_arcs`, `find_rest`, `twist_flag`, `silent_feet`) | **12 lunes seguidos idénticos** de `drill_silent_feet_glue_hands` (10–16 min, nivel novato en un 7b!) | 4 Niveles de Aprendizaje Motor (`book_08 pp. 212–216`): *General Patterning → Basic → Submaximal → Performance*; variedad de estilos (`book_03 pp. 44–96`) |
| **Protocolos mentales** | 3 protocolos (`visualization_dual`, `breath_soft_eyes`, `thinkbox_playbox`, `progressive_falling`), pero cues fijos W5–W10 | **24 sesiones seguidas idénticas** (X y J, W1–W12) de `mental_thinkbox_playbox_routines` — **0 sesiones** de caídas o Rock Warrior 7 pasos! | Práctica de Caídas en 3 Etapas (`book_06 pp. 398–402`: Etapa A Toprope → Etapa B Lead +1–2 movs hasta 20 ft → Etapa C Diagonales) + Protocolo 7 Pasos (`book_06 pp. 391–405`) |
| **Uso de protocolos ya existentes en `protocolos.json`** | Parcial | **Ignora `mental_progressive_falling`, `mental_appropriate_risk_abc`, `mental_rock_warrior_7_steps`, `drill_inward_arcs_dynos`, `drill_footwork_precision_edging`**, incluso con `fallComfortLevel: 2` y `onsight_mental_gap = 3`! | Deben encadenarse por mesociclo según diagnóstico mental/piramidal |

- En `planDraft.ts:783–792`, la selección de `drillCandidates` **no depende del mesociclo (`meso.order`) ni de la semana (`week`)**, por lo que las consignas de la Semana 10 y la Semana 22 son **idénticas byte a byte** a las de la Semana 1.

---

### Dimensión 7 — Retorno Clínico Progresivo tras Lesión y Viaje Largo

**Veredicto: FALLO CLÍNICO Y DE SEGURIDAD — ROMPE `validar_plan.py` EN VIVO.**

1. **Post-Molestia de Polea W7 (M1): Caída en precipicio seguida de salto brutal a Repeaters + 4×4:**
   - Curva real: W7 `2741` → W8 `957` (**-65.1%**) → W9 `1570` → **W10 `2518` (+60.4%)**.
   - **Dos fallos clínicos:** (a) En W9 D1 (durante la supuesta descarga de polea), `applyClinicalAdjustmentToPlan` reemplaza `horst_repeaters_10_5` por `pulley_progressive_rehab` (15 m), pero **deja intacto `active_wall_rest_intervals` (25 m de bloques de alta intensidad)** el mismo día; (b) en W10 (7 días después), reintroduce de golpe `horst_repeaters_10_5` (22 m, HTL) + `boulder_4x4_pe` (34 m) + `lead_route_intervals` (48 m) a **RPE 8.5**, violando `ehiogu_2023`, `book_01 pp. 540–543` y `book_05 pp. 564–567` (retorno progresivo mínimo 1–2 semanas en presas abiertas antes de repeaters/4×4).
2. **Post-Viaje de Roca de 5 Días W18 (M2 W6): FALLA `validar_plan.py` CON HARD ERROR (`WEEKLY_LOAD_SPIKE`):**
   - `applyOutdoorTripToPlan` recorta M2 W6 indoor a `1000` u.a. (sin marcar `isDeload=true` ni registrar la carga de roca de `5,760` u.a.) y aplica una ventana fija de **48 h post-viaje** (solo L–M de W7). El Miércoles de W7 (**72 h tras 5 días intensos en Margalef**, con `ACWR = 1.66 high_risk`, piel `2/5` y COROS `48%`), prescribe **sesión pico completa `max_hang_7_10s` (21 m, HTL) + vías `936` u.a. (RPE 8.0)**!
   - **`validar_plan.py` rechaza el plan generado con HARD ERROR:** `WEEKLY_LOAD_SPIKE @ W7 (meso_2): Non-deload weekly targetLoad jumped +139.8% vs previous non-deload week W6 (1000 -> 2398; hard limit <=+65%)`. Además, viola `book_07 p. 525` (**3–5 días** de recuperación activa tras esfuerzos largos) y `book_02 pp. 68–72` (protección de piel tras viaje largo).
3. **Brote de Codo W21 (M2 W9) y Prueba en Mitad de Bloque (M2 W5–W6): Tres fallos graves:**
   - **Protección de codo incompleta (`planDraft.ts:1390–1396`):** Para `joint === 'elbow'`, solo elimina `pull_max`, `campus` y `one_arm_hang_prog`, dejando intactos **87 min de `lead_route_intervals`** en W10 (y en el test W5–W6 deja intactos **`max_hang_7_10s` 2×/sem + `board_hard_session` 40° desplome** durante una epicondilitis activa 4/10!). Además solo inserta `elbow_eccentric_rehab` 1–2×/sem en vez de **3×/sem** (`book_04 p. 218`; `book_01 p. 555`).
   - **Destrucción del tapering (`validar_plan.py` WARNING):** Aplicar el ajuste 2 semanas desde W10 rebaja W11 a `1098` u.a. dejando W12 en `1188` u.a. → **taper invertido (`TAPER_VOLUME_NOT_REDUCED @ W11->W12`)**.
   - **Precipicio de retorno en mitad de ciclo (`W5–W6 → W7`):** En la prueba controlada de brote de codo W5–W6 (`1726 → 1905` u.a.), **W7 salta de golpe a `3191` u.a. (+67.5%, `volMult=1.04`)**, reintroduciendo simultáneamente `weighted_pullups_max` (19 m), `board_hard_session` (36 m) y 2× `max_hang_7_10s` sin ninguna semana intermedia de retorno al 80–85%.

---

## 4. Top 7 Mejoras Concretas del Motor (Priorizadas por Impacto Fisiológico)

Cada mejora especifica los **archivos exactos**, el **algoritmo determinista** y las **citas exactas de los 8 manuales**:

### Prioridad 1 — Arquitectura Conjugada Anti-Desentrenamiento (Regla 80/20 + Mantenimiento Obligatorio)
- **Archivos:** `dashboard/server/planDraft.ts` (y chequeo de advertencia en `scripts/validar_plan.py`).
- **Algoritmo exacto:**
  1. Garantizar en **todos** los microciclos no-descarga (salvo lesión activa o `<16` años):
     - **Mantenimiento aeróbico (`≤14 d` máx. hueco):** en `max_strength` (W5–W8) y `power_pe` (W9–W10), reservar el último día de escalada (Jueves `idx === days.length - 1`) para `arc_aerobic_cap` (25–35 min) o `threshold_intervals` (30–40 min) en vez de duplicar `drill_redpoint` o `lead_route_intervals` (eliminando el hueco de 47 d y la triple PE semanal).
     - **Mantenimiento digital (`≤10–14 d` máx. hueco):** en `base_aerobic_skill` (W1–W4, para `intermediate+` sanos) incluir 1×/sem de activación/mantenimiento neural (`max_hang_7_10s` 3 series o `short_hard_hangs_5s` fresco), y en `power_pe` / `peak_taper` (W11) incluir 1 toque breve neural (3 series frescas) antes de los 2 días finales de descanso.
  2. Añadir en `validar_plan.py` dos advertencias deterministas: `DETRAINING_AEROBIC_GAP` (>14 d sin bloque aeróbico) y `DETRAINING_FINGER_GAP` (>14 d sin estímulo digital en sanos `intermediate+`).
- **Base científica:** `book_04 pp. 255–256` (Alomari 7 d, Mujika 3 sem -23%, Costill 4 sem); `book_01 pp. 596, 642` (80/20 y `≤2 sem`); `book_02 p. 114` (1×/sem anual); `book_05 p. 219`; `book_07 pp. 274, 328`.

### Prioridad 2 — Motor Generativo Consciente del Contexto M1 → M2 (Periodización Real: DUP / ATR / Base+Peak + Pirámide + Benchmarks)
- **Archivos:** `dashboard/server/planDraft.ts`, `dashboard/server/index.ts` (`/api/plan/generate`).
- **Algoritmo exacto:**
  1. Ampliar `generateDraftPlan(profile, protocols, injuryRules, context?)` con `context?: { benchmarks, sends, pyramidDiagnostics, previousPlan, recentLogs }`.
  2. **Selección real de periodización (que cambie la estructura, no solo el texto):**
     - Si `profile.outdoorCalendar.typicalWeekendOutdoor === true` → activar modelo **`dup_rock_season`** (`book_05 pp. 457–459, Table 10.1`): Lun fuerza/dedos fresca, Mar aeróbico/técnica + antagonistas, Mié búlder/PE moderado, **Jue solo movilidad/ARC suave o libre**, **Vie descanso total** (≥48 h pre-roca), Sáb–Dom roca.
     - Si `previousPlan` finalizó en `peak_taper` o alto estrés → insertar **Microciclo 1 de Ajuste/Transición** (`volMult = 0.78`, `book_04 p. 249`; `book_07 p. 547`) para eliminar el shock `ACWR 1.47` en M2 W1.
     - Si `goalType === 'multipitch_endurance'` y `planWeeks < 14` → omitir fase Específica (`book_07 p. 306`).
  3. **Inyección de `pyramidDiagnostics`, `projectStyle` y `benchmarks`:**
     - `onsight_mental_gap` → priorizar `drill_redpoint_onsight_tactics` (a vista) + progresión `mental_progressive_falling` y `mental_rock_warrior_7_steps`.
     - `style_asymmetry` / `projectStyle === 'overhang_power'` → priorizar `board_hard_session`, `wall_core_tension_drills` y `drill_inward_arcs_dynos` con `targetGradeHint` específico del estilo infrarrepresentado.
     - `pullScore >= 70` (ej. `138% PC` / ≥18 dominadas) → omitir `weighted_pullups_max` de mantenimiento pesado en días entre sesiones de escalada para proteger codos (`book_02 p. 254`; `book_07 p. 274`).
- **Base científica:** `book_05 pp. 454–459`; `book_04 pp. 246–252`; `book_02 p. 233`; `book_08 pp. 291–306`; `book_07 pp. 76–82, 306`.

### Prioridad 3 — Secuencia Real de Multipresa (`MAW → MED` y Regla de Rotación de 10 Sesiones)
- **Archivos:** `dashboard/server/planDraft.ts`, `dashboard/server/progression.ts`.
- **Algoritmo exacto:**
  1. En `planDraft.ts`, habilitar `min_edge_hang` (MED) para `tier >= 'advanced'` (o `fingerBenchmark >= 130% BW`) cuando el historial de `previousPlan`/logs acumule ≥8–10 sesiones en `max_hang_7_10s` (MAW) — ejecutando el ciclo **4 sem MAW (18 mm) → 2 sem descarga/mantenimiento → 4 sem MED (regleta mínima)** (`book_04 p. 124`; `book_01 p. 230`). Evitar degradar a un escalador `advanced` (`≥130% PC`) a `tendon_hangs_long` (24 mm novato) en W1–W4 de M2.
  2. En `progression.ts`:
     - Añadir `action: 'rotate_stimulus'` cuando `sampleCount >= 10` en un mismo protocolo de dedos o tras 3 sesiones limpias sin ganancia de carga (`book_02 pp. 146, 359`; `book_01 p. 235`), sugiriendo `MAW → MED` o `long_max_hangs_20s`.
     - Expirar flags `deload` si la última sesión del protocolo tiene `>21 días` de antigüedad, y si el hueco sin carga digital supera `>14 días`, forzar **2 semanas de reaclimatación tendinosa** (`reacclimate`, sin permitir `progress` en la 1.ª semana de vuelta; `book_01 pp. 515–516, 526`).
- **Base científica:** `book_04 pp. 124–126`; `book_01 pp. 226–235, 515–516`; `book_02 pp. 105, 130–131, 146, 359`.

### Prioridad 4 — Retorno Clínico Progresivo (3 Fases) y Ventana Post-Viaje Escalada por Duración
- **Archivos:** `dashboard/server/planDraft.ts` (`applyClinicalAdjustmentToPlan`, `applyOutdoorTripToPlan`).
- **Algoritmo exacto:**
  1. **Rampa clínica de 3 semanas (`W`, `W+1`, `W+2`):**
     - Semanas `W` y `W+1`: protección articular **completa** según `reglas_lesiones.json` (para `elbow`: retirar TAMBIÉN `board_hard_session`, `limit_bouldering`, `lead_route_intervals` duros y `max_hang_7_10s` si `elbowPain >= 4`, e inyectar `elbow_eccentric_rehab` **3×/sem**; para `finger`: retirar también `active_wall_rest_intervals`).
     - Semana **`W+2` (Rampa de Retorno Obligatoria):** si `W+2` no es taper, limitar `volumeMultiplier <= 0.85`, capar RPE `-0.5` y mantener prehab específico sin permitir saltos `>+25%` ni retorno directo a `boulder_4x4_pe` / `weighted_pullups_max` (`ehiogu_2023`; `book_01 pp. 540–560`; `book_05 pp. 564–585`).
     - Si el ajuste recorta `W11` dentro de `peak_taper`, recalcular `W12` para garantizar monotonicidad estricta (`W12.targetLoad <= 0.85 * W11.targetLoad`).
  2. **Viajes largos (`applyOutdoorTripToPlan`):**
     - Si `tripDays >= 4` o `intensity === 'high'`: marcar `wk.isDeload = true` en la semana del viaje (para evitar falso `WEEKLY_LOAD_SPIKE` en `validar_plan.py`), ampliar la descarga post-viaje de **48 h → 72–96 h** (3–4 días, `book_07 p. 525`; bloqueando `max_hang_7_10s` hasta ≥96 h para regenerar piel, `book_02 pp. 68–72`) y aplicar suavizador de rampa en la semana posterior (`W+1`).
- **Base científica:** `ehiogu_2023`; `book_01 pp. 523–524, 534, 540–560`; `book_04 pp. 217–218`; `book_05 pp. 563–585`; `book_07 p. 525`; `book_02 pp. 68–72`.

### Prioridad 5 — Integración Real de Carga Externa (`externalLoad.otherSports`) en Volumen, Piernas y ACWR
- **Archivos:** `dashboard/server/planDraft.ts`, `dashboard/server/analytics.ts`.
- **Algoritmo exacto:**
  1. En `planDraft.ts`: calcular `externalWeightedHours` igual que en `analytics.ts:813–827`. Si `loadLevel === 'high'` (≥6 h/sem o ≥5 h ponderadas) o existe deporte de pierna (`esquí`, `bici`, `trail`, `running`):
     - **Bloquear** `nordic_posterior_chain` adicional sobre `max_strength_alpinism_no_fail` y recortar el volumen de tren inferior en fuerza general un **25–35%** (manteniendo estrictamente RIR 2–3 / VL20 sin fallo).
     - Reducir el techo de volumen semanal indoor un **10–15%** cuando `externalWeightedHours >= 5`.
  2. En `analytics.ts`:
     - **Corregir el bug de arranque en frío (W1–W3, líneas 415–423):** usar `activeWeeksInWindow = Math.max(1, Math.min(3, Math.floor(spanDays / 7) + 1))` (o dividir por semanas reales completadas + semanas faltantes de baseline sin truncar la 3.ª semana a 4) para eliminar el falso positivo `ACWR = 1.38` en W3.
     - Exponer un indicador paralelo **`systemicAcwr`** (o `totalWeeklyStressLoad = climbingLoad + estimatedExternalLoad`) usando la fórmula `horas × RPE` (`book_01 pp. 517–519`) para que picos de esquí/montaña no pasen desapercibidos.
- **Base científica:** `book_07 pp. 54, 64–68, 224`; `book_01 pp. 517–519`; `book_05 pp. 196, 217, 336, 454`.

### Prioridad 6 — Progresión Estructurada Técnica (4 Niveles) y Mental (3 Etapas de Caída + 7 Pasos)
- **Archivos:** `dashboard/server/planDraft.ts`.
- **Algoritmo exacto:**
  1. **Motor Learning en 4 Niveles (`book_08 pp. 212–216`) vinculado a `meso.order`:**
     - `meso_1` (Nivel 1–2): `drill_silent_feet_glue_hands` / `drill_footwork_precision_edging` (terreno `-2/-3` grados).
     - `meso_2` (Nivel 3 Submaximal): `drill_twist_flag_dropknee` + `drill_inward_arcs_dynos` (en vías `-1/-2` grados buscando ejecución impecable).
     - `meso_3` y `meso_4` (Nivel 4 Performance): `drill_find_rest_clipping_efficiency` + `drill_redpoint_onsight_tactics` integrados en proyectos del estilo objetivo.
  2. **Escalera Mental (`book_06 pp. 262–268, 391–405`) cuando `limiters.includes('mental')` o `fallComfortLevel <= 2` o `onsight_mental_gap`:**
     - `meso_1`: `mental_breath_soft_eyes` + `mental_progressive_falling` (**Etapa A: Top-rope**, desapego y comba).
     - `meso_2`: `mental_appropriate_risk_abc` + `mental_progressive_falling` (**Etapa B: Lead**, al seguro → +1–2 movs hasta 20 ft).
     - `meso_3`: `mental_thinkbox_playbox_routines` + `mental_progressive_falling` (**Etapa C: Caídas diagonales** / compromiso en crux).
     - `meso_4`: `mental_visualization_dual_mode` + `mental_rock_warrior_7_steps` (aplicación completa en pegues de rendimiento).
- **Base científica:** `book_08 pp. 212–216`; `book_03 pp. 44–96`; `book_06 pp. 262–268, 391–405`.

### Prioridad 7 — Eliminación de Volumen Basura y Recorte Inteligente en Tapering (Sin Pesas ni Bloques de 11 min)
- **Archivos:** `dashboard/server/planDraft.ts` (`scaleBlocksToTargetDuration` y rama `peak_taper`).
- **Algoritmo exacto:**
  1. En `peak_taper` (W11–W12): **eliminar `general_strength_weights` y `weighted_pullups_max`** (`book_04 pp. 237–239`; `reglas_decision.json` `rule_tapering_protocol`), sustituyendo el día de gimnasio por `20–30 min` de movilidad/activación escapular ligera o día libre adicional (reduciendo primero nº de sesiones / accesorios y manteniendo intacta la duración efectiva de los bloques principales).
  2. Fijar **duraciones mínimas fisiológicas por categoría** en `scaleBlocksToTargetDuration` en lugar de un piso plano de `10 min`: `arc_aerobic_cap >= 20 min` (`book_08 p. 245`), `max_hang_7_10s >= 20 min` (5 series × 3 min pausa = 15 min + transición), `general_strength_weights >= 22 min` — si el presupuesto de tiempo no alcanza el mínimo fisiológico, **descartar el bloque** en vez de emitir 11 minutos de volumen basura.
  3. Mantener el acondicionamiento general en **≤10–12%** del tiempo semanal total en escaladores `intermediate+` (`book_05 Table 10.2, pp. 468, 473`), y evitar `weighted_pullups_max` los martes cuando lunes y miércoles tienen carga alta de dedos/board (`book_01 p. 515`).
- **Base científica:** `book_04 pp. 237–239`; `book_01 pp. 515, 597–599`; `book_05 pp. 452–453, 468, 473`; `book_08 p. 245`.

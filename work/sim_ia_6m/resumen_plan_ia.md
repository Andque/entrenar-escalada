# Resumen Técnico del Entrenador IA — Simulación 6 Meses ("Álex", 7a → 7b Todos los Estilos)

Diseñado estrictamente con el flujo del **AI Planner** (`.agent/skills/climbing-planner/SKILL.md`, `.agent/rules/climbing-coach.md`, `biblioteca/motor/matriz_consenso.md`, `biblioteca/protocolos.json`, `biblioteca/fuentes.json` y `scripts/validar_plan.py`). **Los 4 planes JSON (+ compañeros `.md`) superan `validar_plan.py` con código `0` (`0 errors, 0 warnings`).**

---

## 1. Perfil y Diagnóstico 5 Ejes (`profile_alex.json`)

- **Atleta:** Álex, 32 años (`adult`, `male`), `69 kg`, `6` años escalando (`advanced`, `sport_lead`).
- **Nivel y objetivo:** `7a` RP (`6c+` OS), `6B+` bloque → objetivo **`7b` en todos los estilos** (`specific_project`, `mixed`).
- **Benchmarks base:** Dominadas `136% PC` (+25 kg, base sólida) · Dedos `20 mm 7 s` `126% PC` (+18 kg, margen claro con `MAW 18mm → MED`).
- **Limitantes priorizados:** `#1 power_endurance`, `#2 technique`, `#3 mobility_flexibility` + limitante mental `lectura_visualizacion` (`fallComfortLevel: 3`).
- **Calendario y carga externa:** Ventana L–J (`[1, 2, 3, 4]`), `3` días/sem, `≤135 min/sesión`; roca/esquí habituales el fin de semana; bici commuting `3 h/sem` (Z1, separar `≥6–8 h` de escalada PM) y esquí de travesía `4 h/sem` (evitar fallo/hipertrofia de piernas entre semana, `book_05 p. 336`).

---

## 2. Arquitectura de los 4 Planes Generados (`build_ia_6m_plans.py`)

### Plan 1 — `plan_m1.json` (Meses 1–3, Semanas 1–12: Invierno · ATR + Conjugada 80/20)
- **Distribución óptima L–M–J con Miércoles DESCANSO COMPLETO (`[1, 2, 4]`):**
  - **Lunes (D1):** Escalada — `max_hang_7_10s` (`MAW 18 mm`, 10 s, margen EL 3 s, `20–24 min` siempre fresco tras rampa `≥100` movs) + potencia/bloque submáximo (`boulder_pyramids` / `limit_bouldering` / `board_hard_session`). En W10 abre PE pico #1 (72 h antes del jueves). Si escala domingo en roca, rotar Lun↔Mar para mantener 48 h de dedos.
  - **Martes (D2):** Gimnasio sin escalada — `weighted_pullups_max` (`VL20`/RIR 2–3, sin fallo) + `general_strength_weights` + `nordic_posterior_chain` (prehab rodilla/esquí sin fallo) + `core_climbing_tension` + `antagonist_wrist_forearm` + **`mobility_thoracic_shoulder_pnf` en día sin escalada** (`book_04 pp. 222–224`).
  - **Miércoles (D3):** **DESCANSO COMPLETO** → garantiza **1 día libre tras pesas antes de escalar duro** (`book_01 p. 515`) y **72 h entre sesiones de escalada**.
  - **Jueves (D4):** Escalada (sin `highTendonLoad`) — Progresión motora en **4 niveles (`book_08`)** en fresco (`drill_silent_feet_glue_hands`/`drill_straight_arms_press` → `drill_twist_flag_dropknee`/`drill_hover_lockoff_control` → `drill_footwork_precision_edging`/`drill_find_rest_clipping_efficiency`/`drill_inward_arcs_dynos` → `drill_redpoint_onsight_tactics`) + progresión mental en **3 etapas (`book_06`)** (`breath/visualization` → `risk_abc/thinkbox_playbox` → `progressive_falling/rock_warrior_7_steps`) + `arc_aerobic_cap` (`≥20–35 min`) / `threshold_intervals` / **PE limitante #1** (`boulder_4x4_pe` intro W6, `lead_route_intervals` W9–W10; máx. 2×/sem nunca consecutivas, bloque láctico de 2 semanas `≤3` máx., `book_05 p. 455`). Viernes libre → **48 h pre-roca/esquí**.
- **Ondas 3:1 y métricas:** Cargas `[2064, 2292, 2362, 1376, 2463, 2482, 2671, 1376, 2438, 2490, 1127, 827]` sRPE · `maxAerGap = 7 d` · `maxFmaxGap = 14 d` · `maxDur = 125 min` · `durErr = 0`.
- **Tapering W11–W12:** 0 pesas pesadas (`book_04 pp. 237–239`), recorte progresivo **W11 `1127` (-57.8%) → W12 `827` (-69.0%)** con cebado neural breve (`max_hang_7_10s` 3 series → `short_hard_hangs_5s`).

### Plan 2 — `plan_m2.json` (Meses 4–6, Semanas 13–24: Primavera · DUP Temporada de Roca + `MAW → MED`)
- **Adaptación a resultados de M1:** Dedos en `131% PC` desbloquean la secuencia **`MAW → MED`** (`min_edge_hang` 14→12→10 mm en W1–W7, `book_04 p. 124`, `lopez_rivera_2012`) y **rotación tras ~10 sesiones** a `long_max_hangs_20s` en W9–W10 (`book_02 pp. 146–147`). La pirámide `1-2-4-8` (`onsight_mental_gap = 4` + debilidad `overhang`/`dynamic`) dirige bloques específicos (`board_hard_session`, `system_wall_hypertrophy_recruitment`, `one_arm_lunging_feet_on`, `wall_core_tension_drills`, `drill_redpoint_onsight_tactics`, `mental_progressive_falling`, `mental_rock_warrior_7_steps`).
- **Semana 1 de Transición/Ajuste:** `volumeMultiplier = 0.78` (`1493` sRPE, `book_04 p. 249`).
- **DUP genuino protegiendo la roca de fin de semana (`book_05 pp. 454, 459, 470`):**
  - **Lunes (D1):** Gym mantenimiento VL20 ligero + antagonistas/escapular + PNF (**0 desgaste de piel/dedos 24 h post-roca domingo**).
  - **Martes (D2):** **Fresco MED / 20 s + Desplome/Dinámica** (48 h post-roca, 96 h pre-roca).
  - **Miércoles (D3):** **DESCANSO COMPLETO**.
  - **Jueves (D4):** **Onsight/Mental + ARC ligero** (W1, W2, W5, W7) o **mantenimiento PE controlado en presas amables** (`active_wall_rest_intervals` W3/W6, `lead_route_intervals` W9–W10) + viernes libre → **48 h con piel y antebrazos frescos antes del sábado**.
- **Ondas 3:1 y tapering:** Cargas `[1493, 1972, 2067, 1230, 2022, 2067, 2146, 1230, 2251, 2251, 1135, 802]` sRPE · `maxAerGap = 7 d` · `maxFmaxGap = 14 d` · Taper W11 `1135` (-49.6%) > W12 `802` (-64.4%) con 0 pesas pesadas.

### Plan 3 — `plan_m2_post_trip.json` (Ajuste en Vivo: Viaje Roca 4 Días en M2 Semana 5 / W17)
- **Pre-viaje (48–72 h):** W4 D4 y W5 D1/D2 eliminan board/MED abrasivo y aplican micro-taper + protección de piel (`book_02 p. 248`, `book_05 p. 453`).
- **Semana del viaje (W5 / W17):** Marcada **`isDeload: true`** (`660` sRPE indoor), sustituyendo el volumen indoor por el viaje de 4 días (Jue–Dom) sin apilar carga (`book_05 p. 601`).
- **Protección post-viaje 72–96 h (W6):** Lun +24 h `mobility_recovery` (0 pared / 0 board), Mar +48 h gym ligero sin dedos, Mié +72 h descanso total, Jue +96 h retorno suave en madera 20 mm submáx + táctica vertical (`1168` sRPE, 78% volumen).
- **Rampa progresiva de retorno:** W5 `660` → W6 `1168` (+77%) → W7 `1565` (+34%) → W8 `1230` (descarga) → W9 `2094` (+33.8% vs W7) → W10 `2251` → W11 `1135` → W12 `802` (0 saltos bruscos de ACWR, `gabbett_2016`).

### Plan 4 — `plan_m2_post_elbow.json` (Ajuste en Vivo: Brote Leve Codo `3/10`, Sin Retorno 24 h en M2 W8 / W20)
- **Disparador clínico:** `elbowPain = 3/10` + `painBackToBaseline24h = false` activa `rule_pain_0_10_and_24h` (`book_01 p. 534`) y `reglas_lesiones.json#elbow_tendinopathy`.
- **Retirada inmediata en W8–W12:** **0** tracción pesada (`pull_max`), **0** `board`/`system_wall`, **0** `hangboard`, **0** intervalos de alto pump (`forbidden = []` en W8–W12).
- **Rehab continua `3×/sem`:** Mesociclo `rehab_foundation` (W8–W10) + `peak_taper` protegido (W11–W12) prescribiendo **`elbow_eccentric_rehab` 3×/sem (Lun/Mar/Jue) ininterrumpidamente de W8 a W12** (5 semanas en plan + indicación explícita de continuar hasta completar **`≥6–12 semanas`** de remodelado tendinoso, `book_01 p. 555`, `book_04 p. 218`) junto a `antagonist_wrist_forearm`.
- **Rampa y tapering protegidos:** W8 `990` (calma/deload) → W9 `1376` (técnica vertical + piernas/core) → **W10 `1590` (`74.1% ≤ 85%` de pico pre-lesión `2146`)** → **W11 `1060` (-50.6%) > W12 `813` (-62.1%)** (monótono, 0 pesas pesadas).

---

## 3. Verificación Automática (`scripts/validar_plan.py`)

| Plan | Semanas / Sesiones / Bloques | `validar_plan.py` | Errores / Warnings | Duración máx. / Sync | Taper W11 → W12 |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `plan_m1.json` | 12 / 36 / 185 | `PASS` (exit `0`) | **0 / 0** | 125 min / exacto | `1127` → `827` (-57.8% / -69.0%) |
| `plan_m2.json` | 12 / 36 / 176 | `PASS` (exit `0`) | **0 / 0** | 110 min / exacto | `1135` → `802` (-49.6% / -64.4%) |
| `plan_m2_post_trip.json` | 12 / 35 / 163 | `PASS` (exit `0`) | **0 / 0** | 110 min / exacto | `1135` → `802` (-49.6% / -64.4%) |
| `plan_m2_post_elbow.json` | 12 / 36 / 174 | `PASS` (exit `0`) | **0 / 0** | 109 min / exacto | `1060` → `813` (-50.6% / -62.1%) |

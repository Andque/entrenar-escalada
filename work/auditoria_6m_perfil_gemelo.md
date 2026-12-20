# Auditoría Escéptica de 6 Meses (24 Semanas / 2 Macrociclos) — Perfil Gemelo ("Álex")

**Rol:** Entrenador escéptico de escalada y científico del deporte  
**Motor auditado (ejecución real en TypeScript + Python):** `generateDraftPlan`, `computeTrainingAnalytics`, `computeProtocolProgression`, `computeProgressionReport`, `computePyramidDiagnostics`, `applyOutdoorTripToPlan`, `applyClinicalAdjustmentToPlan` (`dashboard/server/*`) + gate `scripts/validar_plan.py`  
**Marco de referencia obligatorio:** Los 8 manuales auditados (`biblioteca/libros/book_01..08.md`) y la Matriz de Consenso (`biblioteca/motor/matriz_consenso.md`)

---

## 0. Perfil Sintético ("Álex") y Veredicto Ejecutivo

| Parámetro | Valor simulado |
|---|---|
| Perfil | Varón adulto, 32 años, 69 kg, 6 años escalando, sin lesiones previas |
| Nivel inicial / Objetivo | Vía `7a` (French, idx 12) · Bloque `6B+` (Font, idx 9) → **Objetivo: `7b` en todos los estilos (`mixed`)** |
| Clasificación del motor | `intermediate` (`advanced` arranca en `7b` / idx 14) |
| Ventana y disponibilidad | `daysPerWeek: 3` en `preferredDaysOfWeek: [1, 2, 3, 4]` (`135 min/sesión` = **6.75 h/sem** disponibles) |
| Fines de semana y carga externa | `typicalWeekendOutdoor: true` · Bici commuting `3 h/sem (low)` + Esquí de travesía `4 h/sem (moderate)` = **7.0 h/sem** |
| Limitantes y perfil mental | `["power_endurance", "technique", "mobility_flexibility"]` · `fallComfortLevel: 3`, `lectura_visualizacion` |
| Benchmarks iniciales → fin M1 | `max_hang_20mm_7s`: **126% → 131% PC** · `weighted_pullup`: **136% → 138% PC** · `max_route_grade`: **7a → 7a+** |
| Eventos reales simulados (24 sem) | **M1 (W1–12):** roca+esquí finde, sesión perdida W4, molestia dedo `3/10` (<24h baseline) en W6, 13 encadenes con `onsight_mental_gap=4` y 0 `dynamic` / 1 `overhang`. **M2 (W13–24):** alimentado con `previousPlan=M1` + `pyramidDiagnostics`, **viaje roca 4 días en W17 (M2 W5)** (`applyOutdoorTripToPlan`) y **brote leve de codo `3/10` + `painBackToBaseline24h=false` en W20 (M2 W8)** (`applyClinicalAdjustmentToPlan`). |

### Veredicto Honestamente Brutal: **6.8 / 10** como entrenador real a 6 meses

La app **ya no es un generador ingenuo**: clava el esqueleto básico (`Lun · Mar · Mié REST · Jue`), integra la carga externa de esquí/bici (`-12%` volumen, piernas `RIR 2–3`), suaviza la transición `M1 → M2` con una semana de ajuste que evita el pico de ACWR (`1.16` en W13 vs. `1.52` en W1), construye una escalera técnica de 4 niveles en M1 y una escalera mental de 3 etapas en M2 tras detectar la brecha *a vista* de 4 grados, y pasa **`scripts/validar_plan.py` con 0 errores** en los 4 planes generados.

**PERO un entrenador humano experimentado NO aprobaría este plan sin corregir 8 defectos estructurales reales:**
1. **Doble violación de la regla de 48 h en roca (`book_05`, pp. 454, 459, 470, 476):** mete fuerza máxima de dedos + *board* (`RPE 8`, `HTL=true`) el **lunes** (24 h tras el finde de roca/esquí) y fuerza-resistencia glucolítica (`lead_route_intervals`, `RPE 7.5`) el **jueves noche** (~36 h antes de la roca del sábado) en el **50% de las semanas de carga**.
2. **Cero progresión `MAW → MED` en 24 semanas (`book_04`, pp. 124–126; `book_01`, p. 230; `book_02`, p. 146):** contradicción interna flagrante entre `progression.ts` (que pide rotar a `min_edge_hang` desde W14) y `planDraft.ts` (que bloquea `min_edge_hang` hasta `7b` y repite `max_hang_7_10s` 16 veces seguidas).
3. **Infradosificación severa de Fuerza-Resistencia (`PE`) — el limitante #1 del escalador:** solo **137 min en 24 semanas (2.7% del tiempo, 5 sesiones, brecha de 63 días)**, 0 *repeaters*, 0 `4×4`, y `lead_route_intervals` comprimido de 50 min a 23–31 min.
4. **Solo 67.4 min/sem de escalada + dedos productivos** (el motor usa apenas el **51.4%** de las 6.75 h/sem disponibles; `20.8%` es calentamiento y `28.3%` movilidad/prehab/rehab), más **0 sesiones de `pull_max` en 6 meses**.
5. **24 semanas seguidas de `DUP` (`dup_rock_season`)** para un salto de +2 letras (`7a → 7b`), contradiciendo al propio Hörst (`book_05`, pp. 457–460), que reserva DUP al *mantenimiento* en temporada y exige bloques `4-3-2-1` / `ATR` en invierno para generar saltos de grado.
6. **Ceguera cruzada en `progression.ts` tras la molestia de W6:** al ocurrir el dolor de dedo `3/10` el jueves (no en sesión de multipresa), el motor de progresión ignoró el dolor y subió `+1.5 kg` en la multipresa del lunes siguiente.
7. **Post-viaje de 4 días (W17–W18) fisiológicamente irreal:** mantiene *board* abrasivo 72 h pre-viaje (`book_02`, pp. 68–72), deja `22 min` de fuerza máxima (`85–90% 1RM`) 48 h pre-viaje pese a anunciar `-35%`, y prescribe **82 min de escalada indoor con desplome ≥45° y caídas 24 h después de 4 días seguidos en roca** (`ACWR 1.95`, piel `2/5`).
8. **5 fallos clínicos en el brote de codo (W20):** conserva `threshold_intervals` (`RPE 7–8`, alto *pump*) el mismo lunes del brote, mantiene pesas pesadas (`max_strength_alpinism_no_fail` / `general_strength_weights`) en W8–W9, conserva *core* en desplome ≥45° en W9, salta directo a `max_hang_7_10s` (`HTL=true`) en W10 y corta el excéntrico de codo tras solo 3 semanas (vs. 6–12+ sem, `book_01`, p. 555; `book_04`, p. 218).

### Resultado del Gate Automático (`scripts/validar_plan.py`)

| Plan validado | Estado | Errores | Warnings | Observación escéptica |
|---|---:|---:|---:|---|
| `M1_initial` (W1–12) | **PASS** | 0 | 1 (`MARKDOWN_SYNC_MISSING`) | No detecta jueves PE <48 h pre-roca ni lunes HTL post-roca |
| `M2_initial` (W13–24) | **PASS** | 0 | 1 (`MARKDOWN_SYNC_MISSING`) | No detecta ausencia de `MAW→MED`, `pull_max=0` ni caídas pre-hangboard |
| `M2_post_W17_trip` | **PASS** | 0 | 1 (`MARKDOWN_SYNC_MISSING`) | No detecta 82 min escalada 24 h post-viaje 4d ni pesas 48 h pre-viaje |
| `M2_post_W20_elbow` (con `logs.json`) | **PASS** | 0 | 1 (`MARKDOWN_SYNC_MISSING`) | No detecta `threshold_intervals` ni pesas durante brote activo de codo |

> **Conclusión sobre el validador:** `validar_plan.py` funciona bien como barrera estructural (citas, ACWR teórico entre semanas, separación de sesiones `HTL`, prohibición de estático pre-sesión), pero **0 errores en el validador NO garantiza calidad de entrenamiento ni seguridad clínica fina**.

---

## 1. Ritmo Semanal y Regla de las 48 h (`Lun–Jue` + Finde Roca/Esquí)

### Qué programó el motor exactamente
En las 24 semanas, dentro de `preferredDaysOfWeek: [1, 2, 3, 4]` con `daysPerWeek: 3`, el motor eligió de forma consistente:
- **Lunes (d1):** Escalada — `"DUP Día Fuerza/Potencia: Dedos Frescos + Board/Bloque"` (`95–112 min`, `RPE 8.0`, **`HTL=true`**)
- **Martes (d2):** Gimnasio — `"Fuerza General Concisa (RIR 2–3, Carga Externa Integrada) + PNF"` (`43–50 min`, `RPE 6.5`, `HTL=false`)
- **Miércoles (d3):** **DESCANSO**
- **Jueves (d4):** Escalada — alternando entre:
  - **Semanas W1, W2, W3, W4, W6, W8, W11, W12 (M1 y M2):** `"DUP Pre-Roca (≥48h): Aeróbico Suave (ARC) y Técnica Ligera"` (`70–81 min`, `RPE 5.5`, `HTL=false`)
  - **Semanas W5, W7, W9, W10 (M1 y M2 = 50% de las semanas de carga):** `"DUP Día PE/Proyecto: Transferencia Específica a Vía/Bloque"` (`74–87 min`, **`RPE 7.5`**, `lead_route_intervals`: 4×1–3 vías continuas de 40–60 movs)
- **Viernes (d5):** **DESCANSO**
- **Sábado–Domingo:** Roca deportiva y/o esquí de travesía (4 h moderado).

### Comparación despiadada contra los 8 manuales

1. **Violación #1 — Jueves noche con PE glucolítica (`RPE 7.5`) antes de roca el sábado mañana:**
   - **Lo que dicen los libros:** Hörst (`book_05`, pp. 454, 470, 476) es taxativo: para rendir al 100% en roca el fin de semana, *"dejar los **2 días previos (48 h)** libres de escalada dura (viernes descanso total; **jueves máximo antagonistas/aeróbico ligero/ARC**)"*. La depleción de glucógeno muscular por sesiones glucolíticas de alta congestión exige **24–48 h** de reposición completa (`book_05`, pp. 527–531; `book_04`, pp. 18, 255).
   - **Lo que hizo la app:** El propio `periodizationRationale` promete `"garantizando ≥48h de frescura antes del fin de semana en roca"`, pero en **W5, W7, W9 y W10** (tanto de M1 como de M2) coloca `lead_route_intervals` (`4×40–60 movs`, congestión `4/5`, `RPE 7.5`) el **jueves por la tarde-noche** (19:00–20:30). Entre el jueves a las 20:30 y el sábado a las 09:00 en roca median solo **36.5 horas**, NO 48 horas. En las semanas pico de M2–M3, Álex llegará a sus proyectos de `7b` el sábado con glucógeno local incompleto, fatiga periférica de antebrazo y piel gastada.

2. **Violación #2 — Lunes con la sesión más dura de dedos (`max_hang_7_10s + board_hard_session`) tras el fin de semana:**
   - **Lo que dicen los libros:** Hörst (`book_05`, pp. 454, 470, 476) exige *"al menos **1 día de descanso activo tras el fin de semana**"*. De hecho, en su **Table 10.1 (DUP Vías, `book_05`, p. 459)**, el **lunes es `S/AA*` (Estabilizadores/Antagonistas/Aeróbico — CERO escalada intensa)**, el martes aeróbico, el **miércoles** fuerza/potencia y el **jueves `S/AA*`**. Además, Consuegra (`book_04`, pp. 124–126) y Feehally (`book_02`, pp. 145–146) exigen **frescura neural y tendinosa total (≥48 h sin carga digital previa)** para *max hangs* y *system board*.
   - **Lo que hizo la app:** Invirtió el orden de Hörst: colocó la sesión de máximo estrés neural/tendinoso (`RPE 8.0`, `max_hang 18mm` + `board_hard_session`) el **lunes** — exactamente **24 h después de un domingo de esquí de travesía (4 h) o roca (M2)** y **48 h justas tras la roca del sábado**. Si Álex escala en roca el domingo (algo habitual en primavera/M2), incumple directamente la regla de 48 h entre sesiones de alta carga tendinosa (`book_04`, p. 125; `book_01`, p. 226).

3. **Solución superior exacta dentro de la misma ventana `[1, 2, 3, 4]`:**
   - **Lunes:** Gimnasio Conciso (fuerza general RIR 2–3 + core + PNF, **0 carga de dedos** → asegura ≥48 h post-roca del finde para tendones).
   - **Martes:** Fuerza/Potencia Fresca (`max_hang / MED` + `board` o bloque duro → 96 h de colchón antes del sábado en roca y ≥48–72 h tras la roca del finde).
   - **Miércoles:** Descanso completo.
   - **Jueves:** Exclusivamente Aeróbico Suave (`ARC 30–40 min`) + Técnica/Mental + Antagonistas (`RPE ≤5.5`, ≥48 h limpios antes del sábado). Y si se necesita PE indoor en pretemporada (cuando el sábado NO es proyecto máximo, sino volumen/esquí), mover la PE al **martes** (alternando o en bloque `4-3-2-1`) o desplazar el día de proyecto al **domingo** con descanso viernes–sábado (`book_01`, p. 598).

---

## 2. Periodización (`DUP` vs. Bloques), `MAW → MED` y Progresiones Técnica/Mental

### A. ¿Es `dup_rock_season` un buen modelo durante 24 semanas seguidas para pasar de `7a` a `7b`?
**NO.** El motor seleccionó `dup_rock_season` tanto en M1 (enero–marzo, plena temporada de esquí de travesía) como en M2 (abril–junio) simplemente porque `typicalWeekendOutdoor: true`.
- **Qué dice la evidencia (`book_05`, pp. 457–460, 471):** Hörst advierte explícitamente que **DUP sirve para *mantener* los 3 sistemas energéticos durante la temporada de roca, pero *"no genera grandes saltos a largo plazo, que exigen ciclos `4-3-2-1` o `3-2-1`"* (`book_05`, p. 458)**. Su macrociclo anual (`book_05`, pp. 459–460) combina **2–3 ciclos concentrados (`4-3-2-1` / `ATR`, `book_04`, pp. 246–252)** en pretemporada/invierno con **`DUP` en primavera/otoño**.
- **Fallo de diseño en Álex:** En M1 (invierno, con 4 h/sem de esquí), Álex debería haber ejecutado un ciclo concentrado (`4-3-2-1` o `ATR` adaptado) para construir su techo de fuerza de dedos y PE, y pasar a `DUP` solo en M2 (temporada de roca). Encadenar 24 semanas de DUP con solo 2 días indoor de escalada diluye el estímulo de cada sistema energético.
- **Debilidad interna del DUP generado:** Además, el `dup_rock_season` del motor es en realidad un híbrido extraño: conserva los 4 mesociclos de un bloque lineal/ATR (`Base W1–4 → Fuerza W5–8 → PE W9–10 → Taper W11–12`), pero durante W1–4, W6 y W8 **nunca entrena PE** (incumpliendo la definición real de DUP de tocar los 3 sistemas cada semana, `book_05`, pp. 457–459), y en W9–10 **elimina el aeróbico durante 21 días seguidos**!

### B. Ausencia total de la secuencia `MAW → MED` y contradicción interna del motor
- **Evidencia auditada:** Eva López / Consuegra (`book_04`, pp. 124–126) y Mobråten & Christophersen (`book_01`, p. 230) demuestran que secuenciar **4 sem MAW (18 mm lastrado) → descarga → 4 sem MED (regleta mínima sin lastre)** produce **+10% de ganancia en 15 mm frente a solo +2% en orden inverso**. Feehally (`book_02`, pp. 146, 359) establece rotar el estímulo de multipresa tras **~10 sesiones** para evitar estancamiento y sobreuso.
- **Realidad de la simulación (24 semanas):**
  - `max_hang_7_10s` (MAW 18 mm): **16 sesiones** de W1 a W23.
  - `min_edge_hang` (MED): **0 sesiones** en 6 meses.
  - `long_max_hangs_20s` / `horst_max_weight_7_53`: **0 sesiones**.
- **Causa raíz verificada en código:** `biblioteca/protocolos.json` etiqueta `min_edge_hang` con `minTier: "advanced"`, y `classifyClimberTier()` exige `≥7b` (idx 14) para `advanced`. Aunque Álex tiene 32 años, **6 años escalando**, `7a+` en M2 y **131% PC en 20 mm** (cumpliendo con creces el requisito de Consuegra `book_04`, p. 126: `≥2 años`, `≥16 años`, superar nivel medio), `planDraft.ts` le bloquea MED.
- **Contradicción directa entre motores:** Desde **W14 (M2 W2)** hasta **W19**, el propio `progression.ts` recomienda cada semana:  
  `rotate_stimulus | Rotar protocolo → min_edge_hang (MED) o long_max_hangs_20s / horst_max_weight_7_53`  
  …pero `generateDraftPlan()` en M2 (aun recibiendo `previousPlan = M1` y `recentLogs`!) **ignora esa señal** y vuelve a programar `max_hang_7_10s` (18 mm) las 12 semanas completas.

### C. Infradosificación extrema de Fuerza-Resistencia (`PE`) para un objetivo `7b`
- **Datos reales de 24 semanas:** `power_endurance` = **137 min totales (2.7% del tiempo indoor)** repartidos en solo **5 sesiones en 6 meses** (`lead_route_intervals` en M1 W5, W7, W9, W10 y M2 W7).
  - Protocolos de `finger_pe` (`horst_repeaters_10_5`, `repeaters_7_3`): **0 sesiones** (`book_04`, pp. 170–171: el protocolo López-Rivera `10:5` logró **+45% de resistencia en 11 mm en 8 sem**).
  - Protocolos de `boulder_4x4_pe`: **0 sesiones** (`book_02`, p. 230; `book_05`, p. 456).
  - Incluso en las 4 sesiones de M1 sin incidencias, `lead_route_intervals` (diseñado para **50 min** en `protocolos.json`) fue recortado a **23–31 min**, lo que apenas da tiempo a 2 series reales con descansos completos `1:1` o `1:2` (`book_05`, pp. 403–406), no a las `4×1–3 vías` que promete su texto!
- **Juicio del entrenador:** Para un escalador de `7a` cuyo **limitante #1 declarado es `power_endurance`** y cuyo objetivo es `7b` en deportiva, **2.7% de volumen PE (y 0 semanas de PE concentrada 2×/sem como exige `book_05`, p. 456)** es manifiestamente insuficiente; dependerá casi por completo de lo que escale el sábado en roca para mejorar su PE.

### D. Escalera motora de 4 niveles, escalera mental de 3 etapas y respuesta a la pirámide en M2
**Lo que el motor SÍ hizo bien (mérito real):**
- **M1 exhibe una progresión técnica real en 4 niveles (`book_03`, `book_08`):** Nivel 1–2 en Base (`drill_silent_feet_glue_hands`, `drill_footwork_precision_edging`), Nivel 3 en Fuerza (`drill_inward_arcs_dynos`, `drill_twist_flag_dropknee`), Nivel 4 en PE/Taper (`drill_redpoint_onsight_tactics`, `drill_find_rest_clipping_efficiency`).
- **Diagnóstico de pirámide fin M1 → respuesta en M2:** `computePyramidDiagnostics` detectó correctamente `primaryBottleneck: "onsight_mental_gap"` (tope `7a+` vs. mejor a vista/flash `6b+`, brecha = 4 grados) y `underrepresentedStyles: ["dynamic"]`, y M2 desplegó una **escalera mental real de 3 etapas (`book_06`, `book_01` Cap. 3)**:
  - *Meso 1 (W13–16):* `mental_thinkbox_playbox_routines` + `mental_breath_soft_eyes` (atención/respiración).
  - *Meso 2 (W17–20):* `mental_appropriate_risk_abc` + `mental_progressive_falling` (evaluación de riesgo + práctica de caídas).
  - *Meso 3–4 (W21–24):* `mental_visualization_dual_mode` + `mental_rock_warrior_7_steps` (visualización + compromiso).
- **Transición M1 → M2 (`book_04`, p. 249):** La inserción automática del Microciclo 1 de ajuste (`volMult=0.69`, `RPE=6.5`) funcionó de libro: **ACWR W13 = `1.16` (óptimo)** frente a `1.52` en W1.

**Defectos reales detectados en esta adaptación (M2):**
1. **Error logístico y fisiológico en M2 W6 (Lunes):** `warmup` → **`mental_progressive_falling` (3–5 vuelos de primero con cuerda!)** → `max_hang_7_10s` → `board_hard_session`! Programar vuelos con cuerda (requiere asegurador, arnés, muro de vía y pico de adrenalina/activación simpática) justo antes de multipresa máxima y *system board* el día de bloque/fuerza carece de sentido práctico y degrada el reclutamiento neural posterior (`book_06`, pp. 107–120; `book_04`, p. 125).
2. **Repetición mecánica del mismo drill mental lunes y jueves:** En M2 W2 (`mental_breath_soft_eyes` ×2), M2 W8 descarga (`mental_progressive_falling` ×2 — ¡volar dos veces en semana de descarga!) y M2 W10 (`mental_rock_warrior_7_steps` ×2).
3. **Canibalización de la técnica dinámica:** Pese a detectar `underrepresentedStyles: ["dynamic"]`, M2 **redujo** `drill_inward_arcs_dynos` de 4 apariciones en M1 a solo **2 en M2** porque los drills mentales desplazaron la ranura técnica. Además, `overhang` con solo `1/13` encadenes (`7.7%`) ni siquiera fue marcado como estilo subrepresentado (aunque M2 sí añadió 7 bloques de `wall_core_tension_drills` en desplome ≥45°, lo cual es positivo para tensión corporal).

---

## 3. Presupuesto Energético, Volumen Real, Desentrenamiento, ACWR y Progresión (24 Semanas)

### A. Presupuesto de volumen por dominio y categoría (24 semanas indoor planificadas)

| Dominio / Categoría | Minutos (24 sem) | Min/sem | % del total | Apariciones | Contraste con los 8 libros |
|---|---:|---:|---:|---:|---|
| **TOTAL INDOOR PLANIFICADO** | **4,998 min (83.3 h)** | **208.3 min (3.47 h)** | **100.0%** | 72 ses. | **Solo 51.4%** de las 6.75 h/sem disponibles (`135 min × 3`). |
| `warmup` (calentamiento) | 1,040 min | 43.3 min | **20.8%** | 48 | Razonable (20–30 min, `book_03`, p. 22), pero comprime el bloque principal. |
| `mobility_flexibility` | 795 min | 33.1 min | **15.9%** | 72 | Cumple hábito diario/post-sesión (`book_02`, p. 285), **pero ver falso positivo en `analytics.ts`**. |
| `antagonist_prehab` + `rehab` | 617 min | 25.7 min | **12.3%** | 59 | Sólido (`book_01`, p. 515: -50% lesiones sobreuso). |
| `general_strength` + `core` | 719 min | 30.0 min | **14.4%** | 46 | Adecuado (`~10–15%`, `book_05`, p. 468), pero **0 `pull_max`**. |
| `mental_drill` | 210 min | 8.8 min | **4.2%** | 16 | Bien integrado en M2 (0 en M1 pese a limitante `lectura_visualizacion`!). |
| `endurance_aerobic` (`ARC`/`Threshold`) | 437 min | 18.2 min | **8.7%** | 21 | **ARC comprimido a 20–24 min** (límite inferior de `book_08`, pp. 244–245: 30–45 min). |
| `technique_drill` | 353 min | 14.7 min | **7.1%** | 32 | Muy breve (`10–13 min/sesión`). |
| `power_boulder` (`pyramids`/`board`) | 350 min | 14.6 min | **7.0%** | 15 | Solo `21–28 min/sem` de escalada límite (`book_02`, pp. 207–214). |
| `finger_max` (`max_hang_7_10s` + 1 curl) | 340 min | 14.2 min | **6.8%** | 17 | **1×/sem** (sostenible con roca finde, `book_02`, p. 114, pero sin rotación a MED). |
| **`power_endurance` (`lead_route_intervals`)** | **137 min** | **5.7 min** | **2.7%** | **5** | **CRÍTICAMENTE BAJO** para objetivo `7b` con limitante #1 `power_endurance`. |
| **`pull_max` (`weighted_pullups_max`)** | **0 min** | **0.0 min** | **0.0%** | **0** | **AUSENTE EN 24 SEMANAS** (`book_07`, p. 274: mantener cada 10–14 d). |

> **Dato demoledor:** Sumando todo el trabajo productivo real de escalada + multipresa (`technique + aerobic + power_boulder + finger_max + power_endurance`), Álex apenas acumula **1,617 min en 24 semanas = 67.4 min/semana (32.4% del tiempo indoor)**, frente al **60% escalada real + 30% fuerza específica** que recomienda Hörst (`book_05`, Table 10.2, p. 468) para nivel *Accomplished* (`6c–7b+`). Con 135 min disponibles los jueves, ir al rocódromo para escalar **20 min de ARC** (y 50 min entre calentamiento, prehab y estiramientos) es subóptimo.

### B. Ventanas de desentrenamiento (días máximos entre estímulos indoor)

| Sistema / Cualidad | Apariciones | Brecha media | **Brecha máxima** | Umbral científico (Matriz Consenso #12) | Veredicto |
|---|---:|---:|---:|---|---|
| `power_pe` | 5 | 24.5 d | **63 días** (`Mar 12 → May 14`) | 7–14 d en fase específica (`book_05`, p. 219) | **FALLO GRAVE** |
| `aerobic_endurance` | 21 | 8.1 d | **21 días** (`Feb 26 → Mar 19`, M1 W8→W11) | ≤7–14 d (-23% a -50% mitocondrial en 7–21 d; `book_04`, p. 255; `book_05`, p. 219; `book_07`, p. 328) | **FALLO** (W9–10 sin aeróbico) |
| `finger_max` | 17 | 9.6 d | **21 días** (`May 11 → Jun 1`, brote codo) | Máx. 14 d en sano (`book_01`, p. 642); justificado en lesión | Aceptable solo por lesión (W20) |
| `power_rfd` | 15 | 9.0 d | **21 días** (`Mar 9 → Mar 30`, taper M1) | 2–5 sem (`book_04`, p. 255) | **OK** |
| `pull_max` | **0** | n/a | **168 días (∞)** | 1× cada 10–14 d (`book_07`, p. 274) | **FALLO** (depende de que el usuario haga tracción en `general_strength`) |
| `general_strength` | 20 | 7.7 d | **21 días** (taper W11–12) | Eliminar pesas en taper (`book_04`, p. 239) | **OK** (taper correcto) |
| `mobility_flexibility` | 72 | 2.3 d | **4 días** | ≥5–10 min/día (`book_02`, p. 285) | **OK** en plan (bug en `analytics.ts`) |

### C. Balance de gimnasio de martes con esquí de travesía (4 h/sem) + bici (3 h/sem)
- **Acierto real:** El motor detecta correctamente `7.0 h/sem` de carga externa, recorta el volumen indoor un 12%, rebaja piernas a `70–75% RIR 2–3` (`2–3×4–5 reps`, volumen de piernas `-25–30%`) y evita apilar *Nordic curls* sobre fuerza máxima (`book_07`, pp. 54, 224; `book_01`, pp. 517–519).
- **Dos flecos por pulir:**
  1. En **semanas de descarga (M1 W4, W8; M2 W4, W8)** el martes mantiene intactos **`22 min` de `max_strength_alpinism_no_fail` (5 series)** o `general_strength_weights` (4 series), bajando solo el RPE de 6.5 a 5.5, en vez de recortar series a 2 (`-40–50%` volumen real, `book_04`, p. 237).
  2. La ausencia total de `weighted_pullups_max` durante 24 semanas significa que si el atleta sigue literalmente los nombres de protocolo (`general_strength_weights`), **nunca entrena ni monitoriza su tracción máxima de 136%→138% PC** con `VL20` (`book_04`, pp. 128–136).

### D. Trayectoria semanal de ACWR y `systemicAcwr` (W1–W24)

| Sem | Macro | Aguda 7d | Crónica 28d | **ACWR** | Zona | **SysACWR** | Zona Sis. | Alertas activadas en `analytics.ts` |
|---:|---|---:|---:|---:|---|---:|---|---|
| W01 | M1 | 2,799 | 1,840 | **1.52** | `high_risk` | **1.23** | `optimal` | `acwr_spike_alert(critical)`, `mobility_deficit_flag` |
| W02 | M1 | 2,866 | 2,177 | **1.32** | `caution` | 1.15 | `optimal` | `mobility_deficit_flag` |
| W03 | M1 | 2,947 | 2,533 | 1.16 | `optimal` | 1.09 | `optimal` | `mobility_deficit_flag` |
| W04 | M1 (deload+skip) | 1,458 | 2,518 | **0.58** | `underload` | 0.78 | `underload` | `mobility_deficit_flag` |
| W05 | M1 | 2,988 | 2,565 | 1.17 | `optimal` | 1.09 | `optimal` | `mobility_deficit_flag` |
| W06 | M1 (dedo 3/10) | 2,904 | 2,574 | 1.13 | `optimal` | 1.07 | `optimal` | `mobility_deficit_flag` *(sin alerta tendinosa)* |
| W07 | M1 | 3,160 | 2,628 | 1.20 | `optimal` | 1.11 | `optimal` | `mobility_deficit_flag` |
| W08 | M1 (deload) | 1,683 | 2,684 | 0.63 | `underload` | 0.80 | `optimal` | `mobility_deficit_flag` |
| W09 | M1 | 2,988 | 2,684 | 1.11 | `optimal` | 1.06 | `optimal` | `mobility_deficit_flag` |
| W10 | M1 | 3,071 | 2,726 | 1.13 | `optimal` | 1.07 | `optimal` | `mobility_deficit_flag` |
| W11 | M1 (taper 1) | 1,727 | 2,367 | 0.73 | `underload` | 0.86 | `optimal` | `mobility_deficit_flag` |
| W12 | M1 (taper 2) | 1,473 | 2,315 | 0.64 | `underload` | 0.82 | `optimal` | `mobility_deficit_flag` |
| **W13** | **M2 (ajuste)** | 2,570 | 2,210 | **1.16** | **`optimal`** | **1.08** | **`optimal`** | `mobility_deficit_flag` |
| W14 | M2 | 2,829 | 2,150 | **1.32** | `caution` | 1.15 | `optimal` | `mobility_deficit_flag` |
| W15 | M2 | 2,982 | 2,464 | 1.21 | `optimal` | 1.11 | `optimal` | `mobility_deficit_flag` |
| W16 | M2 (deload) | 1,754 | 2,534 | 0.69 | `underload` | 0.84 | `optimal` | `mobility_deficit_flag` |
| **W17** | **M2 (viaje 4d)** | **7,165** | 3,683 | **1.95** | **`high_risk`** | **1.58** | **`high_risk`** | `acwr_spike_alert(critical)`, `checkin_skin_alert(warning)` |
| W18 | M2 (post-viaje) | 2,558 | 3,615 | 0.71 | `underload` | 0.82 | `optimal` | `mobility_deficit_flag` |
| W19 | M2 | 2,925 | 3,601 | 0.81 | `optimal` | 0.89 | `optimal` | `mobility_deficit_flag` |
| **W20** | **M2 (codo 3/10)** | 1,723 | 3,593 | **0.48** | `underload` | **0.68** | `underload` | `pain_24h_baseline_alert`, `checkin_fatigue_af_alert`, `checkin_pain_24h_alert`, `checkin_coros_recovery_alert` |
| W21 | M2 (rehab) | 1,961 | 2,292 | 0.86 | `optimal` | 0.93 | `optimal` | `mobility_deficit_flag` |
| W22 | M2 (retorno) | 2,671 | 2,320 | 1.15 | `optimal` | 1.08 | `optimal` | `mobility_deficit_flag` |
| W23 | M2 (taper 1) | 1,732 | 2,022 | 0.86 | `optimal` | 0.93 | `optimal` | `mobility_deficit_flag` |
| W24 | M2 (taper 2) | 1,579 | 1,986 | 0.80 | `optimal` | 0.90 | `optimal` | `mobility_deficit_flag` |

**Tres hallazgos clave en la analítica (`analytics.ts`):**
1. **`systemicAcwr` funciona muy bien** amortiguando las caídas artificiales de `ACWR` en semanas de descarga gracias a la carga externa constante (`2,280 u.a./sem` por bici + esquí), y detecta nítidamente el pico real del viaje de 4 días (`1.95` / `1.58`).
2. **Falso positivo crónico en `mobility_deficit_flag` (24/24 semanas!):** Aunque Álex completó **72 bloques de movilidad (15.9% del tiempo planificado)** marcados como `completed: true` en `exerciseEntries`, `analytics.ts` (línea 688) calcula `domainMinutes.mobilityPct` únicamente a partir del campo manual `l.mobilityMinutes` del log. Si el usuario no escribe ese número aparte, la app le dispara una alerta falsa todas las semanas del año.
3. **W1 dispara `acwr_spike_alert` (`1.52`)** por efecto de arranque en frío al sumar el sábado de roca (`1,350 u.a.`) frente a una crónica inicial semilla solo basada en el plan indoor (`1,449 u.a.`), sin incluir el volumen habitual de roca de fin de semana (`typicalWeekendOutdoor: true`) en la crónica basal!

### E. Trayectoria de progresión en kg (`computeProtocolProgression`)
- **Multipresa (`max_hang_7_10s`, 18 mm):**  
  `W1: +14 kg (baseline)` → `W2: +14 kg (1/2 limpias)` → `W3: +15.5 kg` → `W5: +15.5 kg` → `W6: +17 kg` → `W7: +17 kg` → `W9: +18.5 kg` → `W10: +18.5 kg` → `W11: +20 kg` → `W13: +20 kg` → **`W14–W19: rotate_stimulus → min_edge_hang (MED)`** → tras parón de 21 días por codo: `W22: mantener +20 kg (0/2)` → `W23: mantener +20 kg (reaclimatación 1/2 post-parón >14d)`.
- **Evaluación:** La regla de consolidación de **≥2 sesiones limpias antes de subir `+1.5 kg`** (`book_02`, p. 131; `book_04`, p. 31), la detección de **rotación tras 10 sesiones** (`book_02`, p. 146) y la **reaclimatación tendinosa post-parón >14 días** (`book_01`, pp. 515–516, 642) son **excelentes**.
- **DOS defectos reales:**
  1. **Desconexión total con `planDraft.ts`:** `progression.ts` avisa 6 semanas seguidas de rotar a `MED`, pero `planDraft.ts` no le hace caso ni permite `min_edge_hang` a un `7a+`.
  2. **Ceguera al dolor de dedo entre sesiones (W6→W7):** Al filtrarse solo logs que contienen `max_hang_7_10s`, una molestia de dedo `3/10` ocurrida el jueves en muro (+ `2/10` el sábado en roca) fue **invisible** para `computeProtocolProgression(max_hang_7_10s)`, que siguió manteniendo/subiendo hacia `+18.5 kg`. En la práctica real (`book_01`, p. 534; `book_02`, p. 71), el dolor digital reciente de **cualquier** sesión debe congelar o descargar la progresión de multipresa.

---

## 4. Realismo Clínico y de Campo: Inspección Sesión a Sesión (W6, W17 y W20)

### Evento 1 — M1 W6: Molestia leve de dedo (`fingerPain: 3/10`, vuelve a baseline `<24h`)
- **`analytics.ts`:** No disparó `tendon_pain_alert` (requiere `≥4/10` en 1 sesión o `≥3/10` en 2 sesiones recientes). Esto es **defendible** bajo la regla 24 h de Christophersen (`book_01`, p. 534: molestia leve aislada `≤3/10` que vuelve a baseline en ≤24 h sin tendencia creciente se monitoriza sin parar todo).
- **Fallo crítico:** Aunque no se active una parada total, un entrenador jamás subiría peso en multipresa el lunes tras un aviso `3/10` el jueves y `2/10` el sábado. Como mínimo debería saltar una alerta `warning` (`single_niggle_monitor`) y **congelar** cualquier subida de kg en `progression.ts` durante 7–10 días (`book_02`, p. 71; `book_05`, p. 349).

### Evento 2 — W17 (M2 W5): Viaje de 4 días en roca (`applyOutdoorTripToPlan`, Jue 30 Abr – Dom 3 May)
Inspección crítica de las 5 sesiones modificadas (`w5_d2, w5_d4, w6_d1, w6_d2, w6_d4`) y la adyacente (`w5_d1`):

| Día | Sesión generada tras `applyOutdoorTripToPlan` | Dictamen de entrenador real |
|---|---|---|
| **Lun 27 Abr (72h pre)** | **SIN CAMBIOS:** `max_hang_7_10s (20m)` + **`board_hard_session (21m)`** + `wall_core (10m)`, `101m`, `RPE 8` | **MEJORABLE:** 21 min de *system board* abrasivo 72 h antes de un viaje de 4 días a Margalef/Rodellar destroza la piel de las yemas (`book_02`, pp. 68–72 recomienda cuidar piel 3–5 días antes). Mejor *max hangs* en madera limpia (3 series) sin *board* abrasivo. |
| **Mar 28 Abr (48h pre)** | `"Pre-Viaje (Micro-Taper 48h)"`: **`max_strength_alpinism_no_fail (22m)`** + `core (10m)` + `mobility (10m)`, `42m` (vs. `43m` original!), `RPE 5` | **FALLO:** Anuncia `-35%` de volumen, pero solo recorta **1 minuto (2.3%)** y mantiene **22 min de fuerza máxima (85–90% 1RM)** 48 h antes del viaje, arriesgando DOMS y fatiga del SNC (`book_04`, p. 239; `book_05`, pp. 453, 528: eliminar acondicionamiento general en los 2–5 días previos). |
| **Jue 30 Abr (Día 1 viaje)** | `"Viaje: Activación en Roca y Estiramiento Post-Día"`: `warmup_performance (20m)` + `stretches (15m)`, `35m` | **BIEN:** Práctico, limpio y útil en pie de vía. |
| **Lun 4 May (Día +1 post-viaje, 24h después!)** | `"Post-Viaje (Descarga 72–96h)"`: `warmup (20m)` + **`mental_progressive_falling (10m)`** + **`wall_core_tension_drills ≥45° (10m)`** + **`arc_aerobic_cap (22m)`** + prehab + estir., **`82m`, `RPE 6.5`** | **FALLO GRAVE:** Tras **4 días consecutivos de roca intensa** (`ACWR 1.95`, `systemicAcwr 1.58`, piel `2/5`), mandar al escalador 24 h después a escalar **82 minutos** con vuelos de primero y core en desplome ≥45° contradice la recuperación tisular/SNC (`book_05`, pp. 528–532; `book_07`, p. 525). **El lunes post-viaje de 4 días debe ser DESCANSO COMPLETO o solo 20–30 min de movilidad/antagonistas sin escalar.** |
| **Mar 5 May (Día +2 post)** | `"Post-Viaje (Descarga 72–96h)"`: **`max_strength_alpinism_no_fail (22m)`** + `core (10m)` + `PNF (10m)` + `antag (12m)`, **`54m`** (¡8 min MÁS larga que la normal!) | **FALLO:** Carga pesada de gimnasio 48 h después de 4 días de roca con volumen **superior** al de una semana normal. |
| **Jue 7 May (Día +4 post)** | `"Post-Viaje (Descarga 72–96h)"`: `warmup (20m)` + `falling (10m)` + `finger_curls_portable (20m)` + `arc (20m)` + `antag (10m)` + `stretches (10m)`, **`90m`** | **AWKWARD:** Volumen indoor semanal de W18 (**226 min**) resulta **MAYOR** que la semana normal W19 (**217 min**)! No es una descarga real de volumen, solo quita el *board* y `max_hang`. |

### Evento 3 — W20 (M2 W8): Brote leve de codo (`elbowPain: 3/10` + `painBackToBaseline24h: false`)
`computeTrainingAnalytics` disparó correctamente `pain_24h_baseline_alert`, `checkin_fatigue_af_alert`, `checkin_pain_24h_alert` y `checkin_coros_recovery_alert`. Al aplicar `applyClinicalAdjustmentToPlan(..., 'pain_24h_baseline_alert', 8, ..., { joint: 'elbow' })`:

**Aciertos reales:** Infirió correctamente la articulación (`elbow`), suprimió `max_hang_7_10s`, `board_hard_session` y `lead_route_intervals` en W8–W9, insertó `elbow_eccentric_rehab` **3×/semana** (`book_04`, p. 218; `book_01`, p. 555) y generó una rampa de retorno `W+2` en W10 (`≤85%` carga).

**5 fallos clínicos que un fisioterapeuta/entrenador rechazaría de inmediato:**
1. **M2 W8 Lunes conserva `threshold_intervals (22m)`** (`5×3–5 min` de escalada continua a `RPE 7–8/10`, congestión `3/5`): la contracción sostenida de flexores/pronadores en fatiga irrita agudamente una epicondilalgia/epitrocleítis que acaba de incumplir la regla de 24 h (`book_01`, pp. 534, 555; `book_05`, p. 578). Debe sustituirse por descanso de pared o `ARC` muy suave sin agarres cerrados/desplome.
2. **M2 W8 y W9 Martes conservan `max_strength_alpinism_no_fail (22m)` y `general_strength_weights (22m)` íntegros:** ambos prescriben peso muerto/tracciones con agarre pesado (`75–90% 1RM`), sobrecargando directamente la inserción tendinosa del codo (`book_05`, pp. 578–585; `book_04`, p. 218). En fase aguda de codo, el gimnasio debe limitarse a **tren inferior sin agarre** (sentadilla/búlgaras sin barra pesada en manos), **core en suelo sin colgarse** y **`elbow_eccentric_rehab`**.
3. **M2 W9 Lunes conserva `wall_core_tension_drills (10m)` en desplome `≥45°`**, además de arrastrar el título obsoleto `"DUP Día Fuerza/Potencia: Dedos Frescos + Board/Bloque"` y la nota obsoleta `"Dejar mínimo 48h antes de otra carga alta de dedos/campus"`. Colgar en desplomes de ≥45° genera un par de torsión muy alto en el codo medial (`book_01`, p. 555).
4. **M2 W10 (`W+2` retorno) salta demasiado pronto a `max_hang_7_10s` (`HTL=true`) en lunes y deja el jueves sin bloque principal de escalada:** el lunes pasa de 0 carga digital en W8–W9 directamente a suspensiones máximas en 18 mm + desplome ≥45°, mientras que el jueves queda en `warmup (20m) → mental (10m) → tactics (11m) → antag (10m) → stretches (10m)` (sin ARC ni volumen suave) y **elimina `elbow_eccentric_rehab` el jueves**, rompiendo la frecuencia mínima de `3×/sem`.
5. **M2 W11–W12 eliminan completamente `elbow_eccentric_rehab` tras solo 3 semanas:** tanto `book_01` (p. 555: *3–12 meses, `3×/sem`*) como `book_04` (p. 218: *`3×/sem` excéntrico lento `4–6 s`*) y `book_05` (p. 585: *6–8 semanas mínimo en casos leves*) advierten que cortar la carga excéntrica a las 3 semanas en cuanto baja el dolor es la causa #1 de recidiva tendinosa.

---

## 5. Hoja de Ruta Priorizada de Correcciones Reales (P0 / P1 / P2)

| Prioridad | Defecto verificado | Evidencia (`book_XX, p. Y`) | Corrección concreta recomendada |
|---|---|---|---|
| **P0** | **Jueves PE (`RPE 7.5`) <48 h pre-roca + Lunes `HTL` 24 h post-finde** en `dup_rock_season` (`dashboard/server/planDraft.ts`) | `book_05` (pp. 454, 459 Table 10.1, 470, 476); `book_04` (pp. 124–126) | En `[1,2,3,4]` + `typicalWeekendOutdoor=true`: mapear **Lun = Gym/PNF (0 carga digital)**, **Mar = Fuerza/Potencia Fresca**, **Mié = Descanso**, **Jue = ARC/Técnica Ligera (`RPE ≤5.5`)**. Prohibir `lead_route_intervals` / `boulder_4x4_pe` / `HTL` el jueves cuando el sábado es roca. |
| **P0** | **Brote de codo (`applyClinicalAdjustmentToPlan`) conserva `threshold_intervals`, pesas pesadas, desplome `≥45°` y corta rehab a las 3 sem** | `book_01` (pp. 534, 555); `book_04` (p. 218); `book_05` (pp. 578–585) | Añadir `threshold_intervals` y `wall_core_tension_drills` a `isElbowTrigger`; sustituir `general_strength_weights`/`max_strength_alpinism_no_fail` por tren inferior sin agarre + core suelo; mantener `elbow_eccentric_rehab` **3×/sem durante ≥6–8 semanas** (incluyendo W10–W12); reintroducir dedos en W+2 vía `tendon_hangs_long` o `ARC` antes de `max_hang_7_10s`; limpiar título y `safetyNotes` obsoletos. |
| **P0** | **Post-viaje 4 días (`applyOutdoorTripToPlan`) prescribe 82 min de escalada a las 24 h y pesas pesadas 48 h pre-viaje** | `book_02` (pp. 68–72); `book_04` (p. 239); `book_05` (pp. 453, 528–532); `book_07` (p. 525) | Para viajes `≥4 días`: (a) 48 h pre-viaje sustituir `max_strength_alpinism_no_fail` por movilidad/activación 20–25 min (recorte real ≥35%); (b) 72 h pre-viaje reemplazar `board_hard_session` abrasivo por *hangboard* madera corto; (c) **Día +1 post-viaje = DESCANSO COMPLETO / movilidad pasiva 20 min (0 escalada)**; (d) asegurar volumen semanal W+1 ≤70% del normal. |
| **P1** | **Cero `MAW → MED` en 24 sem + contradicción `progression.ts` vs `planDraft.ts`** | `book_04` (pp. 124–126); `book_01` (p. 230); `book_02` (pp. 146, 359) | Permitir `min_edge_hang` a `intermediate` con `yearsClimbing ≥ 2` y `max_hang ≥ 120% PC` (o `≥6c+/7a`); cuando `previousPlan` ya ejecutó `max_hang_7_10s` (≥8–10 ses.), rotar automáticamente M2 (o segundo bloque) a `min_edge_hang` (MED) o `horst_max_weight_7_53`. |
| **P1** | **Infradosificación extrema de PE (2.7%) + 63d brecha + compresión de sesiones (51% uso de 135 min)** | `book_04` (pp. 170–171); `book_05` (pp. 456–460, 468); `book_08` (pp. 244–245) | No encerrar al atleta 24 sem seguidas en `DUP`: ofrecer ciclo concentrado `4-3-2-1` / `ATR` en M1 (invierno/esquí) → `DUP` en M2 (primavera/roca). Respetar `minutesPerSession` para no mutilar `arc_aerobic_cap` (<30 min) ni `lead_route_intervals` (<40 min), e incluir `horst_repeaters_10_5` (`10:5`) cuando `power_endurance` es limitante #1. |
| **P1** | **Ceguera cruzada de dolor en `progression.ts` (W6→W7)** | `book_01` (p. 534); `book_02` (p. 71); `book_05` (p. 349) | Pasar al motor de progresión el dolor articular máximo de los últimos 7–10 días en **cualquier sesión** (no solo las del mismo `protocolId`): un `fingerPain ≥ 3` en muro/roca debe congelar subidas de kg en multipresa hasta 2 sesiones limpias sin dolor. |
| **P2** | **Falso positivo permanente de `mobility_deficit_flag` (24/24 sem) + `pull_max` ausente + `falling` en día de bloque** | `book_02` (p. 285); `book_06` (pp. 107–120); `book_07` (p. 274) | (a) En `analytics.ts`, inferir `mobilityMinutes` desde `exerciseEntries` completados del plan cuando el campo manual esté vacío; (b) incluir `weighted_pullups_max` (`VL20`) 1×/10–14 días en martes para no perder tracción máxima; (c) restringir `mental_progressive_falling` a sesiones con cuerda (`lead_wall` / día de vías, nunca antes de `max_hang + board` ni en semana de descarga) y evitar duplicar el mismo drill mental Lun+Jue; (d) en `pyramidDiagnostics.ts`, marcar estilo subrepresentado cuando `<12%` (no solo `0`) para captar `overhang` (7.7%). |

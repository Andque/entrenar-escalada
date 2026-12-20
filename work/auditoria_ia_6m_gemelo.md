# Auditoría Escéptica Independiente (6 Meses / 24 Semanas) — Planificador IA (`climbing-planner`) vs. Generador Automático de la App ("Álex")

**Auditor:** `skeptic-ia-auditor` (científico del deporte y entrenador escéptico independiente)  
**Artefactos auditados (`work/sim_ia_6m/`):** `plan_m1.json`, `plan_m2.json`, `plan_m2_post_trip.json`, `plan_m2_post_elbow.json` (+ `profile_alex.json`, `resumen_plan_ia.md`)  
**Verificación independiente:** Ejecución directa de `scripts/validar_plan.py` + script de métricas sobre las 24 semanas, 143 sesiones y 698 bloques  
**Contraste obligatorio:** Los 8 manuales auditados (`biblioteca/libros/book_01..08.md`), `biblioteca/protocolos.json` (83 protocolos), `biblioteca/fuentes.json` (25 fuentes) y la auditoría base de la app ([auditoria_6m_perfil_gemelo.md](file:///d:/Descargas/Entrenar%20Escalada%20-%20copia/work/auditoria_6m_perfil_gemelo.md), **6.8 / 10**)

---

## 0. Veredicto Ejecutivo y Puntuación Brutalmente Honesta

### Veredicto: **8.3 / 10** (vs. **6.8 / 10** del generador automático `planDraft.ts` → **+1.5 puntos**)

El salto cualitativo frente al motor automático de la app es **real, medible y clínicamente decisivo**: el Planificador IA abandona las 24 semanas ciegas de `DUP`, diseña una arquitectura anual seria (`ATR + 80/20` en invierno → `DUP` en primavera con semana de ajuste `0.78×`), ejecuta por fin la transición **`MAW 18 mm → MED 14–10 mm`**, aumenta un **+52%** el volumen productivo de escalada + dedos (`102.5` vs. `67.4 min/sem`), elimina el desentrenamiento aeróbico (`7 d` vs. `21 d`), corrige el lunes post-roca en M2 y pasa de prescripciones peligrosas a protocolos **clínicamente defendibles** tanto en el viaje de 4 días a roca como en el brote de codo (`0 errors, 0 warnings` en `scripts/validar_plan.py` en los 4 planes).

**SIN EMBARGO, un entrenador humano senior NO entregaría este plan sin corregir 6 defectos reales y 3 flecos importantes:**
1. **Omisión total de los eventos en vivo de M1 (molestia de dedo `3/10` en W6 + sesión perdida W4):** `plan_m1.json` tiene `adaptationHistory: []` y sube la carga de multipresa justo tras W6 (`+20 kg → +21.5 kg` en W7, `RPE 8.5`, la semana más dura de todo el semestre).
2. **Doble violación residual de la regla de 48 h en roca (`book_05`, pp. 454, 459, 470, 476):** M1 sigue poniendo **`HTL` el lunes** en 10/12 semanas (24 h tras esquí/roca de domingo) con una nota trampa (*"rotar Lun↔Mar"*, que rompería el descanso post-pesas de `book_01` p. 515), y **tanto M1 como M2 meten PE glucolítica (`lead_route_intervals` / `4×4`, `RPE 7.0–8.0`) el jueves noche** (solo **36.5 h** antes de la roca del sábado, no 48 h).
3. **PE (Limitante #1 para `7b`) sigue corta (`3.8%`, 0 *repeaters*) y contaminada por `ARC` post-fatiga:** solo `255 min` en 24 semanas (`0 min` de `horst_repeaters_10_5` / `repeaters_7_3`), `lead_route_intervals` recortado de `50 min` a `30–35 min`, y `20 min` de `ARC` apilados **inmediatamente después** de `lead_route_intervals` / `4×4` en maratones de `110–125 min` para maquillar la métrica `maxAerGap = 7 d`.
4. **Sobrecarga de gimnasio los martes de M1 (`120 min`, 7 bloques, `nordic_posterior_chain` sobre 4 h/sem de esquí) y desaparición total de `pull_max` en M2 (`0 min` en 12 sem).**
5. **Contabilidad inflada en la rotación `MED → 20s` y pico de estrés en codo:** afirma rotar *"tras ~10 sesiones"* cuando `min_edge_hang` solo se hace **6 veces en M2 base** (y **4 veces en `post_trip`**!), mete `long_max_hangs_20s` (protocolo de hipertrofia/resistencia local) solo 2 sesiones justo antes del taper, y apila **`30 min` de `one_arm_lunging_feet_on`** (`150%` de su duración base en KB) tras `10 mm` MED (`W3/W6`) — un disparador clásico de epitrocleítis.
6. **En `post_trip` y `post_elbow` aún hay aristas de campo reales:** `post_trip` omite la carga real del viaje de 4 días al presumir de ACWR limpio, deja `max_hang` (`HTL=true`) el jueves `+96 h` y mantiene intacta la descarga de W8 creando un bloque de 4/5 semanas descargadas + salto `+70.3%` en W9; `post_elbow` mete escalada 24–48 h después de incumplir la regla 24 h (`W8 d2`) y vende un *"Tapering Final 7b"* tras 5 semanas sin dedos ni desplome en vez de posponer el objetivo.

---

## 1. Bloque Explícito: Lo Bueno / Lo Malo / Lo "Meh" (Plan 6 Meses + Cambios en Vivo)

### LO BUENO (Donde el Planificador IA brilla de verdad)
- **Macro-arquitectura anual de manual (`M1 ATR Invierno → M2 DUP Primavera`):** Resuelve el defecto estructural #5 de la app. En invierno construye techo (`MAW 18 mm` → potencia → bloque láctico de 2 sem W9–W10 `≤3` máx., `book_05` p. 455) y en primavera cambia a `DUP` para transferir a la roca (`book_05` pp. 457–460; `book_04` pp. 246–252).
- **Transición `M1 → M2` (`W12 → W13`) limpia y fisiológica:** Semana 1 de M2 al `0.78×` (`1492.5` sRPE, `book_04` p. 249), manteniendo `ACWR_in = 1.01` y `SysACWR = 1.00` al cambiar de macrociclo y de modelo de periodización.
- **Por fin existe la secuencia `MAW → MED` (`book_04` pp. 124–126):** Pasa de `8` sesiones de `max_hang_7_10s` (`18 mm`, `+14 → +21.5 kg`) en M1 a `min_edge_hang` (`14 → 12 → 10 mm`) en M2, rompiendo el estancamiento de 24 semanas en 18 mm que sufría la app.
- **Viaje de 4 días a roca (`M2 W5 / W17`, `plan_m2_post_trip.json`) — salto abismal:** Protege la piel `48–72 h` antes (`W4 d4` presas lisas, `W5 d1` `mobility_recovery` 0 piel, `W5 d2` ARC ligero 25m sin pesas ni *board*), marca W5 `isDeload=true` (`660` sRPE indoor) y **respeta 72–96 h sin pared tras volver** (`Lun +24h` solo movilidad/prehab, `Mar +48h` anillas/core 0 dedos, `Mié +72h` descanso total). Frente a los `82 min` de desplome + caídas a las 24 h de la app, esto evita una lesión segura.
- **Brote leve de codo (`M2 W8 / W20`, `plan_m2_post_elbow.json`) — estándar clínico alto:** Expulsa **el 100%** de los gatillos de codo en W8–W12 (`0` dominadas lastradas, `0` board/system wall, `0` hangboard, `0` alto pump, `0` pesas de agarre, `0` core colgado en desplome ≥45°; cambia el gym de lunes a `nordic_posterior_chain` + core en suelo), prescribe **`elbow_eccentric_rehab` 3×/sem sin cortes durante las 5 semanas restantes (`15` sesiones)** con nota explícita de seguir hasta `≥6–12 sem` (`book_01` p. 555; `book_04` p. 218), rampa W10 al **`74.1%` (`≤85%`)** y tapering monótono (`W11 1060 → W12 812.5`).
- **Riqueza de protocolos, volumen real y disciplina de KB:** Usa **42 / 83 protocolos**, sube el tiempo productivo de escalada + dedos un **+52%** (`102.5 min/sem`), reincorpora `weighted_pullups_max` en M1, erradica los vuelos con cuerda antes de *hangboard* y pasa `validar_plan.py` con **`0 errors / 0 warnings`** y sincronización JSON↔MD exacta en los 4 archivos.

### LO MALO (Fallos reales que un entrenador humano corregiría antes de aprobar)
- **Molestia de dedo en M1 W6 (`3/10`, <24 h) y sesión perdida en W4 → IGNORADOS:** No existe ajuste en vivo para M1 (`adaptationHistory = []`). En lugar de congelar la progresión de dedos 7–10 días (`book_01` p. 534; `book_02` p. 71), el plan pasa de `+20 kg` + `board` en W6 directamente a **pico `+21.5 kg` + `limit_bouldering` (`RPE 8.5`, `2671.5` sRPE) el lunes de W7**. Mismo punto ciego que la app.
- **Regla de 48 h rota en dos frentes (`M1 Lunes` y `M1/M2 Jueves`):**
  - En **M1**, 10/12 lunes son la sesión más dura de dedos/bloque (`HTL=true` / `RPE 7.5–8.5`) solo 24 h después del finde de esquí/roca. La nota *"rotar Lun↔Mar si escalas domingo"* es una trampa: pondría `120 min` de pesas pesadas el lunes 24 h antes de multipresa máxima (`book_01` p. 515).
  - En **M1 (W6, W9, W10)** y **M2 (W3, W6, W9, W10)**, mete `boulder_4x4_pe`, `active_wall_rest_intervals` y **`lead_route_intervals` (`RPE 7.0–8.0`) el jueves por la tarde-noche** — solo **36.5 h** antes de atarse el sábado a las 09:00 (`book_05`, pp. 454, 470, 476 exige jueves suave/antagonistas/ARC).
- **PE sigue infradosificada (`3.8%` en 24 sem, `0` *repeaters* `10:5`) y contaminada con `ARC` basura:** Para el limitante #1 del escalador rumbo a `7b`, `255 min` en 6 meses sin `horst_repeaters_10_5` (`book_04` pp. 170–171) y recortando `lead_route_intervals` de `50 min` a `30–35 min` se queda corto; además, apilar `20 min` de `ARC` al final de `lead_route_intervals` / `4×4` (`110–125 min`, antebrazos vacíos) degrada el estímulo aeróbico (`book_05` p. 400) solo para lucir `maxAerGap = 7 d`.
- **`pull_max` desaparece por completo en M2 (`0` sesiones en 12 semanas):** Tras entrenar `weighted_pullups_max` bien en M1 (`8` veces), lo abandona 84 días seguidos en primavera (`book_07` p. 274: mantener cada 10–14 d).
- **Sobredosis potencial de codo en M2 pre-brote (`W3 d2` y `W6 d2`):** Prescribir **`30 min` de `one_arm_lunging_feet_on`** (`150%` de su duración KB de `20 min`) justo después de `24 min` de `min_edge_hang` (`10–12 mm`) y `15 min` de `wall_core` en desplome es biomecánicamente agresivo para el epicóndilo medial.

### LO "MEH" (Decisiones tibias, inexactitudes menores o maquillaje de métricas)
- **Retorno post-viaje (`plan_m2_post_trip.json`) con aristas mejorables:** (a) En `W6 d4` (`+96 h` post-viaje de 4 días y `36.5 h` pre-roca del siguiente sábado) ya reintroduce `max_hang_7_10s` con `HTL=true` (`+14 kg`), cuando sería más prudente dejar W6 libre de `HTL` y volver a dedos el martes de W7; (b) mantiene la descarga fija de `W8` pese a que `W4–W6` ya fueron descarga/viaje/recuperación, creando **4 de 5 semanas descargadas** seguidas de un rebote brusco **`+70.3%` en W9**; (c) calcula el ACWR de W5 con solo `660` sRPE indoor ignorando los `~5,000–5,800` u.a. reales de 4 días en roca.
- **Rotación `MED → long_max_hangs_20s` algo forzada:** Anuncia *"cierre ciclo ~10 sesiones"* tras solo **6 sesiones** de MED en M2 base (y **4** en `post_trip`!), coloca solo **2 sesiones** de `20s` (demasiado poco para hipertrofia estructural, `book_04` p. 122) justo antes del taper, y luego vuelve a `MED 12 mm` en W11.
- **Tapering "7b" tras el brote de codo (`plan_m2_post_elbow.json` W11–W12) y W8 d2 algo precoz:** Escalar ya el martes (`+24–48 h` tras fallar la regla 24 h) aunque sea placa suave salta la calma pura de Fase I si hay rigidez matutina; y llamar *"Tapering Final 7b"* a W11–W12 tras 35 días sin dedos ni desplome maquilla la realidad (un entrenador real aplazaría el pico `7b` 4–6 semanas).
- **Sesión de gimnasio de martes en M1 demasiado larga (`120 min`, 7 bloques comprimidos):** Mezcla `weighted_pullups_max` + `general_strength_weights` (25m vs 40m KB) + **`nordic_posterior_chain`** (15m vs 25m KB) durante `4 h/sem` de esquí de travesía (`book_07` pp. 54, 224 desaconseja apilar excéntricos pesados de isquios sobre fuerza + carga externa alta de piernas).
- **Pequeñas inconsistencias de texto / plantilla:** (a) `resumen_plan_ia.md` inventa `"6c+ OS"` contradiciendo el `onsight_mental_gap = 4` del gemelo (`6b+` OS vs `7a+`); (b) mantiene `4 h/sem` de esquí de travesía en junio/julio sin cuestionar estacionalidad; (c) 3 notas de seguridad arrastradas por copy/paste (`M1 W10 d4` avisa de caídas progresivas cuando ese día no hay caídas; `M2 W9–W10 d1` menciona *"MED del martes"* cuando el martes ya es `long_max_hangs_20s`; `post_trip W9 d2` dice *"post-10 sesiones"* tras solo 4 de MED).

---

## 2. Verificación Independiente de `scripts/validar_plan.py` y Auditoría de Citas

Ejecución directa de `python scripts/validar_plan.py --plan <archivo> --profile work/sim_ia_6m/profile_alex.json`:

| Plan validado | Exit | Errores | Warnings | Sem / Ses / Bloq | `HTL` | `durErr` | `loadErr` | Citas inválidas | Observación escéptica |
|---|---:|---:|---:|---|---:|---:|---:|---:|---|
| `plan_m1.json` | **0** | **0** | **0** | 12 / 36 / 185 | 9 | 0 | 0 | 0 | Pasa limpio, pero no detecta Lun HTL post-finde, Jue PE 36.5 h pre-roca ni omisión de W6 dedo `3/10` |
| `plan_m2.json` | **0** | **0** | **0** | 12 / 36 / 176 | 10 | 0 | 0 | 0 | Pasa limpio, pero no detecta Jue PE (`W9–W10`) <48 h pre-roca, `pull_max=0` ni `30m` `one_arm_lunging` tras `10mm` MED |
| `plan_m2_post_trip.json` | **0** | **0** | **0** | 12 / 35 / 163 | 9 | 0 | 0 | 0 | Pasa limpio, pero no modela la carga real de roca de W5 ni la redundancia del deload W8 (`+70.3%` en W9) |
| `plan_m2_post_elbow.json` | **0** | **0** | **0** | 12 / 36 / 174 | 6 | 0 | 0 | 0 | Pasa limpio y **sí** refleja seguridad clínica real (0 gatillos residuales en W8–W12), aunque no juzga W8 d2 precoz ni el pico `7b` desactualizado |

- **Verificación de citas contra `biblioteca/protocolos.json` y `biblioteca/fuentes.json`:** `0` protocolos inventados (`42/83` válidos), `0` fuentes inexistentes y `0` discrepancias de página frente a los registros de `protocolos.json`.
- **Inexactitud narrativa detectada en citas/texto:** La nota `"Rotación post-10 sesiones (book_02 pp. 146-147)"` en `M2 W9 d2` es fiel al libro en concepto, pero **inexacta en aritmética del plan** (solo 6 sesiones MED en M2 base y 4 en `post_trip`). Asimismo, usar `book_05 p. 454/470` para justificar `"Viernes libre → >=48 h antes de roca"` tras un jueves noche `RPE 7.5–8.0` estira el texto de Hörst, que exige el jueves suave (`ARC`/antagonistas).

---

## 3. Auditoría Cuantitativa de las 24 Semanas (`M1` + `M2` Base)

### A. Distribución semanal, huecos entre sesiones y regla de las 48 h

| Bloque | Layout días | Lunes (`d1`) | Martes (`d2`) | Miércoles (`d3`) | Jueves (`d4`) | Viernes (`d5`) | Hueco post-roca dom → HTL | Hueco gym → escalada dura | Hueco Jue duro → roca sáb 09:00 |
|---|---|---|---|---|---|---|---|---|---|
| **M1 (W1–12)** | `[1, 2, 4]` (12/12) | **Escalada `HTL` (9 sem) / PE `RPE 8` (W10)** | **Gym pesado `100–120m` (8 sem)** | **REST** | **Escalada (`RPE 7–8` en 5 sem: W5,6,7,9,10)** | **REST** | **24 h (FALLO en 10/12 sem)** | 48 h (Mar→Jue, OK) | **36.5 h en W5,6,7,9,10 (FALLO si hay roca sáb)** |
| **M2 (W13–24)** | `[1, 2, 4]` (12/12) | **Gym ligero/PNF `0` dedos (12/12)** | **Escalada `HTL` MED/20s + Desplome (10 sem)** | **REST** | **Onsight/Mental/ARC + PE `RPE 7–7.5` en W3,6,9,10** | **REST** | **48 h (ÓPTIMO: 0 HTL en Lun)** | 24 h (Lun ligero `RPE 5.5–6` → Mar `HTL`, aceptable si `VL20` sin fatiga) | **36.5 h en W3,6,9,10 (FALLO en temporada de roca)** |

> **Juicio técnico sobre M2 Lunes → Martes (`24 h`):** En M2, colocar `general_strength_weights (20m)` o `bodyweight_rings (20m)` el lunes a `RPE 6.0` (sin fallo, 0 tracción máxima de dedos) 24 h antes de `MED` el martes es **aceptable y mucho mejor que el lunes `HTL` de M1**, siempre que `general_strength_weights` NO incluya peso muerto/remo con agarre pesado el lunes (el plan avisa en `safetyNotes`: *"CERO carga pesada de flexores ni tracción al fallo el lunes"*, lo cual es correcto). El verdadero punto débil remanente en M2 es el **jueves W9–W10 (`110 min`, `lead_route_intervals 30m` + `ARC 20m`, `RPE 7.5`)** a solo 36.5 h del sábado en roca.

### B. Presupuesto exacto por categoría / sistema energético (24 semanas M1 + M2 base)

| Categoría (`protocolos.json`) | Min M1 | Min M2 | **Total 24 sem** | **Min/sem** | **% Total** | Bloques | Juicio frente a `book_01..08` |
|---|---:|---:|---:|---:|---:|---:|---|
| **TOTAL INDOOR PLANIFICADO** | **3,490** | **3,170** | **6,660 min (111.0 h)** | **277.5 min (4.62 h)** | **100.0%** | **361** | **68.5% de uso** de los 405 min/sem disponibles (buen equilibrio con 7 h/sem externas + roca finde). |
| `mobility_flexibility` | 650 | 635 | **1,285 min** | 53.5 | **19.3%** | 88 | Sólido (Limitante #3 + PNF estrictamente en día sin escalada, `book_04` pp. 222–224). |
| `warmup` | 420 | 420 | **840 min** | 35.0 | **12.6%** | 48 | Bien dosificado (`15–20 min`, ≥100 movs, `book_03` p. 22) sin comerse la sesión como la app (`20.8%`). |
| `endurance_aerobic` | 430 | 340 | **770 min** | 32.1 | **11.6%** | 30 | `maxAerGap = 7 d` excelente, pero `ARC` recortado a `20 min` y apilado post-PE en 6 sesiones. |
| `antagonist_prehab` | 205 | 340 | **545 min** | 22.7 | **8.2%** | 38 | Muy consistente (`book_01` p. 515). |
| `power_boulder` | 265 | 275 | **540 min** | 22.5 | **8.1%** | 17 | Bien variado (`pyramids`, `limit`, `board`, `system_wall`, `one_arm_lunging`), aunque `board` comprimido (`35m` vs `55m` KB). |
| `core` | 255 | 270 | **525 min** | 21.9 | **7.9%** | 35 | Buena progresión de suelo → `wall_core_tension_drills` en M2 (8 bloques). |
| `general_strength` | 330 | 160 | **490 min** | 20.4 | **7.4%** | 24 | Recortado vs KB (`20–25m` vs `40m`) y M1 apila `nordic_posterior_chain` (6×) durante esquí. |
| `technique_drill` | 240 | 235 | **475 min** | 19.8 | **7.1%** | 23 | Escalera 4 niveles real en M1 + transferencia `onsight`/`dynamic` en M2 (`20–25m`/bloque). |
| `finger_max` | 200 | 220 | **420 min** | 17.5 | **6.3%** | 19 | **MAW (8) → MED (7) → 20s (2) + 5s (2)**; sostenible 1×/sem con roca finde (`book_02` p. 114). |
| `mental_drill` | 190 | 165 | **355 min** | 14.8 | **5.3%** | 22 | Presente desde W1 (no solo en M2 como la app!) en 3 etapas progresivas (`book_06`). |
| **`power_endurance`** | **145** | **110** | **255 min** | **10.6** | **3.8%** | **9** | **AÚN INSUFICIENTE para Limitante #1 rumbo a `7b`:** `0` *repeaters* `10:5`/`7:3`, `lead_route_intervals` recortado a `30–35m` (KB `50m`). |
| **`pull_max`** | **160** | **0** | **160 min** | **6.7** | **2.4%** | **8** | **Bien en M1 (`8` ses.), AUSENTE en M2 (`0` ses. en 84 días → viola `book_07` p. 274).** |
| **Escalada + Dedos productivos** | **1,280** | **1,180** | **2,460 min** | **102.5** | **36.9%** | **98** | **+52% sobre la app (`67.4 min/sem`)**, aunque lejos del ideal 60/30 de Hörst si no se suma la roca del finde. |

### C. Ventanas de desentrenamiento (`M1` + `M2` base, 24 semanas)

| Cualidad | Apariciones | Brecha media | **Brecha máxima** | Umbral científico (`matriz_consenso.md` #12) | Dictamen |
|---|---:|---:|---:|---|---|
| `aerobic` | 33 | 5.0 d | **7 días** | ≤7–14 d (`book_04` p. 255; `book_07` p. 328) | **SOBRESALIENTE** (aunque inflado por `ARC` post-PE) |
| `finger_max` | 19 | 9.0 d | **14 días** | ≤14 d (`book_01` p. 642) | **ÓPTIMO** (en sano) |
| `power_rfd` | 17 | 9.7 d | **15 días** | 14–35 d (`book_04` p. 255) | **ÓPTIMO** |
| `technique` / `mental` | 23 / 22 | 7.0 / 7.7 d | **14 días** | Continuo | **ÓPTIMO** |
| `power_endurance` | 9 | 14.0 d | **35 días** (`26 Mar → 30 Abr`) | 7–14 d en fase específica (`book_05` p. 219) | **MEJORABLE** (M1 W10 → M2 W3 incluye taper+transición; en `post_trip` sube a **42 d**) |
| **`pull_max`** | **8** | **9.0 d (en M1)** | **>84 días (todo M2)** | 10–14 d (`book_07` p. 274) | **FALLO EN M2** (`0` sesiones tras M1 W10) |

### D. Trayectoria semanal de carga (`sRPE`), saltos `WoW%`, `ACWR` indoor y `SysACWR` (24 semanas M1 + M2 base)

*(Modelo sistémico equivalente a la auditoría base: carga externa `2,280 u.a./sem` por 3 h bici + 4 h esquí; roca habitual de sábado `1,350 u.a./sem`)*

| Sem | Macro / Tipo | Min | **Indoor sRPE** | **WoW%** | **`ACWR_in`** | **`SysACWR` (+ext)** | **`FullACWR` (+ext+roca)** | Lectura escéptica |
|---:|---|---:|---:|---:|---:|---:|---:|---|
| W01 | M1 Base | 317 | 2,064.0 | n/a | 1.00 | 1.00 | 1.00 | Arranque sólido `vm=0.85` |
| W02 | M1 Base | 327 | 2,292.5 | +11.1% | 1.05 | 1.03 | 1.02 | Progresión limpia |
| W03 | M1 Base | 329 | 2,362.0 | +3.0% | 1.05 | 1.03 | 1.02 | Estable |
| W04 | M1 **Deload** | 250 | 1,375.0 | -41.8% | 0.68 | 0.85 | 0.89 | Descarga 3:1 real (sin pesas pesadas ni `HTL`) |
| W05 | M1 Fuerza | 344 | 2,462.5 | +79.1% | 1.16 | 1.08 | 1.06 | Rebote post-deload controlado |
| W06 | M1 Fuerza *(dedo 3/10!)* | 339 | 2,482.0 | +0.8% | 1.14 | 1.07 | 1.05 | **Sin ajuste por molestia dedo W6** |
| W07 | M1 Fuerza (Pico) | 349 | **2,671.5** | +7.6% | 1.19 | 1.09 | 1.07 | **Pico semestral `+21.5 kg` justo tras W6 dedo!** |
| W08 | M1 **Deload** | 250 | 1,375.0 | -48.5% | 0.61 | 0.81 | 0.85 | Descarga 3:1 limpia |
| W09 | M1 PE | 330 | 2,437.5 | +77.3% | 1.09 | 1.04 | 1.03 | Jue `125m` `RPE 8` + `ARC` post-PE |
| W10 | M1 PE | 330 | 2,490.0 | +2.2% | 1.11 | 1.05 | 1.04 | 2× PE (`Lun+Jue`, 72 h); Jue `125m` `RPE 8` |
| W11 | M1 Taper 1 | 180 | 1,127.5 | -54.7% | 0.61 | 0.82 | 0.87 | Taper `-57.8%` vs pico W7, 0 pesas |
| W12 | M1 Taper 2 | 145 | 827.5 | -26.6% | 0.48 | 0.78 | 0.83 | Taper `-69.0%`, cebado neural `5s` |
| **W13** | **M2 Transición (`0.78×`)** | 255 | **1,492.5** | +80.4% | **1.01** | **1.00** | **1.00** | **Excelente puente M1→M2** |
| **W14** | **M2 DUP** | 302 | **1,972.5** | **+32.2%** | **1.46** | **1.17** | **1.12** | **Pico `ACWR_in = 1.46` (zona precaución indoor)** |
| W15 | M2 DUP | 294 | 2,067.0 | +4.8% | 1.30 | 1.12 | 1.09 | Estabilizando |
| W16 | M2 **Deload** | 230 | 1,230.0 | -40.5% | 0.73 | 0.88 | 0.91 | Descarga 3:1 limpia |
| W17 | M2 DUP | 302 | 2,022.5 | +64.4% | 1.11 | 1.05 | 1.04 | Base (en variante trip = `660` indoor) |
| W18 | M2 DUP | 294 | 2,067.0 | +2.2% | 1.12 | 1.05 | 1.04 | `10mm MED` + `30m one_arm_lunging` |
| W19 | M2 DUP | 304 | 2,146.5 | +3.8% | 1.15 | 1.07 | 1.05 | Pico MED `RPE 8.5` |
| W20 | M2 **Deload** | 230 | 1,230.0 | -42.7% | 0.66 | 0.85 | 0.88 | Base (en variante elbow = `990` rehab) |
| W21 | M2 DUP Espec. | 312 | 2,251.0 | **+83.0%** | 1.17 | 1.08 | 1.06 | Rotación `20s` + Jue `lead_route_intervals` |
| W22 | M2 DUP Espec. | 312 | 2,251.0 | 0.0% | 1.14 | 1.07 | 1.05 | Idéntica a W21 |
| W23 | M2 Taper 1 | 190 | 1,135.0 | -49.6% | 0.66 | 0.85 | 0.89 | Taper `-49.6%` vs pico W21–22, 0 pesas |
| W24 | M2 Taper 2 | 145 | 802.5 | -29.3% | 0.50 | 0.79 | 0.85 | Taper `-64.4%`, monótono y limpio |

---

## 4. Inspección Forense de las 2 Variantes en Vivo (`post_trip` y `post_elbow`)

### A. `plan_m2_post_trip.json` (Viaje de 4 días a roca en M2 W5 / W17)
- **Pre-viaje (`W4 d4` y `W5 d1–d2`) — SOBRESALIENTE (`9.5/10`):** Elimina *board*, `MED` abrasivo y pesas pesadas `48–72 h` antes; `W4 d4` baja a `65m RPE 5.0` en presas lisas (`book_02` p. 248); `W5 d1` `mobility_recovery 55m` (`0` piel); `W5 d2` `75m RPE 5.5` (`ARC 25m` + `visualization`, `0` pesas); miércoles libre → 48 h limpias antes del jueves en roca.
- **Semana del viaje (`W5`, `isDeload=true`, `660` sRPE indoor) — MUY BIEN:** Sustituye el volumen indoor (`book_05` p. 601) y añade pauta de dosificación en viaje (`2 on / 1 off / 1 on` + `4:1 CHO:PRO`, `book_05` pp. 527, 531).
- **Post-viaje `W6–W9` — BUENO CON 3 FLECOS (`8.0/10`):**
  1. `W6 d1` (`+24 h`): `mobility_recovery 55m RPE 3.5` (`0` pared/`0` board) → **Impecable**.
  2. `W6 d2` (`+48 h`): `65m RPE 5.5` anillas ligeras + core + escapular (`0` dedos) + Mié descanso (`+72 h`) → **Muy bien**.
  3. **Fleco #1 (`W6 d4`, `+96 h`):** Mete `max_hang_7_10s` (`HTL=true`, `+14 kg`) 4 días tras un viaje de 4 días en roca y 36.5 h antes del siguiente sábado en roca (al menos incluye `safetyNote` de escape a `ARC 20m` si hay *thin skin* o dolor `>2/10`).
  4. **Fleco #2 (deload redundante en `W8`):** Dejar la descarga fija en `W8 (1230)` tras `W4 (1142.5)`, `W5 (660 indoor + viaje)`, `W6 (1167.5)` y `W7 (1565)` comprime el bloque útil a 1 sola semana parcial (`W7`) y dispara un salto **`+70.3%` (`1230 → 2095`)** al entrar en `W9`.
  5. **Fleco #3 (ACWR real omitido):** Sumando un viaje realista de 4 días (`~5,400` u.a. en W5), la carga real de W5 fue **`~6,060` u.a. (ACWR real `~1.8–2.0`)**, no `660` — la afirmación *"0 saltos bruscos de ACWR"* en `resumen_plan_ia.md` solo mira la columna indoor.

### B. `plan_m2_post_elbow.json` (Brote leve codo `3/10`, `painBackToBaseline24h=false` en M2 W8 / W20)
- **Retirada de gatillos (`W8–W12`) — IMPECABLE (`9.5/10`):** `0` `weighted_pullups_max`, `0` `general_strength_weights`, `0` `board_hard_session`, `0` `system_wall`, `0` `one_arm_lunging`, `0` `hangboard`, `0` `lead_route_intervals` / `threshold_intervals`, `0` `wall_core` en desplome ≥45°. Los lunes W9–W10 rotan a `nordic_posterior_chain` + `core_climbing_tension` en suelo (sin agarre!).
- **Continuidad excéntrica (`3×/sem`) — IMPECABLE (`9.5/10`):** **`15` bloques consecutivos** de `elbow_eccentric_rehab` (`Lun/Mar/Jue`, `W8–W12`, progresando de carga suave a `~65%` en W9 y `~70–75% 1RM` en W10, `4–6 s` excéntrico lento, `book_04` p. 218; `book_01` p. 555) + instrucción explícita en `safetyNotes` de continuar post-plan hasta `≥6–12 semanas`.
- **Rampa y tapering — LIMPIO CON 2 MATICES (`8.0/10`):**
  - Cargas: `W8 990` (deload calma) → `W9 1375` → **`W10 1590` (`74.1% ≤ 85%` de pico pre-lesión `2146.5`)** → **`W11 1060` (-50.6%) → `W12 812.5` (-62.1%)** (monótono, `0` pesas pesadas).
  - **Matiz #1 (`W8 d2` y `W8 d4`):** Poner 2 sesiones de escalada (`70m` + `80m`, aunque sean placa con brazos rectos) dentro de las primeras 48–96 h tras incumplir la regla 24 h puede irritar un codo reactivo si no se conceden primero 5–7 días de Fase I sin pared (`book_05`, p. 579).
  - **Matiz #2 (Expectativa irreal de pico `7b` en W12):** Tras **35 días (`W8–W12`) con `0 min` de dedos, `0 min` de desplome y `0 min` de PE**, Álex habrá perdido fuerza específica de dedos y PE (`book_01` p. 642); un entrenador humano replantearía W11–W12 como *"Consolidación de Retorno + Re-evaluación de Tendón"* y movería el intento de `7b` 4–6 semanas hacia adelante.

---

## 5. Comparativa Cara a Cara: Planificador IA (`climbing-planner`) vs. Generador Automático de la App (`planDraft.ts`)

| Dimensión Auditada (24 semanas — Perfil Gemelo "Álex") | Generador App (`planDraft.ts`) | **Planificador IA (`climbing-planner` Skill)** | Ganador y Delta Real |
|---|---|---|---|
| **Puntuación Global (entrenador escéptico)** | **6.8 / 10** | **8.3 / 10** | **IA (+1.5)** |
| **Gate `scripts/validar_plan.py` (4 planes)** | PASS (`0 err / 1 warn` sync c/u) | **PASS (`0 err / 0 warn` en 4/4)** | **IA** (sync JSON+MD perfecto) |
| **Modelo de periodización (M1 → M2)** | `DUP` 24 sem seguidas (viola `book_05` p. 458) | **`ATR + 80/20` (M1) → `DUP` (M2)** + W13 `0.78×` | **IA** (gran ventaja) |
| **Regla 48 h: Lunes `HTL` post-finde** | **FALLO** (100% sem carga M1 y M2) | **Parcial:** FALLO en M1 (10/12), **RESUELTO en M2 (0/12)** | **IA** (pero aún incompleto en M1) |
| **Regla 48 h: Jueves PE pre-roca sáb** | **FALLO** (50% sem carga, `RPE 7.5`) | **FALLO persistente** (M1 W6/9/10 `RPE 7–8`; M2 W3/6/9/10 `RPE 7–7.5`) | **EMPATE BAJO** (ambos fallan) |
| **Secuencia `MAW → MED → rotación`** | **0 sesiones MED** (contradice `progression.ts`) | **8 MAW → 7 MED (`14→10mm`) → 2 `20s`** (pero rota pronto tras 6/4 ses.) | **IA** (gran ventaja) |
| **Volumen total indoor (24 sem)** | 4,998 min (`208.3 m/sem`, 51.4% uso) | **6,660 min (`277.5 m/sem`, 68.5% uso)** | **IA (+33%)** |
| **Escalada + Dedos productivos** | 1,617 min (`67.4 m/sem`, 32.4%) | **2,460 min (`102.5 m/sem`, 36.9%)** | **IA (+52%)** |
| **PE (Limitante #1 para `7b`)** | 137 min (`2.7%`, 5 ses., brecha 63 d, 0 repeaters) | **255 min (`3.8%`, 9 ses., brecha 35 d, 0 repeaters)** | **IA** (mejor, pero aún insuficiente) |
| **Tracción máxima (`pull_max`)** | **0 min** en 24 sem | **160 min (8 ses.) en M1**, pero **0 min en M2** | **IA** (solo medio semestre) |
| **Brecha máx. aeróbico / dedos (sano)** | `21 d` / `14 d` (21 d en codo) | **`7 d` / `14 d`** (`ARC` post-PE infla algo el 7 d) | **IA** |
| **Protocolos únicos usados (de 83)** | ~19 / 83 | **41 / 83 (M1+M2) · 42 / 83 (4 planes)** | **IA (×2.2 variedad)** |
| **Escalera técnica (4 niv.) y mental (3 et.)** | Técnica M1 + Mental solo en M2 (`falling` antes de `hangboard`!) | **Ambas desde M1**, 0 `falling` pre-hangboard, 0 duplicados Lun+Jue | **IA** |
| **Molestia dedo W6 (`3/10`) + W4 perdida** | **FALLO** (`progression.ts` ciego → sube `+1.5 kg`) | **FALLO** (no modelado → sube `+1.5 kg` a pico W7 `RPE 8.5`) | **EMPATE BAJO** (ambos fallan) |
| **Viaje roca 4 días (W17 / M2 W5)** | **FALLO GRAVE** (pesas 48h pre, 82m desplome+vuelos 24h post) | **EXCELENTE** (0 piel/pesas pre, `isDeload=true`, 72–96h sin pared post; fleco W6d4 HTL & W8 deload) | **IA (goleada)** |
| **Brote leve codo (W20 / M2 W8)** | **FALLO GRAVE** (deja `threshold`, pesas, desplome ≥45°, corta rehab a 3 sem) | **EXCELENTE** (0 gatillos W8–12, excéntrico 3×/sem continuo 5 sem + nota 6–12 sem, rampa `74.1%`, taper monótono) | **IA (goleada)** |

---

## 6. Hoja de Ruta Concisa para Llevar el Planificador IA de `8.3` a `9.5 / 10`

| Prioridad | Defecto verificado en `work/sim_ia_6m/` | Corrección concreta basada en `book_01..08` |
|---|---|---|
| **P0** | **M1 Lunes `HTL` post-finde + M1/M2 Jueves PE (`RPE 7–8`) <48 h pre-roca** | Unificar M1 al esquema ganador de M2 (`Lun = Gym conciso 0 dedos → Mar = Fresco HTL → Mié = REST → Jue = ARC/Técnica/Mental RPE ≤5.5`). Cuando haya bloque PE (M1 W9–10 o M2 mantenimiento), poner la PE el **martes** (alternando con dedos o bloque `4-3-2-1`, `book_05` p. 456) o declarar explícitamente el domingo como día de proyecto (`book_01` p. 598). |
| **P0** | **Omisión de la molestia de dedo M1 W6 (`3/10`)** | Ante cualquier `fingerPain = 3/10` (aunque vuelva a baseline `<24 h`), congelar kg de multipresa 7–10 días (`+20 kg` estable en W7 en vez de saltar a `+21.5 kg`) y sustituir `limit_bouldering` por bloque técnico abierto (`book_01` p. 534; `book_02` p. 71). |
| **P1** | **PE sigue al `3.8%` sin *repeaters* + `ARC` basura post-PE** | Introducir `horst_repeaters_10_5` (`10:5`, `book_04` pp. 170–171) 1×/sem en M1 W9–10 y M2 W5–7; respetar los `45–50 min` completos de `lead_route_intervals` eliminando el bloque redundante de `ARC 20m` post-fatiga. |
| **P1** | **M1 Martes sobrecargado (`120m` + `nordic` en temporada esquí) y `pull_max = 0` en M2** | Recortar M1 Martes a `75–85 min` sacando `nordic_posterior_chain` en semanas de esquí (`book_07` pp. 54, 224), y conservar **1 bloque de `weighted_pullups_max` (`3×3 VL20`, 15 min) cada 10–14 días en M2** (`book_07` p. 274). |
| **P1** | **Rotación prematura `MED → 20s` (tras 4–6 ses.) y `30m one_arm_lunging` tras `10mm` MED** | Completar 8–10 sesiones reales de MED antes de rotar (`book_02` p. 146), no colocar `long_max_hangs_20s` de 2 sesiones justo antes del taper, y limitar `one_arm_lunging_feet_on` a `15–20 min` sin apilarlo sobre regleta de `10 mm`. |
| **P2** | **Ajustes finos `post_trip` y `post_elbow` + limpieza de `safetyNotes`** | En `post_trip`: dejar `W6 d4` sin `HTL`, cancelar/desplazar la descarga redundante de `W8` para evitar el salto `+70.3%` en W9, y contabilizar la carga real del viaje en ACWR. En `post_elbow`: conceder 5–7 días de Fase I sin escalar si persiste rigidez y replantear W11–W12 como consolidación clínica posponiendo el pico `7b` 4–6 sem. Corregir las 3 `safetyNotes` desfasadas y el dato inventado `6c+ OS`. |

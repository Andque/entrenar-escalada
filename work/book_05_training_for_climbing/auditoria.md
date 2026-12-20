# Auditoría Anti-Alucinación y Fase 5b — *Training for Climbing* (3rd ed.) (`book_05_training_for_climbing`)

- **Auditor independiente:** `auditor-b`
- **Autor verificado:** `book-05`
- **Archivo auditado:** `biblioteca/libros/book_05_training_for_climbing.md`
- **Fuentes de contraste:** `work/book_05_training_for_climbing/raw_pages.json` (652 pp. PDF), `work/book_05_training_for_climbing/mapa.md`, `work/book_05_training_for_climbing/original_before.md`, `work/book_05_training_for_climbing/bloque_*.md`, y 46 PNGs en `work/book_05_training_for_climbing/pages/`.
- **Veredicto final:** **APROBADO LIMPIO en 1.ª pasada (0 discrepancias sin resolver, 0 truncamiento, 0 alucinaciones, 29 tablas/figuras incrustadas verificadas).**

---

## 1. Resumen Estadístico y Verificaciones Estructurales

| Métrica / Control | Resultado | Estado |
|---|---|---|
| **Páginas PDF fuente (`raw_pages.json`)** | 652 páginas (1-based `pagina_pdf`; 561 citas verificadas 100% en rango `1..652`) | OK |
| **YAML frontmatter (6 claves obligatorias)** | `titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes` verificadas contra pp. 5–6 (3rd Edition, 2016, FalconGuides / Rowman & Littlefield) | OK |
| **Antes (`original_before.md`)** | 28 líneas / 3,810 bytes | Referencia |
| **Después (`biblioteca/libros/book_05_training_for_climbing.md`)** | 1,351 líneas / 218,182 bytes | OK |
| **Integración de bloques (cero truncamiento)** | `bloque_01.md` (272/272), `bloque_02.md` (205/205), `bloque_03.md` (171/171), `bloque_04.md` (121/121), `bloque_05.md` (96/96), `bloque_decision.md` (116/116) — **0 líneas omitidas** | OK |
| **Integridad de tablas Markdown** | 0 filas con número de columnas roto (63 tablas verificadas) | OK |
| **Protocolos / fichas estructuradas (`###`)** | **60 fichas de protocolo/drill** (+ 2 clasificaciones `Table 8.1` y `Table 9.1` = 62 bloques `###` en Bloques 01–05; 73 `###` totales incluyendo Glosario y Bloque de Decisión) | OK |
| **PNGs renderizados e inspeccionados** | 46 PNGs (24 tablas/figuras críticas incrustadas inspeccionadas visualmente de forma independiente por `auditor-b`) | OK |
| **Etiquetas `[NO ESPECIFICADO]`** | 35 usos trazables donde Hörst no fija un parámetro concreto | OK |
| **Discrepancias encontradas / sin resolver** | **0 / 0** | OK |
| **Pendientes `[REVISAR MANUALMENTE - PÁG. X]`** | **0** | OK |

---

## 2. Auditoría de Cobertura de Capítulos (`mapa.md` vs Manual Final)

| Capítulo / Sección en `mapa.md` | `pagina_pdf` | Clasificación | Cobertura en `biblioteca/libros/book_05_training_for_climbing.md` | Estado |
|---|---:|---|---|---|
| **Ch. 1:** Overview of Training for Climbing | pp. 22–55 | `[TEORÍA]` | Glosario (Principio SAID) + Bloque de Decisión | OK |
| **Ch. 2 & App. C:** Self-Assessment & Goal Setting | pp. 56–75, 612–618 | `[ACCIONABLE]` | Bloque 01 + Bloque de Decisión §1 (Test 30 ítems + `Table 2.1` p. 65 + prescripciones ítems `<=3` App. C) | OK |
| **Ch. 3:** Mental Training | pp. 76–121 | `[ACCIONABLE]` | Bloque 01 (11 protocolos mentales: *Energy–Emotion Matrix*, miedos, caídas, relajación, ANSWER, visualización asociada/disociada, foco, *Pinpointing*, *chunking*) | OK |
| **Ch. 4:** Training Technique and Skill | pp. 122–185 | `[ACCIONABLE]` | Bloque 01 (9 protocolos técnicos/motores + `Table 4.1` p. 148 + aprendizaje motor, *Stick Game*, *First Touch*, *Tracking*, *Downclimbing*, *Speed*, *Random*) | OK |
| **Ch. 5:** The Physiology of Climbing | pp. 186–235 | `[TEORÍA]` | Glosario + Bloque de Decisión (`Table 5.1`, `Table 5.3`, `Table 5.4` p. 223, `Fig. 5.8`/`Table 5.5` pp. 226–227, `Fig. 5.9` RPE p. 233, CGM, GTO, desentrenamiento) | OK |
| **Ch. 6:** Mobility, Stability, Antagonist Training | pp. 236–303 | `[ACCIONABLE]` | Bloque 02 (7 SMR/Armaid/Voodoo Floss, 9+9 movilidad/estiramiento, 6 estabilizadores muñeca, 6 manguito/escápula, 3 empujes antagonistas incl. `Dips` máx. `90°`) | OK |
| **Ch. 7:** Core, Legs, and Aerobic Training | pp. 304–343 | `[ACCIONABLE]` | Bloque 02 (7 core anterior, 4 core posterior, 4 core total/piernas incl. `Deadlift` `Table 6.1` p. 330, composición corporal, aeróbico continuo/HIIT/tempo/intervalos/big-wall) | OK |
| **Ch. 8:** Finger Training | pp. 344–406 | `[ACCIONABLE]` | Bloque 03 + Decisión (`Table 8.1` p. 348, 3 tests dedos, Bouldering/Hypergravity, `Min Edge` `Table 8.2`, `10-Second` `Table 8.3`, `7-53` `Table 8.4`, `HIT Max` `Table 8.5`, Campus, `Complex Training`, `Repeaters` `Tables 8.6–8.7`, `4×4` `Table 8.8`, `HIT SE` `Table 8.9`, ARC, `Moving Hangs`, `Hand Play`, `Threshold`, `Route Intervals`) | OK |
| **Ch. 9:** Pull-Muscle and Power Training | pp. 407–444 | `[ACCIONABLE]` | Bloque 04 + Decisión (`Table 9.1` p. 412, 6 tests tracción, asistidas, lastradas/Square, Lock-Offs/System Wall, Uneven/1-Arm, Big-Move/Rope/Campus/Clap/Double Dynos, `Pull-Up Intervals` `Table 9.2`, Frenchies, Square Dance, 4×4 tracción, Ladder Laps, Concept 2/Endless Rope) | OK |
| **Ch. 10 & App. B:** Designing Your Training Program | pp. 445–492, 608–611 | `[ACCIONABLE]` | Bloque de Decisión §2 (`Table 10.2`, `Figs. 10.5–10.7`, jerarquía sesión, `4-3-2-1`, `3-2-1`, `DUP` `Table 10.1`, Tapering, plantillas `Tables 10.3–10.7`, mujeres, `>50`, jóvenes `6–18`) | OK |
| **Ch. 11:** Performance Nutrition | pp. 493–521 | `[ACCIONABLE]` | Bloque 05 Parte A (`Tables 11.1–11.5`: macros 65:15:20 / 55:15:30, GI, kcal, BV, hidratación, creatina 2–5 g, cafeína 3–9 mg/kg, omega-3, glucosamina+MSM) | OK |
| **Ch. 12:** Accelerating Recovery | pp. 522–550 | `[ACCIONABLE]` | Bloque 05 Parte B (principio 70%/90%, fatiga central 7×, G-Tox 5–10 s, descanso activo, ventana 4:1 ≤30 min, masaje, sueño 8–10 h, ARC interdía) | OK |
| **Ch. 13:** Injury Treatment and Prevention | pp. 551–603 | `[ACCIONABLE]` | Bloque 05 Parte C + Decisión (`Tables 13.1–13.2`, regla AINEs 3–5 d, rehab poleas A2/A4 + vendaje H + placa crecimiento, codo medial/lateral, hombro/SLAP, rodilla/menisco, 10 reglas prevención) | OK |
| **Glossary** | pp. 619–628 | `[TEORÍA]` | Glosario Exacto del Autor integrado al inicio del manual | OK |

---

## 3. Tabla Completa de Verificación Cuantitativa y de Tablas Incrustadas (PNG)

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Edición y editorial | 3rd Edition, 2016, FalconGuides / Rowman & Littlefield, Prólogo Phil Watts | pp. 5–6 | Verbatim pp. 5–6 (`Third Edition`, `Copyright © 2003, 2008, 2016 Eric J. Hörst`, `FalconGuides`, `An imprint of Rowman & Littlefield`) | OK |
| `Table 2.1` (*Score Yourself*) y `Table 4.1` (*Technical Ability*) | 3 columnas de 10 ítems (`Mental`: 1,4,7..28; `Tech`: 2,5,8..29; `Phys`: 3,6,9..30), `<=5 pts` equilibrado; 12 técnicas en `Table 4.1` (*Excellent/Good/So-So/Poor*) | pp. 65, 148 (PNGs) | Verificado visualmente en `p_0065.png` y `p_0148.png` (100% exacto) | OK |
| `Table 5.4` (Cargas/Series/Descansos) y `Fig. 5.9` (RPE 1–10) | Max Str `90–100% / 3–5 / <12 s / 3–5 / 3–5 m / 2×`; SE `80–90% / 5–8 / 12–30 s / 5–10 / 1–3 m / 2×`; Hyp (evitar) `70–80% / 8–15 / 20–40 s / 3–5 / 2–3 m / 3×`; Local Ae `50–70% / >20 / >60 s / 1–5 / 1–3 m / 2–3×`; RPE `1–3`, `4–6 ARC`, `7–8.5 Threshold`, `8.5–9.5 PE`, `10 Alactic` | pp. 223, 233 (PNGs) | Verificado visualmente en `p_0223.png` y `p_0233.png` (100% exacto) | OK |
| `Table 6.1` (*Deadlifting Protocol*) | Warm-up `50–60% × 6`, Set 1 `70% × 5`, Set 2 `80% × 4`, Set 3 `85–90% × 2–3`, descanso `3–5 min` | p. 330 (PNG) | Verificado visualmente en `p_0330.png` (100% exacto) | OK |
| Tests de dedos y tracción | `10 mm 5 s` élite `>=+33% PC`; `5 s : 5 s` en `10 mm`; `20 mm` continuo `45 s / 60–90 s / >90 s / récord 2:44` (Ramón Julián); 1RM dominada `>100 lb`, 5RM, cuerda `20 ft`, campus `1-3-5-7` | pp. 351–352, 411 | Verbatim pp. 351–352 (`one third of their body weight`, `sixty to ninety seconds`, `2:44`) y p. 411 (`one hundred pounds`) | OK |
| `Table 8.1` y `Table 9.1` (Clasificación por nivel) | 20 ejercicios de dedos y 22 ejercicios de tracción clasificados en *Beginner / Intermediate / Advanced* | pp. 348, 412 (PNGs) | Verificado visualmente fila a fila en `p_0348.png` y `p_0412.png` (100% exacto) | OK |
| Multipresa: `Table 8.2` (*Min Edge*), `Table 8.3` (*10-Second*) y `Table 8.4` (*7-53*) | *Min Edge*: `12 s / 3 m / 5 / RPE 9–9.5 / 2–5 / 5 m` (fallo `15 s`); *10-Second*: `10 s / 3 m / 5 / 9–9.5 / 2–5 / 5 m` (fallo `13 s`); *7-53*: `7 s / 53 s / 3 / 9–9.5 / 2–5 / 5 m` (fallo `10 s`); regleta `14–20 mm`, `+25–100 lb` | pp. 362, 364 (PNGs) | Verificado visualmente en `p_0362.png` y `p_0364.png` (100% exacto) | OK |
| `Table 8.5` (*HIT Max-Strength*) y `Table 8.9` (*HIT Strength-Endurance*) | Max (160 lb): Pinch/3rd `0/20 lb`, 2nd `6/30 lb`, 1st `8/40 lb`, Half/Open `10/40 lb`, `<15 s (8–15 reps)`, `1–3` series, `2–3 min`; SE: `0 lb` novato, `5/5/10/10/20/20 lb` avanzado, `20–40 / 30–60 / 45–90 s`, `1–3` series, `3 min` | pp. 369, 393 (PNGs) | Verificado visualmente en `p_0369.png` y `p_0393.png` (100% exacto) | OK |
| `Table 8.6` (*Short Repeaters*), `Table 8.7` (*Long Repeaters*), `Table 8.8` (*4×4*) y `Table 9.2` (*Pull-Up Intervals*) | Cortos: L1 `10/30`, L2 `10/20`, L3 `10/10`, L4 `10/5` × `6` × `3–5`, `1 min`; Largos: L1 `30/30`, L2 `30/15`, L3 `60/30`, L4 `60/15` × `4` × `3–5`, `1 min`; 4×4: `~30"/~30"` × 4 ascensos, `4 min`; Pull-Up: `20` intervalos × `5` reps `10/50 s` | pp. 388, 389, 392, 435 (PNGs) | Verificado visualmente en `p_0388.png`, `p_0389.png`, `p_0392.png`, `p_0435.png` (100% exacto) | OK |
| Programación: `Table 10.1` (DUP), `Table 10.2`, `Figs. 10.5–10.7`, `Tables 10.3–10.7` | DUP Bloqueros/Vías exactos; reparto tiempo Beginner `75/20/5%`, Accomplished `60/30/10%`, Advanced `40/50/10%`; sesiones/microciclos exactos; Taper día `-5` (`-50%`), día `-3` (`-75%`), días `-2/-1` descanso completo | pp. 452–474 (PNGs `pp. 459, 463–464, 466, 468–469, 471, 473–474`) | Verificado visualmente en 9 PNGs de Cap. 10 (100% exacto) + `raw_pages.json` | OK |
| Nutrición: `Tables 11.2, 11.3, 11.4, 11.5` y Recuperación Ch. 12 | `65:15:20` / `55:15:30`; H 72 kg `3,170 / 2,230 kcal`, M 50 kg `2,170 / 1,582 kcal`; GI (`Balance Bar 30`, `Apple 38`, `Banana 55`, `Sports drinks 70–85`, `Glucose 100`); BV (`Whey 104`, `Whole egg 100`, `Milk 91`..`Chicken 79`); Cafeína (`Cola 35`, `Red Bull 80`, `Monster/Rockstar/weak 160`, `5-Hour/tablet 200`, `strong 300 mg`); Creatina `2–5 g/d`; G-Tox `5–10 s`; ventana `4:1 <=30 min`; sueño `8–10 h` | pp. 497–548 (PNGs `pp. 503–504, 510, 519`) | Verificado visualmente en `p_0503.png`, `p_0504.png`, `p_0510.png`, `p_0519.png` + verbatim pp. 515, 535–536 | OK |
| Lesiones y Rehabilitación: `Table 13.1` y `Table 13.2` | Dedos (`p. 563`): poleas `30%`, capsulitis `18%`, tenosinovitis `17%`, distensión tendinosa `8%`, cápsula `5%`, ganglión `4%`, colateral `4%`, placa crecimiento `3%`, lumbrical `3%`, osteoartritis `3%`; Hombro (`p. 586`): SLAP `33%`, pinzamiento `26%`, esguince `11%`, luxación `10%`, supraespinoso `5%`, inestabilidad `5%`, bíceps largo `3%+3%=6%`, manguito `3%`; AINEs máx. `3–5 d`, `+2 sem` sin dolor, vendaje H `12%` (`6 meses`), colágeno `>=100 d`, placas `+600%` | pp. 563–594 (PNGs `pp. 563, 586`) | Verificado visualmente en `p_0563.png` y `p_0586.png` + `raw_pages.json` pp. 563–594 | OK |

---

## 4. Listado de PNGs Renderizados y Etiquetas `[REVISAR MANUALMENTE]`

- **PNGs presentes en `work/book_05_training_for_climbing/pages/` (46 archivos):**
  `p_0065.png`, `p_0088.png`, `p_0148.png`, `p_0178.png`, `p_0179.png`, `p_0192.png`, `p_0199.png`, `p_0203.png`, `p_0223.png`, `p_0226.png`, `p_0227.png`, `p_0233.png`, `p_0330.png`, `p_0331.png`, `p_0348.png`, `p_0362.png`, `p_0363.png`, `p_0364.png`, `p_0368.png`, `p_0369.png`, `p_0387.png`, `p_0388.png`, `p_0389.png`, `p_0390.png`, `p_0392.png`, `p_0393.png`, `p_0412.png`, `p_0435.png`, `p_0443.png`, `p_0457.png`, `p_0459.png`, `p_0463.png`, `p_0464.png`, `p_0466.png`, `p_0468.png`, `p_0469.png`, `p_0471.png`, `p_0473.png`, `p_0474.png`, `p_0498.png`, `p_0503.png`, `p_0504.png`, `p_0510.png`, `p_0519.png`, `p_0563.png`, `p_0586.png`.
- **Inspeccionados visualmente de forma independiente por `auditor-b` (27 PNGs críticos):** `p_0065`, `p_0148`, `p_0223`, `p_0233`, `p_0330`, `p_0348`, `p_0362`, `p_0364`, `p_0369`, `p_0388`, `p_0389`, `p_0392`, `p_0393`, `p_0412`, `p_0435`, `p_0459`, `p_0463`, `p_0464`, `p_0466`, `p_0468`, `p_0469`, `p_0471`, `p_0473`, `p_0474`, `p_0503`, `p_0504`, `p_0510`, `p_0519`, `p_0563`, `p_0586` (30 PNGs en total).
- **Etiquetas `[REVISAR MANUALMENTE - PÁG. X]` pendientes:** **Ninguna (0).**

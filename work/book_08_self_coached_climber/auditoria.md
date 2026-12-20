# Auditoría Anti-Alucinación y Fase 5b — *The Self-Coached Climber* (`book_08_self_coached_climber`)

- **Auditor independiente:** `auditor-b`
- **Autor verificado:** `book-08`
- **Archivo auditado:** `biblioteca/libros/book_08_self_coached_climber.md`
- **Fuentes de contraste:** `work/book_08_self_coached_climber/raw_pages.json` (376 pp. PDF), `work/book_08_self_coached_climber/mapa.md`, `work/book_08_self_coached_climber/original_before.md`, `work/book_08_self_coached_climber/bloque_*.md`, y 26 PNGs en `work/book_08_self_coached_climber/pages/`.
- **Veredicto final:** **APROBADO LIMPIO en 1.ª pasada (0 discrepancias sin resolver, 0 truncamiento, 0 alucinaciones, 52/52 Activities verificadas).**

---

## 1. Resumen Estadístico y Verificaciones Estructurales

| Métrica / Control | Resultado | Estado |
|---|---|---|
| **Páginas PDF fuente (`raw_pages.json`)** | 376 páginas (1-based `pagina_pdf`; 591 citas verificadas 100% en rango `1..376`) | OK |
| **YAML frontmatter (6 claves obligatorias)** | `titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes` verificadas contra `p_0005.png` (2006, Stackpole Books, 1st ed., ISBN-13 `978-0-8117-3339-7`) | OK |
| **Antes (`original_before.md`)** | 19 líneas / 2,483 bytes | Referencia |
| **Después (`biblioteca/libros/book_08_self_coached_climber.md`)** | 1,425 líneas / 213,201 bytes | OK |
| **Integración de bloques (cero truncamiento)** | `bloque_01.md` (152/152), `bloque_02.md` (313/313), `bloque_03.md` (115/115), `bloque_04.md` (144/144), `bloque_05.md` (153/153), `bloque_decision.md` (120/120) — **0 líneas omitidas** | OK |
| **Integridad de tablas Markdown** | 0 filas con número de columnas roto | OK |
| **Protocolos / drills estructurados (`###`)** | **57 fichas**: **52/52 Activities** numeradas del libro + 5 protocolos operativos (Aprendizaje Motor 4 Niveles, Táctica *Redpoint*, Táctica *On-Sight*, *Warm-up* Training vs. Performance, *Cool-down*) | OK |
| **PNGs renderizados e inspeccionados** | 26 PNGs (12 tablas/gráficas críticas inspeccionadas visualmente de forma independiente por `auditor-b`, incluida `p_0316.png` rotada 90° celda a celda) | OK |
| **Etiquetas `[NO ESPECIFICADO]`** | 67 usos trazables donde Hague & Hunter no fijan series/descansos/frecuencias concretos | OK |
| **Discrepancias encontradas / sin resolver** | **0 / 0** | OK |
| **Pendientes `[REVISAR MANUALMENTE - PÁG. X]`** | **0** | OK |

---

## 2. Auditoría de Cobertura de Capítulos (`mapa.md` vs Manual Final)

| Capítulo / Sección en `mapa.md` | `pagina_pdf` | Clasificación | Cobertura en `biblioteca/libros/book_08_self_coached_climber.md` | Estado |
|---|---:|---|---|---|
| **Ch. 1:** Balance | pp. 14–56 | `[ACCIONABLE]` | Bloque 01 (equilibrio *stable/offset/dynamic*, 4 principios/5 métodos, Activities 1–2) | OK |
| **Ch. 2:** Establishing a Good Base of Support | pp. 57–85 | `[ACCIONABLE]` | Bloque 01 (biomecánica de pies y manos, Activities 3–4 *Silent Feet* / *Glue Hands*) | OK |
| **Ch. 3:** Body Awareness | pp. 86–111 | `[ACCIONABLE]` | Bloque 01 (kinestesia, tensión corporal, Activities 5–8 *Blind*, *Press*, *Straight-Arm*) | OK |
| **Ch. 4:** Turning and Flagging | pp. 112–155 | `[ACCIONABLE]` | Bloque 02 (*Same-Side-In*, *Line & Flag*, *Drop Knees*, Activities 9–18) | OK |
| **Ch. 5:** Controlling Force: Initiation & Centers | pp. 155–203 | `[ACCIONABLE]` | Bloque 02 (centros de iniciación, *Back-Step TR*, arcos internos/externos, *Dynos*, Activities 19–31) | OK |
| **Ch. 6 & Interludio:** Motor Learning & Tactics | pp. 204–220 | `[ACCIONABLE]` | Bloque 03 (aprendizaje motor 4 niveles + protocolos tácticos *Redpoint* y *On-Sight*) | OK |
| **Ch. 7:** The Physiology of Climbing | pp. 221–237 | `[TEORÍA]` | Bloque 04 (tablas sistemas energéticos `p. 223` y eficiencia ATP `p. 225`, `P = MI × D`, umbral, reserva, reversibilidad) | OK |
| **Ch. 8:** Aerobic Endurance Training (ARC) | pp. 238–247 | `[ACCIONABLE]` | Bloque 04 (principios ARC, umbral 40%→60%, Activities 32–33) | OK |
| **Ch. 9:** Anaerobic Endurance Training | pp. 248–265 | `[ACCIONABLE]` | Bloque 04 (límites máx. 2×/sem y 6–10 sem, Activities 34–39: *4×4*, *Roped Laps*, *Interval Traversing*, *6×8*, *Bouldering Pyramids* `p. 264`, *CIRs* vías) | OK |
| **Ch. 10:** Strength and Power | pp. 266–280 | `[ACCIONABLE]` | Bloque 05 (*The Power Dial* `p. 267`, hipertrofia/reclutamiento/pliometría/balística, Activities 40–48) | OK |
| **Ch. 11:** Emotional and Mental Training | pp. 281–289 | `[ACCIONABLE]` | Bloque 03 (Activities 49–52: *Positive Self Talk*, *Positive Activators*, *Desensitizing Fear of Falling*, *Visualization*) | OK |
| **Ch. 12:** Self-Assessment and Goal Setting | pp. 290–311 | `[ACCIONABLE]` | Bloque de Decisión §1 (4 pirámides 1-2-4-8, encuesta 8 preguntas, evaluación emocional 1–10, tabla equivalencia `p. 297`, test 20 min, test 4×4, BHAG/*Base Camps*) | OK |
| **Ch. 13:** Your Personalized Training Plan | pp. 312–352 | `[ACCIONABLE]` | Bloque 05 (*Warm-up*/*Cool-down*, postura *cross-training* `p. 313`) + Bloque de Decisión §1–§4 (*Performance Guidelines* `p. 316`, Matveyev vs progresivo, orden intra-sesión, plantillas 5.9–5.14 con sets 4×4/6×8 `pp. 335, 340`, diario cada 2 sem, 19 reglas `SI→HACER`, 13 prohibiciones) | OK |
| **Glossary** | pp. 353–357 | `[TEORÍA]` | Glosario Exacto del Autor integrado al inicio del manual | OK |

---

## 3. Tabla Completa de Verificación Cuantitativa y de Protocolos

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Edición / ISBN | First Edition, 2006, Stackpole Books, ISBN-13 `978-0-8117-3339-7` | p. 5 (PNG) | Verificado visualmente en `p_0005.png` | OK |
| Sistemas energéticos y eficiencia ATP | Stored ATP `<30 s` (`8–10 s` reposo), `NA`; Anaerobic `1–3 min`, `2 to 3 ATP`; Aerobic `indefinite`, `38 to 129 ATP` (`13–60×`) | pp. 222–223, 225, 237 (PNGs) | Verificado visualmente en `p_0223.png` y `p_0225.png` + verbatim pp. 222, 237 (`thirteen to sixty times`) | OK |
| Umbral anaeróbico, reserva y potencia | Umbral `40%→60%` (`55%` → `80–90%` VO2); amortiguación bicarbonato `9.6–50%`; pico potencia `~30%` vel. máx. contracción | pp. 232, 240, 242, 253 | Verificado en `raw_pages.json` pp. 232, 240, 242, 253 | OK |
| ARC (*Activities 32–33*) | `30–45 min` continuos (`>20 min` mín., progresión `15→20→30–45 min`), `>=5×/sem` para mejoras rápidas, travesía hasta `200 ft` | pp. 243–247 | Verbatim p. 246 (`two hundred feet`, `thirty to forty-five minutes`, `fifteen-minute ARCs`) y pp. 243–247 | OK |
| Límites anaeróbicos + *4×4*, *Roped Laps*, *6×8* | Descanso `1–3 días`, máx. `2×/sem`, máx. `6–10 sem`; *4×4*: `70–80%`, `2–4` V-grados bajo máx., `4×4=16`, descanso `2.5–4 min` (inicio `3 min`), *power spot* (`p. 259`); *Roped Laps*: `2–2.5`/`3–5 min`, `4–6` laps; *6×8*: prerrequisito recuperación `30 min` tras 4×4, `4–5` V-grados bajo máx., descanso `3–6 min` (`1:1`) | pp. 254–260 | Verbatim pp. 256, 257, 259 (`power spot`, `over fifty feet`) y `raw_pages.json` pp. 254–260 | OK |
| *Bouldering Pyramids* (*Act. 38*) y *CIRs* (*Act. 39*) | Pirámide 15 bloques: `4×V3 → 2×V4 → 1×V5 → 1×V6 → 1×V5 → 2×V4 → 4×V3`, descanso `>=2–3 min`; CIR vías `10–15` laps (novatos `8–10`) sin *pump* | pp. 261–264 (PNG `p. 264`) | Verificado visualmente en `p_0264.png` (tabla 7 filas = 15 bloques + texto completo de Activity 39) | OK |
| *The Power Dial* e Hipertrofia vs Reclutamiento | `V0→5.10b`, `V1→5.11a`, `V2→5.11c`, `V3→5.12a`, `V4→5.12c`, `V5→5.13a`, `V6→5.13b`; Hipertrofia `~62–80%`, `6–8` reps/brazo (`12–16` movs) × `3` series; Reclutamiento `~86–100%`, `1–2` reps (subir a `3`) | pp. 267–278 (PNG `p. 267`) | Verificado visualmente en `p_0267.png` (dial + gráfica) y `raw_pages.json` pp. 267–278 | OK |
| *CIR/VIR* Bloque, *System Wall*, *Threshold* y *Campus* (*Acts. 40–48*) | CIR bloque `10–15` problemas, `2–5 min`, `>=2 días` descanso; VIR nota editorial verificada (`"sixteen"` vs suma real `15`); *System Wall* máx. `<=12` series, *lock-off* `3–6 s`; *Threshold* `3` bloques `2–3` V sobre máx., `10–30 s`, `<=40–50 min`, `>=1 min` rest; *Campus* reclutamiento `<=30 min`; *Act. 47* (nota título PDF literal verificada) y *Act. 48* `3–5` reps, progresar al lograr `6` reps (`Bosco 18–20%`) | pp. 271–279 (PNG `p. 279`) | Verificado visualmente en `p_0279.png` y verbatim p. 277 + `raw_pages.json` pp. 271–278 | OK |
| *Desensitizing Fear of Falling* (*Act. 51*) | Presa: `1 h/día`, `6–10 días`; Caídas: *top rope* → *mock leading* → primero `-4/-5` grados → `-2/-3` grados en desplome limpio `>=3.ª` chapa, `+1 ft` progresivo hasta `~10 ft`, nunca *overreach* | pp. 283–284 | Verificado en `raw_pages.json` pp. 283–284 | OK |
| Equivalencia Vía → Bloque y Tests Diagnósticos | Tabla completa `5.10 (V0- a V1)` hasta `5.14c (V8 a V12)`; test aeróbico `20 min` brecha estándar `2.5` grados; test 4×4 `3–4` V-grados bajo máx.; `12` intentos bloque consistente; `+4` / `+2` subgrados/temporada; `7–10` / `14–20 sem` pirámides | pp. 295–305 (PNG `p. 297`) | Verificado visualmente fila a fila en `p_0297.png` (12 filas 100% exactas) y `raw_pages.json` pp. 295–305 | OK |
| Tabla Maestra *Performance Guidelines* | 9 filas (`5.10a`, `5.10d`, `5.11a`, `5.11d`, `5.12a`, `5.12d`, `5.13a`, `5.13d`, `5.14a/b`) × 6 columnas (`Continuous`, `4×4`, `Laps`, `Max Boulder`, `CIR Boulder`, `CIR Routes`) | p. 316 (PNG rotado) | Verificado visualmente celda a celda en `p_0316.png` rotado a 0° (54/54 celdas 100% exactas) | OK |
| Plantillas Semanales, Sets 4×4/6×8 y Reglas Cap. 13 | `3–5 días/sem` `>=2 h`, nunca `>2` días seguidos, diario revisado cada `2 sem`, `3–6` compañeros; calentamiento `10–30 min` (`-3/-4` grados); enfriamiento `10–15 min` + `>=15 min` estiramientos; sets exactos 5.11 (`p. 335`) y 5.12 (`p. 340`); tabla 5.9/5.10 (`p. 317`) y semana 5.10 (`p. 321`) | pp. 313, 317–352 (PNGs `pp. 317, 321, 335, 340`) | Verificado visualmente en `p_0317.png`, `p_0321.png`, `p_0335.png`, `p_0340.png` (100% exacto) y `raw_pages.json` | OK |

---

## 4. Listado de PNGs Renderizados y Etiquetas `[REVISAR MANUALMENTE]`

- **PNGs presentes en `work/book_08_self_coached_climber/pages/` (26 archivos):**
  `p_0005.png`, `p_0223.png`, `p_0224.png`, `p_0225.png`, `p_0242.png`, `p_0254.png`, `p_0263.png`, `p_0264.png`, `p_0267.png`, `p_0273.png`, `p_0278.png`, `p_0279.png`, `p_0297.png`, `p_0304.png`, `p_0305.png`, `p_0306.png`, `p_0309.png`, `p_0310.png`, `p_0311.png`, `p_0316.png`, `p_0317.png`, `p_0321.png`, `p_0335.png`, `p_0340.png`, `p_0351.png`, `p_0352.png`.
- **Inspeccionados visualmente de forma independiente por `auditor-b` (12 PNGs críticos):** `p_0005`, `p_0223`, `p_0225`, `p_0264`, `p_0267`, `p_0279`, `p_0297`, `p_0316` (rotado 90°), `p_0317`, `p_0321`, `p_0335`, `p_0340`.
- **Etiquetas `[REVISAR MANUALMENTE - PÁG. X]` pendientes:** **Ninguna (0).**

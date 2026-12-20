# Auditoría Anti-Alucinación y Fase 5b — *The Rock Warrior's Way* (`book_06_rock_warriors_way`)

- **Auditor independiente:** `auditor-b`
- **Autor verificado:** `book-06`
- **Archivo auditado:** `biblioteca/libros/book_06_rock_warriors_way.md`
- **Fuentes de contraste:** `work/book_06_rock_warriors_way/raw_pages.json` (439 pp. PDF), `work/book_06_rock_warriors_way/mapa.md`, `work/book_06_rock_warriors_way/original_before.md`, `work/book_06_rock_warriors_way/bloque_*.md`, y 10 PNGs en `work/book_06_rock_warriors_way/pages/`.
- **Veredicto final:** **APROBADO LIMPIO tras 2.ª pasada (3 discrepancias menores detectadas en Pasada 1 — conteo 25→27 ejercicios y 2 citas de página inicial — 100% resueltas por `book-06` en #33; 0 sin resolver).**

---

## 1. Resumen Estadístico y Verificaciones Estructurales

| Métrica / Control | Resultado | Estado |
|---|---|---|
| **Páginas PDF fuente (`raw_pages.json`)** | 439 páginas (1-based `pagina_pdf`; 202 citas verificadas 100% en rango `1..439`) | OK |
| **YAML frontmatter (6 claves obligatorias)** | `titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes` verificadas contra pp. 5–6, 23, 29 | OK |
| **Antes (`original_before.md`)** | 17 líneas / 2,087 bytes | Referencia |
| **Después (`biblioteca/libros/book_06_rock_warriors_way.md`)** | 852 líneas / 158,858 bytes | OK |
| **Integración de bloques (cero truncamiento)** | `bloque_01.md` (108/108), `bloque_02.md` (108/108), `bloque_03.md` (96/96), `bloque_04.md` (69/69), `bloque_05.md` (111/111), `bloque_decision.md` (92/92) — **0 líneas omitidas** | OK |
| **Integridad de tablas Markdown** | 0 filas con número de columnas roto | OK |
| **Protocolos / ejercicios mentales (6 columnas)** | **35 fichas `###`**: los **27 ejercicios numerados** del libro (`Intro: 2 + Cap. 1: 5 + Cap. 2: 6 + Cap. 3: 2 + Cap. 4: 3 + Cap. 5: 3 + Cap. 6: 4 + Cap. 7: 2`) + 7 protocolos conceptuales + *Putting It All Together* (7 pasos) | OK |
| **PNGs renderizados e inspeccionados** | 10 PNGs (todos inspeccionados visualmente por `auditor-b`) | OK |
| **Etiquetas `[NO ESPECIFICADO]`** | 104 usos rigurosos (dosificación/volumen/parada no cuantificados explícitamente por Arno Ilgner en ejercicios mentales cualitativos) | OK |
| **Discrepancias encontradas / resueltas** | **3 encontradas en Pasada 1 / 3 resueltas en #33 (0 pendientes)** | OK |
| **Pendientes `[REVISAR MANUALMENTE - PÁG. X]`** | **0** | OK |

### Discrepancias Detectadas en Pasada 1 (#30) y Resueltas en Pasada 2 (#33)
1. **Conteo aritmético de ejercicios (`25` → `27`)** en L9 (YAML `puntos_fuertes`), L78 (*Índice Real Reconstruido*) y `mapa.md` L30: los 27 ejercicios estaban completos, pero se había sumado `25`. **Corregido a `27` y re-verificado.**
2. **Cita de inicio de *Self Stalking*** en L195 (`p. 378` → `pp. 377–378`): el encabezado `5. Self Stalking` abre al pie de `p. 377`. **Corregido y re-verificado.**
3. **Cita de inicio del relato *Stone Mountain*** en L428 (`pp. 206–209` → `pp. 205–209`): el caso con Steve Anderson inicia en `p. 205`. **Corregido y re-verificado.**

---

## 2. Auditoría de Cobertura de Capítulos (`mapa.md` vs Manual Final)

| Capítulo / Sección en `mapa.md` | Páginas PDF | Clasificación | Cobertura en `biblioteca/libros/book_06_rock_warriors_way.md` | Estado |
|---|---:|---|---|---|
| **Preface** (*Super Slab* + Quiz 7 preguntas) | pp. 39–53 | `[ACCIONABLE]` | Bloque 1 y Bloque de Decisión §1.1 (las 7 preguntas exactas verificadas en pp. 51–52) | OK |
| **Introduction** (5 Tenets, 3 Fases, 7 Procesos) | pp. 54–67 | `[TEORÍA]` | Glosario Exacto + Bloque de Decisión §2.2 | OK |
| **Ch. 1:** *Becoming Conscious* (*Observe*) | pp. 68–131 | `[ACCIONABLE]` | Bloque 1 (*The Witness*, *Power Sinks/Leaks*, *Delay & Dissociate*, post-caída) + Ejercicios Intro (2) y Cap. 1 (5) | OK |
| **Ch. 2:** *Life is Subtle* (*Center*) | pp. 132–172 | `[ACCIONABLE]` | Bloque 2 (*Poise*, *Complete Exhalation*, *Soft-Eyes*, *Deliberate Speech*, *Power Words*, *Center Yourself*) + Ejercicios Cap. 2 (6) | OK |
| **Ch. 3:** *Accepting Responsibility* (*Accept*) | pp. 173–222 | `[ACCIONABLE]` | Bloque 3 (*Describing Objectively*, 5 mecanismos *Shirking/Radical Honesty*, Evaluación Riesgo 3 Partes) + Ejercicios Cap. 3 (2) | OK |
| **Ch. 4:** *Giving* (*Focus*) | pp. 223–248 | `[ACCIONABLE]` | Bloque 3 (*Giving vs Receiving*, *Entitlement*, *Possibility Questions*, *Room to Believe*) + Ejercicios Cap. 4 (3) | OK |
| **Ch. 5:** *Choices* (*Commit*) | pp. 249–294 | `[ACCIONABLE]` | Bloque 4 (*HAVE A SAFE FLIGHT* pp. 265–267, *The Bullet* p. 281, *The Laser Beam* p. 285, *Unbending Intent*) + Ejercicios Cap. 5 (3) | OK |
| **Ch. 6:** *Listening* (*Trust*) | pp. 295–333 | `[ACCIONABLE]` | Bloque 5 (*Listening Climbing* pp. 310–311, 7 métodos intuición, *Being in Control vs Controlling*, rescate corporal) + Ejercicios Cap. 6 (4) | OK |
| **Ch. 7:** *The Journey* (*Attention*) | pp. 334–360 | `[ACCIONABLE]` | Bloque 5 (*Destination vs Journey*, *Failure/Success anxiety*, *Death as Advisor*) + Ejercicios Cap. 7 (2) | OK |
| **Exercises** (27 ejercicios + *Putting It All Together*) | pp. 370–419 | `[ACCIONABLE]` | 100% de los 27 ejercicios numerados + protocolo maestro de 7 pasos + checklist compacto en pared integrados en Bloques 1–5 | OK |
| **Glossary** | pp. 421–426 | `[TEORÍA]` | Glosario Exacto del Autor (§B) | OK |

---

## 3. Tabla Completa de Verificación Cuantitativa, de Protocolos y Diagramas

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Edición / ISBN | Second Edition, First Printing, 2003, Desiderata Institute, ISBN `978-0-9740112-1-9` / `9780974011271` | pp. 5–6 | Verificado en `raw_pages.json` pp. 5–6 | OK |
| Índice oficial (*Contents*) | Foreword, Preface, Intro, Caps. 1–7, Conclusion, Excercises [sic], Glossary, Reading List | p. 28 (PNG) | Verificado visualmente en `p_0028.png` | OK |
| Cuestionario de 7 preguntas | 7 preguntas exactas (`frustrated`, `hold your breath`, `falling`, `impossible`, `commit only tentatively`, `resist falling/over-protect/overgrip/grab`, `rush/get it over`) | pp. 51–52 | Verbatim pp. 51–52 (100% orden y contenido exacto) | OK |
| *Meditation / Witness* y *STOP* | Sentarse `1 min` observando pensamientos; *STOP* adaptado de George Gurdjieff | pp. 86, 373–374 | Verificado en `raw_pages.json` pp. 86, 373–374 | OK |
| *Delay and Dissociate* | Esperar unos segundos, hablarse por nombre, acción no habitual (ej. pedir `2 pies` de comba y caer), caso *Astroman* | pp. 126–129, 374–376 | Verificado en `raw_pages.json` pp. 126–129, 374–376 | OK |
| *Complete Exhalation*, *Deliberate Breathing* y *Left/Right Breathing* | Chequeo pecho/abdomen `1 min`; exhalación residual varias veces; exhalación audible por boca; alterna nasal `3 veces` por lado (dominancia cambia cada `~2 h`) | pp. 151–154, 382–385 | Verbatim pp. 384–385 (`Approximately every two hours`, `Repeat three times, and then switch sides`) y pp. 151–154, 382 | OK |
| *Place/Push* y *Rock Meditation* | Empujar con ambas piernas, caderas arriba y dentro cerca de la roca; calentamiento lento con pies precisos, respiración continua y equilibrio | pp. 378–379 (PNG) | Verificado visualmente en `p_0379.png` | OK |
| *P-C-O* y *Power Words* | 3 preguntas *Problem / Challenge / Opportunity*; eliminar *success/failure, good/bad, worry, be careful, I have to, try* (*Trying is lying*, Steve Petro) | pp. 163–171, 380–382 | Verificado en `raw_pages.json` pp. 163–171, 380–382 | OK |
| *Describing Objectively*, 3 Partes y *Radical Honesty* | Ejemplo «regletas planas 4 dedos ancho y 1 yema profundidad»; *Stone Mountain* (`pp. 205–209`); 5 mecanismos *shirking* (*blaming, denial, excuses, pretending, justifying*) | pp. 197, 205–209, 216–220, 385–387 | Verbatim p. 197 (`flat, four fingers wide, and about finger-pad deep`), p. 205 (`Stone Mountain`), pp. 216–220 | OK |
| *Metaphor Focus* y *Imaging the Process* | Adaptado de Anthony Robbins, 3 frases (*Falling / Leading trad / Climbing at my limit*) en 3 pasos; visualizar componentes ejecutables, no resultado | pp. 388–392 | Verbatim pp. 388–390 (`Anthony Robbins`, plantilla 3 frases) y pp. 391–392 | OK |
| *HAVE A SAFE FLIGHT* y Skinner/Piana | Caídas calentamiento `15 → 25 → 40 ft` diarias; comba extra en desplome/techo para amortiguar impacto contra el muro; caída como parte del calentamiento | pp. 265–267 (PNGs) | Verificado visualmente en `p_0265.png`, `p_0266.png` y verbatim p. 267 | OK |
| *Figure 5.1: The Bullet* y *Figure 5.2: The Laser Beam* | Círculo interior *Comfort Zone (The Known)*, anillo exterior *Risk Zone (The Unknown)*, flechas *Love Force* / *Phantom Fears*; haz láser: *Preparation* (`1. Observe, 2. Center, 3. Accept, 4. Focus`), *Transition* (`5. Commit`), *Action* (`6. Trust, 7. Attention`) | pp. 280–281, 284–285 (PNGs) | Verificado visualmente en `p_0280.png`, `p_0281.png`, `p_0284.png`, `p_0285.png` (100% exacto) | OK |
| *Falling Practice* (3 Etapas + `R`/`X`) | Sin repisas, desplome suave, `>=30 ft` cuerda fuera, descansar cuerda cada pocas caídas, no agarrar cuerda, paso suave; Etapa A Toprope → Etapa B Lead `+1–2` movs hasta `~20 ft` → Etapa C Diagonales saltando hacia último seguro; límites estrictos en rutas `R` y `X` | pp. 398–403 | Verbatim pp. 399, 401–403 (`at least thirty feet`, `one or two moves up at a time`, `twenty feet`, `"R" (runout) or "X" (ground-fall potential)`) | OK |
| *Figure 6.1: Listening Climbing* y 7 métodos intuición | Onda `THE ROUTE` vs línea recta `YOU` (p. 310 rígida) y onda paralela `YOU` (p. 311 fluida); centro de gravedad `~1 pulg.` bajo ombligo; frase rescate *«What now?»* | pp. 310–311 (PNGs), 318–321, 359 | Verificado visualmente en `p_0310.png` y `p_0311.png` + `raw_pages.json` pp. 318–321, 359 | OK |
| *Continuous Climbing*, *Directed Climbing* y *Putting It All Together* | Círculo `10–15 ft` en rocódromo, trad sin *mindlessly "plug and chug"*; cueva búlder con puntero (*broomstick*), `>=12` movs hasta caer; 7 pasos + checklist compacto en pared | pp. 405–408, 413–419 | Verbatim pp. 406–408 (`ten- or fifteen-foot circle`, `plug and chug`) y pp. 413–419 | OK |

---

## 4. Listado de PNGs Renderizados y Etiquetas `[REVISAR MANUALMENTE]`

- **PNGs presentes en `work/book_06_rock_warriors_way/pages/` (10 archivos — 100% inspeccionados visualmente por `auditor-b`):**
  `p_0028.png`, `p_0265.png`, `p_0266.png`, `p_0280.png`, `p_0281.png`, `p_0284.png`, `p_0285.png`, `p_0310.png`, `p_0311.png`, `p_0379.png`.
- **Etiquetas `[REVISAR MANUALMENTE - PÁG. X]` pendientes:** **Ninguna (0).**

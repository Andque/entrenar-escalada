# Auditoría Anti-Alucinación y Fase 5b: *Beastmaking* (`book_02_beastmaking`)

- **Auditor independiente:** `auditor-a`
- **Autor del manual:** `book-02`
- **Archivo auditado:** `biblioteca/libros/book_02_beastmaking.md`
- **Estado final:** **APROBADO / VERIFICADO LIMPIO** (0 discrepancias sin resolver)

---

## 1. Resumen Estadístico

| Métrica | Valor |
|---|---|
| Páginas PDF fuente (`raw_pages.json`) | 361 páginas (1-based) |
| Antes (`original_before.md`) | 33 líneas / 4,675 bytes |
| Después (`biblioteca/libros/book_02_beastmaking.md`) | 1,071 líneas / 149,462 bytes |
| Claves YAML obligatorias (`titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes`) | 6 / 6 presentes y verificadas |
| Bloques integrados sin truncamiento (`bloque_01..05.md`, `bloque_decision.md`) | 6 / 6 (0 líneas perdidas) |
| Tablas Markdown rotas | 0 |
| Fichas / protocolos estructurados (`###` en bloques 01–05) | 42 bloques de protocolo + 2 tablas tácticas (Partes 1–3) + Bloque de Decisión (10 tests, 9 benchmarks, 18 reglas `SI -> HACER`, 20 errores prohibidos) |
| PNGs renderizados e inspeccionados visualmente | 13 PNGs (`work/book_02_beastmaking/pages/`) |
| Discrepancias encontradas → resueltas | 4 → 4 resueltas en 2.ª pasada (#18 → #20) |
| Marcas `[REVISAR MANUALMENTE - PÁG. X]` pendientes | 0 |

---

## 2. Discrepancias Detectadas y Resueltas (Pasada 1 → Pasada 2)

1. **Línea 973 (Adam Ondra — grados externos no presentes en el libro):** La versión inicial incluía `(F9c, Font 8c+, ...)` citando `pp. 338–340`, pero en `raw_pages.json` ni `F9c` ni `Font 8c+` se atribuyen a Ondra (p. 339 dice literalmente *"redpointed the hardest sport climbs in the world, climbed a load of the hardest boulder problems (flashing some of them!)"*). **Resuelto (#20):** reemplazado por texto literal de p. 339.
2. **Línea 880 (*Tendon Glides* vs. `p_0307.png` — error anatómico):** La versión inicial describía la posición (3) como `MCP extendido con PIP/DIP flexionados presionando palma superior`, lo cual contradice la foto 3 de `p_0307.png` (MCP flexionada). **Resuelto (#20):** corregido a `MCP y PIP/DIP flexionados deslizando las yemas por la parte superior de la palma → (4) posición de gancho distal con MCP extendida y PIP/DIP flexionados`.
3. **Línea 483 (terminología externa menor):** Incluía `angiogénesis/capilarización`; p. 228 dice solo *"growing capillaries in your forearms"*. **Resuelto (#20):** sustituido por `crecimiento capilar`.
4. **Líneas 971 y 976 (citas de página incompletas para grados sustentados):** `Action Directe (F9a)` aparece en **p. 52** y los grados de Ned (`multiple Font 8cs`, `flashed Font 8b+`) en **p. 7**. **Resuelto (#20):** añadidas `p. 52` y `p. 7` a las citas respectivas.

---

## 3. Tabla de Verificación Cruzada de Cifras y Protocolos Clave

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Metadatos editoriales | 1.ª ed., 2021, Vertebrate Publishing, Sheffield, ISBN 978-1-83981-009-1 / 978-1-83981-010-7 | p. 8 | `"First published in 2021 by Vertebrate Publishing... ISBN 978-1-83981-009-1 / 978-1-83981-010-7"` | OK |
| Tapering | 2 semanas, intensidad máxima, volumen ~40% habitual | pp. 61–62 | `"a couple of weeks of tapering off... reduce my training time down to about 40 per cent of normal over the course of those two weeks"` | OK |
| Adaptación músculo vs. tendones/ligamentos | Músculo semanas; tendones/ligamentos meses y años | pp. 79, 114–115 | `"muscle strength occur over a matter of weeks... tendons and ligaments occur much more slowly, over months and years"` | OK |
| Temperatura óptima y ventilador en roca | Cuerpo 5–10 °C, piel ~0 °C, ventilador batería 18 V | p. 94 | `"body works best between about 5 and 10 ºC, but my skin works best at about 0 ºC"`, `"18-volt battery fan"` | OK |
| Umbral profundidad regleta | ~15 mm (debajo limitan piel/fricción/dolor; ej. 6 mm) | pp. 104, 154 | `"smaller than about 15 millimetres in depth"`, `"six-millimetre edges"` | OK |
| Regla articular isométrica | ±15° respecto al ángulo articular objetivo | pp. 105, 131, 178 | `"only effective within +/- 15 degrees of that joint angle"` | OK |
| Prerrequisito multipresa 1 brazo | Bloqueo a 1 brazo sin ayuda en barra/cazo misma duración | pp. 105, 150–151 | `"If you can’t lock off on one arm on a bar or jug for the same amount of time as your fingerboard exercise"` | OK |
| Pickup edge / Tindeq menos dedos | Regleta 15–20 mm, lastre en arnés 50 kg (p. 105), Tindeq | pp. 105–110, 151 | `"adding 50 kilograms to a harness"`, `"15- or 20-millimetre-deep edge"`, Tindeq pp. 109–110 | OK |
| *Repeaters* (divergencia Cap. 07 vs. Cap. 17) | 7s:3s × 6 reps (1 min); 1–2 series & 5 min (pp. 144, 327) vs. 3 series & 3–5 min (p. 322) | pp. 143–144, 322, 327 | Verificado en `p_0144.png`, `p_0327.png` y texto `p. 322` | OK |
| *Short Max Hangs* | 5–12 s (~10 s), 3–5 reps/serie, 1–5 agarres, 2–3 min descanso | pp. 145–147, 322, 327 | Verificado en `p_0147.png`, `p_0327.png` y texto `pp. 146, 322` | OK |
| *Long Max Hangs* | 20 s, 3–5 reps/serie, 1–5 agarres, 3–5 min descanso | pp. 147–148, 322, 327–328 | Verificado en `p_0147.png`, `p_0327.png`, `p_0328.png` y texto `p. 322` | OK |
| *Tendon Hangs* (divergencia Cap. 07 vs. Cap. 17) | 30–45 s (fallo ~45 s), 3 reps (pp. 148, 328) vs. 4 hangs (p. 323), 5 min descanso, máx 3 series | pp. 148, 322–323, 328 | Verificado en `p_0148.png`, `p_0328.png` y texto `pp. 322–323` | OK |
| Vendaje Alex Megos y cianoacrilato | Tira longitudinal + vueltas diagonales/espirales; pegamento engomado + 1 capa tisú | pp. 157–160 | Verificado visualmente en `p_0158.png` y texto `pp. 157, 159–160` | OK |
| *Full Crimp* 3 etapas | Stage 1: todas PIP 90° en borde; Stage 2: pies en suelo 10 s × ~5 series/mano; Stage 3: 2 manos asistido → peso corporal | pp. 168–170 | `"all PIP joints, including the pinkie, at 90 degrees"`, `"pull for 10 seconds per hand... about five sets per hand"` | OK |
| Diseño de plafón (Board) | 1–5 movs fuerza máx / 5–15 fuerza-res / >15 res; ≥45° / 30–45° / evitar <30°; 56° 244×366 cm, ~130 presas, 24 pies (12+12), 25% inicial | pp. 189–191, 197–199, 208 | Literal en `pp. 189–191, 197–199, 208` | OK |
| Board sesiones y lastre tobillos | Ratios 50:50 / 75:25; warm-up 5–10 bloques hasta ~80%; lastre 0,5→5 kg/pierna, 75–95% máx × 5 bloques; Mileage 10–15 bloques ≤75%, 2–5 min; hover/hang 3 s | pp. 208–217, 324–325 | Literal en `pp. 208–217, 324–325` | OK |
| Tabla Sistemas Energéticos | Aerobic (Slow, O2+C/F/P, All day), Anaerobic lactic (Fast, Glucose, 20 s–2 min, 10–30 movs), Anaerobic alactic (Instant, ATP, <10 s, 1–5 movs) | pp. 222–224 | Verificado en `p_0223.png`, `p_0224.png` y texto `p. 222` | OK |
| *Long Endurance* (pared y multipresa) | Pared: ≤40% máx, pump ~3/10, 15–20 min, 1:1, ≤3 bouts, ~2 h/sem ≥8 sem. Multipresa: 6×(7:3), 1 min/10 series/10 min × 3 bouts (30 min), 30–40%, 2×/sem × 8–16 sem | pp. 228–229, 231–233, 328–329 | Verificado en `p_0231.png`, `p_0328.png`, `p_0329.png` y texto `pp. 228–229, 232` | OK |
| *Short Endurance* (pared, 4×4s, multipresa) y Base/Peak | Pared: ~70%, 10–30 movs, 4–5 bouts, 1:3, 2×/sem ≥6 sem. 4×4s: 4 bloques ~10 movs @ 70%, 4 vueltas, 1:3, 15 min entre rondas. Multipresa: 6×(7:3) × 6 series, 1 bout, 70–80%, 3 min, 1–2×/sem ≥6 sem. Base ~8 sem + Peak 6 sem | pp. 229–234, 325, 329 | Verificado en `p_0232.png`, `p_0329.png` y texto `pp. 229–233, 325` | OK |
| *Footless / Campus* | Desplome >20°, prerrequisito ≥10 dominadas, máx ~1 h/sesión; Speed campusing inicio 2 movs | pp. 240–244 | `"more than 20 degrees"`, `"can’t do 10 pull-ups"`, `"An hour of footless climbing"`, `"two-move campus problems"` | OK |
| Tácticas Parte 3 (piel/secantes) | Antihydral & Rhino Skin 12–24 h (noche); Rhino ~2×/sem (Performance/Dry/Tip Juice); lija grano 120 | pp. 246–249 | Literal en `pp. 246–249` | OK |
| Brazos (Cap. 13 vs. Cap. 17) | Ciclos 8–10 sesiones en 5–6 sem; EMOM 1–10 × 10 min; Max Pull-Ups 1–3 (≤5 Cap. 17) × 5 series, 3–5 min; Pyramids 6-4-2-1-2-4-6, 3 min; Negatives ~8 s (p. 262) vs. 3–5 s (p. 323) × 5 series, 3 min | pp. 254–262, 323–324 | Literal en `pp. 254–262, 323–324` | OK |
| Core | Desplome >45°; 4 ejercicios pared + 5 barra (Windscreen wipers, Tuck/One-Leg/Full Front Lever, Thrust Up) | pp. 268–278 | Literal en `pp. 268–276` | OK |
| Flexibilidad (10 estiramientos) | ≥10 min/día (o 15/20 min, 1 h/sem, 5 min); ≥30 s o 10 resp × ≥3 series; Cat-cow 5/5; Supine twist & Roadkill 10 resp/lado; Frog pose → Box splits | pp. 285–297, 326 | Literal en `pp. 285–296, 326` | OK |
| Mantenimiento preventivo | Lumbricales/Interóseos 15–20 reps (Finger slides 5–10 p. 326); Tendon Glides 4 posiciones (`p_0307.png`); Extensor Curls 5–10 × 3–5 (3 min p. 325), Holds ≤10 s × 5; TRX I/Y/T; Shrugs 5 s arriba/abajo × 5; Modified Cobra 10–15° torácica, pierna 90°, 5 resp × 5/lado | pp. 302–318, 325–326 | Verificado en `p_0307.png` y texto `pp. 303–318, 325–326` | OK |
| Benchmarks élite Cap. 18 y regla 10 sesiones | Puccio (+27 kg >5 s / +29 kg ~4 s @ 57.6 kg, 6/2/+11 kg, 70/30); Megos (+25 kg 5 s / +30 kg 3 s, ~1 min, 5, 4×7/3 2 min × 6); Shauna (~+15 kg, 3, ≥1 h warm-up, 1×2a+1×1a); La Nevé (+2–4 kg outer / +8–10 kg middle, 2.5); Honnold (-10% PC, ~2.5); Ondra (16 din / ~1 est, ≥3 min); Moffatt (~2, 1 en 10 mm, 1-5-8); Ned (+20 kg gen 2010s p. 54, +60 kg 2a p. 131); consolidación ≥10 sesiones (5–10 sem) | pp. 7, 52, 54, 131, 335–361 | Verificado palabra por palabra en `pp. 7, 52, 54, 131, 335–361` | OK |

---

## 4. Auditoría de Cobertura de Capítulos (`mapa.md` `[ACCIONABLE]` vs. Manual)

| Capítulo `[ACCIONABLE]` en `mapa.md` | Cobertura en `biblioteca/libros/book_02_beastmaking.md` | Estado |
|---|---|---|
| Cap. 02: Training Structure & Tapering (pp. 55–62) | Bloque de Decisión §2A–2D (orden de sesión, constantes anuales, tapering 2 sem / ~40%) | Cubierto 100% |
| Cap. 04: Active vs Passive + Tactics Part 1 (pp. 84–95) | Glosario + Bloque 01 §4 y §5 | Cubierto 100% |
| Cap. 05: Intro to Fingerboarding (pp. 96–120) | Bloque 01 §1–§2 + Bloque de Decisión | Cubierto 100% |
| Cap. 06: Grip Types & Form (pp. 121–139) | Glosario + Bloque 01 §1 y §5 | Cubierto 100% |
| Cap. 07: Fingerboard Exercises + Tactics Part 2 (pp. 140–160) | Bloque 01 §2 (6 protocolos) y §5 | Cubierto 100% |
| Cap. 08: Should I Train Full Crimped? (pp. 161–173) | Bloque 01 §3 (Stages 1–3 completos) | Cubierto 100% |
| Cap. 09: Pinching (pp. 174–181) | Bloque 01 §4 (Pinch Blocks, Board, Fingerboard) | Cubierto 100% |
| Cap. 10: Board Training (pp. 182–218) | Bloque 02 §1–§2 (Diseño + 5 protocolos/variantes) | Cubierto 100% |
| Cap. 11: Endurance Training (pp. 219–234) | Bloque 02 §3–§4 (Sistemas energéticos + 6 protocolos/Base+Peak) | Cubierto 100% |
| Cap. 12: Footless Training + Tactics Part 3 (pp. 235–250) | Bloque 03 §1 (3 protocolos) y §4 | Cubierto 100% |
| Cap. 13: Arm Exercises (pp. 251–263) | Bloque 03 §2 (5 bloques de tracción) | Cubierto 100% |
| Cap. 14: Core (pp. 264–278) | Bloque 03 §3 (4 ejercicios pared + 5 barra) | Cubierto 100% |
| Cap. 15: Flexibility & Mobility (pp. 279–299) | Bloque 04 §1–§2 (principios + los 10 estiramientos) | Cubierto 100% |
| Cap. 16: Hand & Upper Body Maintenance (pp. 300–318) | Bloque 05 §1–§3 (6 bloques preventivos) | Cubierto 100% |
| Cap. 17: Quick Sessions & Reference Tables (pp. 319–332) | Integrado con divergencias exactas en Bloques 01–05 y Decisión | Cubierto 100% |
| Cap. 18: Pro Tips & FAQ (pp. 333–361) | Bloque de Decisión §1B, §2–§4 | Cubierto 100% |

---

## 5. PNGs Renderizados y `[REVISAR MANUALMENTE - PÁG. X]`

- **PNGs renderizados e inspeccionados (13, en `work/book_02_beastmaking/pages/`):** `p_0113.png`, `p_0144.png`, `p_0147.png`, `p_0148.png`, `p_0158.png`, `p_0223.png`, `p_0224.png`, `p_0231.png`, `p_0232.png`, `p_0307.png`, `p_0327.png`, `p_0328.png`, `p_0329.png`. Todos 100% legibles y verificados visualmente por `auditor-a`.
- **`[REVISAR MANUALMENTE - PÁG. X]` pendientes:** Ninguno (0).

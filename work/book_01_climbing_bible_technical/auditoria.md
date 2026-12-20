# Auditoría Anti-Alucinación y Fase 5b: *The Climbing Bible* (`book_01_climbing_bible_technical`)

- **Auditor independiente:** `auditor-a`
- **Autor del manual:** `book-01`
- **Archivo auditado:** `biblioteca/libros/book_01_climbing_bible_technical.md`
- **Estado final:** **APROBADO / VERIFICADO LIMPIO** (0 discrepancias; 3 páginas marcadas legítimamente con `[REVISAR MANUALMENTE - PÁG. X]` por recorte físico del margen derecho en el PDF fuente)

---

## 1. Resumen Estadístico

| Métrica | Valor |
|---|---|
| Páginas PDF fuente (`raw_pages.json`) | 693 páginas (1-based) |
| Antes (`original_before.md`) | 28 líneas / 4,519 bytes |
| Después (`biblioteca/libros/book_01_climbing_bible_technical.md`) | 1,294 líneas / 209,516 bytes |
| Claves YAML obligatorias (`titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes`) | 6 / 6 presentes y verificadas |
| Bloques integrados sin truncamiento (`bloque_01..06.md`, `bloque_decision.md`) | 7 / 7 (0 líneas perdidas) |
| Tablas Markdown rotas | 0 |
| Fichas / protocolos estructurados (`###` en Bloques 01–06) | 55 fichas (9 técnica, 16 fuerza específica, 14 resistencia/movilidad, 7 mental/táctica, 5 fuerza general/carga/lesiones, 4 planificación/sesiones) + Bloque de Decisión (12 tests/benchmarks, arquitectura macro/meso/micro + tapering + mantenimiento, 20 reglas `SI → HACER`, 17 errores/prohibiciones) |
| PNGs renderizados e inspeccionados visualmente | 35 PNGs (`work/book_01_climbing_bible_technical/pages/`) |
| Discrepancias encontradas → resueltas | 0 → 0 (aprobado en 1.ª pasada) |
| Marcas `[REVISAR MANUALMENTE - PÁG. X]` pendientes | **3 páginas** (`PÁG. 629`, `PÁG. 630`, `PÁG. 631`) — verificado visualmente en `p_0629.png`–`p_0631.png` que las 3 tablas de *Session Plans* están físicamente cortadas en el margen derecho en el propio PDF fuente |

---

## 2. Tabla de Verificación Cruzada de Cifras y Protocolos Clave

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Metadatos editoriales | 1.ª ed. noruega 2018 (*Klatrebibelen*), ed. digital inglesa 2021 Vertebrate Publishing, ISBN 978-1-912560-70-7 / 978-1-839810-33-6 | pp. 8, 10–11 | Literal en `pp. 8, 10–11` | OK |
| 4 Agarres y TLM | *Open hand* (>90°), *Pinch*, *Half crimp* (~90°), *Crimp* con TLM (**9%** fuerza/descarga); prohibido en niños/principiantes | pp. 47–61 | `"estimated to account for up to nine per cent of the force exerted at the middle joint"` (`pp. 59–60`) | OK |
| *Deadhangs* — *Hang On* | 30 s × 1 rep × 8 series, 3 min descanso, buffer *None (until failure)*, variar agarres; subir si ≥40 s | pp. 221–222 | Verificado visualmente en `p_0221.png` + texto `p. 222` (`40 seconds or more`) | OK |
| *Deadhangs* — *Strength Hangs* | 10 s : 5 s × 4–5 reps × 4–5 series, 1 min entre series, *Half crimp*; ≥2 días descanso entre sesiones | pp. 224–225 | Verificado visualmente en `p_0224.png` + texto `p. 225` (`minimum of two rest days`) | OK |
| *Deadhangs* — *Max Hangs* | 10 s × 1 rep × 4–5 series, 3 min descanso, buffer 1–3 s (máx. 13 s), *Half crimp* | p. 226 | Verificado visualmente en `p_0226.png` | OK |
| Entrevista Eva López (MAW → MED) | MAW 18 mm lastrado 10 s + 3 s buffer × 4–5 (3 m, 2×/sem × 4 sem) → MED 4 sem: **+10%** vs. **+2%** en F8a+; test en **15 mm**; MED moderado previo (15 s + 5 s buffer, 2–3→4–5 series); rotar cada 4–8 sem | pp. 229–235 | Literal en `pp. 229–235` (`15-millimetre edge` en p. 232) | OK |
| Fuerza específica / terminología | Umbral regleta 2–4 mm (p. 216); último 20% fuerza = activación neural (p. 281); hipertrofia 3–4×8–12 (2–3 m); explosiva 0–60% carga máx (p. 286); dominadas subir al superar 6 reps → volver a 3–4 (p. 240); campus *double dynos* solo avanzados (p. 262) | pp. 216, 240, 262, 281–286 | Literal en `pp. 216, 240, 262, 281, 285–286` | OK |
| Resistencia, Oclusión, Tests y Matriz 1–5 | Oclusión 40–75% fuerza máx (p. 292); fase suelta >3 s (p. 293); 2 tests en regleta ≥15 s (10:3 y continuo, p. 294); matriz 1–5 (`p_0294.png`); *McClure* 60–120 s × 5–6 (2–3 m, `p_0307.png`); *1×4 routes* 10 m (`p_0308.png`); *Repeaters* 7 s : 3 s × 7 × 7–14 series, 2 min (`p_0308.png`, `p_0309.png`) | pp. 292–312 | Verificado en `p_0294.png`, `p_0307.png`, `p_0308.png`, `p_0309.png` y texto `pp. 292–312` | OK |
| Movilidad Estática y Dinámica | Estática: 20–60 s, 2–6 reps, 30–60 s, 15–60 m, 2–4×/sem (`p_0322.png`); Dinámica: >6 reps, 30–60 s, 15–60 m, 2–5×/sem (`p_0322.png`); *Lotus* y *Splits* 40–60 s / 15 s (pp. 326–329); *Cossack* 6×4/pierna 10 s; *Open Squat* 3–4×8–10 (5–10 s); *Leg Swing* 3–4×20; *Test hombro supino* (p. 334); 5 dinámicos hombro/torácica (pp. 335–340) | pp. 321–340 | Verificado en `p_0322.png` y texto `pp. 326–340` | OK |
| Mental y Táctica (Cap. 3–4) | *Thinkbox/Playbox* (pp. 371–375); 3 positivos/1 negativo (p. 391); visualización disociada para errores (p. 396); fricción piel y goma **0–15 °C** (pp. 410, 415); piel *splits/flappers/thin skin* (pp. 426–427) | pp. 371–427 | Literal en `pp. 371, 391, 396, 410, 415, 426–427` | OK |
| Fuerza General, Carga y Lesiones (Cap. 5) | Progresión 3×10 rodillas→punteras (pp. 489, 503); pesas ≥2 días/grupo (p. 515); carga = horas × 0–10 (`p_0518.png`, ~32–80 en 9 sem); POLICE (pp. 521–522); Diario Dolor 0–10 regla 24 h (`p_0534.png`: 60/45/30/60/60/45 min); báscula/Tindeq y H-taping/circular (pp. 540–543); test 3 dedos *open* vs 4 *half* (p. 544); codo 3–12 meses, 3×6–8 (3–4 s + 3–4 s), 3×/sem (pp. 551–558); <16 años parón 2 meses ante epifisiolisis (p. 568) | pp. 489–568 | Verificado en `p_0518.png`, `p_0534.png` y texto `pp. 489–568` | OK |
| Periodización, Tapering, Planes y Sesiones (Cap. 6) | Regla 80/20 (pp. 596, 612); Tapering 2 sem, -40–60% duración, misma frecuencia/intensidad (pp. 597–598); mini-pico domingo (p. 598); 2 días descanso pre-viaje (p. 599); Plan 12 sem (`p_0613.png`) + Microciclos Sem 3 y 9 (`p_0615.png`, `p_0616.png`); calentamiento ~10 min adultos / ~20 min niños + >100 movs (p. 624); 3 *Session Plans* con corte físico margen derecho (`p_0629.png`–`p_0631.png`, `30–45` en texto PDF p. 629); mantenimiento ≤2 semanas sin cargar dedos (p. 642); tabla grados (`p_0671.png`) | pp. 591–671 | Verificado en `p_0613.png`, `p_0615.png`, `p_0616.png`, `p_0629.png`–`p_0631.png`, `p_0671.png` y texto `pp. 591–642` | OK |

---

## 3. Auditoría de Cobertura de Capítulos (`mapa.md` `[ACCIONABLE]` vs. Manual)

| Capítulo `[ACCIONABLE]` en `mapa.md` | Cobertura en `biblioteca/libros/book_01_climbing_bible_technical.md` | Estado |
|---|---|---|
| Cap. 1: Technique (pp. 44–202) | Glosario + Bloque 01 (9 fichas completas) | Cubierto 100% |
| Cap. 2A: Physical Training — Strength (pp. 203–286) | Bloque 02 (16 fichas + Eva López MAW–MED) | Cubierto 100% |
| Cap. 2B: Physical Training — Endurance & Mobility (pp. 287–341) | Glosario + Bloque 03 (14 fichas) | Cubierto 100% |
| Cap. 3: Mental Training (pp. 342–402) & Cap. 4: Tactics (pp. 403–477) | Bloque 04 (7 fichas cubriendo mental + táctica + competición) | Cubierto 100% |
| Cap. 5: General Training, Load Management & Injury Prevention (pp. 478–587) | Bloque 05 (5 fichas completas) | Cubierto 100% |
| Cap. 6: Training Plans (pp. 588–642) + Grades (pp. 670–671) | Bloque 06 (4 fichas) + Bloque de Decisión | Cubierto 100% |

---

## 4. PNGs Renderizados y `[REVISAR MANUALMENTE - PÁG. X]`

- **PNGs renderizados en `work/book_01_climbing_bible_technical/pages/` (35):** `p_0221.png`, `p_0223.png`, `p_0224.png`, `p_0225.png`, `p_0226.png`, `p_0248.png`, `p_0273.png`, `p_0274.png`, `p_0294.png`, `p_0299.png`, `p_0307.png`, `p_0308.png`, `p_0309.png`, `p_0320.png`, `p_0321.png`, `p_0322.png`, `p_0323.png`, `p_0502.png`, `p_0518.png`, `p_0534.png`, `p_0602.png`, `p_0603.png`, `p_0604.png`, `p_0605.png`, `p_0606.png`, `p_0608.png`, `p_0611.png`, `p_0613.png`, `p_0615.png`, `p_0616.png`, `p_0617.png`, `p_0629.png`, `p_0630.png`, `p_0631.png`, `p_0671.png`. Tablas críticas y recortes verificados visualmente por `auditor-a`.
- **`[REVISAR MANUALMENTE - PÁG. X]` pendientes (3 páginas confirmadas como defecto físico del PDF origen):**
  - `[REVISAR MANUALMENTE - PÁG. 629]` — *Session Plan for Bouldering: Maximum Strength and Finger Strength* (columna derecha de duraciones/detalles recortada en margen derecho del PDF fuente).
  - `[REVISAR MANUALMENTE - PÁG. 630]` — *Session Plan for Endurance* (columna derecha recortada en margen derecho del PDF fuente).
  - `[REVISAR MANUALMENTE - PÁG. 631]` — *Session Plan for Technique: Focusing on Balance and Weight Transfer* (columna derecha recortada en margen derecho del PDF fuente).

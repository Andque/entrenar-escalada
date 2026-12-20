# Auditoría Anti-Alucinación y Fase 5b: *The Climbing Bible: Practical Exercises* (`book_03_climbing_bible_practical`)

- **Auditor independiente:** `auditor-a`
- **Autor del manual:** `book-03`
- **Archivo auditado:** `biblioteca/libros/book_03_climbing_bible_practical.md`
- **Estado final:** **APROBADO / VERIFICADO LIMPIO** (0 discrepancias)

---

## 1. Resumen Estadístico

| Métrica | Valor |
|---|---|
| Páginas PDF fuente (`raw_pages.json`) | 245 páginas (1-based) |
| Antes (`original_before.md`) | 14 líneas / 2,049 bytes |
| Después (`biblioteca/libros/book_03_climbing_bible_practical.md`) | 2,330 líneas / 262,774 bytes |
| Claves YAML obligatorias (`titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes`) | 6 / 6 presentes y verificadas |
| Bloques integrados sin truncamiento (`bloque_01..05.md`, `bloque_decision.md`) | 6 / 6 (0 líneas perdidas) |
| Tablas Markdown rotas | 0 |
| Fichas / protocolos estructurados (`###`) | 140 protocolos/drills/juegos en Bloques 01–05 (21 + 28 + 23 + 26 + 42) + Bloque de Decisión (12 benchmarks/umbrales, *10 Commandments*, 24 reglas `SI → HACER`, 19 errores/prohibiciones) |
| PNGs renderizados e inspeccionados visualmente | 4 PNGs (`work/book_03_climbing_bible_practical/pages/`) |
| Discrepancias encontradas → resueltas | 0 → 0 (aprobado en 1.ª pasada) |
| Marcas `[REVISAR MANUALMENTE - PÁG. X]` pendientes | 0 |

---

## 2. Tabla de Verificación Cruzada de Cifras y Protocolos Clave

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Metadatos editoriales | Vertebrate Publishing, 2022, ISBN 978-1-83981-104-3 / 978-1-83981-105-0 | p. 8 | `"ISBN: 978–1–83981–104–3 (Paperback) ISBN: 978–1–83981–105–0 (Ebook)"` | OK |
| Calentamiento General y Específico | ≥10 min adultos/jóvenes, ≥20 min niños; Burpees ×10, Cossack 1×10/lado, Standing Rotations 1×10/lado, Thoracic Bridge 1×5/lado; >100 movs fáciles | pp. 19, 23–25 | Literal en `pp. 19, 23–25` | OK |
| Activación descargada (calentamiento) | Pull-ups 3×5; Power pull-ups 4–6; Deadhangs 5×5–10 s; Kick starts 6/brazo; Jump to edge 6 saltos | pp. 26–27 | Literal en `pp. 26–27` | OK |
| 4 Posiciones de agarre | *Open hand*, *Pinch*, *Half crimp*, *Crimp* | pp. 46, 48 | Verificado visualmente en `p_0048.png` | OK |
| Reglas técnicas clave Cap. 1 | Lock-off técnico 1–3 s (p. 57); reposo 20–30 s (p. 60); pinching = *technique killer* (p. 61); *Fewer fingers* solo placa/vertical (p. 63); *T-rex* (p. 74); *Deadly Precision* 2 dedos (p. 81); *double dynos* final calentamiento (p. 84); *4 min/bloque* (p. 103); Trad/Alpino ≥30 min/largo (p. 104) | pp. 57–105 | Verificado literalmente (`half an hour` = 30 min en p. 104) | OK |
| Regla de descanso y `RIR ≤ 5` | Si respondes "sí" a "¿listo?", descansa 1–2 min más (p. 106); fuerza requiere `RIR ≤ 5` (p. 161); regla <30° dedos / >30° tren superior (p. 112) | pp. 106, 112, 161 | Literal en `pp. 106, 112, 161` | OK |
| Fuerza en Muro (Cap. 2A) | *Mouse Moves* 6–8 movs, 15 intentos, ≥3 m, 15–60°; *Themed* 5–6 movs, 15, ≥3 m; *4×4* 6–8 movs, 60 s/3–5 m, 16 intentos; *Feet on the Wall* ≥40°, 5–6 movs; *Campusing* ≥5 dominadas (p. 122), 4–8 movs, 9 intentos; *Compression* / *Pulling Through* 6–8 movs, 15 intentos | pp. 114–126 | Todos los bloques de parámetros verificados en `pp. 114–126` | OK |
| Posicionamiento y Potencia en Muro (Cap. 2B–2C) | *Fronting/Twisting/Gaston* 6–8 movs, 15 intentos, ≥3 m; *Locking Off* 4–8 movs (2–3 s), 15; *Turtle* 6–8, 10; *Marking* 4–6, 10, 60°–techo; *Hang On* 6–8 swings, 4–6 series; *On the Limit* 3–6, 10, ≥4 m; *American Style* 3–6, 15, ≥4 m; *Jump Start* 9/mano, 5 s/2 m; *Dynos Three/All Points/Kangaroo* 9, 10–20 s/2 m; *Monkey* 12, 1 m; *Go Big* 2–4, 9–12, 3 m; *Go Fast* 4–6, 9–12, 3 m (corte al bajar velocidad) | pp. 128–149 | Todos los bloques de parámetros verificados en `pp. 128–149` | OK |
| *Deadhangs* y Portátil (Cap. 2) | Unloading 70→35 kg (50%) (p. 152); *Torture* 30–40 s × 4–6, 2–3 m, none; *Repeaters 1* 7:3 × 7 × 4–5, 2–3 m; *Repeaters 2* 10:5 × 4 × 4, 3–5 m; *Max Weight* & *Shallow Edge* 10 s × 5, 3 m, 1–3 s margen (>13 s subir); *Short & Hard* 3–5 s × 6, 1 m, none; *Finger Curls* 8×3, 3 m, 1 RIR; *Jump to Edge* V1–V3: 2 s, 5 s, 6–8 reps | pp. 152–164 | Todos los bloques de parámetros verificados en `pp. 152–164` | OK |
| *Lock-Offs* y *Pull-Ups* (Cap. 2) | *2H Lock-Offs* 30 s × 4–6, 2 m, 2–3 s; *1H Torture* 15 s × 4/brazo, 2–3 m, none; *1H Max* 3–5 s × 6/brazo, 2–3 m, 0–1 s; *Jump to Lock-Off* 2 s × 6 × 3, 2–5 s/2 m, 1–3 s; *Regular* 8–12 × 3 (<3 RIR, progresar en 3×12); *Weighted* >85% 1RM / 0–1 RIR, 4×4; *Jerks* 3–6×4 (corte velocidad); *Negative* 2–8×3 (1–2 RIR, 1→2×/sem); *Archer* 4×4 (2 RIR); *Clap* 4–6×3 (corte velocidad); *1-Arm* 2×4/brazo (1 RIR); *Fingerboard PU* 4–6×3; *Offset PU* 4–8×3 (0–1 RIR) | pp. 165–181 | Todos los bloques verificados en `pp. 165–181` y `p_0166.png` | OK |
| *Campus Board* y *Front Lever* | *Strength:* `1-3-5` ×3/b (60 s, 3 m), `1-3-6` ×2/b (60 s), `1-2-3-4-5-6-7` ×3 (60 s); *Power:* `1 to max single` ×3/b, `double` ×6, `1-2-3-4-5-6` ×3 max speed (60 s / 3 m); prohibido en jóvenes sin crecimiento completo; *Front Lever* 5 niveles (`Quarter`→`Half`→`Tucked`→`One-legged`→`Full`), 5–15 s × 4, 2–3 m, none (subir en 15 s); *FL Pull-Up* 4–8 × 3, 3 m, 0–1 RIR | pp. 181–186 | Verificado en `pp. 181–186`, `p_0184.png` y `p_0185.png` | OK |
| Niños y Jóvenes (Cap. 3) | Calentamiento 30–35 min (≥20 min general); niños ≤11 niñas / ≤13 niños, jóvenes 12–18 / 14–18; inicio fuerza 5–6 años, bloque 15–20 min; *Hand Slap Push-Ups* 30 s; *Youth Deadhangs* 15–20 s, 3–5 s margen, 3–4 series, 2–3 m (revisión *Appendix* p. 241 manteniendo prohibición de campus); *Youth 1H Lock-Offs* ≤15 s, 3–5 s margen, 3–4 series, 2–3 m | pp. 190–243 | Literal en `pp. 190–191, 231–243` | OK |

---

## 3. Auditoría de Cobertura de Capítulos (`mapa.md` `[ACCIONABLE]` vs. Manual)

| Sección `[ACCIONABLE]` en `mapa.md` | Cobertura en `biblioteca/libros/book_03_climbing_bible_practical.md` | Estado |
|---|---|---|
| *The 10 Commandments* (pp. 17–18) | Bloque de Decisión §2 | Cubierto 100% |
| *Warming Up & Programme* (pp. 19–27) | Bloque 01 Parte A (7 protocolos) | Cubierto 100% |
| Cap. 1: *Footwork* (pp. 30–45) & *Grip Positions* (pp. 46–51) | Bloque 01 Partes B–C (14 fichas) | Cubierto 100% |
| Cap. 1: *Balance*, *Tension*, *Dynamics*, *Tricks*, *Combinations*, *Trad & Alpine* (pp. 52–105) | Bloque 02 (28 fichas) | Cubierto 100% |
| Cap. 2: *Strength*, *Positioning*, *Power Exercises* (pp. 106–149) | Bloque 03 (23 protocolos cuantificados) | Cubierto 100% |
| Cap. 2: *Deadhangs*, *Portable*, *Jump to Edge*, *Lock-Offs*, *Pull-Ups*, *Campus*, *Front Lever* (pp. 150–186) | Bloque 04 (26 protocolos cuantificados) | Cubierto 100% |
| Cap. 3: *Warm-Up*, *20 Climbing Games*, *11 Youth Technique*, *5 Traversing*, *Youth Strength + Appendix* (pp. 189–243) | Bloque 05 (42 fichas) | Cubierto 100% |

---

## 4. PNGs Renderizados y `[REVISAR MANUALMENTE - PÁG. X]`

- **PNGs renderizados e inspeccionados (4, en `work/book_03_climbing_bible_practical/pages/`):** `p_0048.png`, `p_0166.png`, `p_0184.png`, `p_0185.png`. Todos 100% legibles y verificados visualmente por `auditor-a`.
- **`[REVISAR MANUALMENTE - PÁG. X]` pendientes:** Ninguno (0).

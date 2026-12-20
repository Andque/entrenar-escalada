# Auditoría Anti-Alucinación y Fase 5b: *The Science of Climbing Training* (`book_04_science_of_climbing`)

- **Auditor independiente:** `auditor-a`
- **Autor del manual:** `book-04`
- **Archivo auditado:** `biblioteca/libros/book_04_science_of_climbing.md`
- **Estado final:** **APROBADO / VERIFICADO LIMPIO** (0 discrepancias)

---

## 1. Resumen Estadístico

| Métrica | Valor |
|---|---|
| Páginas PDF fuente (`raw_pages.json`) | 273 páginas (1-based) |
| Antes (`original_before.md`) | 33 líneas / 5,432 bytes |
| Después (`biblioteca/libros/book_04_science_of_climbing.md`) | 1,102 líneas / 158,303 bytes |
| Claves YAML obligatorias (`titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes`) | 6 / 6 presentes y verificadas |
| Bloques integrados sin truncamiento (`bloque_01..06.md`, `bloque_decision.md`) | 7 / 7 (0 líneas perdidas) |
| Tablas Markdown rotas | 0 |
| Fichas / protocolos estructurados (`###`) | 31 fichas de protocolo en Bloques 01–06 + Bloque de Decisión (17 tests/benchmarks, arquitectura de 3 modelos + Tapering + Desentrenamiento, 28 reglas `SI->HACER`, 22 errores/prohibiciones) |
| PNGs renderizados e inspeccionados visualmente | 18 PNGs (`work/book_04_science_of_climbing/pages/`) |
| Discrepancias encontradas → resueltas | 0 → 0 (aprobado en 1.ª pasada) |
| Marcas `[REVISAR MANUALMENTE - PÁG. X]` pendientes | 0 |

---

## 2. Tabla de Verificación Cruzada de Cifras y Protocolos Clave

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Metadatos editoriales | 1.ª ed. inglesa 2023, Vertebrate Publishing, ISBN 978-1-83981-182-1 / 978-1-83981-183-8 (orig. Desnivel 2020) | p. 6 | Literal en `p. 6` | OK |
| VL20 vs. VL40 y fallo muscular | VL20 (~mitad de reps) = mismas ganancias fuerza que VL40 sin conversión IIx→IIa, menor cortisol/CK/HRV | p. 31, 130 | Literal en `pp. 31, 130` | OK |
| Inhibición autogénica / estiramiento estático >8 s | Estiramiento >8 s: -17.3% mano estirada / -10.8% opuesta (Jelmini, 15 min) hasta -30% rendimiento 15–60 min; 0% prevención | pp. 42, 54–55 | `"17.3 per cent... 10.8 per cent... 15 minutes"`, `"longer than eight seconds... 30 per cent... up to an hour"` | OK |
| Movilidad no inhibitoria y PNF | *Flossing* ≤2 min (p. 47); isométricos 70% 1RM reducen dolor 45 min (p. 48); vibración local 100 Hz 3×/sem × 8 sem (p. 49); PNF CR (10–15 s iso → 15–20 s) y CRAC (+6–10 s antag.), 2–4 ciclos (p. 224) | pp. 47–49, 224 | Literal en `pp. 47–49, 224` | OK |
| Curva *stress-strain* tendón vs. ligamento | Tendón ~7% deformación (0.5% elastina, 0.5% mucopolisacáridos, 9% agua) vs. ligamento ~70% | p. 74 | Verificado visualmente en `p_0074.png` | OK |
| Fisiología y benchmarks Cap. 7 | Lactato 5–7 mmol/L (p. 90); +14% lastre 3 s élite; RFD200ms +36.73% bloqueros (p. 94); FTI = `0.4 × s × N` (1.200/2.880/6.000 N·s, pp. 95–96); reoxigenación +83% élite (p. 98); economía -20%/-11% (p. 99) | pp. 90–99 | Literal en `pp. 90, 94–96, 98–99` | OK |
| PAP | Avanzados; >85% 1RM o regleta/lastre máx; 1–5 series (3 min); ≤3–4 reps o ≤3 s iso; 7–12 min descanso activo | pp. 118–119 | Literal en `pp. 118–119` | OK |
| Multipresa (Prerrequisitos, Test 14 mm, MAW→MED, López-Rivera & Hörst) | 14 mm: 0–30 s Bajo / 30–50 s Medio / 50+ s Alto (p. 123); exclusión `<2 años`, `<16 años`, >15 s en 24 mm / <35 s en 20 mm / <10 s en 10 mm (`p_0126.png`); MAW 4 sem (18 mm 10 s) → 2 sem → MED 4 sem (p. 124); López-Rivera 3–5 × 5–15 s (EL 1–5) / 3–5 m; Hörst 2×5×10 s (13 s) y 2×5×12 s (15 s) / 3 m / 5 m (p. 125–126) | pp. 123–127 | Verificado en `p_0126.png` y texto `pp. 123–127` | OK |
| Dominadas VBT, Brzycki, Excéntricas, 1 Brazo, Lock-offs, Recuperación | Tabla MPV 50–100% (1.11→0.21 m/s, `p_0129.png`), corte 15–20% MPV; Brzycki 7–10 reps (99%); excéntricas 4–5×1–6 @ 100–140% (3–9 s, 3–5 m); 1 brazo: 20 dominadas o 1–3 con +65% PC; Lock-offs RM (5×2×3–6 s @ 100%) y Fatiga (3–5×1×12–20 s @ 60–90%); PCr 84% 2m / 89% 4m / 97% 8m; SNC 24–48 h; multipresa 2×/sem 48–72 h | pp. 128–137 | Verificado en `p_0129.png` y texto `pp. 130–137` | OK |
| RFD Levernier & Laffaye y Campus Board | 1 brazo 120° en 6–25 mm (6 s fallo), 2×6×4–6 s, 3 m, 3×/sem × 4 sem → +32% open / +27.5% half / +28% full (`p_0138.png`, `p_0139.png`); Campus: ≥ dominadas = listones, corte 15–20% vel, 3–5 m / 7–10 m post, ≥24 h | pp. 138–155 | Verificado en `p_0138.png`, `p_0139.png` y texto `pp. 139–155` | OK |
| Resistencia Local, BFR y Repeaters | Óptimo 10–25% MVC (1–2/5), oclusión 30% / total 50–70%; volúmenes 8–12 / 15–30 / >40 / ≥60 min; BFR >120 mmHg, 20–40%, ≥15 movs, 3–5 series, 30–60 s, 10–15 min, 2–3×/sem (+62% Counts; efectos adversos 13.1/1.3/0.3/0.06%); Precondicionamiento 7 d × 4×5 m @ 220 mmHg (72 h después: +33%/+43%); 8 sem 11 mm: MaxHangs +34.1% / IntHangs +45% / Mix +1%; López-Rivera 3–5×4–5×10:5/1 m, Anderson 9×6×10:5 o 7:3/3 m (70 h), Hörst 2–5×3×7:53/5 m (≥14 mm, 9–9.5/10) | pp. 161–172 | Literal en `pp. 161–172` | OK |
| Acondicionamiento, Espalda del Escalador y Prevención | Reparto Hörst 70/25/5, 60/35/5, 35/60/5 (p. 172); pérdida vel 15–25%, EL 8(16)–1–3(2–4), 60–90% 1RM (p. 174); planchas ≤12–15 s (p. 188); sentadilla tibia 30–35°, rodillas 7/9 cm, +1.000% carga lumbar, alza 2 cm (p. 198); poleas ≥100 movs, +62–76% grosor / +21% tendón en 15 años (p. 215); tabla 10 hipertónicos vs. 11 inhibidos (`p_0217.png`); epicondilitis lateral ≥2 ej., 3×/sem, 4–6 s exc., 70–80% 1RM (p. 218) | pp. 172–218 | Verificado en `p_0217.png` y texto `pp. 172–174, 188, 198, 215, 218` | OK |
| Cardio ($VO_{2\max}$, HIIT, SIT, Couceiro) | $VO_{2\max}$ 54.8±5 ml/kg/min; HIIT >2 min, >15 min, >90% FCmáx, 4–12 sem (7×2/6 m y 10×2/1 m); Couceiro 65.8±7.5 kg (8.8±2.6%), 67.2±5.5 kg (9.9±4%), 51.6±4.5 kg (19.26±3.5%) + nota ed. p. 224; SIT 5/15/30 s ratio 1:8, 2–3 min | pp. 219–224 | Literal en `pp. 219–224` | OK |
| Interferencia, Tapering, ATR y Desentrenamiento | mTOR vs. AMPK (p. 231); Tapering 41–60% vol en 4 sem, +1.96% (pp. 238–239); ATR 6–9 sem (2–3 sem A/T/R), 6 microciclos (`p_0248.png`, `p_0249.png`); Desentrenamiento 6.5 d (+22% ins), 7 d (-39% gluc), 14 d (+86%/-75% LPL), 3 sem (-23% mito), 5 sem (-9.8% 1RM), 6 sem (~10% pot), tabla Costill lactato 4.2→9.7 y $HCO_3$ 21.2→16.3 (`p_0256.png`) | pp. 231–256 | Verificado en `p_0248.png`, `p_0249.png`, `p_0256.png` y texto `pp. 231, 238–239, 247, 255–256` | OK |

---

## 3. Auditoría de Cobertura de Capítulos (`mapa.md` `[ACCIONABLE]` vs. Manual)

| Capítulo `[ACCIONABLE]` en `mapa.md` | Cobertura en `biblioteca/libros/book_04_science_of_climbing.md` | Estado |
|---|---|---|
| Cap. 1–7 (reglas cuantitativas, movilidad Cap. 3, anatomía Cap. 4, fascia/GDS Cap. 5, bioenergética Cap. 6, benchmarks Cap. 7) | Glosario + Bloque 01 + Bloque 05 + Bloque de Decisión | Cubierto 100% |
| Cap. 8.1: Metas, Calentamiento, Core muro, PAP (pp. 102–119) | Bloque 01 | Cubierto 100% |
| Cap. 8.2: Fuerza Máxima Específica — Deadhangs, VBT/Dominadas, Lock-offs, Recuperación (pp. 120–136) | Bloque 02 | Cubierto 100% |
| Cap. 8.3: Potencia, RFD, Campus Board y Bloque Integrado (pp. 137–156) | Bloque 03 | Cubierto 100% |
| Cap. 8.4: Resistencia Local, BFR, Recuperación Activa y Repeaters (pp. 157–172) | Bloque 04 §1–§2 | Cubierto 100% |
| Cap. 8.5: Acondicionamiento Físico General — Tren Superior, Core, Tren Inferior (pp. 172–211) | Bloque 05 §1–§2 | Cubierto 100% |
| Cap. 8.6: Prevención de Lesiones, Espalda del Escalador, Cardio/HIIT/SIT, Movilidad/PNF (pp. 211–224) | Bloque 01 (PNF), Bloque 04 §3 (Cardio) y Bloque 05 §3 (Prevención) | Cubierto 100% |
| Cap. 9–11: Diseño de Sesiones, mTOR/AMPK, Periodización Lineal/Inversa/ATR, Tapering y Desentrenamiento (pp. 225–258) | Bloque 06 + Bloque de Decisión | Cubierto 100% |

---

## 4. PNGs Renderizados y `[REVISAR MANUALMENTE - PÁG. X]`

- **PNGs renderizados e inspeccionados (18, en `work/book_04_science_of_climbing/pages/`):** `p_0018.png`, `p_0019.png`, `p_0074.png`, `p_0092.png`, `p_0095.png`, `p_0096.png`, `p_0126.png`, `p_0129.png`, `p_0132.png`, `p_0138.png`, `p_0139.png`, `p_0217.png`, `p_0238.png`, `p_0240.png`, `p_0243.png`, `p_0248.png`, `p_0249.png`, `p_0256.png`.
- **`[REVISAR MANUALMENTE - PÁG. X]` pendientes:** Ninguno (0).

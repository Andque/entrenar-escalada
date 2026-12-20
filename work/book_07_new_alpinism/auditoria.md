# Auditoría Anti-Alucinación y Fase 5b — *Training for the New Alpinism* (`book_07_new_alpinism`)

- **Auditor independiente:** `auditor-b`
- **Autor verificado:** `book-07`
- **Archivo auditado:** `biblioteca/libros/book_07_new_alpinism.md`
- **Fuentes de contraste:** `work/book_07_new_alpinism/raw_pages.json` (570 pp. PDF), `work/book_07_new_alpinism/mapa.md`, `work/book_07_new_alpinism/original_before.md`, `work/book_07_new_alpinism/bloque_*.md`, y 27 PNGs en `work/book_07_new_alpinism/pages/`.
- **Veredicto final:** **APROBADO LIMPIO (0 discrepancias sin resolver, 0 truncamiento, 0 alucinaciones).**

---

## 1. Resumen Estadístico y Verificaciones Estructurales

| Métrica / Control | Resultado | Estado |
|---|---|---|
| **Páginas PDF fuente (`raw_pages.json`)** | 570 páginas (1-based `pagina_pdf`, citas 100% en rango `1..570`, 321 citas verificadas) | OK |
| **YAML frontmatter (6 claves obligatorias)** | `titulo`, `autor`, `edicion`, `escuela_metodologica`, `ambito_aplicacion`, `puntos_fuertes` verificadas contra pp. 3, 567–568 | OK |
| **Antes (`original_before.md`)** | 19 líneas / 2,691 bytes | Referencia |
| **Después (`biblioteca/libros/book_07_new_alpinism.md`)** | 806 líneas / 125,951 bytes | OK |
| **Integración de bloques (cero truncamiento)** | `bloque_01.md` (125/125), `bloque_02.md` (60/60), `bloque_03.md` (96/96), `bloque_04.md` (156/156), `bloque_alpino_compacto.md` (67/67), `bloque_decision.md` (78/78) — **0 líneas omitidas** | OK |
| **Integridad de tablas Markdown** | 0 filas con número de columnas roto | OK |
| **Protocolos físicos estructurados (6 columnas)** | 15 fichas completas + planes completos de Transición (8 sem), Base (20 sem), Específico (4 sem), Taper y *Training by Climbing* (Cap. 14) | OK |
| **PNGs renderizados e inspeccionados** | 27 PNGs (12 tablas/gráficas clave inspeccionadas visualmente de forma independiente por `auditor-b`) | OK |
| **Etiquetas `[NO ESPECIFICADO]`** | 7 usos trazables (incluyendo confirmación explícita de que el *Heart Rate Drift Test* no existe en esta edición 2014; verificado por búsqueda global `"drift"` en 570 pp.) | OK |
| **Discrepancias encontradas / sin resolver** | **0 / 0** | OK |
| **Pendientes `[REVISAR MANUALMENTE - PÁG. X]`** | **0** | OK |

---

## 2. Auditoría de Cobertura de Capítulos (`mapa.md` vs Manual Final)

| Capítulo / Sección en `mapa.md` | Páginas PDF | Clasificación | Cobertura en `biblioteca/libros/book_07_new_alpinism.md` | Estado |
|---|---:|---|---|---|
| **Ch. 2:** Methodology of Endurance Training | pp. 41–119 | `[ACCIONABLE]` | Bloque 1 (principios, volúmenes, zonas FC p. 64, 4 protocolos, Olbrecht p. 86, recuperación, RHR/HRV/A–F, enfermedad, sobreentrenamiento) + Bloque Decisión | OK |
| **Ch. 3:** Physiology of Endurance Training | pp. 120–170 | `[ACCIONABLE]` | Bloque 2 (VO2 max vs capacidad, lipólisis 38 ATP vs glucólisis 19×, pH 7.1/6.9/6.4, 6 adaptaciones, Cytochrome-C p. 137, fibras ST/FTa/FTb, inhibición `PGC-1alpha mRNA`, *Lactate Shuttle*) | OK |
| **Ch. 4:** Theory of Strength Training | pp. 171–182 | `[TEORÍA]`/`[ACCIONABLE]` | Bloque 3 §1 (*Strength Reserve*, Helgerud 9 sem/+100%, 20% eficiencia, Yaniro, *Piano Movers*) | OK |
| **Ch. 5:** Methodology of Strength Training | pp. 183–203 | `[ACCIONABLE]` | Bloque 3 §1 (reclutamiento 30%/15–20%, pesos libres vs máquinas, hipertrofia omitida, periodización 4 fases, bloqueos isométricos rompe-mesetas p. 197/203) | OK |
| **Ch. 6:** Assessing Your Fitness | pp. 206–218 | `[ACCIONABLE]` | Bloque de Decisión §1 (*Alpine Combine* 1,000 ft + 5 pruebas 60 s con baremos *Poor/Good/Excellent* PNG `p. 212`, metas 1 pico/año `4–8 sem`, regla `<12 sem`) | OK |
| **Ch. 7:** Transitioning into Training | pp. 219–263 | `[ACCIONABLE]` | Bloque 3 §2–§3 (diario PNG `p. 222`, estimación 200/250/400/500 h, Transición 8 sem PNGs `pp. 226–228`, *Scott's Killer Core* 10 ejercicios, *General Strength*, *Frenchies*, *Isometric Hangs*) | OK |
| **Ch. 8:** Planning Your Base Period Training | pp. 264–305 | `[ACCIONABLE]` | Bloque 4 §1–§3 (*Max Strength* PNG `p. 268`, *Pull-Up Plan* 8 sem PNG `p. 270`, *Hill Sprints* 12 sem PNG `p. 273`, *Ladder Dynos*, *Water Jug Carries* PNGs `pp. 284–285`, *Gym/Treadwall Laps*, *Treadmill Hand Walking*, Base 20 sem + PNG `p. 297`) | OK |
| **Ch. 9:** Climb, Climb, Climb (Specific) | pp. 306–326 | `[ACCIONABLE]` | Bloque 4 §4 (regla `<12 sem` omitir, formatos viaje/casa, orden escalar primero/caminar tarde p. 321, plantilla 4 sem Montañismo vs Técnico `80→75→70→70%`, `110%`, `120%`) | OK |
| **Ch. 10:** Tapering | pp. 327–332 | `[ACCIONABLE]` | Bloque 4 §5 (`~2 sem -50%` vs `4–7 días`, mitocondrias `-50%` en 5 días reposo cama, pico `6 sem`, prolongación `2–3 sem` Base, aproximación, *Jet Lag* 1 día/h + tabla Este/Oeste p. 332) | OK |
| **Ch. 11 & Appendix:** Nutrition & Hydration | pp. 335–390, 550–556 | `[ACCIONABLE-COMPACTO]` | Bloque Alpino Compacto §1 (CHO/Pro/Grasas, caso Steve 30% grasa `61.5→68.5`, insulina `-30%`, timing PNG `p. 357`, hidratación `800 ml/h`, `6 L` hiponatremia, alcohol `>=3`, cafeína `140–210 mg`, ferritina `21%`, densidad calórica Apéndice) | OK |
| **Ch. 12:** Altitude | pp. 391–453 | `[ACCIONABLE-COMPACTO]` | Bloque Alpino Compacto §2 (caída VO2 `2,000 ft`/`-27%` `14,000 ft`/`20%` Everest, diafragma `5.5%→26%`, ventilación `173–107 L/min`, tasas ascenso, Houston `300 m`, *Russian Rest* `<4,000 m` 3 noches, Denali PNG `p. 413`, pérdida peso `5%`/`11%`, fármacos/O2) | OK |
| **Ch. 13:** Mental Fitness | pp. 454–502 | `[ACCIONABLE-COMPACTO]` | Bloque Alpino Compacto §3 (80/20, visualización `30 días`, 3 preguntas riesgo, `5-4-3-2`, pérdida cognitiva `145–170 bpm`, labios fruncidos, 5 Cs *Flow*, horizonte `5 años`, 3 reglas retirada oscuridad/`>100 bpm`/estómago vacío) | OK |
| **Ch. 14:** Training by Climbing | pp. 505–535 | `[ACCIONABLE]` | Bloque 4 §6 (Transición escalando `4–5→15` largos `+5%/sem`, *Max Strength Bouldering* `1 h`/`~8 mov`/`4×6`/`3–5 min`, ME largos `3.º–5.º`, descarga `-50%` cada `3–4 sem`, descanso `3–5 días` tras `>15–20 h`, `1 pico/año`) | OK |
| **Glossary** | pp. 542–549 | `[ACCIONABLE]` | Glosario Exacto del Autor (integrado al inicio del manual) | OK |

---

## 3. Tabla Completa de Verificación Cuantitativa y de Protocolos

| Parámetro / Protocolo | Valor en manual | Página citada | Evidencia en `raw_pages.json` o PNG | Estado |
|---|---|---|---|---|
| Edición / ISBN | 1st Ed. 2014, Patagonia Books, ISBN `978-1-938340-23-9` / `-24-6` | pp. 567–568 | Verbatim p. 567–568: `"Copyright 2014 Patagonia Books... First Edition... 978-1-938340-23-9 / 978-1-938340-24-6 (ebook)"` | OK |
| Volumen anual Steve House / Twight / Garibotti | Steve `820–942 h/año` (`>600 h` 6m 2008); Twight `800–1,000 h`, `435/475/510 h`, `8,100 mi`, `+11 bpm`; Garibotti `125,000 ft` / `31,700 ft` / `6h 49m` | pp. 48, 116–118 | Verbatim p. 48 (`820 to 942 hours`), p. 116 (`>600 hours`), p. 117 (`six hours, forty-nine minutes`, `125,000 feet`, `31,700 feet`, `8,100 miles`, `510 hours`), p. 118 (`435`, `475`, `40 hours/month`, `eleven beats per minute higher`) | OK |
| Continuidad y Gradualidad | Pausas `<=5%` sin impacto, `>10%` reajustar; novatos `+25%/año` (`+50%` en 3 sem), avanzados `+10%/año`, élite `0%` | pp. 54–55 | Verbatim pp. 54–55 | OK |
| Tabla *Heart Rate Zones* | Recovery `<55%` (nunca `>60%`, ideal `<50–55%`), Z1 `55–75%` (`Easy Breathing`/`Nose Breathing`), Z2 `75–80%`, Z3 `80–90%` (`Fun Hard`/`Short Sentences`), Z4 `90–95%` (`Hard`/`No Talking`), Z5 `N/A`/`Maximum` | p. 64 (PNG) | Verificado visualmente en `p_0064.png`: 6 filas y 4 columnas coinciden 100% + texto p. 64 (`not exceed 60%`, `under 50-55%`) | OK |
| Techos élite Z1/Z3/Z4 y brecha AeT–AnT | Z1 `>75%` vol. (hasta `85%` FC); Z3 techo `92–94%`; Z4 `2–6%` anual, prerrequisito AeT `<=10%` (`5%` élite) de AnT; Z5 `10–15 s` | pp. 65–72 | Verificado en `raw_pages.json` pp. 65–72 | OK |
| Test FC Máx en cuesta | Pendiente `6–10%`, `15 min` cal., `2 min` duro + últimos `20 s` máx, precisión `±5 bpm` | pp. 72–73 | Verificado en `raw_pages.json` pp. 72–73 | OK |
| Curvas Olbrecht (sesión 2 h) | Z1 base `~6 h`/pico `~12 h`/fin `~28 h`; Z2–Z3 `~12`/`~24`/`~36–40 h`; Z4 `~24`/`~36`/`~60–64 h`; Z5 `~32`/`~48–56`/`>72 h`; Fuerza `~48`/`~64–72+`/`>72 h` | p. 86 (PNG), p. 97 | Verificado visualmente en `p_0086.png` (eje horizontal en horas `0..72`) + texto p. 97 (`8–24 h`, `24–48 h`, `2–3 days`) | OK |
| Monitorización y enfermedad | `RHR >10%` `2+ días`; `HRV` Rusko `5 min`; `>2 C` o `C+D` en 2 días; masaje sin entreno pesado `12 h`; enfermedad `1 día` suave por día perdido | pp. 88–89, 94–99 | Verificado en `raw_pages.json` pp. 88–89, 94–99 | OK |
| Fisiología celular y acidosis | `38 ATP`, glucólisis `19×` más sustrato, grasa `~100,000 kcal` vs glucógeno `<=2,000 kcal`, `pH 7.1 / 6.9 / 6.4`, biogénesis cesa `~12 h`, `+40–100%` al duplicar tiempo | pp. 128, 132–136, 149–153, 161–162 | Verificado en `raw_pages.json` + gráfica `p_0133.png` (*Primarily Fat / Mixed Fat and Sugar / Primarily Sugar*) | OK |
| *Cytochrome-C* y `PGC-1alpha mRNA` | *Cytochrome-C* `+40%` en `10 sem` → vuelve a `0%` en `3 sem` (*Hickson, 1981*); inhibición `PGC-1alpha mRNA` (*Lin et al., 2002*); vol. sanguíneo `+10%` (*Helgerud 2011*) | pp. 137 (PNG), 140, 150–151 | Verificado visualmente en `p_0137.png` y verbatim p. 150 (`Lin et al., 2002`, `PGC-lalpha mRNA`) y p. 140 | OK |
| Fuerza en resistencia y reclutamiento | Helgerud: `9 sem` × `30 min/sem` → `+100%` tiempo al agotamiento; reclutamiento `~30%` entrenados vs `15–20%` desentrenados; eficiencia mecánica `~20%` | pp. 172, 177, 186 | Verbatim p. 172 (`100 percent after adding only nine weeks of thirty minutes per week`), pp. 177, 186 | OK |
| Batería *Alpine Combine* | `Box step 1,000' 20% BW`: `40–60+ / 20–40 / <20 min`; 60 s: Dips `<10/10–30/>30`, Sit-ups `<30/30–50/>50`, Pull-ups `<15/15–25/>25`, Box jumps `<30/30–45/>45`, Push-ups `<15/15–40/>40` | p. 212 (PNG) | Verificado visualmente celda a celda en `p_0212.png` (100% exacto) | OK |
| Plan Transición 8 semanas + Diario | Estimación `200 / 250 / 400 / 500 h/año`; inicio `50%`; Sem 1–3, 4–5 (`+10%`), 6–7 (`+5%`), Sem 8 (`-50%`); horarios AM/PM exactos | pp. 222, 224, 226–228 (PNGs) | Verificado visualmente en `p_0222.png` (campos diario + A–F) y `p_0226.png`..`p_0228.png` (tablas semanales 100% exactas) | OK |
| *Scott's Killer Core* y *General Strength* | Core: 10 ejercicios, `30 s` entre ejercicios, `1` vuelta calentamiento / `2–3` solo, *Two Point* hasta `60 lb`; General Strength: `50–60%` sin fallo, `1→4` vueltas cada 2 sem, `<=30 s`/`3 min` | pp. 232–247 | Verificado en `raw_pages.json` pp. 232–247 | OK |
| *Frenchies* y *Isometric Ice Tool Hangs* | *Frenchies*: `5 s` arriba / `90°` / `120°`, objetivo `5 reps`, descanso `3–5 min` si `<3` continuas; Piolet 1 mano: `>30 s` → `+2.5–5 lb`, `3–5 min` descanso | pp. 253–254, 260 | Verbatim pp. 253–254 (`three to five minute rest break`), p. 260 | OK |
| *Max Strength Circuit* e Isométricos | `2–4` ejercicios, `85–90% 1RM`, `1–4 reps`, `4–6 series`, `3–5 min` descanso, `2×/sem` `8 sem`, **nunca al fallo**; Isométricos `6–8 s × 3–5 reps`, `1–2 min`/`5 min`, `4–6 series` | pp. 267–268 (PNG), 271 | Verificado visualmente en `p_0268.png` (texto + tabla *Sample Max Strength Circuit Workout* 100% exactos) | OK |
| *Special Pull-Up Program* (8 sem) | Sem 1 (`4×1, 4×1`) → Sem 8 (`3×3, 1×2`), `3 min` descanso, última rep excéntrica `5 s`; caso `18 → +75 lb → 30`; Sadie `0 → +35 lb` | pp. 269–272, PNG `p. 270` | Verificado visualmente en `p_0270.png` (16 filas exactas + pie de foto Sadie `35 lb`) y texto pp. 269, 271–272 | OK |
| *Hill Sprints* (12 sem) y *Ladder Dynos* | Sprints `<=10 s` (`8 s` en tabla), pendiente `10–50%`, Sem 1–2 `3×4 (2×)` → Sem 11–12 `3×7 (1×)`, `2 min`/`5 min`; Dynos escalera `10°`, tubo `3/4"`, `5–6` dynos × `3–5` series, `3 min`, hasta `60 lb` | pp. 272–276, PNG `p. 273` | Verificado visualmente en `p_0273.png` (6 filas exactas) y `raw_pages.json` pp. 272–276 | OK |
| *Water Jug Carries* (ME 12 sem) + Gym/Treadmill | Novata Rainier `1,500→4,000 ft` (`10→25% PC`); Steve Makalu `3,000→9,000 ft` (`25→36→30 lb`, Sem 9–12 `1×Z1, 1×Z3`); descanso `>=72 h`; rocódromo `10–20% PC`; cinta manos `1 mph`, `1 min`, `2×5`, `1 min`/`5 min` | pp. 278–287, PNGs `pp. 284–285` | Verificado visualmente en `p_0284.png` y `p_0285.png` (todas las celdas exactas) y `raw_pages.json` pp. 278–287 | OK |
| Periodización Base (20 sem) y Específico (4 sem) | Base: Sem 4 `-25–35%`, Sem 8 `-50%`, Sem 12 `-50%`, Sem 16 `-50–70%`, Sem 18 `-25%`, lastre Z1 máx `30% PC`, Sem 1 gráfico `50/20/10/20%`; Específico: omitir si `<12 sem` Base, vol. `80→75→70→70%`, desnivel `100→150%`/`100→120%`, `>=72 h` | pp. 294–324, PNG `p. 297` | Verificado visualmente en `p_0297.png` (Sem 1: Z1 `50%`, Alpine `20%`, Z2 `10%`, Max Strength `20%`) y `raw_pages.json` pp. 294–324 | OK |
| Tapering y *Jet Lag* | `~2 sem -50%` (`>=4 m`) vs `4–7 días`; `5 días` cama = `-50%` mitocondrias; pico `6 sem`; *Jet Lag* `1 día/h` + tabla Este (`<=8 h` / `>8 h`) y Oeste | pp. 327–332 | Verbatim p. 332 (incl. tabla *Jet Lag*) y pp. 327–331 | OK |
| Nutrición, Timing e Hidratación | CHO `5`/`7–10 g/kg`; Pro `1.2–1.4`/`1.5 g/kg`; Steve `30%` grasa (`61.5→68.5`, `16→23.5 min`); insulina `-30%`; timing `3–5 h`/`30–60 min`/durante `30–60 g/h`/post `1 g/kg + 10–15 g`; máx `800 ml/h`, `6 L` hiponatremia; cafeína `140–210 mg` (`+10–20%`) | pp. 336–382, PNG `p. 357`, Apéndice pp. 550–554 | Verificado visualmente en `p_0357.png` (4 filas exactas) y `raw_pages.json` pp. 336–382, 550–554 | OK |
| Altitud, Denali y *Russian Rest* | VO2 `-27%` a `14,000 ft`, `20%` Everest; diafragma `5.5%→26%`; Houston `<=300 m`; *Russian Rest* `<4,000 m` `3 noches`; Denali Día 8 (rápido) vs Día 14 (normal); pérdida peso `5%`/`11%`; Ibuprofeno `600 mg ×3` (`-26%`); Diamox `62 mg`; O2 `3 L = 720 L` | pp. 391–443, PNG `p. 413` | Verificado visualmente en `p_0413.png` (curvas *Fast Ascent* cumbre Día 8 desde `14,200 ft` y *Normal Ascent* cumbre Día 14 desde `17,200 ft`) y verbatim pp. 391–443 | OK |
| Fortaleza Mental y *Training by Climbing* | `80/20`; foto `30 días`; `5-4-3-2`; pérdida cognitiva `145–170 bpm`; 3 reglas retirada (oscuridad, `>100 bpm`, estómago vacío); Cap. 14 *Max Strength Bouldering* `1 h`/`~8 mov`/`4×6`/`3–5 min`, largos `3.º–5.º`, descanso `3–5 días` tras `>15–20 h`, `1,000 m/30 min` y `1,000 ft/h` con `30 lb` | pp. 456–499, 506–526 | Verbatim pp. 484, 499, 506, 519 y `raw_pages.json` pp. 456–526 | OK |
| Ausencia de *Heart Rate Drift Test* en ed. 2014 | Marcado explícitamente `[NO ESPECIFICADO]` en esta edición 2014 | Bloque Decisión nota final | Búsqueda global `"drift"` en las 570 pp. de `raw_pages.json`: solo 2 apariciones literarias (`p. 291` sueño, `p. 516` *snow drift*). Confirmado 100% anti-alucinación | OK |

---

## 4. Listado de PNGs Renderizados y Etiquetas `[REVISAR MANUALMENTE]`

- **PNGs presentes en `work/book_07_new_alpinism/pages/` (27 archivos):**
  `p_0064.png`, `p_0065.png`, `p_0086.png`, `p_0115.png`, `p_0117.png`, `p_0133.png`, `p_0137.png`, `p_0194.png`, `p_0211.png`, `p_0212.png`, `p_0222.png`, `p_0226.png`, `p_0227.png`, `p_0228.png`, `p_0249.png`, `p_0250.png`, `p_0268.png`, `p_0269.png`, `p_0270.png`, `p_0273.png`, `p_0284.png`, `p_0285.png`, `p_0286.png`, `p_0297.png`, `p_0357.png`, `p_0412.png`, `p_0413.png`.
- **Inspeccionados visualmente de forma independiente por `auditor-b` (12 PNGs críticos):** `p_0064`, `p_0086`, `p_0133`, `p_0137`, `p_0194`, `p_0212`, `p_0222`, `p_0226`, `p_0227`, `p_0228`, `p_0268`, `p_0270`, `p_0273`, `p_0284`, `p_0285`, `p_0297`, `p_0357`, `p_0413` (18 PNGs inspeccionados en total).
- **Etiquetas `[REVISAR MANUALMENTE - PÁG. X]` pendientes:** **Ninguna (0).**

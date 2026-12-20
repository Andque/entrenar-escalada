# Álex — M2 Ajustado (Brote Codo 3/10 Sin Retorno 24h en W8 / W20): Rehab Excéntrica 3×/sem y Retorno <=85%

- **Plan ID:** `plan_alex_m2_post_elbow` | **Perfil:** `profile_alex_7b` | **Inicio:** `2026-04-13` | **Duración:** 12 semanas
- **Modelo de Periodización:** DUP Temporada de Roca (Ondulante Diaria + Transición MAW→MED) (`dup_rock_season`)
- **Nivel / Disciplina:** `advanced` / `sport_lead`

## Justificación Metodológica
Adaptación de M2 a los resultados reales de M1: dedos consolidados en 131% PC (desbloquea transición MAW->MED mediante min_edge_hang, book_04 p. 124, rotando tras ~10 sesiones a long_max_hangs_20s, book_02 p. 146) y diagnóstico de pirámide 1-2-4-8 mostrando onsight_mental_gap=4 + debilidad en overhang/dynamic. Abre con semana de ajuste (~0.78x, book_04 p. 249) e implementa DUP genuino (book_05 pp. 454, 459, 470): Lunes recuperación post-roca (Gym mantenimiento + PNF, 0 desgaste de piel), Martes fresco MED + desplome/dinámica, Miércoles descanso completo, Jueves onsight/mental + ARC ligero o PE controlado sin quemar piel 48h antes de la roca del sábado.

## Restricciones de Seguridad y Carga Externa
- DUP L-M-J con Miércoles DESCANSO COMPLETO y Lunes SIN escalada (48h recuperación de piel/dedos post-roca domingo + PNF día aparte).
- Jueves sin highTendonLoad y presas no abrasivas + Viernes descanso completo -> 48h de frescura y piel intacta antes del sábado en roca.
- Rotación de estímulo de dedos tras ~10 sesiones acumuladas (MAW M1 -> MED W1-W7 -> Long Max Hangs 20s W9-W10, book_02 p. 146).
- Tope PE <=2 semanas lácticas pico (W9-W10), anti-desentrenamiento finger_max <=14 d y aeróbico >=20 min cada semana.
- Tapering progresivo W11 (-46%) > W12 (-61%) con 0 pesas pesadas (book_04 pp. 237-239).
- REHAB CODO ACTIVO DESDE W8 (elbowPain=3/10, painBackToBaseline24h=false): eliminados board, hangboard, pull_max e intervalos alto pump en W8-W12; prescrito elbow_eccentric_rehab 3×/sem ininterrumpido W8-W12 (continuar >=6-12 sem) + retorno vertical <=85% en W10 + taper monótono W11>W12.
- **Carga externa:** Temporada de roca sáb/dom: terminar el Día 1 con reserva, aplicar recarga líquida 4:1 CHO:PRO en <=30 min y limar/hidratar piel tras escalar (book_05 pp. 531, 540; book_01 pp. 423-427).
- **Carga externa:** Bici commuting (3h/sem Z1): mantener cadencia ágil Z1; si se realiza esquí de primavera o aproximación larga (>4h) el domingo, reducir intensidad del gym del lunes a movilidad_recovery.

## Mesociclos

### 1. M2.1 — Transición (W1) + DUP Roca: MED y Técnica Desplome/Onsight (W1–W4 · `base_aerobic_skill`)
- **Foco:** Semana 1 de ajuste (~0.78x, book_04 p. 249), inicio MED (regleta mínima) y cierre de brecha onsight (gap=4).
- **Descripción:** Arranca con semana de ajuste/transición (W1, ~0.78x volumen) tras el pico de M1. Instala estructura DUP de temporada de roca (book_05 pp. 454, 459, 470): Lunes recuperación post-roca (Gym VL20 suave + PNF, 0 piel), Martes fresco MED (12-14mm, aprovechando 131% PC de M1) + potencia en desplome/dinámica, Miércoles descanso completo, y Jueves tácticas a vista + mental + ARC ligero/PE controlado preservando piel 48h antes del sábado.
- **Fuentes:** `book_04_science_of_climbing` (p. 124, 249); `book_05_training_for_climbing` (p. 454, 459, 470); `book_08_self_coached_climber` (p. 295-298, 304-306)

### 2. M2.2 — DUP Potencia: MED y Desplome (W5-W7, Pre-Brote Codo) (W5–W7 · `max_strength`)
- **Foco:** Consolidación MED en regleta 10-12mm, transferencia a desplome/dinámica y mantenimiento PE/aeróbico sin quemar roca.
- **Descripción:** Bloque DUP de fuerza específica y estilo débil (ritmo 3:1 con W8 descarga). Completa el bloque MED (sesiones 4-6 de MED, acumulando ~10 sesiones de max hangs desde M1 antes de rotar estímulo), ataca explicitamente desplome (>40°) y movimientos dinámicos (one-arm lunging / arcos internos) y sostiene mantenimiento PE + aeróbico + práctica progresiva de caídas.
- **Fuentes:** `book_04_science_of_climbing` (p. 124-125); `book_02_beastmaking` (p. 146, 231); `book_06_rock_warriors_way` (p. 210-280, 399-400)

### 3. M2.3 — Rehabilitación de Codo (Excéntrico Lento 3×/sem) y Retorno Progresivo <=85% (W8-W10) (W8–W10 · `rehab_foundation`)
- **Foco:** Cese inmediato de tracción pesada/board/hangboard/alto pump; carga excéntrica lenta 3×/sem y retorno técnico vertical <=85%.
- **Descripción:** Activado tras brote de codo en W8 (elbowPain=3/10, painBackToBaseline24h=false -> regla 24h, book_01 p. 534). Elimina por completo dominadas lastradas, bloqueos agudos, system board, multipresa e intervalos lácticos de alto pump. Prescribe protocolo elbow_eccentric_rehab (excéntrico lento 4-6s, 3x6-8, book_01 p. 555; book_04 p. 218) 3x/sem de forma ininterrumpida en W8-W12 (con indicación de prolongar hasta completar >=6-12 semanas de remodelado tendinoso) y progresión de retorno en vertical <=85% de carga pico en W10.
- **Fuentes:** `book_01_climbing_bible_technical` (p. 534, 549-560); `book_04_science_of_climbing` (p. 213-218); `book_05_training_for_climbing` (p. 579-585)

### 4. M2.4 — Tapering Protegido de Codo (W11-W12, 0 Pesas, Excéntrico 3×/sem) (W11–W12 · `peak_taper`)
- **Foco:** Tapering monótono W11 > W12 (-47% -> -60%), manteniendo elbow_eccentric_rehab 3×/sem y escalada vertical/técnica sin dolor.
- **Descripción:** Conserva tapering progresivo real (W11 > W12) sin abandonar la ventana terapéutica mínima de 6-12 semanas del tendón epicondíleo (elbow_eccentric_rehab 3x/sem continuo). Cero pesas pesadas, cero board/hangboard y foco en vías verticales/técnicas sin bloqueos agudos.
- **Fuentes:** `book_04_science_of_climbing` (p. 218, 237-239); `book_01_climbing_bible_technical` (p. 555, 597-599)

## Historial de Adaptaciones en Vivo

- **`ELBOW_PAIN_3_24H_RULE_W20`** (W[8, 9, 10, 11, 12]): Ajuste clínico por brote leve de codo en M2 Semana 8 / W20 (elbowPain=3/10, painBackToBaseline24h=false): (1) retirados inmediatamente tracción pesada (pull_max), system board, hangboard e intervalos de alto pump en W8-W12; (2) reestructuradas W8-W10 en mesociclo rehab_foundation (W8 descarga calma, W9 consolidación vertical, W10 rampa de retorno <=85% de carga pico); (3) prescrito elbow_eccentric_rehab 3×/sem de forma continua en W8-W12 (5 sem en plan + continuidad obligatoria hasta completar >=6-12 sem de remodelado tendinoso) junto a antagonist_wrist_forearm; (4) preservado tapering progresivo monótono W11 (-47%) > W12 (-60%) sin pesas pesadas.

## Microciclos y Sesiones

### Semana 1 — `meso_m2_1` | Carga objetivo: **1493** sRPE | Vol: `0.78×`
- **Foco:** Transición/Ajuste M2 (~0.78x) + Inicio MED 14mm + Onsight/ARC
  - **Lunes (D1) — Transición W1: Recuperación Post-Roca, Anillas Suaves y PNF** (`strength_conditioning`, 80 min, RPE 5.5, sRPE 440)
    - `general_strength_bodyweight_rings` (20 min): Activación general moderada en anillas post-roca, sin fatigar tracción pre-MED
    - `core_climbing_tension` (15 min): Core anti-extensión limpio
    - `antagonist_wrist_forearm` (15 min): Antagonistas muñeca/codo
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF hombros/torácica en día sin escalada
    - `mobility_hip_dynamic_static` (15 min): Movilidad cadera
  - **Martes (D2) — Transición W1: Inicio MED 14mm + Dinámica con Pies y Desplome** (`climbing`, 90 min, RPE 6.5, sRPE 585 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos
    - `min_edge_hang` (20 min): Transición MAW->MED (familiarización): 3x10s en 14 mm PC (margen EL 4s, 3 min desc, book_04 p. 124)
    - `one_arm_lunging_feet_on` (20 min): Coordinación dinámica controlada con pies (ataca debilidad dynamic de pirámide)
    - `wall_core_tension_drills` (15 min): Tensión de pies en desplome 35-40°
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave post-sesión + SMR
  - **Jueves (D4) — Transición W1: Táctica Onsight + Visualización + ARC Ligero Pre-Roca** (`climbing`, 85 min, RPE 5.5, sRPE 468)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs suaves
    - `drill_redpoint_onsight_tactics` (20 min): Cerrar brecha onsight (gap=4): lectura 2 min en suelo + 2 vías 6b+-6c a vista
    - `mental_visualization_dual_mode` (15 min): Visualización previa + chequeo respiración en reposos
    - `arc_aerobic_cap` (25 min): ARC ligero >=25 min (RPE 5.0), cero desgaste de piel 48h antes del sábado
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave

### Semana 2 — `meso_m2_1` | Carga objetivo: **1972** sRPE | Vol: `0.94×`
- **Foco:** DUP Roca: MED 12mm + Board Desplome 40° + Onsight/Caídas
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W2)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_weights` (20 min): Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes Fresco: MED 12mm + Desplome Board 40° (W2)** (`climbing`, 107 min, RPE 7.5, sRPE 802 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos + aproximación en regleta
    - `min_edge_hang` (22 min): MED sesión 2: 4x10s en 12 mm PC (half-crimp/open-hand, EL 3s, 3 min desc)
    - `board_hard_session` (35 min): System Board 40° (ataca debilidad overhang): 6-8 bloques cortos explosivos 6B-6C, 3-4 min desc
    - `wall_core_tension_drills` (15 min): Core específico en desplome >45° (pies romos, diagonal, tensión corporal)
    - `flexibility_forearm_posterior` (15 min): Estiramiento estático suave post-sesión + SMR
  - **Jueves (D4) — DUP Jueves Pre-Roca: Onsight + Mental Compromiso + ARC Ligero (W2)** (`climbing`, 100 min, RPE 6.0, sRPE 600)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fluidos
    - `drill_redpoint_onsight_tactics` (25 min): Atacar onsight_mental_gap=4: 3 vías a vista (6c-7a) con lectura rápida y ritmo decidido
    - `mental_progressive_falling` (20 min): Compromiso y caídas progresivas controladas (>3ª chapa, sin repisas) para reducir duda a vista
    - `arc_aerobic_cap` (25 min): ARC ligero-moderado 25 min (RPE 5.5) en presas amables preservando piel para sábado
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR

### Semana 3 — `meso_m2_1` | Carga objetivo: **2067** sRPE | Vol: `1.0×`
- **Foco:** DUP Roca: MED 12mm (5x10s) + Dinámica + Mantenimiento PE
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W3)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_weights` (20 min): Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes Fresco: MED 12mm + Dinámica en Desplome (W3)** (`climbing`, 104 min, RPE 8.0, sRPE 832 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos + aproximación en regleta
    - `min_edge_hang` (24 min): MED sesión 3: 5x10s en 12 mm PC (EL 3s, 3 min desc, ±15° estricto)
    - `one_arm_lunging_feet_on` (30 min): Lanzamientos reactivos a un brazo con pies + deadpoints en desplome (ataca debilidad dynamic/overhang)
    - `wall_core_tension_drills` (15 min): Core específico en desplome >45° (pies romos, diagonal, tensión corporal)
    - `flexibility_forearm_posterior` (15 min): Estiramiento estático suave post-sesión + SMR
  - **Jueves (D4) — DUP Jueves: Dinámica + Mantenimiento PE Controlado + ARC (W3)** (`climbing`, 95 min, RPE 7.0, sRPE 665)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs progresivos
    - `drill_inward_arcs_dynos` (20 min): Dinámica y continuidad en desplome moderado (ataca estilo débil)
    - `active_wall_rest_intervals` (25 min): Mantenimiento PE controlado (RPE 7.0-7.5, presas romas/cazos sin abrasión) con reposos activos 3-10s
    - `arc_aerobic_cap` (20 min): ARC suave >=20 min de barrido láctico
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR

### Semana 4 [DESCARGA] — `meso_m2_1` | Carga objetivo: **1230** sRPE | Vol: `0.65×`
- **Foco:** Descarga 3:1 (W4) + Dinámica fluida + ARC regenerativo
  - **Lunes (D1) — Descarga Post-Roca: Prehab, Core Ligero y PNF (W4)** (`mobility_recovery`, 70 min, RPE 5.0, sRPE 350)
    - `tendon_glides_lumbricals` (10 min): Movilidad tendinosa post-roca
    - `core_climbing_tension` (15 min): Tensión ligera sin fatiga
    - `antagonist_wrist_forearm` (15 min): Antagonistas suaves
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF suave en día sin escalada
    - `mobility_hip_dynamic_static` (15 min): Cadera suave 30-45s
  - **Martes (D2) — Descarga W4: Dinámica Fluida + ARC Regenerativo** (`climbing`, 85 min, RPE 5.5, sRPE 468)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs suaves
    - `drill_inward_arcs_dynos` (20 min): Coordinación dinámica suave y arcos internos en 6A-6A+ (estilo débil sin impacto)
    - `arc_aerobic_cap` (30 min): ARC fluido 30 min en vertical/ligero desplome (RPE 5.0)
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR
  - **Jueves (D4) — Descarga W4: Mental Suave + ARC Pre-Roca** (`climbing`, 75 min, RPE 5.5, sRPE 412)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fáciles
    - `mental_appropriate_risk_abc` (15 min): Consolidación mental en 2 vías fáciles a vista (6b-6b+)
    - `arc_aerobic_cap` (30 min): ARC suave 30 min sin fatiga
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave

### Semana 5 — `meso_m2_2` | Carga objetivo: **2022** sRPE | Vol: `0.92×`
- **Foco:** DUP Potencia: MED 10mm + Board Desplome 40° + Onsight/Caídas
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W5)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_weights` (20 min): Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes Fresco: MED 10mm + Desplome Board 40° (W5)** (`climbing`, 107 min, RPE 7.5, sRPE 802 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos + aproximación en regleta
    - `min_edge_hang` (22 min): MED sesión 4: 4x10s en 10-11 mm PC (EL 3s, 3 min desc, madera limpia)
    - `board_hard_session` (35 min): System Board 40° (ataca debilidad overhang): 6-8 bloques cortos explosivos 6B-6C, 3-4 min desc
    - `wall_core_tension_drills` (15 min): Core específico en desplome >45° (pies romos, diagonal, tensión corporal)
    - `flexibility_forearm_posterior` (15 min): Estiramiento estático suave post-sesión + SMR
  - **Jueves (D4) — DUP Jueves Pre-Roca: Onsight + Mental Compromiso + ARC Ligero (W5)** (`climbing`, 100 min, RPE 6.5, sRPE 650)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fluidos
    - `drill_redpoint_onsight_tactics` (25 min): Atacar onsight_mental_gap=4: 3 vías a vista (6c-7a) con lectura rápida y ritmo decidido
    - `mental_progressive_falling` (20 min): Compromiso y caídas progresivas controladas (>3ª chapa, sin repisas) para reducir duda a vista
    - `arc_aerobic_cap` (25 min): ARC ligero-moderado 25 min (RPE 5.5) en presas amables preservando piel para sábado
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR

### Semana 6 — `meso_m2_2` | Carga objetivo: **2067** sRPE | Vol: `1.0×`
- **Foco:** DUP Potencia: MED 10mm + Dinámica + Mantenimiento PE
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W6)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_weights` (20 min): Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes Fresco: MED 10mm + Dinámica en Desplome (W6)** (`climbing`, 104 min, RPE 8.0, sRPE 832 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos + aproximación en regleta
    - `min_edge_hang` (24 min): MED sesión 5: 5x10s en 10 mm PC (EL 3s, 3 min desc)
    - `one_arm_lunging_feet_on` (30 min): Lanzamientos reactivos a un brazo con pies + deadpoints en desplome (ataca debilidad dynamic/overhang)
    - `wall_core_tension_drills` (15 min): Core específico en desplome >45° (pies romos, diagonal, tensión corporal)
    - `flexibility_forearm_posterior` (15 min): Estiramiento estático suave post-sesión + SMR
  - **Jueves (D4) — DUP Jueves: Dinámica + Mantenimiento PE Controlado + ARC (W6)** (`climbing`, 95 min, RPE 7.0, sRPE 665)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs progresivos
    - `drill_inward_arcs_dynos` (20 min): Dinámica y continuidad en desplome moderado (ataca estilo débil)
    - `active_wall_rest_intervals` (25 min): Mantenimiento PE controlado (RPE 7.0-7.5, presas romas/cazos sin abrasión) con reposos activos 3-10s
    - `arc_aerobic_cap` (20 min): ARC suave >=20 min de barrido láctico
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR

### Semana 7 — `meso_m2_2` | Carga objetivo: **2146** sRPE | Vol: `1.05×`
- **Foco:** Pico MED 10mm (cierre 10 sesiones) + Board 40° + Rock Warrior
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W7)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_weights` (20 min): Mantenimiento empuje vertical + bisagra de cadera moderada (cero agarre fatigante antes del MED del martes)
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes Fresco: MED 10mm + Desplome Board 40° (W7)** (`climbing`, 109 min, RPE 8.5, sRPE 926 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos + aproximación en regleta
    - `min_edge_hang` (24 min): MED sesión 6 (cierre ciclo ~10 sesiones): 5x10s en 10 mm PC (EL 3s, 3 min desc)
    - `board_hard_session` (35 min): System Board 40° (ataca debilidad overhang): 6-8 bloques cortos explosivos 6B-6C, 3-4 min desc
    - `wall_core_tension_drills` (15 min): Core específico en desplome >45° (pies romos, diagonal, tensión corporal)
    - `flexibility_forearm_posterior` (15 min): Estiramiento estático suave post-sesión + SMR
  - **Jueves (D4) — DUP Jueves Pre-Roca: Onsight + Mental Compromiso + ARC Ligero (W7)** (`climbing`, 100 min, RPE 6.5, sRPE 650)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fluidos
    - `drill_redpoint_onsight_tactics` (25 min): Atacar onsight_mental_gap=4: 3 vías a vista (6c-7a) con lectura rápida y ritmo decidido
    - `mental_rock_warrior_7_steps` (20 min): Compromiso y caídas progresivas controladas (>3ª chapa, sin repisas) para reducir duda a vista
    - `arc_aerobic_cap` (25 min): ARC ligero-moderado 25 min (RPE 5.5) en presas amables preservando piel para sábado
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR

### Semana 8 [DESCARGA] — `meso_m2_rehab_elbow` | Carga objetivo: **990** sRPE | Vol: `0.55×`
- **Foco:** BROTE CODO (W20): Fase I Calma + Excéntrico Lento 3×/sem + 0 Board/Hangboard/Tracción
  - **Lunes (D1) — Brote Codo W8 (Fase I): Excéntrico Lento #1/3, Antagonistas y PNF** (`mobility_recovery`, 60 min, RPE 4.0, sRPE 240)
    - `elbow_eccentric_rehab` (15 min): Fase I-II inicio: excéntrico muy lento (4-6s bajada) carga suave, dolor <=2-3/10 con retorno 24h
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores suaves sin dolor agudo
    - `shoulder_scapular_prehab` (15 min): Estabilización escapular descargando codo
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF suave hombros/torácica en día sin escalada
  - **Martes (D2) — Brote Codo W8: Técnica Pies/Brazos Rectos Vertical + ARC Suave + Excéntrico #2/3** (`climbing`, 70 min, RPE 5.0, sRPE 350)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs muy suaves en placa/vertical con brazos rectos
    - `drill_silent_feet_glue_hands` (20 min): 100% pies y brazos estirados en placa/vertical (5c-6a+); prohibido bloquear codo <90°
    - `arc_aerobic_cap` (20 min): ARC muy ligero en vertical (pump <=1/5, cero congestión)
    - `elbow_eccentric_rehab` (15 min): Sesión #2/3 semanal: 3x8 excéntrico lento 4-6s, monitorizar respuesta a 24h
  - **Jueves (D4) — Brote Codo W8: Visualización + Brazos Rectos + ARC Suave + Excéntrico #3/3** (`climbing`, 80 min, RPE 5.0, sRPE 400)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs muy suaves en vertical
    - `drill_straight_arms_press` (15 min): Escalada con brazos rectos y empuje de piernas evitando tracción de bíceps/braquial
    - `mental_visualization_dual_mode` (15 min): Visualización dual de vías verticales/técnicas
    - `arc_aerobic_cap` (20 min): ARC suave en vertical 20 min, cero pump
    - `elbow_eccentric_rehab` (15 min): Sesión #3/3 semanal: 3x8 excéntrico lento 4-6s; validar dolor <=2/10 a las 24h

### Semana 9 — `meso_m2_rehab_elbow` | Carga objetivo: **1376** sRPE | Vol: `0.7×`
- **Foco:** Rehab Codo (W21): Consolidación Excéntrica 3×/sem + Escalada Vertical Técnica (~68%)
  - **Lunes (D1) — Rehab Codo W9: Cadena Posterior, Core, Excéntrico #1/3 y PNF (0 Tracción Pesada)** (`strength_conditioning`, 80 min, RPE 5.5, sRPE 440)
    - `nordic_posterior_chain` (20 min): Fuerza piernas/cadena posterior sin estrés de codo
    - `core_climbing_tension` (15 min): Core anti-extensión/rotación en suelo (cero colgado en barra)
    - `elbow_eccentric_rehab` (15 min): Fase II W9 #1/3: 3x6-8 excéntrico lento 5s (~65% carga tolerada, dolor <=2/10 y retorno 24h)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores controlados
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF hombros/torácica día sin escalada
  - **Martes (D2) — Rehab Codo W9: Precisión de Pies Vertical + ARC Controlado + Excéntrico #2/3** (`climbing`, 85 min, RPE 5.5, sRPE 468)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs progresivos en placa/vertical
    - `drill_footwork_precision_edging` (20 min): Precisión de pies en vertical/placa (6a+-6b+) descargando extremidad superior
    - `arc_aerobic_cap` (25 min): ARC suave-moderado en vertical (pump <=2/5, cero desplome)
    - `elbow_eccentric_rehab` (15 min): Fase II W9 #2/3: 3x6-8 excéntrico lento 5s (control estricto regla 24h)
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave post-sesión sin presionar directamente el tendón
  - **Jueves (D4) — Rehab Codo W9: Táctica Onsight Vertical + Mental + ARC + Excéntrico #3/3** (`climbing`, 85 min, RPE 5.5, sRPE 468)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs en vertical
    - `drill_redpoint_onsight_tactics` (20 min): 3 vías a vista en vertical/placa (6b-6b+) priorizando brazos rectos y lectura limpia
    - `mental_rock_warrior_7_steps` (15 min): Protocolo 7 pasos en placa/vertical
    - `arc_aerobic_cap` (20 min): ARC aeróbico controlado 20 min en vertical
    - `elbow_eccentric_rehab` (15 min): Fase II W9 #3/3: 3x6-8 excéntrico lento 5s

### Semana 10 — `meso_m2_rehab_elbow` | Carga objetivo: **1590** sRPE | Vol: `0.8×`
- **Foco:** Retorno Progresivo Codo (W22, <=85% Carga): Excéntrico 3×/sem + Vertical/Onsight
  - **Lunes (D1) — Retorno Progresivo W10 (<=85%): Pierna, Core, Excéntrico Pesado #1/3 y PNF** (`strength_conditioning`, 85 min, RPE 6.0, sRPE 510)
    - `nordic_posterior_chain` (20 min): Cadena posterior y pierna unilateral
    - `core_climbing_tension` (15 min): Core funcional anti-extensión sin colgarse
    - `elbow_eccentric_rehab` (15 min): Fase II avanzada W10 #1/3: 3x6-8 excéntrico lento 4-6s progresando a ~70-75% 1RM (book_04 p. 218)
    - `antagonist_wrist_forearm` (15 min): Antagonistas progresivos
    - `mobility_thoracic_shoulder_pnf` (20 min): PNF completo hombros/torácica en día sin escalada
  - **Martes (D2) — Retorno Progresivo W10 (<=85%): Ritmo/Reposos + ARC + Excéntrico #2/3** (`climbing`, 90 min, RPE 6.0, sRPE 540)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos
    - `drill_find_rest_clipping_efficiency` (20 min): Eficiencia de reposo y chapaje en vertical (6b+-6c+, <=85% intensidad, 0 bloqueos agudos)
    - `arc_aerobic_cap` (25 min): ARC rítmico 25 min manteniendo pump <=2/5
    - `elbow_eccentric_rehab` (15 min): Fase II avanzada W10 #2/3: 3x6-8 excéntrico lento 4-6s
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave post-sesión
  - **Jueves (D4) — Retorno Progresivo W10 (<=85%): Onsight + Caídas + ARC + Excéntrico #3/3** (`climbing`, 90 min, RPE 6.0, sRPE 540)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos
    - `drill_redpoint_onsight_tactics` (20 min): 3 vías a vista 6b+-6c+ en vertical técnica (<=85%, cero desplome duro)
    - `mental_progressive_falling` (15 min): Caídas progresivas suaves en vertical limpia (>3ª chapa)
    - `arc_aerobic_cap` (20 min): ARC controlado 20 min
    - `elbow_eccentric_rehab` (15 min): Fase II avanzada W10 #3/3: 3x6-8 excéntrico lento 4-6s

### Semana 11 — `meso_m2_taper_elbow` | Carga objetivo: **1060** sRPE | Vol: `0.56×`
- **Foco:** Tapering Protegido Codo W11 (-47% Carga, 0 Pesas, Excéntrico 3×/sem)
  - **Lunes (D1) — Tapering Protegido W11: Excéntrico Codo #1/3, Prehab y PNF (0 Pesas)** (`mobility_recovery`, 55 min, RPE 4.0, sRPE 220)
    - `elbow_eccentric_rehab` (15 min): Tapering W11 #1/3: 3x6-8 excéntrico lento 5s (continuidad obligatoria remodelado tendinoso)
    - `antagonist_wrist_forearm` (15 min): Antagonistas suaves
    - `shoulder_scapular_prehab` (10 min): Activación escapular ligera
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF suave día sin escalada
  - **Martes (D2) — Tapering Protegido W11: Táctica Onsight Vertical + ARC + Excéntrico #2/3** (`climbing`, 70 min, RPE 6.0, sRPE 420)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fluidos
    - `drill_redpoint_onsight_tactics` (20 min): 2 vías verticales limpias 6c-7a priorizando pies y brazos estirados
    - `arc_aerobic_cap` (20 min): ARC fluido 20 min sin pump
    - `elbow_eccentric_rehab` (15 min): Tapering W11 #2/3: 3x6-8 excéntrico lento 5s
  - **Jueves (D4) — Tapering Protegido W11: Rock Warrior 7 Pasos + ARC + Excéntrico #3/3** (`climbing`, 70 min, RPE 6.0, sRPE 420)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs suaves
    - `mental_rock_warrior_7_steps` (20 min): Protocolo completo 7 pasos en 2 vías verticales 6c
    - `arc_aerobic_cap` (20 min): ARC suave 20 min
    - `elbow_eccentric_rehab` (15 min): Tapering W11 #3/3: 3x6-8 excéntrico lento 5s

### Semana 12 — `meso_m2_taper_elbow` | Carga objetivo: **813** sRPE | Vol: `0.42×`
- **Foco:** Tapering Final Protegido Codo W12 (-60% Carga, W11>W12, Excéntrico 3×/sem)
  - **Lunes (D1) — Tapering Final Protegido W12: Excéntrico Codo #1/3 y Movilidad (0 Pesas)** (`mobility_recovery`, 45 min, RPE 3.5, sRPE 158)
    - `elbow_eccentric_rehab` (15 min): Tapering Final W12 #1/3: 3x6 excéntrico lento 5s (continuar tras fin de plan >=1-7 sem más hasta 6-12 sem)
    - `antagonist_wrist_forearm` (15 min): Circulatorio ligero
    - `mobility_hip_dynamic_static` (15 min): Movilidad suave de cadera
  - **Martes (D2) — Tapering Final Protegido W12: Visualización + ARC Suave + Excéntrico #2/3** (`climbing`, 60 min, RPE 5.5, sRPE 330)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs muy suaves
    - `mental_visualization_dual_mode` (10 min): Visualización dual de vías técnicas/verticales
    - `arc_aerobic_cap` (20 min): ARC muy ligero 20 min en placa/vertical
    - `elbow_eccentric_rehab` (15 min): Tapering Final W12 #2/3: 3x6 excéntrico lento 5s
  - **Jueves (D4) — Tapering Final Protegido W12: Respiración + ARC Suave + Excéntrico #3/3** (`climbing`, 65 min, RPE 5.0, sRPE 325)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs muy fluidos
    - `mental_breath_soft_eyes` (15 min): Respiración deliberada y ojos suaves en vertical fácil
    - `arc_aerobic_cap` (20 min): ARC suave 20 min, piel y codo frescos
    - `elbow_eccentric_rehab` (15 min): Tapering Final W12 #3/3: 3x6 excéntrico lento 5s (mantener 3×/sem post-plan hasta completar >=6-12 sem)


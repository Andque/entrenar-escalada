# Álex — Macrociclo 2 (Meses 4–6, Semanas 13–24): Primavera Roca DUP + MAW→MED + Onsight/Desplome

- **Plan ID:** `plan_alex_m2_primavera_dup` | **Perfil:** `profile_alex_7b` | **Inicio:** `2026-04-13` | **Duración:** 12 semanas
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
- **Carga externa:** Temporada de roca sáb/dom: terminar el Día 1 con reserva, aplicar recarga líquida 4:1 CHO:PRO en <=30 min y limar/hidratar piel tras escalar (book_05 pp. 531, 540; book_01 pp. 423-427).
- **Carga externa:** Bici commuting (3h/sem Z1): mantener cadencia ágil Z1; si se realiza esquí de primavera o aproximación larga (>4h) el domingo, reducir intensidad del gym del lunes a movilidad_recovery.

## Mesociclos

### 1. M2.1 — Transición (W1) + DUP Roca: MED y Técnica Desplome/Onsight (W1–W4 · `base_aerobic_skill`)
- **Foco:** Semana 1 de ajuste (~0.78x, book_04 p. 249), inicio MED (regleta mínima) y cierre de brecha onsight (gap=4).
- **Descripción:** Arranca con semana de ajuste/transición (W1, ~0.78x volumen) tras el pico de M1. Instala estructura DUP de temporada de roca (book_05 pp. 454, 459, 470): Lunes recuperación post-roca (Gym VL20 suave + PNF, 0 piel), Martes fresco MED (12-14mm, aprovechando 131% PC de M1) + potencia en desplome/dinámica, Miércoles descanso completo, y Jueves tácticas a vista + mental + ARC ligero/PE controlado preservando piel 48h antes del sábado.
- **Fuentes:** `book_04_science_of_climbing` (p. 124, 249); `book_05_training_for_climbing` (p. 454, 459, 470); `book_08_self_coached_climber` (p. 295-298, 304-306)

### 2. M2.2 — DUP Potencia: Pico MED (10-12mm), Desplome/Dinámica y Mantenimiento PE (W5–W8 · `max_strength`)
- **Foco:** Consolidación MED en regleta 10-12mm, transferencia a desplome/dinámica y mantenimiento PE/aeróbico sin quemar roca.
- **Descripción:** Bloque DUP de fuerza específica y estilo débil (ritmo 3:1 con W8 descarga). Completa el bloque MED (sesiones 4-6 de MED, acumulando ~10 sesiones de max hangs desde M1 antes de rotar estímulo), ataca explicitamente desplome (>40°) y movimientos dinámicos (one-arm lunging / arcos internos) y sostiene mantenimiento PE + aeróbico + práctica progresiva de caídas.
- **Fuentes:** `book_04_science_of_climbing` (p. 124-125); `book_02_beastmaking` (p. 146, 231); `book_06_rock_warriors_way` (p. 210-280, 399-400)

### 3. M2.3 — DUP Específico 7b: Rotación Dedos (20s) + PE Mantenimiento & Onsight (W9–W10 · `power_pe`)
- **Foco:** Rotación post-10 sesiones a Long Max Hangs 20s (book_02 p. 146) + PE específica 7b y táctica a vista.
- **Descripción:** Tras superar 10 sesiones de suspensiones cortas MAW/MED entre M1 y M2, rota estímulo digital a Long Max Hangs 20s (book_02 pp. 146-147) el martes en fresco + potencia en desplome, y aplica 2 semanas (<=3 cap) de PE específica en vía el jueves con 48h de recuperación previa a roca.
- **Fuentes:** `book_02_beastmaking` (p. 146-147); `book_05_training_for_climbing` (p. 386-387, 455, 470)

### 4. M2.4 — Realización Final: Tapering Progresivo 7b Todos los Estilos (W11-W12) (W11–W12 · `peak_taper`)
- **Foco:** Recorte progresivo W11 (-46%) > W12 (-61%), 0 pesas pesadas, piel y frescura óptimas para encadenar 7b.
- **Descripción:** Tapering progresivo de 2 semanas cerrando el arco de 6 meses. Elimina pesas pesadas, mantiene cebado neural breve de dedos el martes y activación táctica/mental ligera el jueves para llegar con supercompensación máxima al objetivo de 7b todos los estilos.
- **Fuentes:** `book_04_science_of_climbing` (p. 237-239); `book_01_climbing_bible_technical` (p. 597-599)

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

### Semana 8 [DESCARGA] — `meso_m2_2` | Carga objetivo: **1230** sRPE | Vol: `0.65×`
- **Foco:** Descarga 3:1 (W8) + Dinámica fluida + Thinkbox/Playbox
  - **Lunes (D1) — Descarga Post-Roca: Prehab, Core Ligero y PNF (W8)** (`mobility_recovery`, 70 min, RPE 5.0, sRPE 350)
    - `tendon_glides_lumbricals` (10 min): Movilidad tendinosa post-roca
    - `core_climbing_tension` (15 min): Tensión ligera sin fatiga
    - `antagonist_wrist_forearm` (15 min): Antagonistas suaves
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF suave en día sin escalada
    - `mobility_hip_dynamic_static` (15 min): Cadera suave 30-45s
  - **Martes (D2) — Descarga W8: Dinámica Fluida + ARC Regenerativo** (`climbing`, 85 min, RPE 5.5, sRPE 468)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs suaves
    - `drill_inward_arcs_dynos` (20 min): Coordinación dinámica suave y arcos internos en 6A-6A+ (estilo débil sin impacto)
    - `arc_aerobic_cap` (30 min): ARC fluido 30 min en vertical/ligero desplome (RPE 5.0)
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR
  - **Jueves (D4) — Descarga W8: Mental Suave + ARC Pre-Roca** (`climbing`, 75 min, RPE 5.5, sRPE 412)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs fáciles
    - `mental_thinkbox_playbox_routines` (15 min): Consolidación mental en 2 vías fáciles a vista (6b-6b+)
    - `arc_aerobic_cap` (30 min): ARC suave 30 min sin fatiga
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave

### Semana 9 — `meso_m2_3` | Carga objetivo: **2251** sRPE | Vol: `0.98×`
- **Foco:** Rotación Dedos (Long Hangs 20s) + System Wall Desplome + PE Vías
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W9)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_bodyweight_rings` (20 min): Mantenimiento anillas/empuje ligero sin fatiga de tracción
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes: Rotación Dedos (Long Hangs 20s) + System Wall Desplome (W9)** (`climbing`, 107 min, RPE 8.0, sRPE 856 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos
    - `long_max_hangs_20s` (22 min): Rotación post-10 sesiones (book_02 pp. 146-147): 4x20s en 18 mm (hipertrofia funcional y rigidez tendinosa, 3-4 min desc)
    - `system_wall_hypertrophy_recruitment` (35 min): System Wall simétrico 35-40° (ataca overhang/dynamic) con 3 min descanso
    - `wall_core_tension_drills` (15 min): Core en desplome >45° manteniendo pies pegados
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR
  - **Jueves (D4) — DUP Jueves PE 7b: Onsight + Mental + Series de Vías + ARC (W9)** (`climbing`, 110 min, RPE 7.5, sRPE 825)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs progresivos
    - `drill_redpoint_onsight_tactics` (20 min): 2 vías a vista 6c+-7a en desplome moderado con lectura táctica
    - `mental_progressive_falling` (15 min): Compromiso en crux / protocolo 7 pasos Rock Warrior
    - `lead_route_intervals` (30 min): PE específica de vía deportiva 7b en presas cómodas (RPE 7.5-8.0, parar con 1-2 movs en reserva para proteger sábado)
    - `arc_aerobic_cap` (20 min): ARC suave >=20 min de barrido y relajación
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave post-sesión

### Semana 10 — `meso_m2_3` | Carga objetivo: **2251** sRPE | Vol: `1.0×`
- **Foco:** Rotación Dedos (20s) + System Wall + PE Vías 7b + Rock Warrior
  - **Lunes (D1) — DUP Lunes Post-Roca: Gym Mantenimiento VL20, Antagonistas y PNF (W10)** (`strength_conditioning`, 95 min, RPE 6.0, sRPE 570)
    - `general_strength_bodyweight_rings` (20 min): Mantenimiento anillas/empuje ligero sin fatiga de tracción
    - `core_climbing_tension` (15 min): Anti-extensión/rotación para tensión en desplome (planchas <=15s)
    - `antagonist_wrist_forearm` (15 min): Extensores/pronadores preventivos de codo + manguito
    - `shoulder_scapular_prehab` (15 min): Prehab escapular I-Y-T y rotadores externos
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF (CR/CRAC) en día SIN escalada (book_04 pp. 222-224)
    - `mobility_hip_dynamic_static` (15 min): Movilidad de cadera (Cossack/Frog/Splits)
  - **Martes (D2) — DUP Martes: Rotación Dedos (Long Hangs 20s) + System Wall Desplome (W10)** (`climbing`, 107 min, RPE 8.0, sRPE 856 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs progresivos
    - `long_max_hangs_20s` (22 min): Rotación post-10 sesiones (book_02 pp. 146-147): 4x20s en 18 mm (hipertrofia funcional y rigidez tendinosa, 3-4 min desc)
    - `system_wall_hypertrophy_recruitment` (35 min): System Wall simétrico 35-40° (ataca overhang/dynamic) con 3 min descanso
    - `wall_core_tension_drills` (15 min): Core en desplome >45° manteniendo pies pegados
    - `flexibility_forearm_posterior` (15 min): Estiramiento suave + SMR
  - **Jueves (D4) — DUP Jueves PE 7b: Onsight + Mental + Series de Vías + ARC (W10)** (`climbing`, 110 min, RPE 7.5, sRPE 825)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs progresivos
    - `drill_redpoint_onsight_tactics` (20 min): 2 vías a vista 6c+-7a en desplome moderado con lectura táctica
    - `mental_rock_warrior_7_steps` (15 min): Compromiso en crux / protocolo 7 pasos Rock Warrior
    - `lead_route_intervals` (30 min): PE específica de vía deportiva 7b en presas cómodas (RPE 7.5-8.0, parar con 1-2 movs en reserva para proteger sábado)
    - `arc_aerobic_cap` (20 min): ARC suave >=20 min de barrido y relajación
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave post-sesión

### Semana 11 — `meso_m2_4` | Carga objetivo: **1135** sRPE | Vol: `0.58×`
- **Foco:** Tapering Progresivo W11 (-46% carga, 0 pesas pesadas)
  - **Lunes (D1) — Tapering W11: Recuperación Post-Roca, Prehab y PNF (0 Pesas)** (`mobility_recovery`, 55 min, RPE 4.0, sRPE 220)
    - `tendon_glides_lumbricals` (10 min): Movilidad tendinosa post-roca sin carga
    - `antagonist_wrist_forearm` (15 min): Circulatorio ligero 2x15
    - `shoulder_scapular_prehab` (15 min): Estabilizadores escapulares sin fatiga
    - `mobility_thoracic_shoulder_pnf` (15 min): PNF suave en día sin escalada
  - **Martes (D2) — Tapering W11: Cebado Neural MED 12mm + Dinámica Nítida** (`climbing`, 70 min, RPE 7.5, sRPE 525 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs nítidos
    - `min_edge_hang` (20 min): Cebado neural MED de tapering: 3x8s en 12 mm PC (3 min desc, cero fatiga)
    - `one_arm_lunging_feet_on` (20 min): 4-5 lanzamientos dinámicos limpios con 3 min desc (sin quemar piel)
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave
  - **Jueves (D4) — Tapering W11: Onsight Fluido + ARC Ligero Pre-Roca** (`climbing`, 65 min, RPE 6.0, sRPE 390)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs suaves
    - `drill_redpoint_onsight_tactics` (20 min): 2 vías fluidas a vista 6c-7a cuidando ritmo y respiración
    - `arc_aerobic_cap` (20 min): ARC suave >=20 min, piel 100% protegida
    - `flexibility_forearm_posterior` (10 min): Estiramiento suave

### Semana 12 — `meso_m2_4` | Carga objetivo: **802** sRPE | Vol: `0.42×`
- **Foco:** Tapering Final W12 (-61% carga, 0 pesas pesadas, pico 7b)
  - **Lunes (D1) — Tapering Final W12: Descarga Post-Roca y Movilidad (0 Pesas)** (`mobility_recovery`, 40 min, RPE 3.5, sRPE 140)
    - `tendon_glides_lumbricals` (10 min): Suave sin carga
    - `antagonist_wrist_forearm` (15 min): Ligero circulatorio
    - `mobility_hip_dynamic_static` (15 min): Movilidad suave de cadera
  - **Martes (D2) — Tapering Final W12: Cebado Neural 5s + Visualización Dual 7b** (`climbing`, 55 min, RPE 7.5, sRPE 412 · `HIGH TENDON LOAD`)
    - `warmup_progressive_standard` (20 min): Rampa >=100 movs suaves
    - `short_hard_hangs_5s` (20 min): 3x5s nítidas en madera 14 mm (3-4 min desc, piel 100% intacta)
    - `mental_visualization_dual_mode` (15 min): Visualización dual de los proyectos 7b de fin de semana
  - **Jueves (D4) — Tapering Final W12: Rock Warrior 7 Pasos + ARC Suave** (`climbing`, 50 min, RPE 5.0, sRPE 250)
    - `warmup_progressive_standard` (15 min): Rampa >=100 movs muy suaves
    - `mental_rock_warrior_7_steps` (15 min): Protocolo 7 pasos en 2 vías de activación 6b+-6c
    - `arc_aerobic_cap` (20 min): ARC muy ligero >=20 min (RPE 4.5) preservando piel para proyecto 7b


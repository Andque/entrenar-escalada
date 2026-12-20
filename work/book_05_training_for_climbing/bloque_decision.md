# Fase 4: Bloque de Decisión — Tests Diagnósticos, Arquitectura de Programación, Reglas `SI -> HACER` y Errores Prohibidos

---

## 1. Tabla Completa de Tests Diagnósticos y Benchmarks (Ch. 2, 4, 7, 8, 9, App. C)

| Test / Métrica | Cualidad evaluada | Protocolo exacto de ejecución | Escala / Benchmarks y Cuello de Botella | Frecuencia de re-test |
|---|---|---|---|---|
| `Self-Assessment Test` (30 ítems + `Table 2.1`, pp. 62–66, 612–618) | Tríada completa: Mental, Técnica/Táctica y Físico | Puntuar 30 ítems de 0 (`almost always`) a 5 (`never`). Sumar 3 columnas en Table 2.1 (p. 65): **Mental** (1, 4, 7, 10, 13, 16, 19, 22, 25, 28), **Technique & Tactics** (2, 5, 8, 11, 14, 17, 20, 23, 26, 29), **Physical** (3, 6, 9, 12, 15, 18, 21, 24, 27, 30) | Máx. **50 pts/pilar**. Si los 3 pilares están a **≤5 pts** entre sí = perfil equilibrado (p. 65). El pilar significativamente más bajo es el limitante principal. Todo ítem **≤3** marca una debilidad concreta (atacar los 5–6 más bajos primero; recetas directas en App. C pp. 612–618) | Al menos **1×/año** (p. 75) o al detectar meseta/estancamiento tras 1–2 sem de descanso (p. 67) |
| `Score Your Technical Ability` (`Table 4.1`, p. 148) | 12 técnicas fundamentales | Autoevaluar cada técnica (*Excellent / Good / So-So / Poor*): pies silenciosos, agarre ligero, Left-Right Rule, economía/ritmo/velocidad, reposos, sidepull/undercling/sloper, flagging, mantle/match, twist-lock/backstep, talón/punta/rodilla, dinámicos, fisuras | Cualquier ítem *So-So* o *Poor* se convierte en foco prioritario en 2 sesiones/semana de práctica técnica (pp. 177–178) | Al inicio de cada ciclo |
| **Perfil de 4 Cuadrantes Energéticos** (`Figure 5.8`, p. 226) | Diagnóstico subjetivo de sistema energético limitante | Identificar en qué cuadrante sobresales o fallas: *Anaerobic Power* (<15 s, bloques duros/dinámicos), *Anaerobic Capacity* (15 s–2 min, vías a bloque), *Aerobic Power* (recuperar en reposos breves y entre pegues/bloques <4 min), *Aerobic Capacity* (escalar todo el día, múltiples largos, 2 sesiones/día) | El cuadrante más débil respecto a tu subdisciplina objetivo dicta el mesociclo o énfasis semanal prioritario | Al planificar cada mesociclo |
| **Composición Corporal — % Grasa y Pliegue Supra-ilíaco** (pp. 335–336) | Ratio fuerza-peso | Medición clínica de % grasa o prueba casera de pellizco justo sobre la cadera (*pinch test*) | **Meta inicial**: **12% H / 15% M**. **Meta avanzada**: **6–8% H / 10–12% M**. Mínimo saludable (no bajar de ~4% H / ~9% M). **Pliegue**: **≥1 pulgada** = sobrepeso claro; **0.5–1 pulgada** = ligero exceso; **<0.5 pulgada** = en o por debajo de la meta (pp. 335–336) | Trimestral / cambio de temporada |
| `Finger Strength Test (10 mm)` (p. 351) | Fuerza máxima de dedos (Anaeróbico Aláctico) | Tras calentamiento extenso, colgar **5 s** de una regleta de **10 mm** (media falange) en **half crimp sin pulgar** con peso máximo colgado del anillo ventral del arnés (descanso **≥3 min** entre intentos; usar siempre la misma regleta de 10 mm) | **Élite**: **≥+33% (1/3) del peso corporal** añadido durante 5 s (meta multi-anual a largo plazo, p. 351) | Cada pocos meses o inicio/fin de ciclo (p. 350) |
| `Finger Endurance Test #1 (Intermitente 10 mm)` (p. 351) | Resistencia intermitente específica de dedos | Tras calentamiento completo, suspensiones repetidas de **5 s** con exactamente **5 s** de descanso en regleta de **10 mm** (half crimp, open crimp u open hand). Termina al no poder completar los 5 s | Tiempo total acumulado / nº de ciclos completados (seguimiento longitudinal intra-sujeto; simula oclusión/recuperación real en vía, p. 351) | Cada pocos meses / inicio y fin de ciclo |
| `Finger Endurance Test #2 (Continuo 20 mm / Zlagboard)` (pp. 351–352) | Capacidad Anaeróbica Láctica de flexores (20 s – 2 min) | Tras calentamiento extenso superando fase de *flash pump*, suspensión continua máxima en regleta de **20 mm** (half crimp u open hand; permitido flexionar brazos al final). Hacer **2 intentos** con **≥15 min** de descanso entre ellos | **Mediana / intermedio sólido**: **~45 s**; **Avanzado (5.13)**: **60–90 s**; **Élite (5.14)**: **>90 s**; **>2 min**: clase mundial (récord citado marzo 2016: **2:44**, Ramón Julián Puigblanque, pp. 351–352) | Cada pocos meses / inicio y fin de ciclo |
| `Pull-Muscle Max-Strength Tests #1 y #2` (p. 411) | Fuerza máxima de tracción (1RM y 5RM dominada) | **Test #1**: peso máximo en anillo ventral para **1 dominada completa** (subir en saltos de 10 lb; avanzados suelen superar +100 lb). **Test #2**: peso máximo añadido para **5 dominadas completas** | Referencias cruzadas del libro: **10 dominadas en yemas** ≈ fuerza suficiente para mayoría de **5.12a** (p. 60); **≥8 dominadas PC** -> pasar a lastradas (p. 413); **5 dominadas +33% PC** = prerrequisito Campus Double Dynos (p. 383); **varias dominadas +50% PC** = prerrequisito One-Arm Pull-Up (p. 425) | Inicio/fin de ciclo o trimestral (p. 411) |
| `Pull-Muscle Power Tests #1, #2 y #3` (p. 411) | Potencia explosiva de tracción | **Test #1**: tiempo en trepar cuerda gimnasio **20 pies** (1.5" grosor, sin pies, salida de pie o sentado en avanzados; ~6–12 brazadas). **Test #2**: tiempo en campus `1-3-5-7` en listones más grandes (hasta juntar manos en #7). **Test #3**: alcance máximo (3 palmadas mano dominante) sin pies desde listón grande inferior de campus (sin agarrar con brazo estirado) | Seguimiento longitudinal por tiempo (s) y distancia (cm/in); además poder hacer `1-3-5-7-7-5-3-1` con facilidad es prerrequisito de Double Dynos (p. 383) | Inicio/fin de ciclo o trimestral |
| `Pull-Muscle Strength-Endurance Test` (p. 411) | Resistencia de tracción | Tras calentamiento completo, **1 serie máxima** de dominadas estrictas (desde brazos casi rectos sin hombros encogidos hasta barbilla sobre barra) | Nº máximo de repeticiones; si ≤10 reps aún refleja base de fuerza, por encima mide resistencia de tracción (p. 411) | Inicio/fin de ciclo o trimestral |

---

## 2. Arquitectura de Programación y Periodización (Ch. 5 y 10)

### A. Clasificación del Escalador y Reparto del Tiempo (Table 10.2 p. 463; Figs. 10.5–10.7 pp. 464, 468, 473)

| Nivel | Criterios de Nivel (`Table 10.2`, p. 463) | Reparto de Tiempo (`Figs. 10.5–10.7`) | Frecuencias Semanales (`Table 10.2`, p. 463) |
|---|---|---|---|
| **Beginner** | <1 año experiencia; TR ≤5.10; poco/nulo primero; búlder ≤V3 | **75%** escalada real / **20%** acondicionamiento general / **5%** fuerza específica de escalada (p. 464) | Escalada **2–4×/sem**; Estabilizadores/Antagonistas/General **2×/sem**; Aeróbico **1–4×/sem** |
| **Accomplished** | >1 año activo; TR 5.11–5.12+; primero hasta 5.10+ trad o 5.12 deportiva; búlder V4–V8 | **60%** escalada real / **30%** fuerza específica de escalada / **10%** acondicionamiento general (p. 468) | Escalada + específico **3–4×/sem** (nunca >4); Estabilizadores/Antagonistas **2×/sem**; Aeróbico **1–3×/sem** |
| **Advanced** | >3 años experiencia; *on-sight* 5.12 deportiva o 5.11+ trad; *redpoint* ≥5.13; búlder ≥V9 | **40%** escalada real / **50%** fuerza específica de escalada / **10%** acondicionamiento general (p. 473) | Escalada + específico **3–5×/sem** (límite prudente 4 días, p. 601); Estabilizadores/Antagonistas **2×/sem**; Aeróbico **1–2×/sem** |

### B. Jerarquía de Sesión y Normas Fisiológicas de Carga (Ch. 5 pp. 216–223; Ch. 10 pp. 452–454)
1. **Orden estricto dentro de una sesión (de específico a general, pp. 217, 452, 454)**:
   1) Calentamiento progresivo + movilidad.
   2) Escalada real para técnica y habilidades (fresco).
   3) Escalada de rendimiento (búlder límite o vías duras).
   4) Ejercicios específicos de escalada y sistemas energéticos (multipresa, campus, dominadas lastradas, HIT).
   5) Antagonistas, estabilizadores, core y cadena posterior *(preferible en día sin escalada, p. 452)*.
   6) Aeróbico inespecífico *(en día sin escalada o en sesión dividida **por la mañana** con **6–8 h** antes de escalar por la tarde — NUNCA al revés, pp. 217, 454)*.
   7) Vuelta a la calma: 5–15 min foam rolling y estiramiento suave (pp. 217, 597).
2. **Normas de dosificación por cualidad (`Table 5.4`, p. 223)**:
   - **Maximum Strength**: **90–100% 1RM** | 3–5 reps | **<12 s** | 3–5 series | **3–5 min** descanso | **2×/sem**.
   - **Strength-Endurance**: **80–90% 1RM** | 5–8 reps | **12–30 s** | 5–10 series | **1–3 min** descanso | **2×/sem**.
   - **Hypertrophy** *(resaltada para EVITAR si no se desea masa extra)*: 70–80% 1RM | 8–15 reps | 20–40 s | 3–5 series | 2–3 min | 3×/sem.
   - **"Local" Aerobic Endurance**: **50–70% 1RM** | >20 reps | **>60 s** | 1–5 series | **1–3 min** descanso | **2–3×/sem**.
3. **Reglas de Microciclo (pp. 454, 469, 476, 601)**:
   - **Máx. 2 entrenamientos intensos/semana** (salvo algunos élite): fuerza máxima/potencia pesada o alto volumen anaeróbico láctico (p. 454).
   - **Máx. 4 días/semana** en total de escalada + entrenamiento específico (p. 469, 601).
   - **≥1 día/semana de descanso completo** (si escalas en fin de semana, el **viernes** es descanso completo, p. 454).
   - Para llegar al **100% a roca de fin de semana**: los **2 días previos** libres de escalada dura (2 días antes se admite antagonistas, aeróbico suave o ARC ligero; 48 h de descanso antes de roca de rendimiento, pp. 454, 470, 476).

### C. Mesociclos: 4-3-2-1, 3-2-1 y DUP (Figs. 10.2–10.3 p. 457; Table 10.1 p. 459; pp. 454–459)
- **`4-3-2-1 Training Cycle` (10 semanas — estándar para escalador medio / vías / fuera de temporada, pp. 455–456)**:
  - **Fase 1 (4 sem) — Skill & Stamina (Aeróbico)**: Alto volumen submáximo (1–3 grados bajo máximo), **<20%** del tiempo en proyectos/límite, 4 días/sem + aeróbico y acondicionamiento general.
  - **Fase 2 (3 sem) — Maximum Strength & Power (Aláctico)**: Búlder duro, multipresa lastrada, dominadas lastradas, HIT fuerza máxima y entrenamiento reactivo/campus.
  - **Fase 3 (2 sem, máx. 3) — Strength/Power-Endurance (Anaeróbico Láctico)**: Intervalos, 4×4, repeaters, Frenchies: **3 sesiones anaeróbicas duras/sem + 1 sesión aeróbica de recuperación (ARC)**. Limitar estrictamente a 2 (máx. 3) semanas.
  - **Fase 4 (1 sem) — Taper y Recuperación Activa**: Reducir volumen manteniendo intensidad para provocar pico de forma.
- **`3-2-1 Training Cycle` (6 semanas — bloqueros, avanzados o pausas de 6 sem entre viajes, pp. 456–457)**: Elimina la Fase 1 de 4 semanas (`3 sem Fuerza/Potencia -> 2 sem Fuerza/Potencia-Resistencia -> 1 sem Taper`), manteniendo **1 día/semana** de escalada aeróbica (Threshold o ARC).
- **`Daily Undulating Periodization — DUP` (en temporada con roca regular, pp. 457–459; Table 10.1 p. 459)**: Mantiene los 3 sistemas energéticos durante semanas o meses (no genera grandes saltos a largo plazo, que exigen 4-3-2-1 o 3-2-1). Cada semana debe incluir **1–2 sesiones de cada sistema energético** + **2 sesiones breves obligatorias de core, antagonistas y estabilizadores**:
  - *DUP Bloqueros (Table 10.1)*: Lun `S/AA*` | Mar `Aeróbico + CE(AeEnd) + TC` | Mié `Anaeróbico (4×4) + CE(S/P End) + TC` | Jue `S/AA*` | Vie `Descanso (R)` | Sáb–Dom `Búlder duro en roca`.
  - *DUP Vías (Table 10.1)*: Lun `S/AA*` | Mar `Aeróbico + CE(AeEnd) + TC` | Mié `Búlder + TC/CE(Str/Power)` | Jue `S/AA*` | Vie `Descanso (R)` | Sáb–Dom `Vías duras en roca`.

### D. Protocolo de Tapering y Macrociclo Anual (pp. 452–453, 456, 459–460)
- **Tapering (1 semana antes de viaje, competición o proyecto clave, pp. 452–453, 456)**:
  - **Mantener intensidad, recortar volumen y frecuencia** (solo 2–3 días de escalada/específico en la semana; NUNCA "empollar"/cramming).
  - **Día -5**: reducir duración de sesión de ~3 h a **2 h** y cortar series de alta intensidad (búlder/multipresa/campus) en **50%** (ej. 8 -> 4 series).
  - **Día -3**: reducir duración a **1 h** y cortar series en **75%** (ej. 8 -> 2 series).
  - **Días -2 y -1 (6º y 7º día)**: **descanso completo de escalada** — solo descanso activo y movilidad suave + nutrición y sueño óptimos.
- **Macrociclo anual (52 semanas, pp. 459–460, 471, 476)**: Combinar 2–3 ciclos `4-3-2-1` (o `3-2-1`) en pretemporada/mitad de año + `DUP` en temporada de roca + **descanso anual obligatorio** de varias semanas (ej. segunda mitad de diciembre o 2 semanas en pico de calor de verano; hasta 1 mes anual en intermedios/avanzados, pp. 460, 471, 476).
- **Dosis mínima de mantenimiento y desentrenamiento (pp. 219–220, 470)**: La resistencia local/mitocondrial pierde el 50% de lo ganado en solo **7 días** y el 100% en **5 semanas** (exige 1–2 sesiones/semana para mantener; recuperar 1 semana perdida requiere hasta 4 semanas de entreno aeróbico). La fuerza se sostiene ~**2 semanas** sin pérdida notable. En temporada: mínimo **1 sesión semanal de mantenimiento específico** + **1–2 de estabilizadores/core** (p. 470).

### E. Plantillas de Sesiones y Microciclos por Nivel (Tables 10.3–10.7, pp. 466, 469, 471, 474)
- **Beginner (`Table 10.3` y `10.4`, p. 466)**:
  - *Con muro*: 10–15 min calentamiento/movilidad -> 20–40 min práctica técnica submáxima -> 10–30 min búlder/vías exigentes -> 3–5 series tracción (Table 9.1) -> 15–30 min core/antag/estab (8–12 series totales, o en otro día) -> 5–15 min vuelta calma.
  - *Sin muro*: 10–15 min calent. -> 5–8 series tracción -> 4–6 series core -> 2–4 series fingerboard repeaters -> 15–30 min antag/estab (8–12 series) -> 5–15 min vuelta calma.
  - *Microciclo 4 días*: Lun `R o S/AA*` | Mar `C/CE/TC` | Mié `S/AA*` | Jue `C/CE/TC` | Vie `R` | Sáb `C/AA*` | Dom `C/CE/TC*`. *(Sin ciclo formal 4-3-2-1 en novatos; tomar varios días seguidos libres cada pocas semanas para tendones, p. 465).*
- **Accomplished (`Table 10.5` p. 469 y `Table 10.6` p. 471)**:
  - *Skill & Stamina (2–4 h)*: 10–15 min calent. -> 75–120 min vías submáximas sin caer (construir hasta **1,000 pies** = ≥30 vías de 30 ft o ≥15 subidas+bajadas) -> 10–30 min búlder/vías límite -> 15–30 min antag/estab (8–12 series, ideal día libre) -> 5–15 min calma.
  - *Max-Strength/Power (1.25–2.5 h)*: 10–15 min calent. -> 30–60 min búlder máximo e hipergravedad -> 20–40 min fuerza/potencia: **3–7 series** antebrazo + **3–7 series** tracción (Tables 8.1/9.1) -> 3–6 series core -> 20–40 min cadena posterior/antag/estab (8–12 series, ideal día libre) -> 5–15 min calma.
  - *Strength/Power-Endurance (1.5–2.5 h)*: 10–15 min calent. -> 30–60 min intervalos en vías/Treadwall o 4×4 -> 20–40 min **5–10 series** dedos + **5–10 series** tracción -> 3–6 series core -> 20–40 min antag/estab -> 5–15 min calma.
  - *Microciclo 4 días #2 (combinado, Table 10.6)*: Lun `R o S/AA*` | Mar `C/CE/TC (Str/Power)` | Mié `C/S/CE (AeEnd)` | Jue `TC/AA*` | Vie `R` | Sáb `C/AA*` | Dom `C/CE/TC*`.
- **Advanced (`Table 10.7`, p. 474)**:
  - *Max-Strength/Power (1.5–2.5 h)*: 10–15 min calent. -> 30–60 min búlder límite/hipergravedad -> 30–45 min **7–10 series** dedos + **7–10 series** tracción -> **4–8 series** core total -> 20–40 min posterior/antag/estab (8–12 series, ideal día libre) -> 5–15 min calma.
  - *Strength/Power-Endurance (1.5–2.5 h)*: 10–15 min calent. -> 45–60 min intervalos vías límite / Treadwall / 4×4 -> 30–45 min **7–10 series** dedos + **7–10 series** tracción -> 3–6 series core -> 20–40 min posterior/antag/estab -> 5–15 min calma.
  - *Aerobic Capacity (2–4 h)*: 10–15 min calent. -> 90–180 min vías submáximas sin caer hasta **1,200 pies** (≥40 vías de 30 ft) O hasta **8 intervalos de 3–5 min** en Treadwall a RPE 5–8.5 (ratio 1:1) -> 3–6 series core -> 15–30 min antag/estab (8–12 series) -> 5–15 min calma.

### F. Reglas para Poblaciones Especiales (Ch. 10, pp. 477–492; Ch. 13, pp. 574–575, 592–595)
- **Mujeres (pp. 477–479)**: Misma respuesta neuromuscular al entrenamiento de fuerza específica que hombres -> priorizar fuerza máxima de dedos/tracción + core/antagonistas; mayor beneficio relativo de 20–40 min de carrera/aeróbico varias veces/sem para optimizar % graso y ratio fuerza-peso; monitorizar fase del ciclo menstrual con mejor rendimiento personal para ubicar sesiones pico (Davis 1991 halló mayor fuerza de agarre en fase menstrual).
- **Mayores de 50 años (pp. 479–481)**: Calentamiento obligatorio **≥30 min completos**; tratar movimientos arriesgados como señal de **STOP** (no de precaución); **evitar** campus dinámico, bloqueos/dominadas a 1 brazo, dinámicos frecuentes y búlder V-duro; planificar descansos estrictos (evitar días intensos consecutivos); suplementar glucosamina sulfato + MSM (1.5–3 g/día cada uno, p. 577).
- **Jóvenes / Junior (pp. 481–492, 574–575, 592–595)**:
  - **6–9 años**: Cero fuerza intensiva; aprendizaje motor lúdico + ejercicios de peso corporal básicos (dominadas, flexiones, core).
  - **10–15 años (pico de crecimiento: chicas ~11.5, chicos ~13.5)**: Máx. **3–4 días/sem** de escalada (alternar cuerda y búlder; NO especializarse solo en búlder ni en un único deporte antes de 13–16 años); **20–40 min, 3×/sem** de fuerza moderada (dominadas, bloqueos, open-hand en regletas medianas en pequeñas dosis, laddering lento controlado) + **20–30 min, 2–3×/sem** antagonistas/estabilizadores (15–20 reps ligeras) + **10–15 min** estiramiento nocturno. **PROHIBIDO** double-dyno campus, multipresa lastrada e hipergravedad; **PROHIBIDA** restricción calórica; sueño **9–10 h/noche** (mín. 8 h).
  - **16–18 años**: Introducción gradual de dominada a 1 brazo, multipresa lastrada y búlder con +10 lb, pero **esperar hasta ≥18 años** (o cierre total de placas de crecimiento) para *double-dyno campus* e hipergravedad avanzada (p. 491).

---

## 3. Reglas Explícitas `SI pasa X -> HACER Y`

| Condición (`SI pasa X`) | Acción prescrita (`-> HACER Y`) | Referencia |
|---|---|---|
| **SI** aparece meseta de rendimiento, entrenamiento "plano" o caída de motivación (≥2 signos) | **HACER**: Tomar **1–2 semanas de descanso completo**, repetir el `Self-Assessment Test` e iniciar un nuevo ciclo atacando las debilidades prioritarias | p. 67 |
| **SI** tras varios días de descanso sigue el malestar general e incapacidad de generar fuerza/potencia pico (**fatiga central**) | **HACER**: Tomar **2–10 días adicionales** alejado de escalada y entrenamiento (las células nerviosas tardan hasta 7× más en recuperarse que las musculares) | p. 529 |
| **SI** te levantas con agujetas (DOMS) durante un ciclo indoor/pretemporada | **HACER**: Tomar **≥24 h extra** (1–2 días de descanso) para no truncar la supercompensación. En viaje de fin de semana a roca (2 días seguidos), se puede escalar solo con nutrición óptima, calentamiento largo y moderación | pp. 545–546 |
| **SI** planeas escalar 2 días seguidos en roca | **HACER**: Terminar el Día 1 temprano dejando "gasolina en el depósito", iniciar recarga líquida **4:1 CHO:PRO** en **≤30 min** post-roca y comer más calorías en el Día 2 (12 h nocturnas solo reponen ~80% glucógeno) | pp. 527, 531, 540–541, 601 |
| **SI** quieres rendir al 100% en roca de fin de semana | **HACER**: Dejar los **2 días previos (48 h)** libres de escalada dura (viernes descanso total; jueves máximo antagonistas/aeróbico ligero/ARC) y al menos **1 día de descanso activo** tras el fin de semana | pp. 454, 470, 476 |
| **SI** escalas o entrenas específicamente **4 días/semana** | **HACER**: **NO** añadir ningún otro entrenamiento específico de escalada los 3 días restantes (solo opcional ARC suave, aeróbico general, antagonistas/estabilizadores o movilidad) | p. 601 |
| **SI** aparece cualquier señal inicial de dolor en dedos, tendones o articulaciones | **HACER**: Reducir inmediatamente a **2–3 días/sem** o cesar completamente el ejercicio/escalada para evaluar la lesión; jamás "escalar a través del dolor" | pp. 349, 563, 601 |
| **SI** aparece dolor en polea A2/A4 o tenosinovitis flexora | **HACER**: Cese total de escalada -> hielo/AINEs máx. 3–5 días solo si hay hinchazón -> terapia de movilidad/masilla + calor 10–15 min 3×/día durante 2–4 sem -> **esperar 2 semanas EXTRA tras quedar sin dolor** (~45 días moderado) -> volver 1–2 sem en vías fáciles con **vendaje en H** (mantener vendaje **6 meses**). Si hay *bowstringing* o ≥2 poleas rotas -> médico/cirugía | pp. 563–567 |
| **SI** aparece dolor lateral de codo (epicondilitis/tendinosis lateral) | **HACER**: Cesar escalada/específico -> Fase I (hielo/AINEs máx. 3–7 días solo si hinchado; si no, calor 3×/día + estiramientos 2×/día + Armaid en músculo, nunca en tendón) -> Fase II: `Reverse Wrist Curls` **SOLO fase excéntrica/negativa** + `Reverse Arm Curls` días alternos 2–4 sem sin dolor -> retorno gradual en 6–8 sem (leves) | pp. 279, 583–585 |
| **SI** aparece dolor medial de codo (*climber's elbow*) | **HACER**: Cesar escalada/dominadas/multipresa/campus -> Fase I (2 sem–2 meses hasta ROM sin dolor) -> Fase II: `Pronator Isolation` empezando con un par de libras, 3 días/sem durante 3–4 sem sin dolor + estiramientos 2×/día -> retorno progresivo en 1–2 meses | pp. 581–585 |
| **SI** aparece dolor nocturno en hombro, chasquido (*catching*) o pérdida de fuerza de brazo/agarre | **HACER**: Cesar escalada y movimientos sobre la cabeza; evaluar mediante RMN posible **SLAP tear** o lesión de manguito. En pinzamiento/inestabilidad leve: rehabilitar escápula/manguito en días alternos **por debajo del nivel del hombro** sin dolor | pp. 587–589 |
| **SI** un escalador adolescente (11–18 años) siente dolor/hinchazón en articulación media del dedo (PIP) | **HACER**: **Cese ABSOLUTO de escalada** + radiografía para descartar fractura de placa de crecimiento; reposo **2–6 meses** hasta ser asintomático (si recurre, pausa hasta 1 año) | pp. 574–575, 593–594 |
| **SI** aparece un *flash pump* en la primera vía del día | **HACER**: Alargar calentamiento, añadir movilidad/masaje y escalar varias vías de dificultad creciente antes de tocar proyectos | p. 617 |
| **SI** durante entrenamiento aeróbico (ARC / Threshold / Route Intervals) aparece bombeo ardiente o jadeo fuerte | **HACER**: Cortar el intervalo antes de tiempo o bajar inmediatamente a vías más fáciles para no invadir la zona anaeróbica láctica | pp. 401, 404, 406 |
| **SI** los bíceps se bombean antes que los antebrazos | **HACER**: Escalar, chapar y reposar con **brazos estirados** colgando del esqueleto (con escápula activa, no laxa) | pp. 600, 613 |
| **SI** te estancas en 5.11–5.12 tras 2–3 años solo escalando | **HACER**: Introducir entrenamiento polarizado de aislamiento (fuerza máxima aláctica en multipresa/HIT + capacidad/potencia aeróbica local), evitando abusar del bombeo anaeróbico láctico | pp. 215–216, 347 |

---

## 4. Errores Graves y Combinaciones Prohibidas Advertidas por Hörst

1. **Entrenar multipresa o campus con `Full Crimp` (thumb lock)** -> Estrés extremo en poleas A2/A4 y articulaciones DIP/PIP; usar siempre `Half Crimp`, `Open Crimp` u `Open Hand` (pp. 357, 361, 380).
2. **Hacer multipresa, campus o hipergravedad sin prerrequisitos** -> Prohibido campus con <2 años o <5.11/V5; prohibido `Double Dynos` con <4 años, <5.13/V9 o <5 dominadas +33% PC; prohibido campus/multipresa intensa en jóvenes 11–16 años (fracturas epifisarias +600%) y campus dinámico/1-arm en >50 años (pp. 380, 383, 480, 575, 594).
3. **Cuelgues pasivos con brazos totalmente estirados y hombros encogidos/relajados** en dominadas, multipresa, campus, reposos en desplome o recepciones de dinámicos -> Causa directa de SLAP tears e inestabilidad de hombro (pp. 365, 380, 413, 429, 599–600).
4. **Bajar de 90° de flexión de codo en `Dips`** (p. 302) o **rebotar la barra** en `Bench Press` / `Barbell Deadlift` (pp. 302, 330).
5. **Entrenar en el mismo día ambos protocolos de multipresa Max Weight (`10-Second` + `7-53`)** o **mezclar todos los sistemas energéticos en una sola sesión** (pp. 349, 364).
6. **Abusar del entrenamiento anaeróbico láctico ("pump lust" >2–3 días/sem o >3–4 sem seguidas)** -> La acidosis crónica daña enzimas y mitocondrias, reduciendo la resistencia y causando sobreentrenamiento (pp. 229, 347, 386–387).
7. **Volumen excesivo de fuerza/potencia en una sesión** (ej. 12 series de campus, 30 series de dominadas o 60 min de multipresa) o **entrenar potencia/campus en fatiga alta** (pp. 219, 380, 426).
8. **Escalar o entrenar específicamente >4 días/semana** o encadenar **3–4 días seguidos** de escalada dura (salvo contados *outliers* genéticos) -> Sobreentrenamiento y lesiones (pp. 601, 614).
9. **Hacer "cramming" (aumentar volumen/intensidad) en la semana previa a un viaje o competición** en lugar de hacer *taper* (pp. 451–453).
10. **Orden invertido en días dobles o sesiones**: Hacer fuerza/escalada por la mañana y aeróbico por la tarde (siempre aeróbico temprano y escalada/fuerza 6–8 h después, p. 217), o hacer ejercicios específicos antes que la escalada real (pp. 217, 469).
11. **Estiramiento estático en frío** (lesiona) o **estiramiento estático excesivo de flexores de antebrazo antes de escalar** (reduce fuerza máxima y potencia hasta 1 hora, pp. 255, 264).
12. **CrossFit, culturismo, entrenamientos de hipertrofia en piernas/antagonistas o >50 km/sem de carrera** en escaladores de búlder/deportiva -> Hipertrofia contraproducente o efecto catabólico en fuerza/potencia (pp. 196, 234–235, 298, 336, 409).
13. **Uso crónico de AINEs ("Vitamin I") >3–5 días**, **fumar**, **alcohol post-entreno**, **dietas low-carb/keto**, **fase de carga de creatina (10–20 g/día)** y **aplicar calor o Armaid directamente sobre tendones, epicóndilos o zonas hinchadas** (pp. 250, 501, 515–517, 537, 544–545, 548, 578).
14. **Visualización asociada negativa** (preprograma el fracaso, p. 107) y **práctica bloqueada excesiva** más allá de 2–3 repeticiones exitosas (estanca la transferencia *on-sight*, pp. 143, 145).

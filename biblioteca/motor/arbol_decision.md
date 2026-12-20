---
titulo: "Árbol de Decisión Operativo del Motor de Entrenamiento de Escalada"
capa: "Capa 2 — Síntesis Operativa del Motor de Decisión"
version: "2.0"
fuentes_auditadas:
  - book_01_climbing_bible_technical
  - book_02_beastmaking
  - book_03_climbing_bible_practical
  - book_04_science_of_climbing
  - book_05_training_for_climbing
  - book_06_rock_warriors_way
  - book_07_new_alpinism
  - book_08_self_coached_climber
---

# Árbol de Decisión Operativo End-to-End

Guía algorítmica paso a paso aplicable a **cualquier escalador** (principiante a élite; joven `<16`, adulto, mujer o máster `>50`; bloque, deportiva, multipitch o alpinismo; sano o lesionado). Todos los umbrales y derivaciones provienen estrictamente de los 8 manuales auditados (`book_01` a `book_08`) y se sincronizan con `biblioteca/motor/tests_benchmarks.json` y `biblioteca/motor/reglas_decision.json`.

---

## Paso 1 — Intake Completo (Perfil, Calendario, Carga Externa y Seguridad Clínica)

Antes de prescribir cualquier sesión o mesociclo, el motor recopila y valida **4 bloques obligatorios** (fuente de estado real: `training/profile.json`, `training/logs.json`, `training/benchmarks.json`):

### 1.1 Clasificación de Nivel, Edad Biológica y Población Especial
1. **Nivel técnico-físico (`book_05` Table 10.2, p. 463; `book_08` pp. 291–293; `book_04` p. 126):**
   - **Novice (`Beginner`):** `<1 año` de experiencia; top-rope `≤5.10` (`≤6a+`); bloque `≤V3` (`≤6A+`). Reparto objetivo: **75%** escalada real / **20%** acondicionamiento general / **5%** específico (`book_05` p. 464).
   - **Intermediate (`Accomplished`):** `1–3 años` activos; deportiva hasta `5.12` (`7b+`), trad `≤5.10+`, bloque `V4–V8` (`6B–7B`). Reparto: **60%** escalada / **30%** específico / **10%** general (`book_05` p. 468).
   - **Advanced:** `>3 años`; *on-sight* `≥5.12` (`7a+/7b`), *redpoint* `≥5.13` (`7c+`), bloque `≥V9` (`7C`). Reparto: **40%** escalada / **50%** específico / **10%** general (`book_05` p. 473).
   - **Elite:** consolidación `≥F8b+/V11+` o volumen anual `800–1,000 h` en alpinismo (`book_04` p. 220; `book_07` pp. 47–48).
2. **Filtros obligatorios por edad / población (se aplican ANTES de cualquier protocolo):**
   - **Niños prepuberales (niñas `≤11`, niños `≤13` / `6–9` años):** CERO multipresa intensa, CERO campus, CERO *full crimp*, CERO déficit calórico. Calentamiento `30–35 min` (`≥20 min` general) + juego/técnica + fuerza multiarticular peso corporal `15–20 min` (`book_03` pp. 190, 231, 235; `book_05` p. 482).
   - **Jóvenes puberales (`10–15` años; cierre epifisario hasta `~18`):** Máx. `3–4 días/sem` alternando cuerda y bloque; **PROHIBIDO** *campus board*, *double dynos*, *MAW/MED*, multipresa lastrada, hipergravedad, *full crimp* y restricción calórica (`book_01` pp. 58, 219–220, 568; `book_04` p. 126; `book_05` pp. 485–491, 574–575). Progresión más lenta en chicas durante la pubertad y reducción temporal de carga durante estirones/aumento de peso (`book_03` pp. 231–232, 238). Sueño obligatorio `9–10 h/noche` (`book_05` p. 491).
   - **Jóvenes `16–18` años:** Introducción gradual de fuerza específica solo sin dolor PIP; esperar `≥18 años` (o cierre epifisario confirmado) para *double dynos* e hipergravedad avanzada (`book_05` p. 491).
   - **Mujeres:** Priorizar fuerza máxima de dedos/tracción (misma respuesta neuromuscular que hombres); monitorizar fase del ciclo menstrual con mejor rendimiento para ubicar sesiones pico (`book_05` pp. 477–479). Vigilar déficit energético / tríada de la atleta (`book_01` pp. 568–570; `book_05` p. 336).
   - **Máster `>50` años:** Calentamiento obligatorio **`≥30 min` completos**; evitar campus dinámico, bloqueos/dominadas a 1 brazo, dinámicos frecuentes y búlder extremo repetido; prohibir días intensos consecutivos (`book_05` pp. 479–481).

### 1.2 Calendario, Disciplina, Equipamiento y Carga Externa
- **Disciplina y estilo objetivo:** `boulder` | `sport_lead` | `specific_project` (desplome/vertical/regletas/resistencia/placa) | `multipitch_endurance` / alpinismo | `general_improvement`.
- **Horizonte temporal:** Semanas disponibles hasta objetivo principal (`<6`, `6–10`, `12–16`, `16–24+`, o temporada continua con roca cada fin de semana) y disponibilidad semanal (`2–6 días/sem`, minutos/sesión). Referencia realista de expectativa por temporada (`book_08` p. 300): `3–4 días/sem` con roca → hasta `+4 subgrados`; `2–3 días/sem` → `+2 subgrados`; `<2 días/sem` → mantenimiento.
- **Carga externa y estrés vital:** Registrar horas semanales de deportes aeróbicos/montaña (bici, carrera, esquí de montaña), trabajo físico, sueño y viajes planificados (si hay viaje conocido con `2 sem` de antelación, sobrecargar 1 sem antes y usar el viaje como descarga, `book_07` pp. 99–100; si el volumen anual se desconoce, estimar `200–500 h/año` según ocupación, `book_07` p. 224).

### 1.3 Semáforo Clínico de Lesiones y Dolor (Filtro de Bloqueo Inmediato)
| Estado Detectado | Acción Obligatoria del Motor | Fuente |
|---|---|---|
| **ROJO — Bandera médica aguda:** chasquido/*pop* en dedo, *bowstringing*, incapacidad de flexión PIP/DIP, dolor/hinchazón PIP en `<18 años`, dolor nocturno o *catching* en hombro (posible SLAP), bloqueo de rodilla, fiebre/infección | **BLOQUEAR plan de entrenamiento normal.** Derivar a diagnóstico médico/fisioterapeuta. En `<18` con dolor PIP: cese absoluto `2–6 meses` hasta RMN/radiografía. Con fiebre: parada total. | `book_01` (pp. 542, 568); `book_04` (p. 213); `book_05` (pp. 564–566, 574–575, 588–589, 593); `book_07` (pp. 97–99) |
| **ÁMBAR — Lesión activa controlada o dolor `≥4/10` (o `≥3/10` que NO vuelve a *baseline* en `24 h`)** | Activar **Modo Rehabilitación** (`phaseType: rehab_foundation`) aplicando restricciones de `biblioteca/reglas_lesiones.json`: bloquear categorías lesivas (`campus`, `finger_max`, `pull_max` según articulación) e insertar protocolos específicos (báscula/Tindeq + H-taping en polea; fuerza lenta/excéntrica `3×/sem` en codo; escápula bajo hombro en hombro). | `book_01` (pp. 534, 540–559); `book_04` (pp. 217–218); `book_05` (pp. 563–589) |
| **VERDE — Sano o historial antiguo (`history`) sin dolor (`0–2/10` estable en 24 h)** | Pasar al **Paso 2 (Batería Diagnóstica)** manteniendo prehab obligatorio de zonas con historial (calentamiento `≥100 movs`, estabilizadores `2×/sem`, lumbricales/antagonistas). | `book_01` (p. 534); `book_02` (pp. 302–318); `book_05` (p. 598) |

---

## Paso 2 — Batería Diagnóstica de 5 Ejes y Detección de Cuellos de Botella

Ejecutar los tests apropiados al nivel y disciplina (catálogo completo parametrizado en `biblioteca/motor/tests_benchmarks.json`) para identificar los **1–2 cuellos de botella prioritarios** (`book_01` pp. 601–604; `book_05` pp. 62–66; `book_08` pp. 291–298):

| Eje Diagnóstico | Tests Clave (Ver `tests_benchmarks.json`) | Regla de Detección de Cuello de Botella (`LIMITANTE`) | Acción de Priorización en Mesociclo |
|---|---|---|---|
| **Eje 1: Dedos (`fingers`)** | • Suspensión 14 mm PC (`0–30 s` Bajo / `30–50 s` Medio / `50+ s` Alto, `book_04` p. 123)<br>• Prerrequisitos MAW/MED (`<35 s` 20 mm o `<10 s` 10 mm, `book_04` p. 126)<br>• 5 s Máx 10 mm (`≥+33% PC` élite, `book_05` p. 351)<br>• Diagnóstico Core vs. Dedos en desplome (`book_02` p. 266) | **Limitante de fuerza de dedos** si:<br>1) `<30 s` en 14 mm (o `<35 s` en 20 mm) para nivel intermedio+;<br>2) Pierde pies en desplome con presas malas pero los mantiene en cazos (`book_02` p. 266);<br>3) Reajusta dedos en listones de campus (`book_04` p. 139). | • Si no cumple prerrequisitos MAW/MED: escalada en muros `<30°` con regletas (`book_03` p. 112) + barra `1–2 min` / `Hang On` >30 s (`book_01` p. 221; `book_04` p. 127).<br>• Si cumple prerrequisitos: bloque **4 sem MAW (18 mm) → descarga → 4 sem MED** (`book_04` p. 124) + *board* `2×/sem`. |
| **Eje 2: Tracción y Fuerza General (`pull_strength`)** | • Dominada lastrada 1RM / 5RM o Brzycki (`7–10 reps`, `book_04` p. 133; `book_05` p. 411)<br>• VBT MPV dominadas (`50–100% 1RM`, `book_04` pp. 128–129)<br>• Dominadas estrictas máx. (`<10` bloquea *footless*/campus, `book_02` p. 242; `≥3×12` desbloquea lastradas `4×4`, `book_03` p. 172)<br>• *Deadlift* (`Table 6.1`, `book_05` p. 330) y *Alpine Combine* (`book_07` p. 212) | **Limitante de tracción/potencia** si:<br>1) `<10` dominadas estrictas (o `<15` en alpinismo `book_07` p. 212);<br>2) No sube rápido entre listones de campus (`book_04` p. 140);<br>3) Dedos fuertes (`>50 s` en 14 mm) pero bloque máx. inferior al rango exigido por la vía objetivo (`book_08` p. 297). | • `<1` dominada → método excéntrico (`book_04` p. 133).<br>• `1–10` dominadas → progresión a `3×12` sin fallo (`VL20`).<br>• `≥10` dominadas → dominadas lastradas `VBT/VL20` (`80–90% 1RM`, 3–5 reps) en bloques de `5–6 sem` (`book_02` p. 254) + *Deadlift* `≤2×/sem` (`book_05` p. 330). |
| **Eje 3: Pirámide de Resistencia (`endurance_pyramid`)** | • 4 Pirámides `1-2-4-8` + Equivalencia Bloque vs. Vía (`book_08` pp. 291–297)<br>• Test Aeróbico 20 min continuos (brecha típica `2.5` grados, `book_08` p. 298)<br>• Test 4×4 homogéneo (estándar `máx − 3 a 4` V, `book_08` p. 298)<br>• Test Continuo 20 mm (`~45 s` interm / `60–90 s` 5.13 / `>90 s` 5.14, `book_05` p. 351)<br>• Intermitente 10:3 vs. Continuo (`book_01` p. 294)<br>• Test `AeT` Nasal (`≤10%` de `AnT`) + `Alpine Combine 1,000 ft` (`book_07` pp. 65, 212) | **Sub-diagnóstico preciso:**<br>• **ADS / Aeróbico sistémico:** disnea/boca abierta en Z1 o `AeT >10%` bajo `AnT` (`book_07` p. 67).<br>• **Aeróbico local:** brecha `>2.5` grados en test 20 min (`book_08` p. 298) o fallo en intermitente 10:3 (`book_01` p. 294).<br>• **Anaeróbico / PE:** `4×4 < máx−4 V` (`book_08` p. 298) o `20 mm continuo <45–60 s` teniendo bloque fuerte. | • **ADS:** `>75%` volumen en Z1 estricta nasal, CERO Z4 (`book_07` p. 67).<br>• **Aeróbico local:** `ARC` (`20–45 min`, `≤2/5` pump) + reposo activo `3–10 s` → `Threshold Intervals` (`RPE 7–8.5`, `book_05` p. 404).<br>• **PE:** bloque breve `2–3 sem` (máx. 6–10 sem en `book_08`) de `Repeaters 10:5`, `4×4` o *Roped Laps* (`≤2–3×/sem`). |
| **Eje 4: Movilidad y Core (`mobility_core`)** | • Test Hombro/Torácica supino (manos tocan suelo sin arquear lumbar, `book_01` p. 334)<br>• Sentadilla profunda (talones pegados, sin *butt wink* antes 90°, `book_02` p. 292; `book_04` p. 198)<br>• *Front Lever* (`15 s` para subir progresión, `book_03` p. 184)<br>• *Windscreen Wipers* piernas rectas (`book_02` p. 276)<br>• Espalda del escalador (*sway-back*, `book_04` pp. 215–217) | **Limitante movilidad/core** si:<br>1) Falla test supino hombro o sentadilla con talones;<br>2) Pierde pies en desplome **incluso en cazos buenos** (`book_02` p. 266);<br>3) Presenta *sway-back* (hipercifosis + hiperlordosis). | • **Postura *sway-back*:** 1.º inhibir/relajar los 10 hipertónicos (SMR/PNF en días libres) → 2.º fortalecer los 11 inhibidos (`book_04` pp. 215–217).<br>• **Rigidez cadera/hombro:** dinámica pre-sesión + `≥10 min/día` estático (`book_02` p. 285) + aplicarlo escalando.<br>• **Core:** en pared/barra (`Front Lever`, `No Cut Loose`, `ab roll-out`), nunca *crunches* (`book_04` p. 188). |
| **Eje 5: Mental, Técnica y Táctica (`mental_tactics`)** | • Cuestionario 7 preguntas *Rock Warrior's Way* (`book_06` pp. 51–52)<br>• `Self-Assessment Test` 30 ítems (`Table 2.1`, pilar más bajo >5 pts de diferencia, `book_05` p. 65)<br>• `Score Your Technical Ability` 12 técnicas (`book_05` p. 148)<br>• Encuesta compañeros + Vídeo fotograma a fotograma (`book_08` pp. 293, 344)<br>• Evaluación 5 mejores vs. 5 peores (`book_08` p. 294) | **Limitante mental/técnico** si:<br>1) Cualquier «sí» en las 7 preguntas de `book_06` (apnea, miedo ilusorio, gritar *Take!* en caída limpia, mentalidad de destino);<br>2) Pilar Mental o Técnico `>5 pts` inferior al Físico en `Table 2.1`;<br>3) Brecha notable entre pirámide interior y exterior (`book_08` p. 292). | • **Miedo a caer / control:** ciclo *Preparation → Transition → Action* + *Falling Practice* 3 etapas (`book_06` pp. 398–402) + caídas de calentamiento (`book_06` p. 265).<br>• **Técnica:** 2 sesiones/sem de drills frescos (`Silent Feet`, `Glue Hands`, `Same-Side-In`, `book_03` & `book_08`) en terreno `2–3` grados bajo nivel. |

> **Regla de Oro Anti-Sesgo (`book_01` p. 168; `book_04` p. 106; `book_08` p. 37):** Antes de concluir "falta fuerza", descartar siempre técnica/equilibrio (vídeo + *offset balance*) y comprobar variables cruzadas (ej. dedos `>50 s` en 14 mm + fallo en bloque desplomado = déficit de *contact strength*, core o movilidad, NO más multipresa).

---

## Paso 3 — Matriz de Selección del Modelo de Periodización

Seleccionar **UN único modelo activo** según estado clínico, nivel, semanas disponibles, disciplina y frecuencia de roca en fin de semana:

| Perfil / Escenario del Escalador | Modelo Seleccionado | Estructura de Mesociclos y Duración | Mantenimiento y *Tapering* | Referencias Exactas |
|---|---|---|---|---|
| **Lesión activa** (polea, codo, hombro, placa crecimiento) | **Rehabilitación Estructurada (`rehab_foundation`)** | Fase I Calma/carga óptima (1–4 sem) → Fase II Remodelado progresivo (4–12 sem) → Retorno gradual en terreno fácil | Sin *taper*. Mantener cualidades no afectadas (ej. pierna/core/aeróbico suave o mano sana sin dolor). | `book_01` (pp. 540–559); `book_04` (pp. 217–218); `book_05` (pp. 563–594) |
| **Principiante (`<1 año` o pirámide incompleta `<5.10/V3`)** | **Progresivo / Lineal Simple (sin bloques complejos)** | Escalada variada (`75%`) + técnica fresca + base aeróbica (`ARC`) + acondicionamiento general (`20%`). Pirámides `1-2-4-8` de `7–10 sem`. | Tomar varios días seguidos libres cada pocas semanas para tendones (`book_05` p. 465). Sin *taper* formal. | `book_01` (p. 610); `book_04` (p. 236); `book_05` (pp. 464–466); `book_08` (pp. 314, 327–333) |
| **Avanzado / Élite con `≥2` picos anuales o `6–9` sem hasta objetivo** | **ATR por Bloques** *(Árbitro por defecto)* | **Acumulación** (2–3 sem: volumen/base fuerza/aeróbico) → **Transformación** (2–3 sem: potencia/RFD/PE específico) → **Realización** (2–3 sem: *taper* + pico). Regla conjugada `80/20`. | Mantenimiento `20%` de cualidades secundarias. *Taper* **2 sem** (`-41–60%` volumen, intensidad constante) + `2 días` descanso pre-objetivo. | `book_04` (pp. 237–239, 246–252); `book_01` (pp. 596–599) |
| **Temporada de roca continua (roca cada fin de semana)** | **DUP (*Daily Undulating Periodization*)** | Semana equilibrada con `1–2` estímulos/sem de cada sistema energético (Fuerza/Potencia + Aeróbico + PE según disciplina) + `2` sesiones breves de core/antagonistas/estabilizadores + **viernes descanso total** + Sáb–Dom roca. | Mantiene los 3 sistemas durante meses. *Mini-pico* semanal si objetivo es domingo (`book_01` p. 598) o *taper* `1 sem` pre-viaje clave (`book_05` p. 453). | `book_05` (pp. 457–459, Table 10.1); `book_01` (p. 598) |
| **Intermedio / Avanzado con `10 sem` limpias pre-viaje deportiva** | **Ciclo `4-3-2-1`** (10 sem) | **4 sem** Skill & Stamina (aeróbico, `<20%` límite) → **3 sem** Fuerza Máx/Potencia → **2 sem** (máx. 3) PE anaeróbica (`3` duras + `1 ARC`) → **1 sem** Taper. | *Taper* `1 sem` (Día -5: `-50%` series; Día -3: `-75%` series; Días -2/-1: descanso). | `book_05` (pp. 453, 455–456) |
| **Bloquero o ventana corta de `6 sem` entre viajes** | **Ciclo `3-2-1`** (6 sem) *(o `ATR` 6 sem)* | **3 sem** Fuerza Máx/Potencia → **2 sem** Fuerza/Potencia-Resistencia (manteniendo `1 día/sem` aeróbico) → **1 sem** Taper. | *Taper* `1 sem` o `2 sem` (si viaje mayor de bloque, `book_02` p. 61). | `book_05` (pp. 456–457); `book_02` (p. 61) |
| **Viaje de deportiva de resistencia (`14–16 sem`) manteniendo dedos todo el año** | **Base + Peak (`Feehally`)** | Constantes anuales: dedos (`1–3×/sem`) + flexibilidad diaria. **8 sem Base** (`~2 h/sem` Long + `2×/sem` Short) → **6 sem Peak** ultra-específico al estilo de la vía → **2 sem Taper**. | *Taper* **2 sem** al `~40%` del volumen habitual con intensidad máxima y regeneración de piel. | `book_02` (pp. 59–62, 233) |
| **Intermedio que necesita fuerza neural antes de volumen** | **Periodización Lineal Inversa** | Fuerza máxima / potencia primero (reclutamiento fibras II) → aumento progresivo de volumen / resistencia aeróbica → *Taper* `3 sem` → Pico. | *Taper* `2–3 sem` (`-41–60%` volumen, intensidad constante). | `book_04` (pp. 243–246) |
| **Multipitch, Alpinismo, Gran Pared o `ADS` severo (`≥16 sem`)** | **Transición → Base → Específico → Taper (`House & Johnston`)** | **Transición** (`4–8 sem`, fuerza general `50–60%` + Z1) → **Base** (`12–24 sem`: Bloque 1 Max Strength `85–90%` sin fallo + Z1; Bloque 2–3 conversión `ME` + Z1 con lastre `≤30% PC`) → **Específico** (`2–8 sem`, *solo si Base `≥12 sem`*) → **Taper**. | Si `<12 sem` de Base o `<4 meses` totales: **omitir Específico** (`book_07` p. 306). *Taper*: `2 sem` (`-50%` vol + bajada intensidad) si `≥4 meses`, o `4–7 d` si `<4 meses`. Pico dura hasta `6 sem` (reinsertar `2–3 sem` Base para extenderlo, `book_07` p. 329). | `book_07` (pp. 76–82, 294–329) |

---

## Paso 4 — Arquitectura Intra-Sesión e Inter-Sesión (Cero Interferencia)

### 4.1 Orden Estricto Intra-Sesión (Protección contra Interferencia `mTOR / AMPK`)
El entrenamiento de fuerza activa la vía anabólica **`mTOR`** y la resistencia activa la vía catabólica **`AMPK`**: son vías opuestas que se interfieren si se mezclan mal (`book_04` pp. 231–232).

```
1. CALENTAMIENTO GENERAL (≥10 min adultos; ≥20 min niños; ≥30 min totales si >50 años)
   + Movilidad dinámica (Cossack squats, thoracic bridge) + SMR/flossing (≤2 min si ROM limitado).
   [PROHIBIDO estiramiento estático >8 s ni fatigar manguito con goma: book_04 pp. 42, 108, 110]
        │
        ▼
2. CALENTAMIENTO ESPECÍFICO EN MURO (≥100 movimientos progresivos obligatorios antes de regletas/intensidad alta;
   finalizar con travesía suave, dinámicos suaves y/o caídas progresivas de calentamiento)
   [book_01 p. 627; book_03 pp. 19, 25; book_04 p. 214; book_06 p. 265]
   + Opcional PAP en muy avanzados (>85% 1RM / ≤3 s + 7–12 min descanso activo, book_04 p. 118)
        │
        ▼
3. BLOQUE NEURAL / TÉCNICO FRESCO (elegir según foco del día, NUNCA bajo fatiga):
   • Técnica / Movimiento deliberado (20–45 min en terreno −2/−3 grados) [book_03 p. 17; book_08 p. 322]
   • Fuerza Máxima de Dedos (Max Hangs) y/o Tracción Máx. (VBT/VL20) → Potencia/Campus/RFD
     (SIEMPRE Fuerza Máx. ANTES que Potencia/RFD, book_04 p. 229; Campus máx. 30 min y corte al −15–20% vel.)
   • O Escalada de Rendimiento / Búlder Límite (≤40–50 min, descansos ≥3–4 min, parar si cae en mov. 3)
        │
        ▼
4. BLOQUE METABÓLICO / COMPLEMENTARIO (SOLO si es compatible con el bloque 3):
   • Si Bloque 3 fue Fuerza Máx/Bloque:
       - PERMITIDO: Aeróbico local muy suave al final (ARC ≤2/5 pump / ≤40% máx., book_02 p. 228; book_08 p. 322)
         o acondicionamiento en grupos NO fatigados / antagonistas / core breve (book_04 p. 228).
       - PROHIBIDO: PE/anaeróbico láctico intenso tras Max Hangs si compromete recuperación tendinosa,
         ni escalar duro tras Repeaters de alto volumen (7:3×7–14, book_01 p. 310).
   • Si la sesión es MONO-OBJETIVO de Resistencia (PE 4×4 / Repeaters / Threshold / Laps):
       - Ejecutarla fresca tras calentamiento (15–20 min descanso si se combinan 2 ejercicios, book_08 p. 324).
       - NUNCA hacer resistencia larga/aeróbica ANTES de fuerza máxima (book_02 p. 228; book_04 p. 231).
        │
        ▼
5. VUELTA A LA CALMA (10–25 min):
   • Escalada/ARC muy suave (lavado) + 5–20 min SMR / estiramiento estático suave (20–60 s)
     [book_01 p. 322; book_05 p. 597; book_08 p. 323].
   • Recarga nutricional 4:1 CHO:PRO en ≤30 min si sesión larga o días seguidos [book_05 p. 540].
```

### 4.2 Arquitectura Inter-Sesión (Separaciones Mínimas, Gimnasio, PNF, Deportes Externos y Roca)
1. **Regla de oro de ritmo semanal tras día de descanso (`book_01` p. 614):**
   $$\text{Descanso} \rightarrow \text{Día 1: Explosivo / Campus / Potencia} \rightarrow \text{Día 2: Fuerza exigente} \rightarrow \text{Día 3: Resistencia / Volumen} \rightarrow \text{Descanso}$$
   *(Para la mayoría de escaladores: **NUNCA `>2` días consecutivos** de escalada dura ni **`>4` días/sem** de escalada + específico; mínimo **`≥1` día/sem de descanso completo**, `book_05` pp. 454, 601; `book_08` p. 320).*
2. **Separaciones mínimas obligatorias por estímulo:**
   - **`highTendonLoad` (Max Hangs, Board límite, Campus, Repeaters intensos):** **`≥48 h`** (estándar **48–72 h**, máx. `2×/sem`, `book_01` p. 225; `book_04` p. 137; `book_05` p. 366).
   - **Repeaters Anderson (9×6), HIT Strength-Endurance, ME (*Water Jug Carries*) y días clave Específicos alpinos:** **`≥70–72 h`** (`book_04` p. 172; `book_05` p. 392; `book_07` pp. 284, 321).
   - ***Short Endurance* (`4×4` / PE 70–80%):** **día de descanso obligatorio al día siguiente** (`book_02` p. 231).
   - **Gran escalada / encadenamiento `>15–20 h`:** **`3–5 días`** solo recuperación (mínimo absoluto `3 días`, `book_07` p. 525).
3. **Días de gimnasio (pesas), antagonistas y PNF:**
   - **Pesas / fuerza general / antagonistas (`2×/sem`):** preferiblemente en **días sin escalada** (y con **1 día libre** antes de escalar duro si es pesada; `≥2 días` entre mismo grupo muscular, `book_01` p. 515; `book_05` p. 452). *Deadlift* máx. `2×/sem` (`book_05` p. 332).
   - **PNF postural (CR/CRAC):** estrictamente en **días sin escalada** (`book_04` pp. 222–224).
   - **Multipresa NO es un día de descanso** (*"Fingerboarding is not a rest day"*, `book_02` p. 350).
4. **Integración de deportes externos (bici, carrera, esquí, montaña):**
   - **Sesión dividida en el mismo día:** aeróbico **por la mañana** y fuerza/escalada **6–8 horas después** por la tarde — **NUNCA al revés** (`book_05` pp. 217, 454). En día alpino combinado de roca + marcha: **escalar técnico primero** y caminar/subir por la tarde (`book_07` p. 321).
   - **Límite de interferencia:** si el objetivo es bloque o deportiva, evitar `>50 km/sem` de carrera y CrossFit/hipertrofia de piernas (`book_05` pp. 196, 336, 409). Mantener aeróbico externo en **Z1 (`55–75% FC máx`, nasal)** para no destruir `mTOR` ni acumular acidosis (`book_07` pp. 64–68).
5. **Integración de Roca en Fin de Semana:**
   - **Opción A — Máximo rendimiento Sáb–Dom (`book_05` pp. 454, 470, 476):** dejar **48 h previas libres** de escalada dura (Jue máx. antagonistas/ARC suave; **Vie descanso completo**; Sáb–Dom roca; Lun descanso activo).
   - **Opción B — Rendimiento pico el Domingo (`book_01` p. 598):** Lun–Mar duro → Mié descanso → Jue–Vie sesiones **cortas y duras** → Sáb descanso → Dom proyecto.
   - **2 días seguidos en roca (`book_05` pp. 527, 540–541):** terminar Día 1 dejando reserva, ingesta líquida **4:1 CHO:PRO en `≤30 min`** y aumentar calorías el Día 2.

---

## Paso 5 — Árbol de Reajuste Semanal en Vivo (`logs.json`)

Al cierre de cada microciclo (y antes de cada sesión clave), el motor evalúa **5 sensores en cascada** (prioridad de arriba abajo):

### Sensor 1 — Dolor Articular/Tendinoso (`0–10` + Regla `24 h`)
- **SI** aparece dolor agudo, chasquido, hinchazón, dolor PIP en `<18 años` o dolor nocturno en hombro → **PARADA INMEDIATA** + protocolo clínico/médico (`book_01` p. 568; `book_05` pp. 563, 588, 593).
- **SI** dolor `≥4/10`, O dolor `≥3/10` que **NO regresa a su *baseline* en `≤24 h`**, O tendencia ascendente en 2 sesiones seguidas → **reducir inmediatamente carga/intensidad** (pasar a `2–3 días/sem`, bajar inclinación/presas mayores, eliminar `highTendonLoad`) y activar prehab/rehab de `reglas_lesiones.json` (`book_01` pp. 523–524, 534; `book_05` pp. 349, 601).
- **SI** dolor `≤2/10` y regresa a *baseline* en `≤24 h` sin tendencia al alza → permitido continuar monitorizando en diario (`book_01` p. 534).

### Sensor 2 — Fatiga Autonómica, Enfermedad y Escala `A–F` (`book_07` pp. 94–99, 106–110)
- **SI** hay **síntomas de enfermedad** (resfriado/malestar) o **fiebre** → **PARAR de entrenar de inmediato**; al volver, aplicar **1 día suave por cada día perdido** (`book_07` pp. 97–99).
- **SI** en el diario se acumulan **`>2 C` seguidas** o **`C + D` en `2 días`**, O **`Morning RHR > +10%`** durante `2+ días`, O **caída marcada de `HRV`**, O **falta de motivación que persiste tras el calentamiento**, O **fallo anormal en el circuito fijo de calentamiento de plafón/multipresa** (`book_02` pp. 210, 216) → **CANCELAR sesión límite**; reconvertir a kilometraje suave (`50–70%`), descanso activo o día libre (`book_02` p. 216; `book_07` pp. 94–96, 108).
- **SI** tras varios días libres persiste incapacidad de generar fuerza/potencia pico (**fatiga central**) → añadir **`2–10 días` extra** sin entrenar (`book_05` p. 529). Si aparecen signos parasimpáticos graves (FC anormalmente baja, insomnio, irritabilidad, amenorrea, fatiga crónica) → **varias semanas de descanso completo** (`book_07` pp. 106–107).

### Sensor 3 — Carga Aguda/Crónica (`ACWR` y Carga Semanal `sRPE` / `horas × 0–10`)
- **SI `ACWR > 1.35`** o la carga semanal (`horas × intensidad 0–10`) presenta un **pico brusco** respecto a las 4 semanas previas (`book_01` pp. 517–519; regla de proyecto `.agent/rules/climbing-coach.md`) o el volumen mensual cayó `>10%` por parón (`book_07` p. 54):
  - Recortar el volumen de la semana siguiente **25–50%** (semana de descarga/consolidación manteniendo técnica/mental, `book_01` p. 596; `book_07` p. 294).
  - Si se perdió **`>10%`** del volumen mensual, **repetir el escalón previo** antes de subir carga (nunca "recuperar lo perdido" en una sola semana, `book_07` p. 54).
- **Ritmo preventivo de descarga:** insertar `1` semana fácil tras cada **`2` o `3` semanas duras** (`2:1` en `book_01` p. 596; `3:1` en `book_01` p. 613 y `book_07` p. 294).

### Sensor 4 — Roca Imprevista, Agujetas (`DOMS`) o Pausa Inesperada
- **SI** surge salida imprevista a roca en mitad de semana → sustituir (NUNCA sumar) el `Training Day` equivalente; respetar **`≥48 h`** antes de la siguiente sesión `highTendonLoad` y no encadenar `>2` días duros seguidos (`book_05` p. 601; `book_08` pp. 320, 327).
- **SI** aparecen agujetas (`DOMS`) en ciclo indoor → tomar **`≥24 h` extra** de descanso para proteger la supercompensación (`book_05` pp. 545–546); revisar si faltó enfriamiento (`ARC + estiramientos`, `book_08` p. 326).
- **SI** pausa imprevista `7–14 días` → activar dosis mínima de mantenimiento (`1–2` sesiones cortas/sem portátil + `1–2` Z1/ARC); si la pausa supera **`>2 semanas`** sin carga, **reintroducir carga progresivamente** a menor intensidad durante varias semanas (`book_01` pp. 516, 642; `book_07` p. 225).

### Sensor 5 — Estancamiento (*Plateau*) y Revisión Quincenal
- **Revisión obligatoria cada `2 semanas`** del diario de entrenamiento (`book_08` pp. 325, 352).
- **SI** se detecta meseta (`pirámide plana con >8–10 intentos/vía`, `book_08` p. 292; o estancamiento `≥10 sesiones` / `4–8 sem` en multipresa, `book_01` p. 235; `book_02` p. 146; o `≥2` signos de entrenamiento plano, `book_05` p. 67):
  1. **Descartar fatiga oculta:** tomar **`1–2 semanas` de descanso/descarga** y repetir autoevaluación (`book_05` p. 67). En fuerza máxima general, probar reducir series `1–2` sesiones o insertar `1–2` sesiones de **isométricos (`3–5 × 5 s`)** (`book_07` pp. 197, 203). En *Water Jug Carries* (ME), si mejora 2 sem y luego empeora → bajar de `2×/sem` a `1×/sem` (`book_07` p. 284).
  2. **Rotar estímulo de dedos:** cambiar método cada `4–8 sem` / `≥10 sesiones` (`MAW → MED → Repeaters → 1 brazo / Long Max Hangs / Tendon Hangs`, `book_01` p. 235; `book_02` p. 146).
  3. **Atacar el eslabón débil real:** volver al Paso 2 (5 ejes) — si el estancamiento lleva `2–3 años` solo escalando en `5.11–5.12`, introducir entrenamiento polarizado (fuerza máx. aláctica + aeróbico local, reduciendo abuso anaeróbico láctico, `book_05` p. 215); usar *Bouldering Pyramids* (`book_08` p. 261) y vídeo fotograma a fotograma (`book_08` p. 344).

# Guía Operativa de Uso del Sistema de Entrenamiento de Escalada (v2.1)

Esta guía explica, paso a paso y sin jerga opaca, cómo poner en marcha y usar cada semana tu ecosistema completo de entrenamiento basado en evidencia: **Base de Conocimiento Científica (3 Capas) + Dashboard PC + App Móvil Android (`Atlas Escalada`) + Coach IA (+ COROS y Análisis de Vídeo)**.

> **Filosofía del sistema:** cero gamificación (ni rachas vacías ni medallas). Todas las decisiones se basan en métricas objetivas (`kg`, `%PC`, `mm`, `s`, `RPE`, `sRPE`, `ACWR`, escala `A–F`, regla de dolor `24 h` y pirámide `1-2-4-8`) trazadas a 8 manuales auditados y 13 estudios científicos.

---

## 1. Visión General del Ecosistema

El sistema separa el **conocimiento científico** (inmutable y auditado), tu **estado vivo de entrenamiento** (archivos JSON en `training/`) y las **interfaces de uso diario** (Dashboard PC, App Móvil y Coach IA).

```mermaid
flowchart LR
    C1["Capa 1: 8 Libros Auditados y 13 Estudios"] --> C2["Capa 2: Motor de Consenso y Decision"]
    C2 --> C3["Capa 3: Contratos JSON v2, CLIs y Validador"]
    C3 --> STATE["Estado Vivo en training/*.json y plan.md"]
    STATE <--> DASH["Dashboard PC - Vite :5173 y API :3001"]
    DASH <-->|"Via A: Wi-Fi LAN o Via B: coach-sync-bundle.json"| APP["Mobile App Android - Atlas Escalada"]
    STATE <--> COACH["Coach IA - Skill climbing-planner"]
    COROS["Reloj COROS via MCP - Opcional"] -.->|"Sueno, HRV, RHR, Carga"| COACH
    VID["3 Clips de Video Tecnico"] -.->|"Rubrica 6 Ejes"| COACH
    COACH -->|"Valida con validar_plan.py exit 0"| STATE
```

### Qué hace cada pieza del sistema

| Pieza | Ubicación real | Función práctica |
| :--- | :--- | :--- |
| **Capa 1 — Fuentes Auditadas** | `biblioteca/libros/book_01..08.md` y `biblioteca/fuentes.json` | 8 manuales de referencia (*The Climbing Bible*, *Beastmaking*, *Practical Exercises*, *The Science of Climbing Training*, *Training for Climbing*, *The Rock Warrior's Way*, *Training for the New Alpinism*, *The Self-Coached Climber*) + 13 estudios revisados por pares. Nunca se cargan enteros en el chat; se consultan por fragmentos exactos. |
| **Capa 2 — Motor de Decisión y Consenso** | `biblioteca/motor/` (`indice_protocolos.json`, `tests_benchmarks.json`, `reglas_decision.json`, `matriz_consenso.md`, `arbol_decision.md`) | 444 fichas indexadas de los libros, 26 tests diagnósticos en 5 ejes, 28 reglas `IF→THEN`, 22 combinaciones prohibidas y 12 tablas que resuelven contradicciones entre autores (p. ej., *Max Hangs*, *full crimp*, *repeaters*, *campus*, *tapering*, jóvenes `<16`). |
| **Capa 3 — Protocolos y Reglas v2** | `biblioteca/protocolos.json`, `biblioteca/reglas_lesiones.json`, `biblioteca/schemas/unified_schema.md` | 83 protocolos ejecutables v2 listos para planificar, 8 reglas clínicas de lesión (`pulley_a2_a4`, `elbow_tendinopathy`, `shoulder_impingement`, `finger_synovitis`, `wrist_strain`, `skin_overuse`, `youth_epiphysis_growth_plate`, `lower_back_knee_overuse`) y el contrato de datos v2. |
| **Estado Vivo del Escalador** | `training/` (`profile.json`, `plan.json`, `plan.md`, `logs.json`, `benchmarks.json`, `sends.json`, `checkins.json`) | Tu fuente única de verdad. Guarda tu perfil, macrociclo activo, diario de sesiones, marcas, encadenes (`1-2-4-8`) y check-ins semanales. |
| **CLIs del Coach y Validador** | `scripts/query_coach_kb.py`, `scripts/validar_plan.py`, `scripts/sync_coach_bundle.py` | Consultan la biblioteca al instante, validan reglas fisiológicas/clínicas de forma determinista (**puerta obligatoria exit `0`**) y gestionan sincronización idempotente + reportes de pirámide y progresión. |
| **Dashboard PC** | `dashboard/` (`http://localhost:5173` + API en `:3001`) | Cuaderno técnico de escritorio con 5 pestañas (`Mi Plan`, `Diario de Registro`, `Progreso y 6 Áreas`, `Mi Perfil`, `Biblioteca Científica`) y servidor LAN para sincronizar con el móvil. |
| **Mobile App Android (`Atlas Escalada`)** | `mobile-app/` (Web dev `:5174` o APK Capacitor) | App de bolsillo para usar con magnesio en el rocódromo: ejecuta tu **Plan Maestro (Coach)** con cronómetro, muestra badges de progresión viva, registra entrenos, encadenes y Check-In semanal, y sincroniza con el PC. |
| **Coach IA (+ COROS y Vídeo)** | Chat con `.agent/skills/climbing-planner/SKILL.md` y `.agent/rules/climbing-coach.md` | Diseña y reajusta tu plan cada semana cruzando tus registros, métricas opcionales de **COROS** y tus **3 clips de vídeo** mediante la rúbrica técnica de 6 ejes, validando cada cambio con `validar_plan.py`. |

### Glosario rápido (para entender todas las siglas sin dudar)

* **`RPE` (1–10):** esfuerzo percibido de la sesión (7 = duro controlado; 8.5 = queda margen de 1–2 reps limpias; 9.5–10 = al límite/fallo).
* **`sRPE` (u.a.):** carga interna de una sesión = `minutos × RPE` (p. ej., `90 min × RPE 7 = 630 u.a.`).
* **`ACWR`:** relación entre la carga de los últimos 7 días (aguda) y la media semanal de los últimos 28 días (crónica). Zona óptima: **`0.8–1.3`**; por encima de **`1.35`** sube el riesgo de sobrecarga y se recomienda descarga.
* **Escala `A–F` (House & Johnston):** nota global de frescura/fatiga de una sesión o semana (`A` sobrado, `B` normal/sólida, `C` plana/fatiga moderada, `D` dura/recortada, `F` agotado/parar).
* **`highTendonLoad`:** sesión con carga tendinosa alta en dedos o campus (multipresa intensa, *board* límite, campus, *repeaters* fuertes). Exige **`≥48 h`** de separación (incluyendo el salto Domingo → Lunes).
* **Separación `mTOR / AMPK`:** `mTOR` gobierna la adaptación de fuerza/potencia y `AMPK` la de resistencia. Nunca se coloca resistencia/láctico antes de fuerza máxima, potencia, campus o técnica fresca.
* **`VL20` / `RIR 2–3`:** parar las series de fuerza general o campus cuando la velocidad cae un 15–20% (dejando 2–3 repeticiones en recámara, **nunca al fallo**).
* **`MAW` / `MED` y regla `±15°`:** `MAW` = peso máximo añadido en regleta estándar (~18 mm); `MED` = regleta mínima sin lastre. La regla `±15°` indica soltar la suspensión en cuanto el ángulo de los dedos se abre más de 15° (fallo técnico antes que fallo mecánico).
* **Regla de dolor `24 h` (Christophersen):** una molestia leve (`≤2/10`) solo es aceptable si vuelve a su nivel basal (*baseline*) en `≤24 h` sin ir a más; si llega a `≥3/10` a las 24 h, `≥4/10` en sesión o no baja en 24 h, se recorta carga de inmediato.
* **`PNF` (CR/CRAC):** estiramiento intenso contracción-relajación; se reserva **solo para días sin escalada**. Antes de escalar está prohibido el estiramiento estático `>8 s` (reduce la fuerza un 17–30%).
* **Pirámide `1-2-4-8`:** base saludable de encadenes en 12 meses bajo tu grado tope (1 en tu tope, 2 en `-1` subgrado, 4 en `-2` y 8 en `-3`).
* **Sincronización idempotente:** puedes importar el mismo archivo `coach-sync-bundle.json` o pulsar sincronizar varias veces sin duplicar registros ni perder datos.

---

## 2. Puesta en Marcha (Paso a Paso Real)

Todos los comandos están pensados para **Windows PowerShell** ejecutados desde la raíz del proyecto (`d:\Descargas\Entrenar Escalada - copia`).

### 2.1 Arrancar el Dashboard en el PC

1. Abre PowerShell en la carpeta del proyecto, entra en `dashboard/` e instala dependencias (solo la primera vez):
   ```powershell
   cd dashboard
   npm install
   ```
2. Arranca a la vez la API local y la interfaz web:
   ```powershell
   npm run dev
   ```
3. Comprueba que ambos servicios están activos:
   * **Interfaz Web (Vite):** abre [`http://localhost:5173`](http://localhost:5173) en tu navegador.
   * **API Express + Sync LAN:** escucha en `http://0.0.0.0:3001` (localmente [`http://localhost:3001/api/health`](http://localhost:3001/api/health) devuelve `{"ok":true,"service":"climbing-personal-planner"}`).
4. **Averigua la IP local de tu PC** (necesaria para sincronizar por Wi-Fi desde el móvil):
   ```powershell
   ipconfig
   ```
   Busca **Dirección IPv4** en tu adaptador de Wi-Fi (por ejemplo, `192.168.1.50`), o obtén la IP directa con:
   ```powershell
   (Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.InterfaceAlias -match 'Wi-Fi|Ethernet' -and $_.IPAddress -notlike '169.254.*' }).IPAddress
   ```
   Tu dirección de sincronización LAN será **`http://<IP-DE-TU-PC>:3001`** (ejemplo: `http://192.168.1.50:3001`).

### 2.2 Usar o compilar la App Móvil (`mobile-app` — Atlas Escalada)

Entra en `mobile-app/` e instala dependencias la primera vez:
```powershell
cd mobile-app
npm install
```

Tienes dos formas de usarla:

* **Opción A — Modo Web local (pruebas rápidas en navegador):**
  ```powershell
  npm run dev
  ```
  Ejecuta automáticamente `node scripts/sync-biblioteca.mjs` y abre la app en [`http://localhost:5174`](http://localhost:5174).

* **Opción B — Compilar el APK Android con Capacitor (uso real en rocódromo):**
  ```powershell
  npm run apk:debug
  ```
  Este script ejecuta en cadena:
  1. `node scripts/sync-biblioteca.mjs` (copia y valida los JSON desde `biblioteca/` y `training/`).
  2. `tsc -p tsconfig.json --noEmit` y `vite build`.
  3. `cap sync android`.
  4. `android\gradlew.bat -p android assembleDebug`.

  El APK instalable se genera en:
  `mobile-app/android/app/build/outputs/apk/debug/app-debug.apk`
  *(Ya incluye `android:usesCleartextTraffic="true"` y `@xml/network_security_config` en `AndroidManifest.xml` para que la sincronización Wi-Fi LAN por HTTP funcione en Android 9+ sin bloqueos de WebView).*

> **Cómo se empaqueta automáticamente tu Plan Maestro (`master_plan.json`):**
> Cada vez que ejecutas `npm run sync-data`, `npm run dev`, `npm run build` o `npm run apk:debug`, el script `mobile-app/scripts/sync-biblioteca.mjs` copia automáticamente `training/plan.json` hacia `mobile-app/src/data/generated/master_plan.json` (junto con `ejercicios.json`, `taxonomia_ejercicios.json`, `fuentes.json`, `reglas_lesiones.json`, `protocolos.json`, `profile.json`, `benchmarks.json`, `sends.json` y `checkins.json`). Así el APK ya lleva embebido tu último plan validado incluso sin conexión.

### 2.3 Importar tu Plan Maestro (Coach) en `mobile-app` (sin tocar las plantillas genéricas)

1. Abre **Atlas Escalada** en el móvil (o en `:5174`).
2. En la cabecera superior derecha, pulsa el botón **`Sync`** (junto al icono del cronómetro y al botón de peso corporal, p. ej. `68kg`). Se abre el modal **«Plan Maestro & Sincronización»**.
3. Permanece en la primera pestaña **`Plan Maestro (Coach)`** (es la que aparece seleccionada por defecto).
4. Pulsa el botón negro **`Importar Plan Maestro empaquetado`** (si ya tenías uno cargado y acabas de recompilar, pondrá **`Recargar Plan Maestro empaquetado`**).
5. Verás confirmarse el título y las semanas de tu macrociclo (ej. *Macrociclo 12 Semanas (v2)*).

> **Tranquilidad total con tus otros planes:** el Plan Maestro vive en su propio almacenamiento (`atlas_master_plan_v1`). Las plantillas genéricas y planes que crees en la pestaña inferior **`Planes`** no se sobreescriben ni se borran nunca.
> **Atajo semanal sin recompilar APK:** cuando el Coach IA ajuste tu `training/plan.json` más adelante, no necesitas compilar otro APK; basta con sincronizar desde **`Sync`** → pestaña **`Sync LAN / JSON`** (Vía A o Vía B) y el Plan Maestro se actualiza en el acto.

---

## 3. Tu Semana Real Paso a Paso (El Bucle Vivo)

### 3.1 Lunes a Jueves (En el rocódromo o gimnasio)

1. **Abre tu sesión del Plan Maestro:**
   * En el móvil, pulsa **`Sync`** (arriba a la derecha) → pestaña **`Plan Maestro (Coach)`**.
   * Selecciona la semana actual (`S1`, `S2`…; las semanas de descarga llevan la marca `· D`).
   * En la tarjeta del día (`Lunes`, `Martes`, `Miércoles`, `Jueves`), verás duración, RPE objetivo y aviso **`Alta carga tendinosa`** si aplica, junto a 3 botones:
     * **`<N> bloques`**: despliega cada bloque con series, reps, regleta (`mm`), prescripción, 2 *coaching cues* clave y el **badge de progresión viva**.
     * **`Entrenar (Cronómetro)`**: convierte automáticamente todos los bloques de la sesión en una cola guiada de cronómetro (calentamiento, suspensiones/intervalos, descansos y carga recomendada en pantalla).
     * **`Registrar`**: abre el formulario de registro precargado con esa sesión y todos sus bloques.

2. **Interpreta los badges de Progresión Viva antes de cargar peso:**
   Tanto en la app móvil (`Sync` → `Plan Maestro (Coach)` → `<N> bloques`) como en el Dashboard PC (`Mi Plan` → clic en sesión), cada protocolo muestra su estado calculado automáticamente a partir de tu último registro:

   | Estado interno | Badge en Mobile App | Badge en Dashboard PC | Cuándo aparece | Qué hacer hoy |
   | :--- | :--- | :--- | :--- | :--- |
   | `routine` | *(sin badge `±kg` / rutina)* | *(sin badge `±kg`)* | Bloques sin carga externa en kg (`warmup`, movilidad, prehab, rehab, mental, táctica/técnica sin lastre). | **`Mantener rutina`**: prioriza calidad técnica, ROM y control sin sobrecarga/descarga en `kg`. |
   | `baseline` | **`Línea base`** (gris) | **`Línea base`** | Aún no has registrado ese protocolo de carga. | Ejecuta la prescripción base y registra carga + RPE + dolor. |
   | `progress` | **`Subir carga`** (verde) | **`Progresar +1.5 kg`** / **`+2.5 kg`** / **`+1 paso`** | Últimas **`≥2` sesiones limpias consolidadas** en la carga actual (`RPE ≤ 8.5`, dolor `≤ 1/10`, sin nota `C`/`D`/`F`) y por debajo del techo fisiológico (`≤ +60% PC` / `≤ 60 kg`). | Microprogresión limpia: `+1–1.5 kg` (o `-2 mm`) en dedos; `+2.5 kg` (o `+1 rep VL20`) en fuerza; `+1 paso/subgrado` en muro. |
   | `maintain` | **`Mantener`** (ámbar) | **`Mantener carga`** (azul) | `RPE 9–9.5`, sesión parcial/incompleta, **nota `C`** (consistente en Móvil, Dashboard y CLI), molestia leve `2/10`, `1/2` sesión de consolidación o techo fisiológico alcanzado. | Repite misma carga y series buscando ejecución limpia hasta consolidar `≥2` sesiones con `RPE ≤ 8.5`. |
   | `deload` | **`Descargar`** (rojo) | **`Descargar -10% / -1 serie`** | Dolor `≥ 3/10`, fallo de regla `24 h` o nota `D`/`F`. | Recorta `-10%` de carga (mín. `-2.5 kg` en protocolos lastrados) y `-1 serie` de inmediato; elimina `highTendonLoad` si el dolor llegó a `≥4/10` (y deriva a fisio si acumulas `≥2` descargas seguidas por dolor). |

3. **Registra la sesión al terminar (30 segundos):**
   * Al acabar el cronómetro o pulsar **`Registrar`**, se abre **«Registrar Entreno Completado»**.
   * Verifica los bloques hechos (marca ✓ y anota la carga real en cada bloque, ej. `+12 kg`, `18mm`, `6B+` — esto alimenta los badges de la próxima semana).
   * Selecciona **`Esfuerzo percibido (RPE)`**, **`Sensación de la sesión (Escala A–F)`**, y desliza **`Dolor dedos`** (`0–10`) y **`Dolor codo/hombro`** (`0–10`).
   * Pulsa **`Guardar en mi Registro`**.

4. **Aplica la Regla `24 h` al día siguiente:**
   * **`0–2/10`** que regresa a su nivel basal en `≤24 h` sin empeorar sesión tras sesión → puedes continuar monitorizando.
   * **`≥3/10` a las 24 h** o molestia que **NO vuelve a *baseline* en `≤24 h`** → no subas carga; marca el aviso en el Check-In (o en el campo `Dolor 24h siguiente (0–10)` de `Diario de Registro` en el Dashboard PC) y activa descarga.
   * **`≥4/10`** o chasquido/*pop*, hinchazón aguda, dolor nocturno en hombro o bloqueo articular → **parada inmediata** de carga tendinosa alta y valoración por fisioterapeuta/médico.

### 3.2 Fin de Semana (Roca, Esquí de Travesía o Viaje)

1. **Registra tus encadenes etiquetando el terreno (alimenta la Pirámide `1-2-4-8`):**
   * **En Mobile App:** ve a la pestaña inferior **`Registro`** → pulsa **`+ Encadene`** arriba a la derecha.
   * Selecciona **`Vía`** o **`Bloque`**, **`Roca`** o **`Roco`**, **`Grado`**, **`Intentos`**, modalidad (**`A vista`**, **`Flash`**, **`Ensayado (RP)`**) y toca uno de los 5 botones de **`Estilo de terreno`**:
     * **`Placa`** (`slab`)
     * **`Vertical`** (`vertical`)
     * **`Desplome`** (`overhang`)
     * **`Dinámico`** (`dynamic`)
     * **`Mixto`** (`mixed`)
   * Pulsa **`Guardar Encadene`**. Si bates tu techo actual, marca la casilla para actualizar tu grado y recalibrar cargas automáticamente.
   * Puedes revisar tu pirámide y brecha *A vista vs Ensayado* al instante en **`Registro`** → sub-pestaña **`Analítica`** (o en el Dashboard PC en **`Progreso y 6 Áreas`** → **«Pirámide 1-2-4-8 y Diagnóstico de Encadenes»**, donde también tienes el formulario **`Registrar encadene rápido`**). El diagnóstico aplica por defecto una **ventana móvil de 12 meses** (`windowMonths = 12` en Móvil, Dashboard y CLI `--months 12`; usa `--months 0` para histórico completo) para que encadenes antiguos de hace años no distorsionen tu estado actual, y todos los protocolos sugeridos están verificados en `biblioteca/protocolos.json`.

2. **Modo Salida a Roca / Esquí y gestión de viajes (`POST /api/plan/outdoor-trip`):**
   * **En el Dashboard PC:** ve a **`Mi Plan`** → pulsa **«Modo Salida a Roca / Esquí»**, indica fechas (`startDate`, `endDate`), tipo de salida (`outdoor_rock`, `ski_touring` o `travel`), intensidad (`moderate` o `high`) y etiqueta opcional.
   * **Qué ajusta automáticamente (`POST /api/plan/outdoor-trip`):**
     * **48 h pre-salida (micro-taper y protección de piel):** elimina bloques de *campus* / *board* abrasivo y recorta el volumen ~35% para llegar fresco y con piel intacta.
     * **48 h post-salida (descarga tendinosa):** suaviza la carga tendinosa tras la roca o el esquí de travesía para respetar la recuperación de poleas y piernas.
     * Registra la adaptación en `plan.adaptationHistory[]`, guarda `training/plan.json` + `training/plan.md` y mantiene el plan validado por `validar_plan.py`.
   * Si sales a roca de forma imprevista en un día laborable en lugar de ir al rocódromo, **sustituye** la sesión equivalente (nunca sumes dos sesiones de dedos seguidas) manteniendo siempre `≥48 h` entre días `highTendonLoad`, y anota la actividad externa en el Check-In dominical.

### 3.3 Domingo Noche (Check-In de 2 Minutos + 3 Clips + Sync)

#### Paso A — Rellena el Weekly Check-In (2 minutos)
* **En Mobile App:** pestaña inferior **`Registro`** → sub-pestaña **`Diario`** → tarjeta **«Check-In Semanal (2 min)»** → pulsa **`+ Check-In`**.
  * Completa `Semana del ciclo`, `Adherencia (%)`, `Sensación global de la semana (Escala A–F)`, `Sueño medio (h)`, `Estrés (1–5)`, `Piel (1–5)`, el checkbox de regla 24 h (`Alguna molestia tendinosa/articular NO volvió a baseline en ≤24 h`), `Encadene clave o paso crux de la semana` y `Roca, bicicleta, esquí u otras cargas externas`.
  * Si grabaste vídeo técnico esta semana, marca las casillas en **`Protocolo 3 Clips de Vídeo (opcional)`**, escribe la ruta o enlace y una pregunta foco opcional.
  * Pulsa **`Guardar Check-In Semanal`**.
* *(Alternativa en Dashboard PC)*: pestaña **`Diario de Registro`** → sección inferior **«Check-In Semanal (2 min)»** (incluye además el desplegable **`Métricas COROS / Reloj (opcional)`** si quieres transcribirlas a mano) → **`Guardar Check-In en training/checkins.json`**.

#### Paso B — Cómo grabar los 3 clips de vídeo estándar (para análisis técnico)
No necesitas grabar toda la sesión: **3 clips cortos** bastan para auditar tu técnica con la rúbrica biomecánica de 6 ejes.

| Clip | `clipType` | Qué escalar | Encuadre y duración | Qué diagnostica el Coach IA |
| :--- | :--- | :--- | :--- | :--- |
| **Clip 1** | `warmup` | Travesía fácil o bloque/vía de calentamiento (sin *pump* ni miedo). | `30–60 s`, cámara fija apoyada/trípode, **cuerpo entero de cabeza a pies** (ángulo 3/4 trasero o lateral). | Tus patrones base de pies, brazos rectos y posición de cadera en estado fresco. |
| **Clip 2** | `onsight` | Vía o bloque a tu nivel **a vista** en tu estilo objetivo. | Tramo representativo (`30–90 s`), cuerpo entero visible. | Lectura de vía, ritmo, vacilaciones, chapaje y aprovechamiento de reposos activos. |
| **Clip 3** | `project` | Intento a tu **proyecto** o secuencia *crux* límite. | Secuencia clave (`20–60 s`), cuerpo entero visible. | Qué falla exactamente cuando suben la exigencia física y la presión mental. |

Guarda los clips en una carpeta local (por ejemplo `videos/sem1_warmup.mp4`) o súbelos/compártelos con el Coach IA en el chat.

#### Paso C — Sincroniza Móvil ↔ PC (elige Vía A o Vía B)
Abre en la app móvil **`Sync`** (cabecera superior) → pestaña **`Sync LAN / JSON`**:

* **Vía A — Wi-Fi LAN en 1 toque (recomendada en casa):**
  1. Asegúrate de tener el Dashboard corriendo en el PC (`cd dashboard` → `npm run dev`). El APK Android ya viene configurado con `usesCleartextTraffic="true"` + `@xml/network_security_config` para permitir HTTP en redes Wi-Fi privadas (recompila con `npm run apk:debug` si tienes un APK antiguo).
  2. Introduce en `URL del Dashboard en tu red Wi-Fi` la dirección de tu PC (ej. `http://192.168.1.50:3001`).
  3. Pulsa **`Sincronizar LAN`**. En un solo viaje se envían tus logs, encadenes, check-ins y marcas al PC (`POST /api/sync/bundle`) y el móvil recibe de vuelta el estado fusionado y el Plan Maestro actualizado.

* **Vía B — Offline con archivo `coach-sync-bundle.json` (si estás de viaje o sin LAN):**
  1. En el móvil (`Sync` → `Sync LAN / JSON`), pulsa **`Exportar coach-sync-bundle.json`** y pásalo al PC (USB, Telegram, Drive o AirDrop).
  2. En el PC, impórtalo de cualquiera de estas dos formas:
     * **Dashboard PC:** pestaña **`Diario de Registro`** → barra **«Sincronización Móvil (Coach Sync v2.1)»** → **`Importar bundle (.json)`**.
     * **CLI / Chat con Coach IA:** ejecuta (o pídele al Coach que ejecute) `.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import <ruta>\coach-sync-bundle.json`.
  3. Tras el reajuste del Coach IA, exporta el paquete actualizado desde el Dashboard (**`Descargar bundle (.json)`**) o CLI (`sync_coach_bundle.py export --out training/coach-sync-bundle.json`) y pulsa **`Importar coach-sync-bundle.json`** en la app móvil.

### 3.4 Revisión Semanal con el Coach IA en el Chat

Una vez sincronizados los datos del domingo, abre el chat y usa una frase directa como estas:

* **Cierre semanal estándar (tras Sync LAN):**
  > «Cierre de la Semana 2 sincronizado por LAN. Revisa mis logs, encadenes, check-in y métricas COROS de esta semana, dame el diagnóstico de progresión y pirámide 1-2-4-8, y ajusta la Semana 3 si hace falta.»
* **Cierre semanal offline (adjuntando archivo):**
  > «Te dejo mi `coach-sync-bundle.json` de la Semana 3 en `Descargas/coach-sync-bundle.json`. Impórtalo, corre los reportes de pirámide y progresión y ajusta el siguiente microciclo.»
* **Cierre con análisis de los 3 clips de vídeo:**
  > «Revisa mis 3 clips de vídeo de la Semana 2 (`videos/sem2_warmup.mp4`, `videos/sem2_onsight.mp4`, `videos/sem2_project.mp4`) con la rúbrica de 6 ejes e inserta los drills necesarios en fresco para la Semana 3.»
* **Alerta a mitad de semana (dolor o salida imprevista):**
  > «Hoy miércoles noté molestia 3/10 en la polea A2 del anular derecho y el sábado voy a roca todo el día. Reajusta lo que queda de semana y valida el plan.»

#### Qué hace el Coach IA automáticamente por detrás (Fase 6 de `climbing-planner`)
1. **Ingesta idempotente:** si pasas un `coach-sync-bundle.json`, ejecuta `sync_coach_bundle.py import` sin borrar historial ni pisar tu plan.
2. **Diagnóstico cuantitativo:** ejecuta `sync_coach_bundle.py pyramid-report` (pirámide `1-2-4-8`, brecha *a vista vs ensayado*, asimetrías de terreno) y `sync_coach_bundle.py progression-report` (cargas siguientes `PROGRESS` / `HOLD` / `HOLD_TRIM` / `DELOAD`).
3. **Enriquecimiento opcional con COROS MCP (con fallback limpio):** si el servidor MCP `coros` está conectado y autenticado, consulta automáticamente `querySleepOverview` (alerta sueño `<6.5 h`), `querySleepHrv` (caída sostenida de HRV), `queryRestingHeartRate` (RHR `>+10%` durante `2+` días), `queryTrainingLoadAssessment` (carga acumulada escalada + bici/esquí), `queryRecoveryStatus` y `queryDailyHealthData`. **Si COROS no está disponible, nunca bloquea la revisión:** usa tus datos manuales de `training/checkins.json` y `training/logs.json`.
4. **Auditoría técnica de los 3 clips (Rúbrica de 6 Ejes):** evalúa (1) pies silenciosos/precisos, (2) cadera al muro y banderas, (3) brazos rectos y economía de agarre, (4) arcos internos y dinámicos, (5) respiración/ritmo/reposos activos y (6) lectura/vacilación/compromiso. Cada fallo detectado se traduce en un *drill* exacto de `biblioteca/protocolos.json` colocado siempre en el hueco **`early_fresh`** (en fresco, nunca después de resistencia/AMPK).
5. **5 Sensores Clínicos en Cascada:** evalúa por orden de prioridad: (1) dolor `0–10` + regla `24 h`, (2) fatiga `A–F`/RHR/enfermedad, (3) `ACWR > 1.35`, (4) roca imprevista/DOMS/parón y (5) mesetas quincenales.
6. **Actualización trazable y validación obligatoria:** modifica `training/plan.json`, registra el motivo y citas en `plan.adaptationHistory[]` y `coachActionsApplied[]`, regenera `training/plan.md` y pasa obligatoriamente `scripts/validar_plan.py` (**exit code `0`, 0 errores duros**) antes de responderte.

---

## 4. Cómo Planificar a Otra Persona Desde Cero

El motor `climbing-planner` (`.agent/skills/climbing-planner/SKILL.md` + `biblioteca/motor/arbol_decision.md`) está diseñado para **cualquier perfil de escalador**, no solo el tuyo.

> **Consejo para no sobrescribir tu propio plan:** antes de planificar a otra persona, haz una copia de seguridad de tu estado con `.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py export --out training/backup_mi_plan.json` o pide al Coach IA que cree los archivos de la otra persona en una carpeta aparte (por ejemplo `training/atletas/<nombre>/`) y valide pasándole `--plan`, `--profile` y `--logs`.

### Flujo rápido en 4 pasos (lo pides en un solo mensaje al Coach IA)

1. **Entrega el Intake mínimo (Fase 1):**
   * Edad y sexo, peso, años escalando, grado actual en vía y bloque.
   * Objetivo principal, disciplina (`boulder`, `sport_lead`, `trad_multipitch`, `alpine`, `competition`), fecha objetivo y semanas disponibles (`6–20`).
   * Días/semana y minutos/sesión, equipamiento disponible (`boulder_gym`, `lead_wall`, `system_board`, `hangboard`, `campus_board`, `weights_rings`), salidas a roca y otros deportes.
   * Lesiones activas, en recuperación o historial + calidad de sueño/estrés.
2. **Semáforo Clínico y Filtros de Población:** el Coach aplica filtros duros antes de tocar ningún protocolo.
3. **Diagnóstico 5 Ejes (Fase 2):** mapea marcas existentes (o propone una semana de evaluación segura usando `query_coach_kb.py tests --axis ...`) para fijar los 1–2 limitantes reales sin sesgos.
4. **Selección de Modelo, Generación y Validación (Fases 3 y 4):** genera `plan.json` + `plan.md` y exige `validar_plan.py` con **exit `0`**.

### Qué decide el sistema automáticamente según cada perfil

| Perfil | Modelo de periodización y reparto | Guardrails y reglas automáticas obligatorias |
| :--- | :--- | :--- |
| **Novato (`<1 año`, `≤6a+` / `≤6A+`)** | **Progresivo / Lineal Simple** (`75%` escalada / `20%` acondicionamiento general / `5%` específico). | Sin multipresa pesada (`MAW/MED`) ni campus. Prioridad total a técnica fresca, pies y volumen variado (`ARC`, pirámides `1-2-4-8`). |
| **Intermedio (`1–3 años`, hasta `7b+` / `6B–7B`)** | **`4-3-2-1`** (10 sem deportiva), **`3-2-1`** (6 sem bloque), **`DUP`** (roca cada fin de semana) o **Lineal Inversa** (`60%` escalada / `30%` específico / `10%` general). | Verifica prerrequisitos antes de multipresa pesada (`≥2 años`, `≥16 años`, `≥35 s` en 20 mm) y de campus (`≥10` dominadas estrictas, `≥5.11/V5`, `≥2 años`). |
| **Avanzado / Élite (`>3 años`)** | **ATR por Bloques + Conjugada `80/20`** (o `Base 8 sem + Peak 6 sem` para deportiva larga / `Transición→Base→Específico` para alpinismo/multipitch). | `40%` escalada / `50%` específico / `10%` general; máximo `≤3` semanas lácticas pico consecutivas; *taper* de 2 sem (`-41–60%` volumen, intensidad constante). |
| **Menor (`<16 años`)** | Escalada variada (alternando cuerda/bloque), juego motor y fuerza multiarticular con peso corporal; máx. `3–4 días/sem`; sueño `9–10 h`. | Filtro `--age-under-16` + bloqueo duro `YOUTH_U16_FORBIDDEN`: **PROHIBIDO** `campus`, `MAW/MED`, multipresa lastrada, *full crimp* y déficit calórico. (En `16–18`: sin *double dynos* hasta `≥18`). Dolor PIP = parada médica `2–6 meses`. |
| **Máster (`>50 años`)** | Modelo adaptado a su nivel con mayor margen de recuperación y prioridad en fuerza máxima controlada + movilidad. | Calentamiento obligatorio **`≥30 min`**, aviso `MASTERS_50_CAUTION` contra campus, suspensiones a 1 brazo y dinámicos repetidos; prohibido encadenar días intensos consecutivos. |
| **Lesionado (ROJO / ÁMBAR)** | **ROJO** (chasquido/*pop*, *bowstringing*, dolor nocturno hombro, bloqueo rodilla, fiebre, PIP `<18`): **bloqueo del plan** y derivación médica.<br>**ÁMBAR** (lesión activa/recuperándose o dolor `≥4/10` / fallo 24 h): **`rehab_foundation`**. | Consulta `query_coach_kb.py injuries --type <lesion>`, bloquea categorías y protocolos prohibidos (`INJURY_CONTRAINDICATION`) y exige incluir todos los protocolos de rehabilitación obligatorios (`INJURY_MISSING_PREHAB`). |

**Ejemplo de prompt listo para planificar a otra persona:**
> «Diseña desde cero un plan de 8 semanas en `training/atletas/laura/` para Laura (34 años, 58 kg, 2 años escalando, 6b deportiva / 6A bloque, objetivo 6c+ en roca dentro de 8 semanas, entrena 3 días/sem 90 min, tiene rocódromo de cuerda, bloque y multipresa pero no campus ni pesas, corre 2 veces/semana, historial de tendinopatía de codo en recuperación). Aplica `climbing-planner` completo y valida con `validar_plan.py`.»

---

## 5. Chuleta de Comandos y Solución de Problemas Frecuentes

Todos los comandos Python se lanzan desde la raíz del proyecto usando el entorno virtual `.venv`:

### 5.1 Consultas rápidas a la Biblioteca Científica (`query_coach_kb.py`)

```powershell
# Buscar protocolos ejecutables v2 (83) filtrados por disciplina, material, lesión o edad <16
.\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --discipline sport_lead --only-equipment boulder_gym,lead_wall,hangboard --exclude-injury pulley_a2_a4
.\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --executable --category technique_drill --age-under-16

# Buscar entre las 444 fichas indexadas de los 8 libros y ver un protocolo literal
.\.venv\Scripts\python.exe scripts/query_coach_kb.py protocols --search "pies" --book book_03
.\.venv\Scripts\python.exe scripts/query_coach_kb.py show drill_silent_feet_glue_hands
.\.venv\Scripts\python.exe scripts/query_coach_kb.py show b04__max_weight_deadhangs_regleta_grande_lopez_rivera

# Consultar tests diagnósticos por eje (fingers | pull_strength | endurance_pyramid | mobility_core | mental_tactics)
.\.venv\Scripts\python.exe scripts/query_coach_kb.py tests --axis fingers

# Consultar reglas IF->THEN y las 22 combinaciones prohibidas
.\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain injury_pain
.\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --domain fatigue_monitoring
.\.venv\Scripts\python.exe scripts/query_coach_kb.py rules --forbidden

# Consultar reglas clínicas de lesión (pulley_a2_a4, elbow_tendinopathy, shoulder_impingement, etc.)
.\.venv\Scripts\python.exe scripts/query_coach_kb.py injuries --type pulley_a2_a4

# Resolver conflictos entre autores (crimp, campus, repeaters, taper, stretch, youth, aerobic, pain, hierarchy)
.\.venv\Scripts\python.exe scripts/query_coach_kb.py conflicts --topic repeaters
```
*(Añade `--json` a cualquier subcomando para salida estructurada JSON).*

### 5.2 Validador Fisiológico y Clínico (`validar_plan.py`)

```powershell
# Validar tu plan activo (usa training/plan.json, profile.json y logs.json por defecto)
.\.venv\Scripts\python.exe scripts/validar_plan.py

# Validar un plan de otra persona o en formato JSON
.\.venv\Scripts\python.exe scripts/validar_plan.py --plan training/atletas/laura/plan.json --profile training/atletas/laura/profile.json --logs training/atletas/laura/logs.json --json
```

* **Exit code `0`:** 0 errores duros (plan seguro para entrenar; revisa los `WARNING` si hay alertas clínicas o de calibración como `LOG_FINGER_PAIN_3`, `WEEKLY_LOAD_RAMP_HIGH`, `SESSION_DURATION_MISMATCH` o `TAPER_VOLUME_NOT_REDUCED`).
* **Exit code `1`:** existe al menos 1 error duro que debe corregirse antes de usar el plan (`TENDON_48H_VIOLATION`, `WARMUP_MISSING`, `PRE_SESSION_STATIC_STRETCH`, `MTOR_AMPK_ORDER`, `MAX_FINGERS_AFTER_FATIGUING_CLIMB`, `WEEKLY_LOAD_SPIKE`, `PE_PHASE_CAP_EXCEEDED`, `YOUTH_U16_FORBIDDEN`, `INJURY_CONTRAINDICATION`, `INJURY_MISSING_PREHAB`, `EQUIPMENT_MISSING`, `REF_MISSING_PROTOCOL`, `REF_MISSING_SOURCE`).

### 5.3 Sincronización y Reportes Living Coach (`sync_coach_bundle.py`)

```powershell
# Exportar tu estado completo a un paquete portátil v2.1
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py export --out training/coach-sync-bundle.json

# Simular (sin escribir) o importar de forma idempotente un bundle del móvil
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import ruta\coach-sync-bundle.json --dry-run
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import ruta\coach-sync-bundle.json

# Aplicar también perfil o plan desde un bundle (protegido por flags explícitos)
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py import ruta\coach-sync-bundle.json --apply-profile --apply-plan

# Reporte de Pirámide 1-2-4-8, brecha A Vista/Ensayado y estilos de terreno (ventana móvil 12 meses por defecto; --months 0 = histórico)
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py pyramid-report
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py pyramid-report --discipline route --months 12

# Reporte de progresión sesión a sesión por protocolo (ROUTINE / PROGRESS / HOLD / HOLD_TRIM / DELOAD con consolidación 2 sesiones y techo <=60% PC)
.\.venv\Scripts\python.exe scripts/sync_coach_bundle.py progression-report
```

### 5.4 Solución de Problemas Frecuentes

| Problema | Causa habitual | Solución verificada |
| :--- | :--- | :--- |
| **El móvil no conecta por Wi-Fi LAN (`http://<IP-PC>:3001`)** | 1) El Firewall de Windows bloquea el puerto `3001` entrante.<br>2) La IP del PC cambió o el móvil está en otra red Wi-Fi.<br>3) Tienes instalado un APK anterior a la configuración `usesCleartextTraffic` + `@xml/network_security_config`. | 1) Comprueba en el PC que [`http://localhost:3001/api/health`](http://localhost:3001/api/health) responde.<br>2) Abre el puerto TCP `3001` en PowerShell **como Administrador** (solo en red privada):<br>`New-NetFirewallRule -DisplayName "Climbing Dashboard API 3001" -Direction Inbound -Protocol TCP -LocalPort 3001 -Action Allow -Profile Private`<br>3) Si instalaste un APK antiguo, recompila e instala con `cd mobile-app; npm run apk:debug` (el manifiesto ya habilita HTTP LAN). Si estás fuera de casa, usa **Vía B (`Exportar/Importar coach-sync-bundle.json`)**, 100% offline. |
| **El Dashboard muestra `Error conectando con el servidor local (http://localhost:3001)`** | Se arrancó Vite suelto sin la API Express, o el puerto `3001` está ocupado. | Lanza siempre `npm run dev` desde `dashboard/` (arranca `api` y `web` a la vez). Para ver si otro proceso ocupa el `3001`: `Get-NetTCPConnection -LocalPort 3001`. |
| **¿Importar `coach-sync-bundle.json` duplica logs o sobrescribe mi plan?** | Duda habitual al usar sync offline repetidas veces. | No. La fusión es **idempotente por ID** (no duplica ni borra registros). Además, `sync_coach_bundle.py import` ignora `profile` y `plan` del archivo salvo que pases explícitamente `--apply-profile` o `--apply-plan`. |
| **El Coach cambió mi plan, pero en el móvil veo el plan antiguo** | El móvil conserva en `localStorage` la versión anterior hasta sincronizar o recargar. | Haz **Sync LAN** (`Sync` → `Sync LAN / JSON` → `Sincronizar LAN`) o importa el nuevo `coach-sync-bundle.json` (no hace falta recompilar el APK). Si quieres actualizar también el plan embebido en el APK, ejecuta `cd mobile-app; npm run apk:debug` y pulsa `Recargar Plan Maestro empaquetado`. |
| **Dolor persistente `>24 h` o `≥3–4/10` en dedo, codo u hombro** | Sobrecarga tendinosa o inicio de lesión; seguir con `highTendonLoad` empeora el tejido. | 1) Corta inmediatamente las sesiones `highTendonLoad` (multipresa, board límite, campus).<br>2) Registra el dolor y marca el fallo de regla 24 h en tu log / Check-In.<br>3) En el Dashboard PC (`Progreso y 6 Áreas`) puedes pulsar **`Aplicar ajuste al plan`** en la alerta clínica, o pedir al Coach IA en el chat un reajuste con `reglas_lesiones.json`.<br>4) Ante cualquier **bandera roja** (chasquido, hinchazón, dolor nocturno en hombro, PIP en `<18`), acude a médico/fisioterapeuta. |
| **`validar_plan.py` muestra `WARNING [MARKDOWN_SYNC_OUTDATED]`** | Se modificó `training/plan.json` sin regenerar `training/plan.md`. | Pide al Coach IA que regenere `training/plan.md` (o regenera desde el Dashboard con `npx tsx server/buildUserPlan.ts`) y vuelve a ejecutar `validar_plan.py`. Nota: el botón `Mi Plan` → **`Descargar Plan (.md)`** guarda `plan_entrenamiento_<fecha>.md` en la carpeta `Descargas/` del navegador y **no** sobrescribe `training/plan.md` automáticamente (si usas esa descarga, muévela y renómbrala a `training/plan.md`). |

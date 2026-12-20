# Plan de Optimización: Flujo de Registro Rápido, Flexibilidad en el Mismo Día y Aligeramiento Visual

Optimización y aligeramiento de las pantallas principales de la aplicación, centrándose en un **flujo de registro rápido**, la **independencia total para variar el sector y cualquier otro dato dentro del mismo día**, y la **reducción del ruido visual** en las vistas existentes, conservando el 100% de la lógica, datos y validaciones actuales.

> [!IMPORTANT]
> **Decisiones y requisitos confirmados por el usuario:**
> 1. **Prioridad funcional**: Flujo de registro rápido y simplificación visual.
> 2. **Flexibilidad en el mismo día**: Tanto el **sector** como **el resto de campos** (zona, pueblo, coordenadas GPS, cordada, acompañantes, disciplina, material, etc.) deben poder variarse libremente entre distintas actividades registradas en la misma fecha, sin bloqueos ni sobrescrituras.
> 3. **Estrategia técnica**: Optimizar y aligerar las pantallas existentes de manera quirúrgica, sin rehacer ni romper la arquitectura actual.

---

## 1. Visión General y Concepto Central

Actualmente, el formulario de registro presenta todos los bloques simultáneamente en una pantalla extensa y, además, cuando ya existe una actividad en la misma fecha, el auto-relleno automático puede llegar a sobrescribir campos de ubicación o arrastrar las coordenadas GPS de un sector previo al intentar cambiar de sector en el mismo día.

El objetivo de esta mejora es triple:
- **Libertad total por actividad dentro del mismo día**: Poder registrar múltiples vías o salidas en una misma jornada variando fácilmente el **sector**, la **zona**, las **coordenadas GPS**, la **cordada**, los **acompañantes**, la **disciplina** o el **material**, sin que la app fuerce ni revierta los valores al del primer registro del día.
- **Reducir la fricción de entrada**: Mostrar de inmediato en un bloque compacto los campos indispensables (Deporte, Nombre/Vía, Fecha, Grado/Encadene o Distancia/Desnivel, Sector/Ubicación).
- **Divulgación progresiva (Progressive Disclosure)**: Agrupar los bloques secundarios (Métricas avanzadas, Cordada/Compañeros, Equipamiento, Fotos/Croquis/Notas) en secciones colapsables sutiles que se abren automáticamente si ya contienen datos o con un toque cuando se necesiten.

---

## 2. Experiencia de Usuario y Diseño Visual

### Flujo de Registro Rápido e Independiente por Sesión
```
┌────────────────────────────────────────────────────────┐
│  Cabecera: Volver / Título de Actividad / Estado       │
├────────────────────────────────────────────────────────┤
│  ⚡ BLOQUE PRINCIPAL (Siempre visible, compacto)        │
│  - Tipo de deporte (libre por actividad en el día)     │
│  - Nombre de vía / actividad + Fecha                   │
│  - Grado + Estilo (Redpoint / Flash / Onsight / Intento)│
│  - Sector / Ubicación (editable y variable en el día;  │
│    recalcula GPS si cambia de sector)                  │
│  - [⚡ Copiar ubicación/cordada anterior] (opcional)   │
│    + botón rápido para limpiar si cambias de sector    │
├────────────────────────────────────────────────────────┤
│  ▼ DETALLES SECUNDARIOS (Colapsables limpios)           │
│  ▷ Métricas y GPS (Desnivel, distancia, track GPX)    │
│  ▷ Cordada y Compañeros (variable en cada actividad)   │
│  ▷ Material y Equipamiento (variable en cada actividad)│
│  ▷ Fotos, Croquis y Notas                              │
├────────────────────────────────────────────────────────┤
│  [        GUARDAR ACTIVIDAD (Accesible)        ]       │
└────────────────────────────────────────────────────────┘
```

### Garantías para Variar Sector y Resto de Campos en el Mismo Día
- **Sin sobrescritura silenciosa**: Una vez que el usuario modifica o limpia cualquier campo (sector, zona, pueblo, cordillera, país, coordenadas, cordada, acompañantes, etc.), las actualizaciones en segundo plano de la lista de actividades nunca pisarán lo editado.
- **Coordenadas coherentes al cambiar de sector**: Si en el mismo día pasas de un sector A a un sector B, el sistema dejará de arrastrar las coordenadas GPS del sector A: buscará las coordenadas históricas exactas del nuevo sector B (sin caer en las del sector A solo por compartir zona) o permitirá fijar/buscar las nuevas coordenadas libremente.
- **Atajo opcional, nunca obligatorio**: Cualquier pre-rellenado basado en otra actividad del día funcionará como ayuda inicial no intrusiva o acción de un toque, acompañada de una opción rápida para limpiar o cambiar sector/ubicación/cordada sin tener que borrar campo a campo.
- **Agrupación limpia en mapa y listados**: Cada actividad conservará su propio sector y atributos independientes aunque compartan fecha, zona o evento combinado ("Matada").

### Principios de Aligeramiento Visual
- **Menor padding en móvil**: Ajuste de contenedores de espaciado pesado a diseños más compactos en pantallas pequeñas, evitando la sensación de tarjetas anidadas.
- **Sin píldoras decorativas**: Metadatos limpios con separadores tipográficos (`·` y `/`), evitando chips redundantes.
- **Botones táctiles ergonómicos**: Controles y cabeceras colapsables con área táctil mínima de `44×44px` para uso cómodo en exterior.
- **Botón de guardado siempre accesible**: Barra de acción inferior limpia para guardar al instante tras rellenar lo básico.

---

## 3. Decisiones de Producto y Arquitectura

1. **Prioridad a la intención del usuario en campos editados**:
   - *Enfoque elegido*: Registrar un indicador interno de campos modificados manualmente o limpiar coordenadas heredadas cuando el usuario cambia el texto de sector/ubicación, y limitar el auto-relleno inicial de fecha a una única vez cuando el formulario está limpio.
   - *Por qué*: Evita que al cambiar de sector dentro de la misma escuela en un mismo día la actividad acabe guardada con las coordenadas o datos de la vía anterior.
2. **Coincidencia histórica estricta por sector cuando el usuario especifica sector**:
   - *Enfoque elegido*: Si la actividad tiene un sector escrito distinto al de otras actividades previas de la misma zona, no reutilizar automáticamente las coordenadas GPS de un sector diferente por mera coincidencia de zona/escuela.
   - *Por qué*: Permite que varios sectores dentro de una misma escuela o día tengan sus propios pines exactos en el mapa y no se mezclen.
3. **Compatibilidad total del modelo de datos**:
   - *Enfoque elegido*: Mantener intacta la estructura de almacenamiento en la nube, la cola offline y las sincronizaciones externas (Strava, COROS, Intervals).
   - *Por qué*: Cero riesgo de migraciones rotas o pérdida de historial.

---

## 4. Arquitectura e Implementación por Fases

```
┌────────────────────────────────────────────────────────────────────┐
│                     PANTALLA DE REGISTRO                           │
│                                                                    │
│  ┌──────────────────────┐   ┌───────────────────────────────────┐  │
│  │  Bloque Esencial     │   │  Gestor de Estado por Actividad   │  │
│  │  - Deporte / Nombre  │──▶│  - Protege campos editados        │  │
│  │  - Fecha / Grado     │   │  - Limpia/recalcula GPS si cambia │  │
│  │  - Sector / Lugar    │   │    el sector en el mismo día      │  │
│  └──────────────────────┘   │  - Copia rápida opcional + reset  │  │
│                             └───────────────────────────────────┘  │
│  ┌──────────────────────────────────────────────────────────────┐  │
│  │  Secciones Secundarias Colapsables (Auto-abiertas si datos)  │  │
│  │  [Métricas & GPX] [Cordada & Grupo] [Material] [Fotos/Notas] │  │
│  └──────────────────────────────────────────────────────────────┘  │
└────────────────────────────────────────────────────────────────────┘
```

### Paso 1: Independencia de Sector y Resto de Campos en el Mismo Día
- Corregir el efecto de auto-relleno inicial por fecha para que se ejecute solo al inicializar una nueva actividad vacía y nunca sobrescriba cambios posteriores del usuario.
- Al editar el campo `sector` (o `area`, `town`, `range`, `country`) después de un auto-relleno de fecha, desvincular las coordenadas GPS heredadas de la actividad previa del mismo día para no asignarlas al nuevo sector por error.
- Ajustar la búsqueda histórica de coordenadas al guardar para que, si el usuario ha indicado un sector específico que no coincide con el sector de otra actividad previa, no herede por defecto las coordenadas de otro sector distinto de la misma zona.
- Añadir un botón rápido junto a ubicación/datos del día para "Limpiar ubicación" o "Variar sector/datos" de un toque.

### Paso 2: Flujo de Registro Rápido y Divulgación Progresiva
- Reorganizar la pantalla de registro dejando en la parte superior un bloque compacto y directo con lo esencial (Nombre, Deporte, Fecha, Grado/Estilo o Distancia/Desnivel, Sector/Ubicación).
- Convertir las secciones secundarias (Métricas y GPX, Cordada y acompañantes, Equipamiento, Fotos/Croquis/Notas) en acordeones limpios y ligeros que se expanden automáticamente si ya tienen datos (edición, GPX importado o duplicación de sesión).
- Añadir barra de guardado fija/accesible en la zona inferior del pulgar.

### Paso 3: Aligeramiento Visual y Verificación
- Compactar márgenes y rellenos en móvil en la pantalla de registro y vistas relacionadas manteniendo intactas las funcionalidades y el desplegable de mapas recién actualizado.
- Compilar, validar tipos y verificar creación y edición de múltiples actividades en el mismo día con distintos sectores, cordadas y disciplinas.

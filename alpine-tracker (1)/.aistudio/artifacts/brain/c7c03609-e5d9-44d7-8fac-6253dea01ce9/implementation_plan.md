# Plan Integral de Mejora: Experiencia Móvil, Usabilidad, Navegación y Rendimiento en Alpine Tracker

Evolución transversal de **Alpine Tracker** para pulir la experiencia móvil y visual, agilizar el uso de formularios y pantallas de detalle, mejorar la respuesta de filtros y navegación en todas las vistas, y optimizar el rendimiento interno manteniendo intactos todos los datos, integraciones y flujos existentes.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Decisiones confirmadas por el usuario en la fase de clarificación:**
> - **Botones de guardado en el formulario de actividad (`/log`)**: Se mantendrán **dos puntos de guardado sincronizados**: el botón fijo de la **cabecera superior** y el botón grande al **final del formulario** ("el de abajo del todo"), descartando únicamente la barra flotante que tapaba la pantalla en móvil.
> - **Prioridades de mejora seleccionadas**: Se abordarán conjuntamente las 4 áreas:
>   1. *Pulido visual y experiencia móvil*
>   2. *Usabilidad en formularios y detalle de actividad*
>   3. *Navegación, filtros y feedback de acciones*
>   4. *Rendimiento y limpieza interna del código*
> - **Alcance de pantallas**: Mejoras transversales aplicadas a **toda la app**: Inicio (calendario y feed), Formulario y Detalle de actividad, Estadísticas, Mapa, Planeadas, Ajustes, Material y Guías.

---

## 1. Overview & Core Concept

- **Qué aporta esta actualización**: Unifica la ergonomía táctil, la jerarquía visual, la rapidez de respuesta y el feedback al usuario en cada pantalla de Alpine Tracker, eliminando fricciones al registrar o consultar actividades desde el móvil.
- **Para quién y en qué contexto**: Montañeros, escaladores y deportistas outdoor que consultan y registran sus salidas principalmente desde el móvil (a menudo a una mano o en exterior) y analizan su historial en escritorio.
- **Valor principal**:
  - **Ergonomía y claridad visual**: Controles táctiles garantizados de al menos `44×44px`, metadatos más limpios sin saturación de cajas, y mejor aprovechamiento del ancho tanto en móvil como en pantallas grandes.
  - **Flujos más directos**: Botón de guardado al final del formulario restaurado y sincronizado con la cabecera, acción rápida en el detalle de actividades planeadas para registrarlas como completadas en un toque, y resúmenes claros de filtros activos.
  - **Mayor fluidez**: Limpieza de registros de depuración innecesarios en producción, cálculos memorizados en listados/calendario y transiciones inmediatas ($\le 200\text{ms}$).

---

## 2. User Experience & Visual Design

### Flujos de Usuario Mejorados

1. **Formulario de Registro y Edición (`/log`)**:
   - **Doble punto de guardado ergonómico (sin barra flotante)**:
     - *Arriba en la cabecera*: Botón **Guardar** siempre accesible si solo editas un dato rápido al principio.
     - *Abajo al final del formulario*: Botón completo **Guardar actividad / Guardar cambios** integrado al terminar de rellenar los bloques (comentarios, estilos, fotos), sincronizado con el estado de carga (`Guardando...`) y protegido contra doble pulsación.
   - **Ayudas de formulario más claras**: Indicador visual cuando hay filtros o auto-rellenos aplicados y limpieza rápida de campos de ubicación con confirmación táctil.

2. **Pantalla de Detalle de Actividad (`/activity/:id`)**:
   - **Acción directa "¡Completada / Registrar ascenso!" para actividades Planeadas**: Cuando visitas el detalle de un proyecto planeado, además de los iconos superiores de editar/compartir/borrar, tendrás un botón claro para pasar ese proyecto directamente al formulario de actividad realizada conservando su nombre, deporte, grado, ubicación, croquis y notas.
   - **Jerarquía de métricas y metadatos**: Lectura más limpia de ubicación, fecha, desnivel, distancia, grado y compañeros con cifras tabulares (`tabular-nums`) y mejor contraste en modo claro y oscuro.

3. **Inicio, Calendario y Feed de Actividades (`/`)**:
   - **Tarjetas del feed más limpias y escaneables**: Metadatos de pie de tarjeta (distancia, desnivel, largos, tiempo) presentados con jerarquía tipográfica limpia y separadores sutiles en lugar de múltiples cápsulas apretadas que desbordan en pantallas estrechas.
   - **Feedback en calendario y filtros**: Contador visible de resultados cuando hay búsqueda o filtros activos (compañero, zona, año, rango de fechas) y botón directo para restablecer la vista con un toque.

4. **Planeadas (`/planned`), Estadísticas (`/stats`) y Mapa (`/map`)**:
   - **Planeadas**: Botón de acción rápida para completar proyecto con área táctil garantizada (`44×44px`), contador de proyectos filtrados vs. totales, y limpieza de bordes laterales excesivos para una estética editorial más limpia.
   - **Estadísticas**: Transiciones instantáneas al filtrar por deporte o compañero, manteniendo siempre visible el contexto del filtro activo y facilitando volver a la vista general.
   - **Mapa**: Buscador con contador claro de ubicaciones/sectores mostrados en el mapa según los filtros de estado (`Logradas` / `Planeadas`) y disciplina seleccionados.

5. **Ajustes (`/settings`), Material (`/gear`) y Guías (`/library`)**:
   - **Material y Guías**: Resumen compacto del estado del inventario (p. ej., peso total en modo mochila y contador de piezas que requieren revisión próxima o caducadas) y buscador con limpieza instantánea.
   - **Ajustes**: Tarjetas de configuración e integraciones con espaciado respirable, estados de conexión claros y eliminación de ruido técnico en consola cuando el modo diagnóstico no está activo.

### Identidad Visual y Tema
- **Dirección estética**: *Alpine Editorial & Touch-First Utility* — superficies limpias con contraste nítido para lectura en exterior, bordes finos (`1px solid var(--alpine-line)`) y radio coherente.
- **Paleta y contraste (Modo Claro y Oscuro)**:
  - Uso estricto de tokens semánticos (`--color-background`, `--color-surface-container-lowest`, `--color-primary`, `--color-on-surface`, `--color-on-surface-variant`).
  - Distribución 60-30-10: lienzo neutro dominante, paneles estructurales sutiles y color primario concentrado en acciones principales y estados activos.
- **Tipografía y escala**:
  - Fuente `Manrope` con números tabulares (`tabular-nums`) en todas las métricas, calendarios, pesos de material y estadísticas.
  - Reducción de micro-píldoras estáticas en favor de metadatos alineados con separadores tipográficos (`·`) para que en móviles de `360px–390px` los textos no se corten ni se apilen de forma caótica.
- **Micro-interacciones y presupuesto de movimiento**:
  - Respuesta táctil y visual en $\le 150\text{ms}$ usando propiedades de compositor (`transform`, `opacity`) y feedback háptico coherente.

---

## 3. Key Product Decisions & Trade-Offs

- **Decisión 1: Cabecera superior + Botón final en `/log` (sin barra flotante)**
  - *Enfoque elegido*: Restaurar el botón de envío al final del flujo del formulario (`type="submit"`) manteniendo también el botón `Guardar` de la cabecera superior, ambos conectados al mismo estado `loading`.
  - *Por qué*: Al rellenar una actividad nueva de arriba abajo, el flujo natural termina al final del formulario tras añadir comentarios o estilos; en cambio, al editar un dato puntual al principio (como el título o la fecha), el botón de la cabecera evita tener que hacer scroll hasta abajo. Eliminar solo la barra flotante evita tapar inputs con el teclado móvil.

- **Decisión 2: Conversión de proyectos Planeados a Logrados desde el Detalle**
  - *Enfoque elegido*: Añadir una llamada a la acción clara en la cabecera del detalle cuando `activity.status === 'Planned'` que navega a `/log` precargando todos los datos del proyecto con estado `Logged`.
  - *Por qué*: Antes solo existía un icono pequeño en la lista de `/planned`, pero cuando el usuario abría el detalle del proyecto para revisar el croquis o la nota y quería marcarlo como completado, no tenía un botón directo para hacerlo desde ahí.

- **Decisión 3: Metadatos limpios y áreas táctiles mínimas de `44×44px`**
  - *Enfoque elegido*: Sustituir agrupaciones recargadas de micro-chips estáticos en las tarjetas por líneas de métricas limpias con iconos proporcionados y asegurar `min-h-[44px] min-w-[44px]` en botones de acción secundaria (limpiar búsqueda, completar proyecto, cerrar chips de filtro).
  - *Por qué*: Mejora drásticamente la legibilidad en pantallas móviles pequeñas y evita pulsaciones fallidas por botones demasiado pequeños (`32px–38px`).

- **Decisión 4: Limpieza de logs en producción y optimización de renderizado**
  - *Enfoque elegido*: Silenciar `console.log` de flujo rutinario en producción (manteniendo el sistema de diagnóstico explícito de la app) y memorizar derivados de filtrado/estadísticas.
  - *Por qué*: Reduce el trabajo del hilo principal en móviles al cambiar de pestaña o escribir en buscadores con cientos de actividades.

---

## 4. Technical Architecture & Data Strategy

### Arquitectura de Componentes y Flujo de Estado

```
┌────────────────────────────────────────────────────────────────────────────┐
│                        LAYOUT & NAVEGACIÓN GLOBAL                          │
│  ┌───────────────────────────────────┐  ┌───────────────────────────────┐  │
│  │ Cabecera Fija (Top Bar)           │  │ Barra Inferior (4 Pestañas)   │  │
│  │ - Título contextual / Volver      │  │ - Actividades / Planeado      │  │
│  │ - Botón Guardar (/log, sync)      │  │ - Estadísticas / Mapa         │  │
│  │ - Estado Sync + Acceso Ajustes    │  │ - Hitboxes >= 44x44px         │  │
│  └─────────────────┬─────────────────┘  └───────────────┬───────────────┘  │
└────────────────────┼────────────────────────────────────┼──────────────────┘
                     │                                    │
        ┌────────────┴────────────┐          ┌────────────┴────────────┐
        ▼                         ▼          ▼                         ▼
┌───────────────────┐   ┌──────────────────────────┐   ┌─────────────────────┐
│ FORMULARIO (/log) │   │ DETALLE (/activity/:id)  │   │ VISTAS PRINCIPALES  │
│                   │   │                          │   │                     │
│ • Guardado arriba │   │ • Acción directa         │   │ • Inicio (/):       │
│   (Cabecera)      │   │   "Registrar como        │   │   Calendario + Feed │
│ • Guardado abajo  │◀──│   completada" si el      │   │   con metadatos     │
│   (Final form)    │   │   estado es Planned      │   │   limpios y conteo  │
│ • Bloqueo doble   │   │ • Visor foto/croquis,    │   │ • Planeadas, Mapa   │
│   envío + spinner │   │   mapa GPX y métricas    │   │   y Estadísticas    │
│   sincronizado    │   │   tabulares              │   │ • Material y Guías  │
└───────────────────┘   └──────────────────────────┘   └─────────────────────┘
```

### Mapeo de Interacciones y Estado por Módulo

1. **Sincronización de Guardado en `/log` (`Layout` + `LogActivity`)**:
   - El formulario `#activity-form` mantiene `onSubmit={handleSubmit}` con guarda anti-doble envío (`if (loading) return`).
   - El evento `activity-form-saving` mantiene sincronizados tanto el botón superior de `Layout` como el botón inferior al final del formulario (`disabled={loading}`, icono de carga y etiqueta `Guardando...`).

2. **Flujo "Completar Proyecto" en `ActivityDetail` y `Planned`**:
   - En `ActivityDetail`, si `activity.status === 'Planned'`, se muestra un botón de acción rápida que redirige a `/log?status=Logged&copyFromId=<id>` transfiriendo nombre, disciplina, grado y datos del proyecto.
   - En `Planned`, el botón de completar en cada fila amplía su área táctil a `44×44px` y el listado muestra un resumen claro de proyectos visibles frente al total.

3. **Filtros, Contadores y Limpieza Visual en `Dashboard`, `MapPage`, `Stats`, `Gear` y `Library`**:
   - **Inicio (`Dashboard`)**: Contador dinámico de actividades encontradas cuando hay búsqueda o filtros activos; pie de tarjeta con métricas limpias y alineación tabular; botones de cierre de filtros con área táctil mejorada.
   - **Material (`Gear`) y Guías (`Library`)**: Resumen rápido de estado en la barra superior (incluyendo aviso si hay material caducado o próximo a revisión en `Gear`) y controles de filtrado con feedback inmediato.
   - **Limpieza y Rendimiento**: Eliminación de trazas `console.log` innecesarias fuera del modo diagnóstico y verificación completa mediante compilación TypeScript (`tsc --noEmit`), build de producción y suite de tests (`vitest`).

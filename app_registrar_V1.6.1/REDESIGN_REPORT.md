# Alpine Tracker · Informe de rediseño

## Producto y público

Diario de montaña para registrar salidas y consultar su historial, planificación, material, mapas y estadísticas. El calendario, el detalle y el formulario tienen necesidades distintas: localizar un día, interpretar una salida y registrar información en un teléfono. La frecuencia real de uso no se ha medido.

## Auditoría y cambios

| Área | Hallazgo | Intervención |
| --- | --- | --- |
| Navegación | Cuatro destinos identificados solo por iconos y superficies desenfocadas | Etiquetas localizadas junto a los iconos y cabecera y barra opacas. Se conservan rutas y enlaces profundos. |
| Actividades y calendario | Cabeceras de semana en inglés y dos llamadas equivalentes a groupMatadas en el detalle diario | Localización de los días y reutilización de la agrupación mientras el detalle está abierto. |
| Estadísticas, mapa y planificación | Jerarquía repetida en cada pantalla | Cabeceras compartidas en CSS. |
| Registro, detalle, acceso y páginas legales | Escalas tipográficas y tratamiento de títulos dispares | Títulos adaptables al ancho y a textos extensos. |
| Material y biblioteca | Desenfoque de pantalla completa al abrir diálogos | Fondo atenuado sin filtro. Botón de cierre de material con nombre accesible y 44 px. |
| Privacidad y diagnóstico | Títulos truncados y botón de retorno pequeño | Títulos con salto de línea y retorno de 44 px. |
| Ajustes | El interruptor impedía volver al tema automático desde la interfaz | Selector Sistema, Claro y Oscuro compatible con las preferencias existentes. |
| Estilos generales | Símbolos de reserva con tamaño basado en una fuente de tamaño cero, foco inconsistente y movimiento sin adaptación global | Dimensiones en rem, color heredado, foco visible, cifras tabulares y soporte CSS para movimiento reducido. |

## Integridad y verificación

Edición manual de componentes de presentación en el proyecto restaurado. No se ejecutaron operaciones sobre registros reales, cambios de esquema ni migraciones. Se revisaron las rutas declaradas y el código de quince páginas. Se verificaron archivos guardados en el editor. No se hizo una comparación de la base de datos de producción.

## Pendiente de validación

Compilación, pruebas unitarias, accesibilidad con lector de pantalla, pruebas funcionales con datos aislados y revisión visual completa en 320, 360, 390 y 430 px. No hay mediciones comparables de LCP, INP, CLS ni tamaño de bundle. Reproducir con fixtures la prueba previa de fecha de actividad planeada antes de atribuirle una regresión.

## Pruebas en la vista previa de AI Studio

La app cargó Ascensiones con los siete días en español. Los cuatro botones inferiores navegaron a sus destinos. Se observaron Planeado, Resumen de estadísticas, Mapa, Ajustes y el formulario Registrar. El formulario se abrió sin enviar datos. En Ajustes se seleccionaron Oscuro, Claro y Sistema y se comprobó la clase dark del documento en cada cambio. Se restituyó Sistema, la preferencia inicial. En la pantalla de acceso el ancho de contenido y el de la ventana coincidieron en 360 px. Esta prueba detecta desbordamiento horizontal del documento; no sustituye la revisión visual completa. La vista previa llegó a mostrar dos avisos de consola. Falta determinar su origen.

## Verificación adicional de la versión actual

AI Studio registró el comando de compilación del proyecto. Vite terminó en 16,07 s y reportó 414,89 kB gzip para el archivo JavaScript más grande y 12,65 kB gzip para Dashboard. No se dispone de una compilación anterior comparable ni de mediciones LCP, INP o CLS. La vista previa de desarrollo registró errores de conexión del WebSocket de Vite, un aviso de datos Browserslist desactualizados y un patrón de caché PWA inicialmente vacío. El backend informó también que faltaban dependencias Python de Garmin en el entorno. El cliente web ya omite las llamadas a las barras de navegación y estado de Capacitor.

El calendario omite el agrupamiento del historial cuando el día seleccionado está vacío o carece de etapas combinadas. Los dos bloques del detalle reutilizan la búsqueda del evento. Un microbenchmark en Node con 6.000 actividades sintéticas comprobó la igualdad del resultado en los tres escenarios ensayados. Para días sin etapas combinadas, se pasó de una llamada al agrupamiento a cero, con una mediana de 0,556 ms antes del cambio. Para días con etapas, el modelo midió 0,632 ms frente a 0,592 ms por apertura. Son tiempos de un modelo del cálculo, medidos sin React, red ni navegador móvil.

A 360 px y en modo claro se verificó la ausencia de desbordamiento horizontal en Acceso, Eliminación de cuenta, Términos y Aviso legal. La suite automatizada del repositorio sigue pendiente porque no se obtuvo un ZIP utilizable del editor. La sesión de vista previa volvió al acceso al intentar el modo sin conexión. Queda pendiente la matriz de pantallas privadas, anchuras y temas con una sesión de prueba.

## Rediseño visual de todas las rutas · 25 de noviembre de 2026

Edición manual de 17 archivos en AI Studio. Inicio ganó espacio útil en el calendario y la lista, Planeado recibió resultados más compactos, Mapa y Biblioteca reorganizaron sus controles existentes, Estadísticas pasó a un panel de cifras, Material adoptó un selector de estado y Ajustes compactó el perfil. Se aplicaron los mismos tokens y criterios de jerarquía a Acceso, Registro y Edición, Detalle, Estadísticas por modalidad, Privacidad, páginas legales, Eliminación de cuenta y Diagnóstico de Strava. El registro eliminó la descarga de una imagen decorativa de cabecera.

Vite completó la compilación de producción en 15,97 s y esbuild generó dist/server.cjs. La vista previa mostró el nuevo acceso a 375 px con scrollWidth de 375 px y botón de 48 px. Aviso legal y Eliminación de cuenta se verificaron a 360 px, también sin desbordamiento horizontal. La comprobación de las pantallas autenticadas, ambos temas y las cuatro medidas objetivo sigue pendiente. La prueba visual se limitó a la vista previa y a las rutas públicas.

## Auditoría posterior a la revisión visual

Se leyeron 62 archivos, incluidas las quince pantallas o subvistas y el enrutador con 19 rutas de entrada. Se revisaron los componentes de selección y gráficos, la cola offline, cachés, reglas y varios servicios de integración. La inspección no cubre todo el código nativo, dependencias, cada archivo de configuración ni todas las combinaciones de datos. Las rutas que requieren sesión no se probaron visualmente en esta pasada.

### Valoración antes y después

Las notas son criterio de auditoría de 0 a 10. Las cifras de anchura, altura, contraste y compilación se consignan por separado.

| Dimensión | Antes | Después | Evidencia y criterio profesional |
| --- | ---: | ---: | --- |
| Calidad visual | 6,4 | 7,1 | Distribución deportiva pierde halo, anillo decorativo y tarjetas repetidas. Persisten patrones más densos en Ajustes y Detalle. |
| Identidad de marca | 6,6 | 6,9 | Azul, marca Alpine Tracker y estructura de diario coherentes. La diferenciación visual depende todavía de una sola familia de iconos y de patrones genéricos. |
| Coherencia global | 5,9 | 6,8 | Lista, enlaces legales y botones de detalle comparten escala y contorno. Diálogos heredados siguen con variantes de sombra y radios. |
| Experiencia móvil | 6,4 | 7,1 | En legal a 360 px el ancho interno sobrante pasó de 12 a 0 px. El botón de ayuda pasó de 40 a 44 px. Falta recorrer rutas privadas. |
| Usabilidad | 6,4 | 7,2 | Los tres destinos legales son visibles y seleccionables con teclado. Editar aparece en el detalle cuando corresponde. |
| Visualización deportiva | 6,3 | 7,2 | La distribución conserva las cifras, porcentajes y selección por modalidad. La lista plana permite comparar y usar el teclado. |
| Accesibilidad | 5,2 | 6,7 | Salto al contenido, estado de ayuda, foco en el diálogo del día y contraste de tokens oscuros. Quedan diálogos sin gestión de foco y validación con lector de pantalla. |
| Rendimiento | 5,8 | 6,0 | Carga diferida por rutas, imágenes y listado incremental. Eliminar desenfoques reduce trabajo potencial. Faltan medidas de interacción, carga y batería en un dispositivo. |
| Arquitectura | 5,7 | 6,1 | Se separa navegación legal de estado duplicado y se usa el hook existente para el foco. Registro, Ajustes y sincronización concentran demasiadas responsabilidades. |
| Mantenibilidad | 4,9 | 5,4 | Controles con semántica nativa y estilos compartidos. Settings tiene 10.583 líneas y LogActivity supera 4.000. |
| Estabilidad funcional | 5,8 | 6,4 | La compilación pasó y probé navegación pública. Se corrigió el orden de borrado de archivos. Falta validar guardado y sincronización en un entorno aislado. |

### Evidencia objetiva

- A 360 px, el selector legal pasó de 338 px de contenido en 326 px disponibles a 328 px en 328 px. Se abrieron Términos, Cookies y Privacidad pulsando Intro. Los tres enlaces miden 44 px como mínimo. El salto al contenido puso el foco en main.
- A 375 px, el botón de ayuda del acceso pasó de 40 a 44 px. Intro abrió y cerró la ayuda y aria-expanded pasó de false a true y de nuevo a false.
- En oscuro, el contraste calculado a partir de los tokens de texto sobre fondo pasó de 1,80 a 8,69 en secundario, de 1,41 a 11,39 en terciario, y de 3,67 a 5,13 en error. Estos valores no constituyen una auditoría de todos los elementos en modo oscuro.
- Vite y esbuild completaron el comando de producción. Se volvió a observar el fallo de WebSocket de Vite en desarrollo. No se ejecutó la suite de Vitest ni el emulador Firestore.
- Se verificaron cinco combinaciones de la condición de conservación de GPX, reflejando la lógica del código. No se ejecutaron guardados, borrados, ni pruebas de sincronización con datos registrados.

### Cambios y deuda técnica

La distribución en Estadísticas conserva el gráfico y sustituye las tarjetas repetidas por una lista de botones con nombre, recuento y porcentaje. El diálogo del calendario recibe y devuelve el foco, y permite cerrar con Escape. La preferencia de movimiento reducido se aplica a Motion. Editar se muestra en el detalle según su permiso existente. En el formulario, el borrador de alta se limpia después de guardar, se conserva un GPX que no se pudo cargar y los archivos reemplazados solo se eliminan tras confirmación del guardado online. La limpieza de los archivos antiguos queda diferida cuando el guardado se encola.

Para certificar estabilidad quedan las pruebas de reconexión y concurrencia, incluidos los cálculos de estadísticas alrededor de un guardado y la actualización asíncrona de GPX. Para certificar calidad móvil quedan la matriz de pantallas privadas, lector de pantalla, claro y oscuro y medidas en dispositivo. La carpeta de ajustes y el formulario de alta requieren división por responsabilidades antes de refactorizar los puntos de persistencia.

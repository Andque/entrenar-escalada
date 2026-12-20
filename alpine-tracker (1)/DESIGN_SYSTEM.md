# Alpine Tracker · Sistema visual

Manrope y el azul primario conservan la identidad de la versión restaurada. Los colores de texto, superficies y controles se definen en src/index.css. La clase .dark cambia los pares de color y screen-title unifica las cabeceras de las cuatro vistas principales.

La barra inferior combina símbolo y etiqueta localizada. aria-current identifica la sección activa. Las superficies opacas facilitan la lectura durante el desplazamiento. El foco de teclado utiliza el color primario y la hoja global contempla movimiento reducido. Fechas y celdas admiten cifras tabulares.

Ajustes ofrece Sistema, Claro y Oscuro. La ausencia de darkMode delega en el sistema. Los valores true y false conservan su significado anterior.

Quedan pendientes las pruebas visuales de ambos temas a 320, 360, 390 y 430 px.

## Rediseño de todas las rutas

La navegación conserva el azul de marca. Los fondos y contenedores pasan a neutros fríos en claro y azul tinta en oscuro. Los tokens alpine-line, alpine-tint, alpine-radius y alpine-control definen bordes, superficies de selección, radios y altura de los controles principales.

Layout aplica el mismo tratamiento a la marca y a la navegación inferior. Los encabezados principales usan el acento vertical de alpine-page-heading. alpine-panel y alpine-toolbar comparten contorno y radio. alpine-segment se usa en Mapa, Biblioteca, Material, Registro y páginas legales. Estadísticas ordena las cifras en un panel con separadores y números tabulares. El calendario usa botones nativos por fecha con foco de teclado.

## Biblioteca, Material y escala tipográfica

Biblioteca y Material comparten pestañas de línea, búsqueda visible y un panel desplegable de filtros. Las listas usan separadores y ponen el título antes que los metadatos. Cada guía se abre desde su fila y concentra copiar, cargar archivo sin conexión, editar y eliminar en una sección expandible. Material conserva foto, estado, acceso al detalle, edición y orden manual en la fila. El control de unidades aparece debajo del artículo al preparar una mochila.

La escala común establece 13 px para texto pequeño, 15 px para texto secundario y 16 px para texto base. Las etiquetas auxiliares seleccionadas dentro del contenido tienen un mínimo de 12 px. Los iconos y las etiquetas de la barra inferior mantienen dimensiones específicas.

Compilación de producción confirmada el 25 de noviembre de 2026. El acceso a 375 px y las páginas públicas de Aviso legal y Eliminación de cuenta a 360 px conservaron el ancho de la ventana. Las listas privadas requieren una sesión iniciada para su comprobación visual.

# Tennis SillaCoach — Interfaz móvil y consulta al coach (v37)

## Actualizar en GitHub Pages
1. Descomprime este ZIP. Publica los archivos de la raíz en la misma carpeta del repositorio existente que contiene index.html.
2. Reemplaza index.html, score.js, coach.js, evolution.js, sw.js, manifest.webmanifest y los dos iconos. Agrega mobile.css, mobile.js y context.js. Todos son necesarios.
3. Confirma los cambios y espera la publicación de GitHub Pages. Conserva el enlace https://lonki35.github.io/tennis-sillacoach2/ y la configuración de publicación existente.
4. Abre ese enlace en Chrome con conexión. Después de cargar la actualización, cierra la app instalada y vuelve a abrirla desde su icono. Si todavía ves la interfaz anterior, recarga el enlace y vuelve a abrirla.
5. La interfaz actualizada muestra cuatro botones abajo: Partido, Historial, Estadística y Más. En Más están Jugador y Rivales.
6. Abre un resumen antiguo y tu perfil. Luego comprueba que la app abra en modo avión. No borres los datos del sitio, no desinstales ni cambies de navegador o dirección: los datos permanecen en el almacenamiento local del dispositivo.

No se modificaron las claves ni el formato de almacenamiento, la identidad de la PWA o las ponderaciones de Evolución del set. La caché de archivos pasa de v36 a v37; eliminar una caché antigua no elimina localStorage.

## Antes de jugar y durante el partido
- Agregar rival permite guardar su ficha y volver a la preparación con ese rival seleccionado.
- Selecciona hasta cuatro objetivos mediante botones. El plan previo usa los rasgos registrados; si faltan, propone una observación para los primeros games.
- El marcador permite Gané el game / Perdí el game y Deshacer. En desempates indica punto. La indicación Próximo game está siempre disponible y se calcula sin conexión con los registros disponibles.
- Desarrollo del set conserva Winners, Errores no forzados, Aces y Dobles faltas independientes, en una cuadrícula 2 × 2.
- El descanso dura 90 segundos; entre sets, 120. Iniciar juego permite acortarlo. Al agotarse, el tiempo efectivo se reanuda automáticamente.

## Historial y Estadística
- El historial muestra únicamente Filtros y la tabla completa, siempre visible. Conserva fechas, rival, Ranking/Liga y H2H, y los botones Ver Resumen, Editar y Eliminar por fila.
- Ver resumen conserva la nota, glosa y recomendación por set. El recorrido visual usa exclusivamente parciales registrados. El desglose y los contadores se pueden desplegar.
- Editar el marcador o los contadores recalcula el análisis. Una secuencia incompatible o datos ausentes dejan una nota provisional; no se inventa una secuencia para un partido antiguo.
- Estadística destaca victorias, sets ganados y nota media de los sets definitivos. El gráfico muestra hasta las últimas seis notas; toca una para ver fecha, rival y set. La tabla de totales y duraciones sigue disponible.

## Consultar al coach
1. Abre Historial → Ver resumen → Consultar al coach.
2. Elige Qué funcionó, Dónde cedí terreno o Qué entreno ahora.
3. Revisa y edita el texto. Incluye únicamente los datos disponibles y usa «rival» en lugar de nombres.
4. Toca Copiar consulta. Si el navegador lo impide, usa Seleccionar texto manualmente y el menú Copiar del teléfono.
5. Toca Abrir ChatGPT. Tú decides cuándo pegar y enviar el texto. La app no envía la consulta ni usa una API, claves o un servicio externo para calcular notas o recomendaciones locales.

context.js contiene las funciones reutilizables matchContext, buildConsultation y nextGame. Una integración futura mediante servidor puede reutilizar ese contexto. No deben guardarse claves de API en esta PWA.

## Comprobación en el teléfono
Pendiente verificar actualización real desde GitHub Pages, sonido, uso bajo sol, bloqueo de pantalla, portapapeles del dispositivo y apertura real de ChatGPT. La apertura de sitios externos estuvo bloqueada en el navegador de pruebas; el destino y la creación de la pestaña se comprobaron interceptando la navegación.

## Nota partido — versión 36
La tabla del Historial incorpora Nota partido inmediatamente después de Duración.  Se calcula al abrir el historial como el promedio de las notas de todos los sets jugados, con igual ponderación para cada set: un tercero normal, tie-break a 7 o súper tie-break a 10 cuenta como un set más. Se redondea el promedio al entero más cercano. No se agregan sets sin jugar.
Si alguna nota es provisional, el promedio también lo es y se muestra junto con el promedio del máximo evaluado, sin extrapolarlo a 100. Los ceros confirmados se incluyen. Editar un set actualiza la nota al volver al historial.
Para comprobar la actualización busca Nota partido en la tabla: la columna está entre Duración y Acciones. Sube todos los archivos del ZIP al repositorio existente, no solo index.html. Abre el enlace con conexión, cierra la app y vuelve a abrirla. No borres los datos del sitio.

## Historial simplificado — versión 37
Se eliminaron las tarjetas individuales de partidos. Al entrar en Historial se muestran los filtros desplegados y la tabla completa directamente, sin tener que abrir otra sección. Se conservan las acciones por fila, Nota partido y Agregar partido anterior. En pantallas estrechas puedes desplazar horizontalmente la tabla o girar el teléfono. No se borran registros: el cambio afecta únicamente a su presentación.

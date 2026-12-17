# Auditoría de la versión 35

## Inspección previa
Se revisaron Partido (marcador, relojes, contadores y confirmación), Historial (filtros, edición y resumen), Estadística, perfiles de Jugador/Rivales y el motor evolution.js. Se reutilizaron los manejadores y el almacenamiento sillacoach-completa-v1, sin renumerar ni migrar destructivamente los registros. La mejora visual se incorpora mediante mobile.css/mobile.js y el contexto mediante context.js.

## Pruebas automatizadas aprobadas
Chrome real automatizado con Playwright, tamaños móviles 320, 360 y 412 px; navegación a 1024 px y recorrido completo en escritorio a 1280 × 900.

- Actualización real del service worker de v34 a v35 bajo /tennis-sillacoach2/, esperando el cambio de controlador, recargando y comparando el almacenamiento anterior: sin pérdidas.
- Apertura de perfil del jugador y tres partidos anteriores, incluidos registros sin secuencia ni estadísticas suficientes.
- Estado sin rivales, Agregar rival, guardar ficha y regresar con el rival seleccionado y el plan previo correspondiente.
- Seleccionar cuatro objetivos, bloquear un quinto y volver a habilitarlo al quitar otro.
- Iniciar partido, registrar un game y deshacerlo; conservar el partido al visitar el perfil y regresar.
- Dos games perdidos generan una indicación acorde con el tramo registrado.
- Descanso de 90 segundos: expiración simulada con marcas de tiempo coherentes, descuento exacto de 90 segundos y reloj efectivo en marcha después del vencimiento.
- Descanso entre sets de 120 segundos y reanudación anticipada mediante Iniciar juego.
- Resumen de remontada 0–5 → 7–5, con tramo visual 0–5 → 6–5 → 7–5; resumen de 0–6 con un ace y cero dobles faltas confirmadas; registro antiguo con nota provisional.
- Consulta vinculada al partido seleccionado, objetivos y nota, omisión de nombres, tres preguntas rápidas y edición manual.
- Copia real al portapapeles del navegador y simulación de rechazo de la copia para comprobar la selección manual.
- Botón Abrir ChatGPT: URL y pestaña nueva comprobadas con navegación interceptada. La carga real del servicio externo fue bloqueada por el entorno y no se da por comprobada.
- Tarjetas del historial, filtro por rival, notas definitivas, media y selección de puntos del gráfico.
- Reapertura sin conexión con la nueva interfaz y el partido activo.
- Sin desbordamiento horizontal en Partido, Historial, Estadística y Más en las cuatro anchuras probadas.
- Revisión de captura móvil: marcador, controles y Próximo game visibles por encima de la barra inferior en 360 × 780.
- Recorrido de escritorio desde Antes de jugar hasta cierre inconcluso, resumen y consulta editable.
- Sin errores JavaScript en los recorridos aprobados.

El motor de Evolución del set conserva sus pruebas de cálculo: remontada frente a 6–0, racha de cuatro, pérdida de siete games consecutivos, ace en 0–6, cero confirmado frente a vacío, datos incompatibles, serialización y formatos normal/tie-break/súper tie-break.

## Alcance y pendientes
No se publicó en el repositorio del usuario. Las pruebas usaron datos representativos, no el almacenamiento privado del teléfono. Pendiente Android físico: actualización desde el icono instalado, legibilidad al sol, manejo táctil real, sonido, suspensión/bloqueo, portapapeles del sistema y carga externa de ChatGPT. No se afirma una auditoría exhaustiva de cada función anterior.

## Comprobación adicional de la versión 36
Aprobadas: promedio de dos sets (60 y 80 → 70), tres sets con desempate decisivo (60, 80 y 100 → 80), cero válido, ausencia de sets y evaluación provisional. La columna se verificó inmediatamente después de Duración y la etiqueta también en las tarjetas. Se repitió el recorrido automatizado de móvil/escritorio y actualización PWA 35→36 con conservación del almacenamiento y apertura sin conexión. Pendiente confirmar la actualización en el Android físico del usuario.

## Verificación específica de la versión 37
Chrome a 360 × 780: ausencia de tarjetas individuales, filtros desplegados, tabla visible directamente, columna Nota partido, filtro por rival, apertura de Ver Resumen, edición y cancelación, y presencia del botón Eliminar por fila. Sin errores JavaScript ni desbordamiento horizontal de la página; la tabla conserva su desplazamiento horizontal interno. Pendiente comprobar la actualización real en Android.

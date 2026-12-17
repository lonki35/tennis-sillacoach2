# Pruebas de Evolución del set

Ejecutadas con Node y Chrome real en modo automatizado, vista móvil 320 × 690. Resultado: aprobadas.

## Cálculo y consistencia
- 0–5 → 7–5 obtiene más nota que 6–0 con iguales puntos estadísticos.
- 0–3 → 4–3 → 6–4 identifica tres games remontados y una racha máxima propia de cuatro.
- 5–0 → 5–7 identifica cinco games de ventaja perdida y siete consecutivos del rival.
- 0–6: un ace aumenta la nota; cero dobles faltas confirmadas aporta ocho puntos.
- Datos vacíos no se valoran como ceros; el máximo evaluado disminuye.
- Cálculo de set normal, set con tie-break 8–6, tie-break decisivo a 7 y súper tie-break 10–8.
- Una secuencia incompatible con un marcador corregido deja la evolución pendiente.
- Serializar y recuperar conserva el cálculo; sintaxis del JavaScript comprobada.

## Interfaz y persistencia
- Los cuatro contadores mantienen incrementos, decrementos y totales separados.
- Confirmar un set guarda sus estadísticas y reinicia los contadores del siguiente.
- Edición de aces y cero dobles faltas desde Historial, guardado, recarga y reapertura del resumen con análisis recalculado.
- Registro por botones de un 6–0 completo: siete parciales desde 0–0, copia de contadores en cada parcial y nota definitiva de máximo 100.
- Recuperación del análisis guardado tras recargar y apertura sin conexión con service worker.
- El informe existente, historial y actualización de nombres vinculados siguen operativos en los recorridos probados.
- No se detectaron errores JavaScript en esos recorridos.

## Pendiente en equipo físico
Publicación en el repositorio real, actualización de la PWA Android instalada, legibilidad bajo sol, uso táctil, bloqueo de pantalla y sonido real. No se afirma haber ejecutado estas comprobaciones físicas ni haber auditado todas las funciones anteriores.

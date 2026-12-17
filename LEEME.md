# Tennis SillaCoach — Evolución del set (versión 34)

## Actualizar la app instalada
1. Descomprime el ZIP.
2. En la misma carpeta publicada del repositorio de GitHub Pages reemplaza index.html, score.js, coach.js, sw.js, manifest.webmanifest y los dos iconos. Agrega evolution.js: es obligatorio.
3. Confirma los cambios y espera a que GitHub Pages termine de publicar.
4. Abre el mismo enlace con conexión en Chrome. Cierra y vuelve a abrir la app instalada para que se active la actualización.
5. No borres los datos del sitio, no cambies de navegador ni de dirección: el historial se conserva en el almacenamiento local de ese dispositivo.

## Usar Evolución del set
- Bajo el marcador están los cuatro contadores independientes. Aces no aumenta Winners; Dobles faltas no aumenta Errores no forzados.
- Selecciona el primer servidor del set. Los botones + Game registran cada parcial desde 0–0; en un desempate decisivo registran puntos. Deshacer restaura la secuencia anterior.
- Al tocar GUARDAR RESULTADO DEL SET confirma los cuatro totales en una sola ventana. Esa confirmación incluye los ceros. Se guardan antes de comenzar el siguiente set.
- Aparece una tarjeta con la nota, una glosa y una recomendación. También se conserva en Historial → Ver Resumen. Abre Ver desglose para consultar los componentes y parciales.
- En Historial → Editar puedes seguir ingresando el resultado manualmente. Abre Evolución: corregir estadísticas y secuencia por set para corregir los datos del análisis. Deja en blanco los datos desconocidos; 0 significa cero confirmado. La secuencia se ingresa como 0/0, 1/0, 1/1, etc. En desempates decisivos son parciales de puntos.
- Una secuencia incompatible con el resultado produce Nota provisional. La app no inventa una secuencia a partir del resultado final.
- Los partidos antiguos mantienen sus datos; si no contienen secuencia o estadísticas suficientes, se identifican los pendientes. No se renumeran ni duplican por esta actualización.

## Cálculo
evolution.js centraliza pesos y umbrales. La nota definitiva suma hasta 100 puntos, sin redondeos intermedios. La nota provisional muestra puntos obtenidos sobre el máximo de componentes evaluables; no se extrapola a 100.
Los games de servicio se deducen por alternancia. En un tie-break normal, el marcador incluye un game de desempate; los puntos servidos propios se dividen por cuatro para las estadísticas de saque. En un desempate decisivo, los puntos disputados se dividen por cuatro para Winners/Errores. Si falta el primer servidor o el detalle necesario del desempate, los componentes de saque quedan pendientes.

## Comprobación en Android
Comprueba la actualización, un guardado de set, Ver Resumen, el regreso después de bloquear el teléfono y abrir sin conexión tras cargar la actualización. Las pruebas automatizadas no sustituyen esta comprobación en el teléfono físico.

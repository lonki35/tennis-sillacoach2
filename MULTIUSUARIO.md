# Tennis SillaCoach · Cuentas individuales

## Uso en el teléfono

1. El jugador pulsa **Solicitar acceso** en el inicio o abre [el formulario](https://lonki35.github.io/tennis-sillacoach2/acceso.html), escribe su nombre y elige un usuario. La solicitud dura siete días. No se le solicita una contraseña todavía.
2. La app muestra un número de solicitud y guarda un código privado en ese navegador. Comparte solo el número con el administrador. El código privado sirve para completar el alta en otro navegador.
3. En **Cuenta → Administración**, el titular comprueba el nombre, el usuario y el número. Puede aprobar o rechazar la solicitud y revocar una autorización aún sin usar.
4. Una vez aprobado, el jugador entra en **Consultar mi solicitud → Ver estado** y elige una contraseña. Tiene siete días para activarla. En adelante usa su nombre de usuario y contraseña.
5. Cada jugador administra su perfil, partidos y rivales. Los registros deportivos se leen y guardan según la sesión. El listado administrativo no contiene historiales.
6. **Bloquear** suspende el acceso a los datos y conserva el historial. **Desbloquear** exige una nueva sesión. Para **Eliminar** hay que bloquear primero y escribir el usuario. La eliminación borra la cuenta y sus registros del servidor. No elimina copias descargadas ni datos guardados en otros dispositivos.

## Gmail y acceso

1. Entra con tu usuario habitual. En **Cuenta → Configuración**, escribe tu Gmail y la contraseña actual, y pulsa **Verificar mi Gmail**. Revisa Spam si no ves el correo. Confirma únicamente si reconoces al usuario indicado en el mensaje. Vuelve a la app y toca **Ya confirmé mi Gmail**.
2. Para recuperar una contraseña, pulsa **Olvidé mi contraseña** en la pantalla de inicio. Escribe el mismo Gmail, abre el enlace y confirma dos veces la nueva contraseña. Antes de olvidar tu contraseña debes haber verificado el correo.
3. Para cambiar el usuario, la contraseña o ambos, entra en **Cuenta → Configuración → Cambiar usuario o contraseña**. Abre el enlace y rellena solo los datos que deseas modificar. Termina el partido y sincroniza los cambios antes de iniciar este proceso.
4. Los enlaces duran 20 minutos. No los compartas. El cambio de credenciales conserva la identidad del jugador y los datos, e invalida el acceso anterior. Si usas otro dispositivo, inicia sesión de nuevo. La recuperación no levanta un bloqueo del administrador.
5. Cada Gmail puede vincularse una sola vez. No existe una opción para reemplazar un Gmail ya verificado desde la app. Si no puedes acceder al correo, contacta al responsable. No envíes tu contraseña ni los enlaces a terceros.

## Partidos y actualizaciones

- Inicia sesión con conexión antes de salir a la cancha. Si falla la conexión durante un partido, los cambios quedan en un borrador local identificado por cuenta. Confirma **Sincronizado** antes de cambiar de dispositivo o borrar datos. En un móvil sin conexión no puede comprobarse un bloqueo remoto hasta reconectar.
- El servidor comprueba el estado en cada consulta. La pantalla abierta verifica la cuenta cada 45 segundos mientras está visible y al recuperar conexión o volver al primer plano.
- Si editas en dos dispositivos a la vez, un conflicto evita sobrescribir automáticamente la otra versión. Descarga tu copia antes de cargar los datos del servidor. La descarga JSON sirve como respaldo, no existe mezcla automática.
- El administrador puede importar la versión anterior desde la misma dirección y navegador donde están los datos, solo cuando su espacio en el servidor está vacío. Descarga primero el original en **Cuenta**. El registro antiguo se conserva.
- Publica una sola vez en la rama de GitHub Pages. La app revisa sus archivos al abrir, al volver y cada cinco minutos mientras está visible. Si hay una nueva versión muestra un aviso y mantiene el marcador. Al reabrir con conexión carga los archivos disponibles. Para agregar un archivo estático nuevo, inclúyelo en la lista de sw.js. No es necesario incrementar un número manualmente.
- La primera transición desde la versión 37 puede requerir cerrar y volver a abrir la app con internet. No desinstales la aplicación ni borres el almacenamiento.

## Referencia técnica para una instalación nueva

1. Usar un proyecto Supabase dedicado, nuevo y vacío. No usar un proyecto con otras aplicaciones. El disparador de altas controla todos los registros en auth.users del proyecto. Aplicar **servidor/instalar.sql** una sola vez. No ejecutar prueba.sql en un proyecto real.
2. Desplegar **servidor/activar/index.ts** como función **activar** sin verificación JWT de entrada. Valida el código de activación contra la solicitud autorizada en la transacción de creación. El origen permitido corresponde a GitHub Pages de lonki35. Mantener las claves del servidor solo en el entorno de la función. La aplicación usa Supabase Auth con un alias interno bajo el dominio reservado jugadores.invalid.
3. En **config.js**, indicar la URL HTTPS del proyecto y solo la clave pública sb_publishable_. Mantener la autenticación por contraseña habilitada. No publicar secretos. Probar la solicitud desde un entorno de prueba antes de sustituir la versión 37.
4. El titular envía su solicitud y confirma personalmente el usuario y el número de ocho caracteres. Solo el responsable técnico con acceso al proyecto ejecuta una vez en el editor SQL privado la instrucción siguiente, sustituyendo ambos valores verificados.

```sql
select silla.designar_titular('usuario_confirmado', 'numero_confirmado');
```

No publicar esos valores ni el código privado de seguimiento. El primer visitante no obtiene privilegios automáticamente. Hay un solo administrador.
5. Comprobar el alta, la separación de datos y el acceso del titular en un ensayo con el servidor real. Publicar en main cuando la configuración esté verificada. Mantener la URL y el alcance de la PWA. Verificar en Android el respaldo y la importación del historial antes de invitar a más jugadores.
6. El almacenamiento usa una instantánea por jugador, limitada a 12 MiB en la base. El espacio local del navegador puede ser menor. Para una comunidad grande conviene separar los partidos y añadir control de abuso por origen. Actualmente hay límites globales de solicitudes. No hay restauración de cuentas borradas desde la aplicación.

## Servidor de correo

Sobre la base ya instalada, aplica **servidor/seguridad.sql** una sola vez. Despliega **servidor/seguridad/index.ts** en la función **seguridad**, con autenticación gestionada dentro de la función. La vinculación exige una sesión activa y la contraseña actual. La recuperación recibe el Gmail y devuelve una respuesta genérica. Los cambios exigen un enlace válido.

En **Edge Functions → Secrets**, guarda la clave de Brevo como `BREVO_API_KEY`. Con más de un remitente activo, define también `BREVO_SENDER` con la dirección verificada que debe enviar los mensajes. La clave nunca se incluye en los archivos de la aplicación. Comprueba la entrega vinculando tu propio Gmail. El envío se limita a una solicitud por minuto y ocho por día por cuenta o dirección, con un máximo global de 240 al día.

## Verificación

- **pruebas.cjs** usa Playwright y Chrome, con datos simulados. Ejecutar desde la raíz con Node, Playwright disponible y CHROME apuntando al ejecutable si se usa Chrome instalado.
- **servidor/prueba.sql** usa PostgreSQL desechable con tablas simuladas de Auth para comprobar privilegios, aprobación, rechazo, revocación de acceso, conflictos y eliminación.
- **servidor/integracion.mjs** usa Supabase local en el entorno efímero de GitHub Actions. No se conecta a la base de producción.
- **servidor/disponibilidad.mjs** comprueba en la API publicada que el estado se puede consultar y que se deniega la apertura de datos y la activación con un código inválido. No crea jugadores ni solicitudes.

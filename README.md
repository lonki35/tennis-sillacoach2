# Tennis SillaCoach

Aplicación de tenis para llevar el marcador en cancha, analizar sets y consultar partidos y rivales.

## Versión multiusuario

El jugador solicita acceso. El titular aprueba, rechaza, bloquea, reactiva y elimina cuentas desde **Cuenta**. Los datos de juego se vinculan al usuario autenticado. La aplicación comprueba las actualizaciones al abrirse y evita forzar recargas durante un partido.

[Guía de uso, instalación y pruebas](MULTIUSUARIO.md)

**Antes de publicar** hay que conectar el proyecto privado de Supabase y verificar la cuenta del titular. Si config.js está vacío, el acceso permanece cerrado y los datos anteriores quedan en el navegador. No mezcles esta versión con la anterior.

[Historial de la versión 37](LEEME.md)

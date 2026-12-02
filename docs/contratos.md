# Contratos existentes reutilizados

Origen API `https://34.194.45.28`. No nuevos endpoints. Contratos tomados del cliente y pruebas de 5.1 y del backend 4.3 conservado; disponibilidad actual pendiente de verificar con la sesión del usuario.

| Operación | Método / ruta | Entrada / autenticación | Respuesta |
|---|---|---|---|
| Login | POST /auth/login | JSON `{correo,password}` | 200; `access_token`, `usuario` |
| Unidades propias | GET /mis-vehiculos | Bearer | 200; `vehiculos` |
| Catálogo | GET /vehiculos/25/comandos | Bearer | 200; `comandos` con ID/nombre/código/activo |
| Reservar | POST /vehiculos/25/control/reservar | Bearer | 201; `id_control` |
| Movimiento | POST /vehiculos/25/movimientos | Bearer; `{id_comando: ID_REAL}` | 201 en pruebas anteriores; consultar respuesta efectiva |
| Cerrar reserva | POST /control/{id_control}/cerrar | Bearer | respuesta JSON de cierre |
| Cerrar sesión | POST /auth/logout | Bearer | respuesta JSON |
| Estado API | GET / | Pública | 200; JSON |
| Diagnóstico RDS | GET /health/db | Pública | 200; `conectado`, `base_datos`, `version_mysql` |

Errores HTTP no exitosos, timeout y JSON inválido bloquean el envío y son visibles. No se presupone que CORS sea autenticación. Si el backend responde distinto se documenta el bloqueo, no se crean rutas.

Monitoreo `wss://34.194.45.28/ws/vehiculos/25` y control `wss://34.194.45.28/ws/control/{id_control}`. Primer mensaje JSON `tipo:autenticar, token`. Monitoreo espera `estado_inicial` con unidad; control espera `control_autorizado`; renueva con `tipo:renovar` cada 10 s y exige confirmación. Monitoreo envía `tipo:ping` cada 15 s. Reconexión sólo de monitoreo, hasta 4 intentos con espera creciente; nunca rearma control automáticamente.

Último catálogo confirmado de unidad 25 en 5.1 (sólo referencia; el programa siempre consulta IDs actuales): DETENER 47/código13, ADELANTE48/1, ATRAS49/2, izquierda50/3, derecha51/4, subir52/5, bajar53/6, SONIDO54/8, VELOCIDAD55/9.

No existe evidencia de comando separado de cabina en esta unidad. Se adapta el ejercicio al montacargas y se informa "No aplica". Los bits del circuito no son códigos REST.

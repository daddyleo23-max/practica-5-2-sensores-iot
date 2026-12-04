# 5.2 · Sensores IoT — Montacargas

Aplicación independiente de CONTROL 4.1 y Visión 5.1. Interpreta orientación y movimiento del teléfono. **Sin vehículo físico ni puente conectado.** Reutiliza el backend comercial existente; no crea servicios, tablas ni migraciones.

## Abrir

Sitio: https://daddyleo23-max.github.io/practica-5-2-sensores-iot/
Repositorio: https://github.com/daddyleo23-max/practica-5-2-sensores-iot

Sin compilación. `npm start` sirve en http://127.0.0.1:8082 para escritorio. Para sensores físicos, abrir GitHub Pages **en HTTPS**. Node se utiliza únicamente para `npm test` (sin dependencias npm). Bootstrap 5.3.3 se carga desde jsDelivr y las fuentes desde Google Fonts; el resto del código es JavaScript ES6+ propio.

## Primer uso local en el Samsung Galaxy S21 FE

1. Abrir el sitio directamente en Chrome (no en el navegador incrustado de la app Google). Brave queda pendiente de comparación.
2. Pulsar **Activar sensores**; aceptar permiso si aparece. Comprobar alpha/beta/gamma y aceleración XYZ. Los valores ausentes se muestran como `—`, nunca se convierten en cero.
3. Sostener vertical, parte superior hacia arriba, cómodo y quieto. Pulsar **Calibrar neutral** y esperar 20 muestras estables (variación máxima 3°).
4. Probar sentidos en LOCAL. Invertir avance o giro si el teléfono real lo requiere; volver a neutral y habilitar de nuevo.
5. Inclinar hacia delante/atrás o lateralmente por separado. Alpha se muestra como lectura informativa: **cabina giratoria no aplica al montacargas** y cambiar el rumbo no exige recalibrar.
6. Sacudir suavemente arriba/abajo sólo si hay aceleración lineal válida. Se reconoce la primera fase y su frenado contrario. Evitar golpes o movimientos amplios; mantener agarre firme.

La detección real, los signos, la sensibilidad y la compatibilidad del teléfono están **pendientes de prueba del usuario**. La simulación de escritorio no demuestra disponibilidad de sensores y bloquea todo envío de movimientos a AWS.

## Probar AWS y WSS

1. RDS disponible, backend 4.3 y Caddy encendidos. API: https://34.194.45.28; Swagger: https://34.194.45.28/docs.
2. Conectar cuenta con permisos sobre **CV-5-1-PRUEBA, ID 25**. Contraseña y token sólo en memoria, no en archivos ni repositorio.
3. Seleccionar unidad 25. El canal de monitoreo se autentica y muestra el estado inicial sin adquirir control. Confirmar expresamente que no tiene hardware.
4. Reservar unidad. Se usa una reserva exclusiva y el WSS de control existente.
5. Con sensores físicos y neutral calibrado, **mantener presionado** el botón para habilitar. Mover teléfono sin soltar. Al soltar, ocultar pantalla, perder datos o fallar WSS: desarmar y solicitar STOP si hay red. Volver a neutral y presionar de nuevo; no se rearma automáticamente.
6. Botones de horquilla/claxon/velocidad: otro dedo mientras se mantiene habilitación; pulso de software máximo 500 ms seguido de STOP y rearme manual.
7. Abrir un cliente WSS independiente, conectar `wss://34.194.45.28/ws/vehiculos/25` y enviar `{"tipo":"autenticar","token":"TOKEN_DE_SU_SESION"}`. Obtener el token mediante POST `/auth/login` con credenciales propias autorizadas. No publicar tokens. No reservar desde el cliente de monitoreo.
8. Comparar vehículo, tipo, comando, ID, código y marca de tiempo que realmente emita el backend. El cliente de consola de 5.1 también permite escuchar; las pruebas obligatorias con Postman/extensión siguen pendientes.

API/RDS se consultan automáticamente; WSS se conecta sólo tras login y selección. **Conectado no significa envío habilitado.** Permisos, HTTPS, firewall, certificados o backend apagado pueden impedir comunicación. No desactivar validación TLS. El origen de Pages es `https://daddyleo23-max.github.io`, compartido con CONTROL; no se modificó CORS ni backend. Confirmar desde sitio publicado.

## Arquitectura y módulos

Teléfono → SensorManager → motores puros → arbitraje/estabilidad/habilitación → adaptador API → FastAPI/RDS → WSS → UI y cliente externo.

- `sensor-manager.js`: permisos, listeners, muestras con reloj monotónico y retiro al desactivar; no red.
- `orientation-engine.js`: calibración circular, filtro, diferencias relativas, histéresis, conflicto de ejes y proyección vertical; sin DOM/red.
- `shake-engine.js`: función pura de estado y muestra; primera fase, frenado, ventana y bloqueo.
- `command-controller.js`: iniciar/detener/actualizar, estabilidad, una orden activa, prioridad STOP, invalidación por época y respuestas tardías; adaptadores inyectados.
- `api-client.js` y `ws-client.js`: contratos reales reutilizados de 5.1 **copiados sin modificar aquella aplicación**. IDs resueltos por catálogo, no por números del circuito.
- `app.js`: coordinación de UI, sensores, sesión, reserva y estados.
- `ui.js`: texto seguro (`textContent`), representación del teléfono, brújula relativa y registros.
- `config.js`: URL y umbrales iniciales.

Separación SRP; motores ampliables OCP; controlador depende de adaptadores inyectados DIP. No se transmiten lecturas crudas ni orientación: sólo comandos. La brújula es **relativa**, no un rumbo absoluto garantizado.

## Geometría y adaptación

`alpha` grados Z, `beta` grados X y `gamma` grados Y. Diferencia circular `((a-b+180) mod 360)-180`. Filtro exponencial circular peso 0.3. Uso vertical obligatorio: una orientación de pantalla distinta de 0° bloquea el control; volver a vertical conserva la referencia y exige habilitar de nuevo. Sin prometer bloqueo del sistema operativo.

Para aceleración lineal `(x,y,z)`, la componente vertical mundial según rotación Z-X-Y es `-cos(beta)*sin(gamma)*x + sin(beta)*y + cos(beta)*cos(gamma)*z`. Requiere orientación válida y reciente. Se muestra por separado aceleración con gravedad y velocidad angular (°/s). **Si acceleration es null no se estima gravedad sin validación física: sacudidas deshabilitadas.**

| Entrada | Comando real esperado | Umbral inicial |
|---|---|---|
| Beta relativo negativo / positivo | ADELANTE / ATRAS | Entrada 10°, salida 7°, estabilidad 250 ms |
| Gamma negativo / positivo | GIRAR_IZQUIERDA / GIRAR_DERECHA | Igual; signos invertibles |
| Alpha relativo | No aplica: sin cabina giratoria | Informativo; no bloquea conducción por cambiar rumbo |
| Aceleración vertical inicial positiva/negativa + frenado | SUBIR_HORQUILLA / BAJAR_HORQUILLA | 5 m/s²; 100–300 ms; bloqueo 800 ms |
| Botones táctiles | SONIDO (claxon), VELOCIDAD, horquilla | Pulso simulado 500 ms y desarmado |
| Neutral | DETENER | Conserva habilitación si el botón sigue pulsado |
| Soltar / Escape / fallo | DETENER y DESARMADO/ERROR | Prioritario; sin reanudación |

No luces, sonido prolongado ni demo autónoma. Sólo una dirección activa, sin conducción compuesta. El pulso es una petición temporizada del navegador, **no una garantía de temporización física**.

## Pruebas y límites

`npm test` cubre orientación, 359°/0°, ruido/estabilidad, histéresis, conflicto, pantalla, proyección, sacudida/frenado, datos nulos/atrasados, permisos, cancelación, autorización WSS, REST, STOP y respuesta tardía. Ver `docs/pruebas.md` para separar lo ejecutado de lo pendiente.

Gesto ≠ solicitud ≠ aceptación HTTP ≠ evento WSS ≠ ejecución física. El evento acredita procesamiento del servidor. No se conectó ni probó hardware. No se garantiza STOP remoto sin red; un futuro watchdog debe ejecutarse en el dispositivo.

## Integración futura

Añadir un selector exclusivo joystick / visión / sensores en CONTROL. Al cambiar de fuente: invalidar época, STOP, retirar listeners/cerrar fuente anterior y exigir neutral/habilitación nueva. Conservar una sola sesión/reserva y adaptar nombres al catálogo real mediante el cliente existente. No duplicar contratos ni permitir productores simultáneos. **Esta entrega no modifica CONTROL ni Visión.**

## Entrega

Únicamente URL del repositorio, URL HTTPS GitHub Pages y conclusiones en la plataforma. No PDF/Word/capturas obligatorios. El texto de actividad remite a un paso 16 no incluido en el documento recibido.

## Referencias

- https://developer.mozilla.org/en-US/docs/Web/API/DeviceOrientationEvent
- https://developer.mozilla.org/en-US/docs/Web/API/DeviceMotionEvent
- https://www.w3.org/TR/orientation-event/

León Hernández Iran Pascual · Implementación de soluciones IoT · 2026.

## Registro por cambios (R2)

El filtrado temporal sigue exigiendo 250 ms para una dirección nueva. Mantener el mismo gesto no repite la orden. Neutral solicita detener; soltar habilitación y los fallos desarman inmediatamente. Las rutas de parada comparten una solicitud pendiente y recuerdan STOP confirmado hasta el próximo intento de movimiento. Una respuesta tardía de movimiento invalida esa confirmación para reforzar la parada; errores de STOP permiten reintento. El evento idéntico con fecha recibido por monitoreo y control WSS no se duplica en bitácora. Se conservan por separado solicitud, aceptación HTTP y evento WSS; la auditoría del servidor no se modifica.

## R2.1 · Calibración persistente durante pausas

Los botones táctiles muestran únicamente SONIDO (claxon corto) y VELOCIDAD según catálogo. SUBIR_HORQUILLA y BAJAR_HORQUILLA se conservan por sacudidas verticales, sin botones duplicados.

Una lectura null, giro de pantalla, pérdida de foco, pausa, liberación de habilitación o cambio de sensibilidad/sentido **no borra la referencia neutral**. Sí detiene/desarma cuando corresponde. Al recuperar datos recientes y volver a vertical, soltar, regresar a la postura guardada y mantener de nuevo el botón. No se reanuda automáticamente. Sólo iniciar/desactivar sensores, cambiar de simulación o pulsar explícitamente Calibrar reinicia la referencia. El indicador de calibración es independiente del estado de envío. No se cambió el mapa de gestos ni los umbrales de la versión restaurada.

En R2.1 alpha queda informativo para este vehículo sin cabina giratoria; cambiar sólo el rumbo conserva neutral y permite conducir con la referencia existente. Se mantienen STOP ante conflicto simultáneo de los ejes de conducción, datos inválidos y pérdida de conexión.

## Monitor de consola propio de 5.2

Desde esta carpeta: `python3 tools/escuchar_eventos.py --unidad 25` (requiere el paquete Python `websockets`). Pide contraseña oculta y obtiene su propio token. Sólo monitorea, no reserva ni envía movimientos; al salir intenta cerrar su propia sesión. No usar la versión antigua de tools de 5.1 para esta práctica: esta copia corrige el manejo de excepciones de la biblioteca instalada. Para cumplir la comprobación externa indicada en el documento, Postman/extensión siguen siendo opciones válidas con autenticación JSON inicial.

El registro aportado por el usuario el 3 de diciembre confirma las ocho funciones y sus eventos DETENER en la unidad de software 25; ver docs. Las pruebas de desconexión y recuperación aún requieren comprobación explícita.

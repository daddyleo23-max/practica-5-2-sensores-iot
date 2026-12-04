# Registro de verificación

## Ejecutado en desarrollo — 2 de diciembre de 2026

- 35 pruebas Node: PASS. Incluyen 6 casos WSS, 7 REST y 22 casos de sensores/control/permisos/inicio.
- Interfaz servida por localhost y abierta en navegador: estado LOCAL, sensores apagados, sin cuenta y sin reserva.
- Simulador activado: muestra lecturas cero, habilita calibración y mantiene AWS bloqueado.
- Neutral simulado calibrado; beta −20° produce ADELANTE local y se registra sin envío REST de movimiento.
- Vista de 412 × 915: documento sin desbordamiento horizontal (ancho de contenido 397 px con barra vertical). Esto comprueba adaptación visual, no sensores físicos.
- No se ingresaron credenciales ni se adquirió reserva durante estas verificaciones.
- La consulta automática de salud desde localhost agotó su timeout; no se simuló disponibilidad del servidor. Diagnóstico remoto pendiente de repetir con infraestructura activa.

## Pendiente con Samsung Galaxy S21 FE / Chrome

| Prueba | Qué comprobar | Estado |
|---|---|---|
| A | Seis lecturas reales, valores en reposo, permisos y calibración estable | Pendiente |
| B | Avance, retroceso, giros, horquilla, claxon y velocidad: gesto + HTTP + WSS externo | Pendiente |
| C | 359/0 real, signos, sensibilidad, aceleración/frenado, STOP, soltar, conflictos | Pendiente físico; muestras sintéticas PASS |
| D | Desconexión WSS, HTTP fallido, red perdida y rearme manual | Pendiente extremo a extremo; módulos PASS |
| E | Publicación HTTPS, teléfono, denegación, ausencia y comparación Brave | Pendiente físico; permisos simulados PASS |

Giro de cabina no aplica a este vehículo. La aceleración sin gravedad puede faltar según navegador; en ese caso no se habilitan sacudidas y se documenta la limitación. No se afirma ninguna ejecución física.

## Cómo probar sin confundir eventos

Abrir aplicación y un cliente externo independiente. Autenticar cada sesión, seleccionar unidad 25. Sólo la aplicación emisora reserva. Mostrar estado inicial y registrar comando, ID, código y hora cuando estén presentes. Verificar cada gesto y posterior DETENER de sacudidas. Un HTTP aceptado y un WSS recibido no acreditan movimiento del dispositivo.

## Reparación de activación tras restauración (R1)

36 pruebas PASS. Se probó activar con APIs presentes, recibir primero orientación y movimiento completamente null, y después muestras válidas: sin excepción, calibración bloqueada hasta recibir datos y luego habilitada. HTML/CSS/imports incluyen la misma versión para evitar mezclar recursos de la restauración con los del modo alternativo almacenados por el navegador. Validación en el S21 FE del usuario pendiente; se conserva la lógica original de gestos.

## Control por transiciones y paradas sin duplicados (R2)

42 pruebas PASS. Se reúnen STOP concurrentes para la misma sesión/unidad/reserva; una parada confirmada no se repite hasta otro intento de movimiento. Un intento de movimiento invalida esa confirmación tanto al iniciar como al finalizar (también si falla), de modo que una respuesta tardía vuelve a exigir STOP. Una parada fallida no se considera confirmada y puede reintentarse. Eventos de movimiento idénticos recibidos por ambos canales WSS se muestran una vez únicamente si incluyen marca de tiempo; eventos nuevos y sin tiempo no se ocultan. No se añadió espera al STOP por soltar, perder datos, fallar o pulsar emergencia. No se modificó Visión 5.1 ni CONTROL 4.3.

## R2.1 · Calibración persistente y mecanismos táctiles

42 pruebas PASS. La integración de UI verifica calibrar con muestras válidas; conservar referencia tras orientación null, volver de horizontal y cambiar sensibilidad; recuperar posición neutral sin recalibrar; bloqueo de habilitación mientras no hay datos; catálogo con horquilla presente que renderiza únicamente Claxon corto y VELOCIDAD. Se utilizan credenciales/respuestas sintéticas; no se reserva ni envían movimientos en esas pruebas. Validación del comportamiento en el teléfono y la sesión del usuario pendiente.

43 pruebas PASS tras añadir el caso de cambio de rumbo: alpha 20/60/180/359° conserva neutral y permite avance con la misma referencia del montacargas sin cabina giratoria. No cambia la asignación de comandos de conducción ni de horquilla.

## Verificación remota aportada por el usuario — 3 de diciembre de 2026

El usuario confirmó reconocimiento y envío de funciones en el S21 FE, con ligera dificultad para encontrar la postura de retroceso. El registro del monitor externo autentica la unidad 25 y muestra ADELANTE, ATRAS, ambos giros, SUBIR_HORQUILLA, BAJAR_HORQUILLA, SONIDO y VELOCIDAD, todos con DETENER posterior. Resumen sin credenciales en `verificacion-wss-2026-12-03.json`. Los timestamps del servidor están en UTC; el monitor imprime hora local UTC−06:00. No hay evidencia de ejecución física ni respuestas HTTP individuales en ese archivo. Se observaron algunas paradas adicionales con marcas distintas; no se ocultan ni se atribuye su origen sin trazas.

Primer intento: HTTP 422 y fallo secundario al referenciar `websockets.exceptions`; segundo intento funcional. Se añadió monitor propio en tools con importación explícita de WebSocketException y error 422 controlado (probado mediante respuesta sintética, sin red). La aplicación 5.1 no fue modificada.

Pendiente de comprobación explícita: desarme al soltar/ocultar, fallos de WSS/HTTP/red y recuperación manual, pérdida de sensores y permisos denegados. Las pruebas unitarias no sustituyen estas comprobaciones con el teléfono.

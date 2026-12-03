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

## Revisión de precisión — pendiente de validación física

- 46 pruebas automáticas PASS: incluye trayectorias arriba/abajo con reposo, frenado más suave, 30/60/120 Hz, ruido, picos aislados, retorno oscilante, repetición tras reposo y datos inválidos.
- Filtro angular dependiente del tiempo y corrección de histéresis al invertir dirección: una dirección opuesta debe superar el umbral de entrada completo.
- Nuevo entrenamiento local con señal gráfica y razones de rechazo; no atribuye ejecución física.
- El usuario confirmó previamente las inclinaciones y reportó sacudidas difíciles o ambiguas; ese reporte motivó estos cambios. No se presenta como aprobación de esta revisión.
- Pendiente: en el S21 FE realizar 10 intentos de subir y 10 de bajar desde reposo, anotar correctos, omitidos y sentidos incorrectos; probar al menos 30 s de movimientos cotidianos sin gestos intencionales. Ajustar a partir de esos resultados, sin afirmar precisión perfecta. Repetir REST/WSS posteriormente.

## Modo alternativo experimental

53 pruebas automáticas PASS. Casos nuevos: identificación de ambos lados sin depender del ángulo de pantalla; conducción vertical; exclusión de teléfono boca arriba y transición; calibración con temblor y valor atípico; sacudida de claxon con bloqueo; pico aislado y datos null. En navegador: simulador horizontal izquierda mostró LOCAL SUBIR_HORQUILLA y derecha LOCAL BAJAR_HORQUILLA. Sin login, reserva ni envío remoto. Pendiente: probar esta asignación y la nueva calibración con el S21 FE físico.

# 5.2 · Sensores IoT — Montacargas

Aplicación independiente de CONTROL 4.1 y Visión 5.1. Interpreta orientación y movimiento del teléfono. **Sin vehículo físico ni puente conectado.** Reutiliza el backend comercial existente; no crea servicios, tablas ni migraciones.

## Abrir

Sitio: https://daddyleo23-max.github.io/practica-5-2-sensores-iot/
Repositorio: https://github.com/daddyleo23-max/practica-5-2-sensores-iot

Sin compilación. `npm start` sirve en http://127.0.0.1:8082 para escritorio. Para sensores físicos, abrir GitHub Pages **en HTTPS**. Node se utiliza únicamente para `npm test` (sin dependencias npm). Bootstrap 5.3.3 se carga desde jsDelivr y las fuentes desde Google Fonts; el resto del código es JavaScript ES6+ propio.

## Primer uso local en el Samsung Galaxy S21 FE

1. Abrir el sitio directamente en Chrome (no en el navegador incrustado de la app Google). Brave queda pendiente de comparación.
2. Pulsar **Activar sensores**; aceptar permiso si aparece. Comprobar alpha/beta/gamma y aceleración XYZ. Los valores ausentes se muestran como `—`, nunca se convierten en cero.
3. Sostener vertical, parte superior hacia arriba, cómodo y quieto. Pulsar **Calibrar neutral** y esperar al menos 20 muestras estables durante 0.75 s (variación máxima 3°).
4. Probar sentidos en LOCAL. Invertir avance o giro si el teléfono real lo requiere y recalibrar.
5. Inclinar hacia delante/atrás o lateralmente por separado. Las rotaciones relativas mayores de 15° solicitan detener: **cabina giratoria no aplica al montacargas**.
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

`alpha` grados Z, `beta` grados X y `gamma` grados Y. Diferencia circular `((a-b+180) mod 360)-180`. Filtro exponencial circular dependiente del tiempo, constante de 50 ms (respuesta equivalente a distintas frecuencias de muestreo). Uso vertical obligatorio: una orientación de pantalla distinta de 0° bloquea el control y exige recalibrar. Sin prometer bloqueo del sistema operativo.

Para aceleración lineal `(x,y,z)`, la componente vertical mundial según rotación Z-X-Y es `-cos(beta)*sin(gamma)*x + sin(beta)*y + cos(beta)*cos(gamma)*z`. Requiere orientación válida y reciente. Se muestra por separado aceleración con gravedad y velocidad angular (°/s). **Si acceleration es null no se estima gravedad sin validación física: sacudidas deshabilitadas. Para proyectar sacudidas se exige orientación con una antigüedad máxima de 120 ms.**

| Entrada | Comando real esperado | Umbral inicial |
|---|---|---|
| Beta relativo negativo / positivo | ADELANTE / ATRAS | Entrada 10°, salida 7°, estabilidad 250 ms |
| Gamma negativo / positivo | GIRAR_IZQUIERDA / GIRAR_DERECHA | Igual; signos invertibles |
| Alpha relativo | No aplica: sin cabina giratoria | >15°: conflicto y STOP |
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

## Sacudidas: diagnóstico y ajuste revisado

La asignación permanece: impulso inicial hacia el techo = SUBIR_HORQUILLA; hacia el suelo = BAJAR_HORQUILLA. No se trata de inclinar ni de agitar varias veces. Desde la postura neutral, esperar quieto a que el panel diga **Listo**, desplazar todo el teléfono unos centímetros en una dirección y terminar quieto. Mantener la pantalla hacia uno mismo; no volver inmediatamente con otro tirón.

Usar primero **Practicar SUBIR · local** y **Practicar BAJAR · local**. Se muestran señal filtrada, umbral, primera fase, frenado, pico, tiempo y rechazo. Esos botones fuerzan modo local y no fuerzan el resultado reconocido. Una discrepancia se señala, no se corrige silenciosamente. La curva y los registros permanecen en el navegador; sólo se envían comandos a AWS.

Se conservan 5 m/s², ventana 100–300 ms, bloqueo 800 ms y pulso 500 ms. Cambios de reconocimiento: reposo neutral previo 350 ms con aceleración filtrada menor a 1.2 m/s²; filtro temporal de aceleración 20 ms; frenado opuesto al 45% del umbral confirmado durante 20 ms; área mínima del impulso 0.12 m/s; pausa máxima entre muestras 120 ms. Después del bloqueo se exige reposo nuevo. Un pico aislado, el frenado y el retorno no deben generar dos comandos.

El umbral es ajustable entre 3 y 9 m/s²; cambiarlo pasa a local. Empezar en 5 y evaluar falsos positivos antes de bajar sensibilidad. La precisión de esta revisión todavía debe medirse en el S21 FE: versión del navegador, frecuencia, postura y forma del gesto pueden variar. No hay un porcentaje de precisión demostrado.

## Modo alternativo experimental (seleccionado inicialmente)

Solicitado por el usuario para probar una interacción diferente. **Cambia la asignación literal de la práctica**; el selector permite regresar a "Práctica" (sacudida vertical para horquilla).

- Vertical: conserva avance/retroceso y giros por inclinación respecto a la calibración.
- Horizontal, pantalla mirando al usuario y parte superior hacia la izquierda: SUBIR_HORQUILLA.
- Horizontal, parte superior hacia la derecha: BAJAR_HORQUILLA.
- Regresar a vertical neutral o soltar habilitación: DETENER. Se conserva estabilidad 250 ms y sólo una función activa.
- Sacudida corta, en cualquier dirección: SONIDO (claxon corto), bloqueo 1 s y reposo previo para repetir; no usa dirección arriba/abajo.
- VELOCIDAD permanece como botón del catálogo autorizado.

La postura se obtiene de la dirección vertical proyectada sobre los ejes físicos, no del evento de autorrotación de pantalla; funciona con el giro automático bloqueado. Ponerlo de lado no borra la calibración. En control remoto hay que iniciar la habilitación desde vertical neutral y mantenerla al girar; si el navegador cancela el toque al rotar, se detiene y se debe volver a neutral y habilitar nuevamente. No se reanuda automáticamente.

Calibración revisada: 0.5 s y mínimo 20 muestras; mediana circular y rango percentil 10–90 de hasta 10°, para tolerar temblor y lecturas aisladas. Movimientos grandes siguen rechazándose. Pruebas sintéticas y simulación de ambos lados verificadas; validación real de este modo en S21 FE y REST/WSS pendiente.

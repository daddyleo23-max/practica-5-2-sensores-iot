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

`alpha` grados Z, `beta` grados X y `gamma` grados Y. Diferencia circular `((a-b+180) mod 360)-180`. Filtro exponencial circular peso 0.3. Uso vertical obligatorio: una orientación de pantalla distinta de 0° bloquea el control y exige recalibrar. Sin prometer bloqueo del sistema operativo.

Para aceleración lineal `(x,y,z)`, la componente vertical mundial según rotación Z-X-Y es `-cos(beta)*sin(gamma)*x + sin(beta)*y + cos(beta)*cos(gamma)*z`. Requiere orientación válida y reciente. Se muestra por separado aceleración con gravedad y velocidad angular (°/s). **Si acceleration es null no se estima gravedad sin validación física: sacudidas deshabilitadas.**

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

## Registro por cambios (R2)

El filtrado temporal sigue exigiendo 250 ms para una dirección nueva. Mantener el mismo gesto no repite la orden. Neutral solicita detener; soltar habilitación y los fallos desarman inmediatamente. Las rutas de parada comparten una solicitud pendiente y recuerdan STOP confirmado hasta el próximo intento de movimiento. Una respuesta tardía de movimiento invalida esa confirmación para reforzar la parada; errores de STOP permiten reintento. El evento idéntico con fecha recibido por monitoreo y control WSS no se duplica en bitácora. Se conservan por separado solicitud, aceptación HTTP y evento WSS; la auditoría del servidor no se modifica.

## R3 · Sacudida lateral para horquilla

Modo seleccionado al abrir: **izquierda = SUBIR_HORQUILLA; derecha = BAJAR_HORQUILLA**. El teléfono permanece vertical, pantalla mirando hacia el usuario. Es un desplazamiento corto del teléfono completo, no una inclinación ni una rotación de pantalla. Se exige partir de neutral y reconocer el impulso inicial y frenado. El selector permite recuperar **Práctica: arriba/abajo**; la asignación lateral es una adaptación explícita, no la asignación literal del documento.

`lateral-shake.js` proyecta el eje X sobre el plano horizontal usando la orientación reciente, para separar movimiento lateral de vertical. Inicio: reposo neutral 200 ms, umbral lateral 4.5 m/s² (ajustable 3–8), filtro temporal 15 ms, ventana 100–300 ms, frenado contrario al 40% del umbral confirmado 20 ms, impulso mínimo 0.1 m/s, bloqueo 800 ms y nuevo reposo. Datos interrumpidos más de 150 ms o proyección lateral no fiable bloquean la detección. La proyección exige orientación de antigüedad máxima 120 ms.

Cada sacudida reconocida solicita **un pulso de 500 ms seguido de STOP y desarmado**, no movimiento hasta un supuesto tope. No hay sensor que confirme un tope ni movimiento físico. Para otra orden remota, volver a neutral, soltar y habilitar de nuevo. La conducción conserva inclinación y habilitación mantenida.

Claxon corto y velocidad son botones de toque, visibles también en LOCAL para probar sin cuenta ni AWS. Al seleccionar unidad se reconstruyen a partir del catálogo autorizado; envío remoto sólo con reserva, datos válidos e habilitación. Pulsaciones repetidas durante un pulso no lo prolongan. Los controles de consola y la eliminación de paradas duplicadas de R2 se conservan. Versionado R3 para evitar mezcla con caché de versiones anteriores.

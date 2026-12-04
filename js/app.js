import {horizontalAcceleration,initialLateral,detectLateral,simulateLateral} from './lateral-shake.js?v=restore-r3';
import {StopGate,uniqueMovementEvent} from './stop-gate.js?v=restore-r3';
import {config,allowedUnits,supported} from './config.js?v=restore-r3';
import {SensorManager} from './sensor-manager.js?v=restore-r3';
import {calibrate,interpret,smooth,verticalAcceleration,validOrientation} from './orientation-engine.js?v=restore-r3';
import {initialShake,detectShake} from './shake-engine.js?v=restore-r3';
import {CommandController} from './command-controller.js?v=restore-r3';
import {API} from './api-client.js?v=restore-r3';
import {Channel} from './ws-client.js?v=restore-r3';
import {$,text,log,notice,render} from './ui.js?v=restore-r3';
let sample=null,filtered=null,motion=null,neutral=null,calibrationSamples=null,result={kind:'invalid'},shake=initialShake(),shakeResult={kind:'none'},simulation=false,unit=null,lease=null,epoch=0,connecting=false,checking=false,holdPointer=null,retries=0,retryTimer=null,healthTimer=null;
let lateral=initialLateral(),localPulseUntil=0;
const lateralMode=()=>$('shake-mode').value!=='vertical';
const api=new API(({method,path,status})=>{text('http-result',`HTTP ${status} · ${method} ${path}`);if(path.includes('movimientos'))log(`HTTP ${status}: respuesta de API; no confirma movimiento físico.`);});
const seenEvents=new Set();
const stopGate=new StopGate({key:()=>`${epoch}:${unit}:${lease}:${api.token}`,send:async()=>{
 if(!api.token||!unit)return;
 try{await api.stop();log('DETENER aceptado por API.');}catch(e){log('STOP remoto sin confirmar: '+e.message);throw e;}
}});
const controller=new CommandController({send:async command=>{if(!ready())throw new Error('Sin autorización o sensores recientes.');if(!supported.includes(command))throw new Error('Función no adaptada al montacargas.');text('requested',command);log('Solicitud REST: '+command);stopGate.invalidate();try{return await api.move(command);}finally{stopGate.invalidate();}},stop:async()=>{if(api.token&&lease&&unit)await stopGate.request();},onLocal:command=>{text('requested','LOCAL · '+command);log('Simulación local: '+command+'; sin envío a AWS.');},onState:state=>{text('state',state);$('hold').classList.toggle('active',controller.held);refresh();},onError:e=>{notice(e.message);log(e.message);}});
const event=data=>{if(Number(data.id_vehiculo??data.estado?.id_vehiculo)!==unit||!uniqueMovementEvent(seenEvents,data))return;text('last-event',`${data.tipo} · ${data.comando??data.estado?.comando??'—'} · unidad ${unit} · ${data.timestamp??data.estado?.fecha_actualizacion??'sin fecha'}`);if(data.tipo!=='control_renovado')log(`WSS ${data.tipo}: ${data.comando??data.estado?.comando??'—'} · unidad ${unit} · ID ${data.id_comando??data.estado?.id_comando??'—'} · código ${data.codigo??data.estado?.codigo??'—'} · ${data.timestamp??'sin fecha'}`);};
const monitor=new Channel({onEvent:event,onStatus:s=>{text('ws-state',s);refresh();},onFault:e=>{fault(e);const version=epoch;if(api.token&&unit&&retries<4){clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(version===epoch)void openMonitor().catch(()=>{});},1000*2**retries++);}}});
const control=new Channel({onEvent:event,onStatus:()=>refresh(),onFault:fault});
const manager=new SensorManager({onOrientation:s=>{
 sample=s;filtered=s?smooth(s,filtered):null;
 if(!s){neutral=null;controller.halt();return;}
 if(calibrationSamples){calibrationSamples.push(s);if(calibrationSamples.length>=20){try{neutral=calibrate(calibrationSamples);filtered={...s};shake=initialShake();lateral=initialLateral();text('calibration-state','Neutral guardado. Verifica sentidos en modo local antes de AWS.');log('Calibración completada.');}catch(e){notice(e.message);}calibrationSamples=null;}}
},onMotion:m=>{
 motion=m;
 const valid=sample&&m.time-sample.time<=120&&m.time>=sample.time;
 const value=valid?(lateralMode()?horizontalAcceleration(m.acceleration,sample):verticalAcceleration(m.acceleration,sample)):null;
 const threshold=lateralMode()?(Number($('lateral-threshold').value)||4.5):config.shakeThreshold;
 text('shake-state',value===null?'Sacudidas deshabilitadas: esperando aceleración lineal y orientación reciente.':`Aceleración ${lateralMode()?'lateral':'vertical'}: ${value.toFixed(2)} m/s² · umbral ${threshold}`);
 if(value===null){lateral=initialLateral();shake=initialShake();shakeResult={kind:'none'};text('shake-feedback','Espera lecturas válidas; no se infiere una dirección.');return;}
 let detected;
 if(lateralMode()){
  const posture=interpret(filtered,neutral,{now:m.time,screenAngle:angle()});
  detected=detectLateral(lateral,{lateral:value,time:m.time,neutral:posture.kind==='neutral'},threshold);lateral=detected.state;
 }else{detected=detectShake(shake,{vertical:value,time:m.time});shake=detected.state;}
 shakeResult=detected;
 text('shake-feedback',detected.reason||(detected.kind==='pending'?'Impulso detectado; esperando frenado.':detected.kind==='rejected'?'Gesto rechazado: vuelve a neutral y repite.':'Modo práctica: desplaza arriba para subir y abajo para bajar.'));
 if(detected.kind==='command'){text('gesture',detected.command);text('shake-last',detected.reason||detected.command);runPulse(detected.command);log('Sacudida confirmada: '+detected.command);}

},onFault:fault});
function angle(){return screen.orientation?.angle??window.orientation??0;}
function recent(){const now=performance.now();return validOrientation(sample)&&motion&&now-sample.time<=config.staleMs&&now-motion.time<=config.staleMs;}
function ready(){return Boolean(!simulation&&manager.active&&recent()&&neutral&&angle()===0&&api.token&&allowedUnits.includes(unit)&&$('no-hardware').checked&&lease&&monitor.ready&&control.ready);}
function refresh(){
 const missing=[];if(simulation)missing.push('desactiva el simulador para AWS');if(!manager.active&&!simulation)missing.push('activa sensores');if(!simulation&&!recent())missing.push('espera lecturas válidas de orientación y movimiento');if(!neutral)missing.push('calibra neutral');if(angle()!==0&&!simulation)missing.push('usa modo vertical');if(!api.token)missing.push('conecta tu cuenta');if(!unit)missing.push('selecciona la unidad 25');if(unit&&!monitor.ready)missing.push('conecta el canal WSS');if(!$('no-hardware').checked)missing.push('confirma que no hay hardware');if(!lease)missing.push('reserva la unidad');else if(!control.ready)missing.push('espera autorización de reserva');
 text('readiness',missing.length?'Falta: '+missing.join(' · '):'Listo. Vuelve a neutral y mantén el botón presionado.');
 $('hold').disabled=!ready();$('reserve').disabled=!api.token||!allowedUnits.includes(unit)||!$('no-hardware').checked||lease||connecting||!monitor.ready;
 $('release').disabled=!lease||connecting;$('unit').disabled=Boolean(lease)||connecting;$('calibrate').disabled=!(simulation||manager.active&&recent());$('deactivate').disabled=!manager.active;$('activate').disabled=manager.active||simulation||connecting;
 if(!api.token)text('ws-state','Sin sesión · conecta tu cuenta');else if(!unit)text('ws-state','Selecciona la unidad 25');
 for(const b of $('mechanisms').children)b.disabled=controller.mode==='LOCAL'?false:!controller.held||controller.busy;
}
function fault(e){controller.halt('ERROR');notice('Desarmado: '+e.message+' No se garantiza STOP remoto sin red.');log('Fallo: '+e.message);if(lease)void release();}
function reset(reason){controller.local();neutral=null;filtered=null;calibrationSamples=null;shake=initialShake();shakeResult={kind:'none'};lateral=initialLateral();localPulseUntil=0;notice(reason);refresh();}
async function openMonitor(){await monitor.open(`/ws/vehiculos/${unit}`,api.token,unit);retries=0;log('Canal WSS de monitoreo autorizado.');}
$('activate').onclick=async()=>{try{connecting=true;refresh();if(await manager.start()){sample=motion=filtered=null;reset('Sensores activos. Espera lecturas y calibra.');text('sensor-state','Esperando lecturas');log('Sensores activados. Lecturas sólo en este navegador.');}}catch(e){manager.stop();text('sensor-state','No disponibles');notice(e.message);log(e.message);}finally{connecting=false;refresh();}};
$('deactivate').onclick=()=>{manager.stop();sample=motion=null;reset('Sensores desactivados.');text('sensor-state','Apagados');};
$('calibrate').onclick=()=>{reset('Mantén el teléfono quieto durante la calibración.');if(simulation){neutral={alpha:0,beta:0,gamma:0,time:performance.now()};text('calibration-state','Neutral simulado: todos los ejes en cero.');}else{calibrationSamples=[];text('calibration-state','Capturando 20 muestras estables…');}};
$('local').onclick=()=>{controller.local();notice('Modo local: ningún gesto se envía a AWS.');};
function emergency(){controller.detener();notice('DETENER solicitado. Vuelve a neutral antes de mantener habilitación.');log('DETENER manual prioritario.');}
$('stop').onclick=emergency;window.addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();emergency();}});
$('hold').onpointerdown=e=>{if(holdPointer!==null)return;e.preventDefault();try{controller.iniciar({neutral:result.kind==='neutral',authorized:ready(),simulation});holdPointer=e.pointerId;$('hold').setPointerCapture(e.pointerId);notice('Habilitación mantenida activa; suelta para detener.');}catch(error){notice(error.message);}refresh();};
function releaseHold(e){if(e&&e.pointerId!==holdPointer)return;holdPointer=null;controller.detener();notice('Botón liberado: desarmado.');refresh();}
$('hold').onkeydown=e=>{if(![' ','Enter'].includes(e.key)||e.repeat)return;e.preventDefault();try{controller.iniciar({neutral:result.kind==='neutral',authorized:ready(),simulation});notice('Habilitación por teclado activa mientras mantengas la tecla.');}catch(error){notice(error.message);}};
$('hold').onkeyup=e=>{if([' ','Enter'].includes(e.key)){e.preventDefault();releaseHold();}};
window.addEventListener('pointerup',releaseHold);window.addEventListener('pointercancel',releaseHold);$('hold').addEventListener('lostpointercapture',e=>{if(holdPointer===e.pointerId)releaseHold(e);});$('hold').oncontextmenu=e=>e.preventDefault();
$('simulation').onchange=()=>{simulation=$('simulation').checked;manager.stop();sample=motion=null;reset(simulation?'Simulación de escritorio: AWS bloqueado.':'Activa sensores reales para continuar.');text('source',simulation?'SIMULACIÓN · SOLO LOCAL':'Sensores reales');text('sensor-state',simulation?'Simulados':'Apagados');};
for(const id of ['sensitivity','invert-forward','invert-turn'])$(id).onchange=()=>{const n=Number($('sensitivity').value);if(!Number.isFinite(n)||n<7||n>25)$('sensitivity').value=10;reset('Configuración actualizada; vuelve a calibrar.');};
function runPulse(command){
 if(controller.pulsing||performance.now()<localPulseUntil)return;
 localPulseUntil=performance.now()+500;
 void controller.actualizar({kind:'shake',command},performance.now());
 if(controller.mode==='LOCAL')setTimeout(()=>{if(controller.mode==='LOCAL')void controller.actualizar({kind:'neutral',command:'DETENER'},performance.now());},500);
}
function syncShakeMode(){const side=lateralMode();text('shake-instructions',side?'Teléfono vertical y pantalla hacia ti. Desde neutral, desplaza brevemente TODO el teléfono a tu izquierda para SUBIR o a tu derecha para BAJAR, y termina quieto. No es inclinar ni girar la pantalla.':'Modo práctica: sacudida vertical hacia el techo para SUBIR y hacia el suelo para BAJAR.');text('sim-up',side?'Simular sacudida izquierda · subir':'Simular sacudida arriba');text('sim-down',side?'Simular sacudida derecha · bajar':'Simular sacudida abajo');text('shake-mode-note',side?'Adaptación lateral al montacargas; cambia la asignación vertical del documento.':'Asignación vertical indicada en el documento de la práctica.');}
$('shake-mode').onchange=()=>{controller.local();shake=initialShake();lateral=initialLateral();shakeResult={kind:'none'};localPulseUntil=0;syncShakeMode();notice('Modo de sacudida cambiado. Se solicitó detener y se pasó a LOCAL.');};
$('lateral-threshold').onchange=()=>{let n=Number($('lateral-threshold').value);if(!Number.isFinite(n)||n<3||n>8)$('lateral-threshold').value=4.5;controller.local();lateral=initialLateral();shakeResult={kind:'none'};notice('Sensibilidad actualizada. Comprueba falsas detecciones en local.');};
for(const [id,sign] of [['sim-up',-1],['sim-down',1]])$(id).onclick=()=>{if(!simulation)return;let d;if(lateralMode())d=simulateLateral(sign);else{const time=performance.now();d=detectShake(initialShake(),{vertical:-6*sign,time});d=detectShake(d.state,{vertical:6*sign,time:time+150});}if(d.command){text('gesture','SIMULADO · '+d.command);text('shake-last','SIMULADO · '+d.command);log('Sacudida simulada: '+d.command+'; pulso 500 ms y STOP.');runPulse(d.command);}};
function touchMechanism(name){if(controller.pulsing||performance.now()<localPulseUntil)return;if(controller.mode==='LOCAL'){log('Botón táctil LOCAL: '+name);runPulse(name);}else if(ready()&&controller.held&&!controller.busy)void controller.execute(name,{pulse:true});}
$('horn-local').onclick=()=>touchMechanism('SONIDO');$('speed-local').onclick=()=>touchMechanism('VELOCIDAD');
syncShakeMode();
$('login').onsubmit=async e=>{e.preventDefault();if(api.token||connecting)return;connecting=true;refresh();try{const user=await api.login($('email').value.trim(),$('password').value);$('password').value='';const data=await api.units();if(!Array.isArray(data.vehiculos))throw new Error('Respuesta de unidades inválida.');$('unit').replaceChildren(new Option('Selecciona una unidad',''));for(const v of data.vehiculos.filter(v=>allowedUnits.includes(Number(v.id_vehiculo))))$('unit').append(new Option(`${v.identificador_unidad??v.nombre} · ID ${v.id_vehiculo}`,v.id_vehiculo));text('account-state',`${user.nombre} · ${user.rol}. Sesión sólo en memoria.`);$('login').hidden=true;$('unit-controls').hidden=false;log('Sesión autenticada.');}catch(e){$('password').value='';notice(e.message);if(api.token)await api.logout().catch(()=>{});}finally{connecting=false;refresh();}};
$('unit').onchange=async()=>{const version=++epoch;seenEvents.clear();controller.halt();monitor.close();control.close();clearTimeout(retryTimer);unit=Number($('unit').value)||null;api.unit=null;api.commands=[];$('no-hardware').checked=false;$('mechanisms').replaceChildren();refresh();if(!allowedUnits.includes(unit))return;try{api.commands=await api.catalog(unit);if(version!==epoch)return;api.unit=unit;if(!api.command('DETENER'))throw new Error('La unidad no habilita DETENER.');text('catalog',api.commands.map(c=>`${c.nombre}: ID ${c.id_comando}, código ${c.codigo}${c.activo===0?' (inactivo)':''}`).join(' · '));for(const name of ['SUBIR_HORQUILLA','BAJAR_HORQUILLA','SONIDO','VELOCIDAD']){if(!api.command(name))continue;const b=document.createElement('button');b.textContent=name==='SONIDO'?'Claxon corto':name.replaceAll('_',' ');b.disabled=true;b.onclick=()=>touchMechanism(name);$('mechanisms').append(b);}await openMonitor();}catch(e){notice(e.message);log(e.message);}refresh();};
$('no-hardware').onchange=()=>{if(!$('no-hardware').checked)void release();refresh();};
$('reserve').onclick=async()=>{if(connecting||lease||!api.token||!allowedUnits.includes(unit)||!$('no-hardware').checked||!monitor.ready)return;connecting=true;const version=epoch;refresh();try{const data=await api.reserve();if(!Number.isInteger(data.id_control)||data.id_control<1)throw new Error('Reserva inválida.');if(version!==epoch){await api.closeLease(data.id_control);return;}lease=data.id_control;await control.open(`/ws/control/${lease}`,api.token,unit,{control:true});notice('Reserva autorizada. Calibra, vuelve a neutral y mantén habilitación.');log('Reserva exclusiva autorizada.');}catch(e){notice(e.message);await release();}finally{connecting=false;refresh();}};
let releasing=false;
async function release(){if(releasing)return;releasing=true;controller.halt();const id=lease,stopKey=stopGate.key();lease=null;control.close();try{if(id){try{await stopGate.request(stopKey);}catch(e){log('STOP remoto sin confirmar: '+e.message);}try{await api.closeLease(id);log('Reserva liberada.');}catch(e){log('Cierre de reserva sin confirmar: '+e.message);}}}finally{releasing=false;refresh();}}
$('release').onclick=()=>void release();$('logout').onclick=async()=>{epoch++;clearTimeout(retryTimer);await release();monitor.close();await api.logout().catch(e=>log(e.message));unit=null;$('login').hidden=false;$('unit-controls').hidden=true;refresh();};
async function health(){if(checking)return;checking=true;text('api-state','Comprobando');text('db-state','Sin verificar');try{await api.request('/',{auth:false});text('api-state','Disponible');try{const d=await api.request('/health/db',{auth:false});text('db-state',d.conectado===true?'Disponible':'No disponible');}catch(e){text('db-state','Sin verificar');log(e.message);}}catch(e){text('api-state','No disponible');log(e.message);}finally{checking=false;}}
$('health').onclick=()=>void health();
setInterval(()=>{
 if(simulation){const time=performance.now();sample={alpha:(Number($('sim-alpha').value)+360)%360,beta:Number($('sim-beta').value),gamma:Number($('sim-gamma').value),time};filtered=sample;motion={acceleration:{x:0,y:0,z:0},time};}
 if(manager.active)text('sensor-state',recent()?'Activos · datos recientes':'Esperando datos válidos');
 if(controller.held&&!ready())controller.halt('ERROR');
 const previous=result.kind==='command'?result.command:null;
 result=interpret(filtered,neutral,{now:performance.now(),screenAngle:simulation?0:angle(),previous,tiltEnter:Number($('sensitivity').value),tiltExit:Number($('sensitivity').value)*.7,invertForward:$('invert-forward').checked,invertTurn:$('invert-turn').checked});
 render(sample,motion,result.delta);if(shakeResult.kind!=='command')text('gesture',result.label);
 if(lateralMode()?lateral.phase:shake.phase)void controller.actualizar({kind:'shake_pending',command:'DETENER'},performance.now());
 else if(shakeResult.kind==='rejected'||shakeResult.kind==='invalid'){if(controller.held)controller.halt();}
 else if(performance.now()>=localPulseUntil)void controller.actualizar(result,performance.now());
 refresh();
},50);
const lostFocus=()=>{holdPointer=null;controller.halt();};
window.addEventListener('blur',lostFocus);document.addEventListener('visibilitychange',()=>{if(document.hidden)lostFocus();});window.addEventListener('offline',()=>fault(new Error('Sin red')));screen.orientation?.addEventListener('change',()=>reset('Cambió la orientación de pantalla. Usa vertical y vuelve a calibrar.'));window.addEventListener('orientationchange',()=>reset('Cambio de pantalla: vuelve a calibrar.'));
window.addEventListener('pagehide',()=>{controller.halt();manager.stop();control.close();monitor.close();});
$('export').onclick=()=>{const rows=[...$('log').children].map(li=>li.textContent);const blob=new Blob([JSON.stringify({fecha:new Date().toISOString(),dispositivo:navigator.userAgent,hardware:false,nota:'Registro de esta sesión; no acredita pruebas no realizadas ni ejecución física.',registros:rows},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='resultados-sensores-iot.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
healthTimer=setInterval(()=>{if(!document.hidden)void health();},60000);log('Laboratorio 5.2 listo. Unidad 25 exclusivamente; hardware desconectado.');controller.local();refresh();void health();

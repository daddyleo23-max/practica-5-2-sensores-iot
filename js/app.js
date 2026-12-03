import {interpretAlternative,phonePose,detectHorn,initialHorn} from './alternative-engine.js';
import {config,allowedUnits,supported} from './config.js';
import {SensorManager} from './sensor-manager.js';
import {calibrate,interpret,smooth,verticalAcceleration,validOrientation} from './orientation-engine.js';
import {initialShake,detectShake,simulateShake} from './shake-engine.js';
import {CommandController} from './command-controller.js';
import {API} from './api-client.js';
import {Channel} from './ws-client.js';
import {$,text,log,notice,render,drawShake} from './ui.js';
let sample=null,filtered=null,motion=null,neutral=null,calibrationSamples=null,result={kind:'invalid'},shake=initialShake(),shakeResult={kind:'none'},simulation=false,unit=null,lease=null,epoch=0,connecting=false,checking=false,holdPointer=null,retries=0,retryTimer=null,healthTimer=null;
let horn=initialHorn();
const alternative=()=>$('profile').value!=='practice';
const readOrientation=(s,n,o)=>alternative()?interpretAlternative(s,n,o):interpret(s,n,o);
let training=null,shakeHistory=[],lastShakeKind=null,localPulseUntil=0;
const api=new API(({method,path,status})=>{text('http-result',`HTTP ${status} · ${method} ${path}`);if(path.includes('movimientos'))log(`HTTP ${status}: respuesta de API; no confirma movimiento físico.`);});
const controller=new CommandController({send:async command=>{if(!ready())throw new Error('Sin autorización o sensores recientes.');if(!supported.includes(command))throw new Error('Función no adaptada al montacargas.');text('requested',command);log('Solicitud REST: '+command);return api.move(command);},stop:async()=>{if(!api.token||!lease||!unit)return;try{await api.stop();log('DETENER aceptado por API.');}catch(e){log('STOP remoto sin confirmar: '+e.message);throw e;}},onLocal:command=>{text('requested','LOCAL · '+command);log('Simulación local: '+command+'; sin envío a AWS.');},onState:state=>{text('state',state);$('hold').classList.toggle('active',controller.held);refresh();},onError:e=>{notice(e.message);log(e.message);}});
const event=data=>{if(Number(data.id_vehiculo??data.estado?.id_vehiculo)!==unit)return;text('last-event',`${data.tipo} · ${data.comando??data.estado?.comando??'—'} · unidad ${unit} · ${data.timestamp??data.estado?.fecha_actualizacion??'sin fecha'}`);if(data.tipo!=='control_renovado')log(`WSS ${data.tipo}: ${data.comando??data.estado?.comando??'—'} · unidad ${unit} · ID ${data.id_comando??data.estado?.id_comando??'—'} · código ${data.codigo??data.estado?.codigo??'—'} · ${data.timestamp??'sin fecha'}`);};
const monitor=new Channel({onEvent:event,onStatus:s=>{text('ws-state',s);refresh();},onFault:e=>{fault(e);const version=epoch;if(api.token&&unit&&retries<4){clearTimeout(retryTimer);retryTimer=setTimeout(()=>{if(version===epoch)void openMonitor().catch(()=>{});},1000*2**retries++);}}});
const control=new Channel({onEvent:event,onStatus:()=>refresh(),onFault:fault});
const manager=new SensorManager({onOrientation:s=>{
 sample=s;filtered=s?smooth(s,filtered):null;
 if(!s){neutral=null;controller.halt();return;}
 if(calibrationSamples){calibrationSamples.push(s);if(calibrationSamples.length>=20&&s.time-calibrationSamples[0].time>=500){try{neutral=calibrate(calibrationSamples);filtered={...s};shake=initialShake();text('calibration-state','Neutral guardado. Verifica sentidos en modo local antes de AWS.');log('Calibración completada.');}catch(e){notice(e.message);}calibrationSamples=null;}}
},onMotion:m=>{
 motion=m;
 if(alternative()){
  const d=detectHorn(horn,{acceleration:m.acceleration,time:m.time},Number($('shake-threshold').value)||5);horn=d.state;shakeResult={kind:'none'};
  text('shake-state',m.acceleration?`Sacudida de claxon: ${(d.magnitude??0).toFixed(1)} m/s²`:'Claxon por sacudida no disponible: falta aceleración lineal.');
  text('shake-guide',d.kind==='ready'?'Listo: una sacudida corta activa el claxon.':d.kind==='cooldown'?'Claxon reconocido; espera y deja el teléfono quieto para repetir.':'Deja quieto un instante antes de la sacudida.');
  if(d.kind==='command'){localPulseUntil=m.time+500;text('shake-result','Sacudida reconocida: CLAXON CORTO.');log('Sacudida alternativa: SONIDO (claxon corto).');void controller.actualizar({kind:'shake',command:'SONIDO'},m.time);if(controller.mode==='LOCAL')setTimeout(()=>{if(controller.mode==='LOCAL')void controller.actualizar({kind:'neutral',command:'DETENER'},performance.now());},500);}
  return;
 }
 const valid=sample&&m.time-sample.time<=120&&m.time>=sample.time;
 const vertical=valid?verticalAcceleration(m.acceleration,sample):null;
 const threshold=Number($('shake-threshold').value)||config.shakeThreshold;
 text('shake-state',vertical===null?'Sacudidas deshabilitadas: falta aceleración lineal u orientación sincronizada.':`Aceleración vertical: ${vertical.toFixed(2)} m/s² · umbral ${threshold}`);
 if(vertical===null){shake=initialShake();shakeResult={kind:'none'};text('shake-guide','Sin datos fiables: espera orientación y aceleración lineal.');return;}
 const posture=interpret(filtered,neutral,{now:m.time,screenAngle:angle()});
 const detected=detectShake(shake,{vertical,time:m.time,neutral:posture.kind==='neutral'},{shakeThreshold:threshold});shake=detected.state;shakeResult=detected;
 shakeHistory.push({vertical:detected.vertical??vertical,time:m.time});shakeHistory=shakeHistory.filter(p=>m.time-p.time<=2200);drawShake(shakeHistory,threshold);
 text('shake-guide',detected.reason);
 if(detected.kind==='pending'&&lastShakeKind!=='pending')log('Sacudida: '+detected.reason);
 lastShakeKind=detected.kind;
 if(['command','rejected'].includes(detected.kind)){
  const stats=`Pico ${(detected.peak??0).toFixed(1)} m/s² · ${Math.round(detected.elapsed)} ms`;
  const expected=training?(detected.command===training?' · Coincide con el intento solicitado.':detected.command?' · No coincide: revisa el sentido del impulso inicial.':' · Intenta otra vez desde reposo.') : '';
  text('shake-result',detected.reason+' '+stats+expected);log('Diagnóstico: '+detected.reason+' '+stats+expected);
 }
 if(detected.kind==='command'){
  text('gesture',detected.command);localPulseUntil=m.time+config.pulseMs;
  void controller.actualizar({kind:'shake',command:detected.command},m.time);
  if(controller.mode==='LOCAL')setTimeout(()=>{if(controller.mode==='LOCAL')void controller.actualizar({kind:'neutral',command:'DETENER'},performance.now());},config.pulseMs);
 }

},onFault:fault});
function angle(){return screen.orientation?.angle??window.orientation??0;}
function recent(){const now=performance.now();return validOrientation(sample)&&motion&&now-sample.time<=config.staleMs&&now-motion.time<=config.staleMs;}
function ready(){return Boolean(!simulation&&manager.active&&recent()&&neutral&&(alternative()||angle()===0)&&api.token&&allowedUnits.includes(unit)&&$('no-hardware').checked&&lease&&monitor.ready&&control.ready);}
function refresh(){
 const missing=[];if(simulation)missing.push('desactiva el simulador para AWS');if(!manager.active&&!simulation)missing.push('activa sensores');if(!simulation&&!recent())missing.push('espera lecturas válidas de orientación y movimiento');if(!neutral)missing.push('calibra neutral');if(!alternative()&&angle()!==0&&!simulation)missing.push('usa modo vertical');if(!api.token)missing.push('conecta tu cuenta');if(!unit)missing.push('selecciona la unidad 25');if(unit&&!monitor.ready)missing.push('conecta el canal WSS');if(!$('no-hardware').checked)missing.push('confirma que no hay hardware');if(!lease)missing.push('reserva la unidad');else if(!control.ready)missing.push('espera autorización de reserva');
 text('readiness',missing.length?'Falta: '+missing.join(' · '):'Listo. Vuelve a neutral y mantén el botón presionado.');
 $('hold').disabled=!ready();$('reserve').disabled=!api.token||!allowedUnits.includes(unit)||!$('no-hardware').checked||lease||connecting||!monitor.ready;
 $('release').disabled=!lease||connecting;$('unit').disabled=Boolean(lease)||connecting;$('calibrate').disabled=!(simulation||manager.active&&recent());$('deactivate').disabled=!manager.active;$('activate').disabled=manager.active||simulation||connecting;
 if(!api.token)text('ws-state','Sin sesión · conecta tu cuenta');else if(!unit)text('ws-state','Selecciona la unidad 25');
 for(const b of $('mechanisms').children)b.disabled=!controller.held||controller.busy;
}
function fault(e){controller.halt('ERROR');notice('Desarmado: '+e.message+' No se garantiza STOP remoto sin red.');log('Fallo: '+e.message);if(lease)void release();}
function reset(reason){controller.local();neutral=null;filtered=null;calibrationSamples=null;shake=initialShake();horn=initialHorn();shakeResult={kind:'none'};training=null;localPulseUntil=0;lastShakeKind=null;notice(reason);refresh();}
async function openMonitor(){await monitor.open(`/ws/vehiculos/${unit}`,api.token,unit);retries=0;log('Canal WSS de monitoreo autorizado.');}
$('activate').onclick=async()=>{try{connecting=true;refresh();if(await manager.start()){sample=motion=filtered=null;reset('Sensores activos. Espera lecturas y calibra.');text('sensor-state','Esperando lecturas');log('Sensores activados. Lecturas sólo en este navegador.');}}catch(e){manager.stop();text('sensor-state','No disponibles');notice(e.message);log(e.message);}finally{connecting=false;refresh();}};
$('deactivate').onclick=()=>{manager.stop();sample=motion=null;reset('Sensores desactivados.');text('sensor-state','Apagados');};
$('calibrate').onclick=()=>{reset('Mantén el teléfono quieto durante la calibración.');if(simulation){neutral={alpha:0,beta:alternative()?50:0,gamma:0,time:performance.now()};text('calibration-state',alternative()?'Neutral simulado: teléfono vertical a 50° de beta.':'Neutral simulado: todos los ejes en cero.');}else{if(alternative()&&phonePose(sample).kind!=='portrait'){notice('Calibra con el teléfono vertical, pantalla mirando hacia ti.');return;}calibrationSamples=[];text('calibration-state','Capturando tu postura cómoda durante medio segundo; tolera temblor normal.');}};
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
for(const [id,sign] of [['sim-up',1],['sim-down',-1]])$(id).onclick=()=>{if(!simulation)return;if(alternative()){$('sim-beta').value='-50';$('sim-gamma').value=sign>0?'-90':'90';return;}const time=performance.now(),d=simulateShake(sign);if(d.command){localPulseUntil=time+config.pulseMs;drawShake(d.samples,config.shakeThreshold);text('shake-guide','Trayectoria SIMULADA; no son lecturas del teléfono.');text('shake-result','SIMULADO: '+d.reason);text('gesture','SIMULADO · '+d.command);log('Sacudida simulada: '+d.command+' · DETENER simulado después de 500 ms');void controller.actualizar({kind:'shake',command:d.command},time+150);setTimeout(()=>log('Simulación: DETENER al terminar el pulso.'),500);}};
for(const [id,expected] of [['train-up','SUBIR_HORQUILLA'],['train-down','BAJAR_HORQUILLA']])$(id).onclick=()=>{
 controller.local();shake=initialShake();shakeResult={kind:'none'};localPulseUntil=0;training=expected;
 if(!neutral||!manager.active||!recent()){notice('Para practicar con lecturas reales: activa sensores y calibra primero.');return;}
 text('shake-result','Prueba local: '+(expected==='SUBIR_HORQUILLA'?'subir hacia el techo':'bajar hacia el suelo')+'. Espera el mensaje Listo y realiza un único desplazamiento.');notice('Prueba guiada local. No se envía ninguna orden a AWS.');
};
$('shake-threshold').onchange=()=>{const n=Number($('shake-threshold').value);if(!Number.isFinite(n)||n<3||n>9)$('shake-threshold').value=5;controller.local();shake=initialShake();shakeResult={kind:'none'};localPulseUntil=0;notice('Umbral actualizado. Comprueba intentos y falsas detecciones en modo local.');};
function syncProfile(){
 const alt=alternative();
 text('intro-instructions',alt?'Inclina para conducir. Ponlo de lado para la horquilla. Sacude para claxon.':'Inclina para conducir. Sacude para elevar. Prueba sin conectar el vehículo.');
 text('profile-note',alt?'Modo alternativo: postura horizontal para horquilla; sacudida para claxon. Cambia la asignación del documento.':'Modo práctica: sacudida vertical para subir/bajar horquilla, como indica el documento.');
 text('shake-title',alt?'Sacudida de claxon':'Sacudida de horquilla');
 text('shake-instructions',alt?'Una sacudida corta activa el claxon. Para la horquilla, pon el teléfono de lado con la pantalla mirando hacia ti: parte superior a izquierda = SUBIR; a derecha = BAJAR. Vuelve a vertical para detener.':'Desde neutral, desplaza el teléfono hacia el techo para SUBIR o hacia el suelo para BAJAR y termina quieto.');
 for(const id of ['train-up','train-down','shake-chart'])$(id).hidden=alt;
 $('train-horn').hidden=!alt;
 text('sim-up',alt?'Simular horizontal izquierda':'Simular sacudida arriba');text('sim-down',alt?'Simular horizontal derecha':'Simular sacudida abajo');
 text('map-command',alt?'Horquilla por postura · SONIDO por sacudida':'SUBIR_HORQUILLA / BAJAR_HORQUILLA');text('map-threshold',alt?'Postura estable 250 ms; una dirección activa':'5 m/s² · aceleración y frenado · pulso 500 ms');
 text('map-shake',alt?'Sacudida corta: SONIDO (claxon). Horizontal superior izquierda/derecha: SUBIR/BAJAR_HORQUILLA.':'Sacudida vertical arriba/abajo: SUBIR/BAJAR_HORQUILLA.');
}
$('profile').onchange=()=>{reset('Modo cambiado. Vuelve a vertical y calibra; cambio de modo solicita STOP.');syncProfile();};
$('train-horn').onclick=()=>{controller.local();horn=initialHorn();localPulseUntil=0;notice('Prueba local de claxon: deja quieto un instante y da una sola sacudida corta.');};
syncProfile();
$('login').onsubmit=async e=>{e.preventDefault();if(api.token||connecting)return;connecting=true;refresh();try{const user=await api.login($('email').value.trim(),$('password').value);$('password').value='';const data=await api.units();if(!Array.isArray(data.vehiculos))throw new Error('Respuesta de unidades inválida.');$('unit').replaceChildren(new Option('Selecciona una unidad',''));for(const v of data.vehiculos.filter(v=>allowedUnits.includes(Number(v.id_vehiculo))))$('unit').append(new Option(`${v.identificador_unidad??v.nombre} · ID ${v.id_vehiculo}`,v.id_vehiculo));text('account-state',`${user.nombre} · ${user.rol}. Sesión sólo en memoria.`);$('login').hidden=true;$('unit-controls').hidden=false;log('Sesión autenticada.');}catch(e){$('password').value='';notice(e.message);if(api.token)await api.logout().catch(()=>{});}finally{connecting=false;refresh();}};
$('unit').onchange=async()=>{const version=++epoch;controller.halt();monitor.close();control.close();clearTimeout(retryTimer);unit=Number($('unit').value)||null;api.unit=null;api.commands=[];$('no-hardware').checked=false;$('mechanisms').replaceChildren();refresh();if(!allowedUnits.includes(unit))return;try{api.commands=await api.catalog(unit);if(version!==epoch)return;api.unit=unit;if(!api.command('DETENER'))throw new Error('La unidad no habilita DETENER.');text('catalog',api.commands.map(c=>`${c.nombre}: ID ${c.id_comando}, código ${c.codigo}${c.activo===0?' (inactivo)':''}`).join(' · '));for(const name of ['SUBIR_HORQUILLA','BAJAR_HORQUILLA','SONIDO','VELOCIDAD']){if(!api.command(name))continue;const b=document.createElement('button');b.textContent=name==='SONIDO'?'Claxon corto':name.replaceAll('_',' ');b.disabled=true;b.onpointerdown=e=>{e.preventDefault();if(ready()&&controller.held)void controller.execute(name,{pulse:true});};$('mechanisms').append(b);}await openMonitor();}catch(e){notice(e.message);log(e.message);}refresh();};
$('no-hardware').onchange=()=>{if(!$('no-hardware').checked)void release();refresh();};
$('reserve').onclick=async()=>{if(connecting||lease||!api.token||!allowedUnits.includes(unit)||!$('no-hardware').checked||!monitor.ready)return;connecting=true;const version=epoch;refresh();try{const data=await api.reserve();if(!Number.isInteger(data.id_control)||data.id_control<1)throw new Error('Reserva inválida.');if(version!==epoch){await api.closeLease(data.id_control);return;}lease=data.id_control;await control.open(`/ws/control/${lease}`,api.token,unit,{control:true});notice('Reserva autorizada. Calibra, vuelve a neutral y mantén habilitación.');log('Reserva exclusiva autorizada.');}catch(e){notice(e.message);await release();}finally{connecting=false;refresh();}};
let releasing=false;
async function release(){if(releasing)return;releasing=true;controller.halt();const id=lease;lease=null;control.close();try{if(id){try{await api.stop();log('STOP solicitado antes de liberar.');}catch(e){log('STOP remoto sin confirmar: '+e.message);}try{await api.closeLease(id);log('Reserva liberada.');}catch(e){log('Cierre de reserva sin confirmar: '+e.message);}}}finally{releasing=false;refresh();}}
$('release').onclick=()=>void release();$('logout').onclick=async()=>{epoch++;clearTimeout(retryTimer);await release();monitor.close();await api.logout().catch(e=>log(e.message));unit=null;$('login').hidden=false;$('unit-controls').hidden=true;refresh();};
async function health(){if(checking)return;checking=true;text('api-state','Comprobando');text('db-state','Sin verificar');try{await api.request('/',{auth:false});text('api-state','Disponible');try{const d=await api.request('/health/db',{auth:false});text('db-state',d.conectado===true?'Disponible':'No disponible');}catch(e){text('db-state','Sin verificar');log(e.message);}}catch(e){text('api-state','No disponible');log(e.message);}finally{checking=false;}}
$('health').onclick=()=>void health();
setInterval(()=>{
 if(simulation){const time=performance.now();sample={alpha:(Number($('sim-alpha').value)+360)%360,beta:Number($('sim-beta').value)+(alternative()?50:0),gamma:Number($('sim-gamma').value),time};filtered=sample;motion={acceleration:{x:0,y:0,z:0},time};}
 if(manager.active)text('sensor-state',recent()?'Activos · datos recientes':'Esperando datos válidos');
 if(controller.held&&!ready())controller.halt('ERROR');
 const previous=result.kind==='command'?result.command:null;
 result=readOrientation(filtered,neutral,{now:performance.now(),screenAngle:simulation?0:angle(),previous,tiltEnter:Number($('sensitivity').value),tiltExit:Number($('sensitivity').value)*.7,invertForward:$('invert-forward').checked,invertTurn:$('invert-turn').checked});
 render(sample,motion,result.delta);if(shakeResult.kind!=='command')text('gesture',result.label);
 if(shake.phase)void controller.actualizar({kind:'shake_pending',command:'DETENER'},performance.now());
 else if(shakeResult.kind==='rejected'||shakeResult.kind==='invalid'){if(controller.held)controller.halt();}
 else if(performance.now()>=localPulseUntil)void controller.actualizar(result,performance.now());
 refresh();
},50);
const lostFocus=()=>{holdPointer=null;controller.halt();};
window.addEventListener('blur',lostFocus);document.addEventListener('visibilitychange',()=>{if(document.hidden)lostFocus();});window.addEventListener('offline',()=>fault(new Error('Sin red')));function screenChanged(){if(alternative()){notice('Pantalla girada: se conserva la calibración; espera la postura estable.');if(controller.held)void controller.actualizar({kind:'neutral',command:'DETENER'},performance.now());}else reset('Cambio de pantalla: vuelve a calibrar en vertical.');}screen.orientation?.addEventListener('change',screenChanged);window.addEventListener('orientationchange',screenChanged);
window.addEventListener('pagehide',()=>{controller.halt();manager.stop();control.close();monitor.close();});
$('export').onclick=()=>{const rows=[...$('log').children].map(li=>li.textContent);const blob=new Blob([JSON.stringify({fecha:new Date().toISOString(),dispositivo:navigator.userAgent,hardware:false,nota:'Registro de esta sesión; no acredita pruebas no realizadas ni ejecución física.',registros:rows},null,2)],{type:'application/json'});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='resultados-sensores-iot.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);};
healthTimer=setInterval(()=>{if(!document.hidden)void health();},60000);log('Laboratorio 5.2 listo. Unidad 25 exclusivamente; hardware desconectado.');controller.local();refresh();void health();

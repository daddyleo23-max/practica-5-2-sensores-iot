import {config} from './config.js';
export const initialShake=()=>({phase:null,blockedUntil:0,lastTime:null,lastValue:0,filtered:0,restSince:null,ready:false});
// Una sacudida = reposo + impulso inicial + frenado. El frenado jamás inicia otra orden.
export function detectShake(state,{vertical,time,neutral=true},settings={}){
 const c={...config,...settings},next={...state,phase:state.phase?{...state.phase}:null};
 const dt=state.lastTime===null?0:time-state.lastTime;
 if(!Number.isFinite(vertical)||!Number.isFinite(time)||state.lastTime!==null&&(dt<=0||dt>c.shakeGapMs))return {state:{...initialShake(),lastTime:Number.isFinite(time)?time:null},kind:'invalid',reason:'Lecturas interrumpidas o inválidas; vuelve a reposo.'};
 next.lastTime=time;
 // Filtro dependiente del tiempo: misma respuesta a distintas frecuencias del navegador.
 const weight=dt>0?1-Math.exp(-dt/c.shakeFilterMs):1;
 const a=next.filtered=state.filtered+weight*(vertical-state.filtered);
 next.lastValue=a;
 const finish=(kind,reason,command)=>{
  const phase=next.phase;next.phase=null;next.ready=false;next.restSince=null;next.blockedUntil=time+c.shakeCooldownMs;
  return {state:next,kind,reason,command,vertical:a,peak:phase?.peak,elapsed:phase?time-phase.time:0,pulseMs:c.pulseMs};
 };
 if(time<next.blockedUntil)return {state:next,kind:'cooldown',vertical:a,reason:'Espera; el frenado y el regreso no generan otra orden.'};
 if(next.phase){
  const p=next.phase,elapsed=time-p.time;
  if(elapsed>c.shakeMaxMs)return finish('rejected','Faltó un frenado claro dentro de 300 ms. Haz un único movimiento corto.');
  p.peak=Math.max(p.peak,Math.abs(a));
  // Área de la primera fase: descarta un pico aislado aunque supere el umbral.
  p.impulse+=(Math.max(0,state.filtered*p.sign)+Math.max(0,a*p.sign))*.5*dt/1000;
  const brake=a*p.sign<=-c.shakeThreshold*c.shakeBrakeRatio;
  if(brake){p.brakeSince??=time;}
  else p.brakeSince=null;
  if(brake&&time-p.brakeSince>=c.shakeBrakeMs){
   if(elapsed<c.shakeMinMs)return finish('rejected','Impulso y frenado demasiado rápidos; no repitas varias sacudidas.');
   if(p.impulse<c.shakeImpulse)return finish('rejected','Sólo hubo un pico breve; faltó un desplazamiento definido.');
   return finish('command',p.sign>0?'Subida reconocida: impulso arriba y frenado.':'Bajada reconocida: impulso abajo y frenado.',p.sign>0?'SUBIR_HORQUILLA':'BAJAR_HORQUILLA');
  }
  return {state:next,kind:'pending',vertical:a,reason:p.sign>0?'Impulso ARRIBA; esperando frenado.':'Impulso ABAJO; esperando frenado.'};
 }
 if(!neutral){next.ready=false;next.restSince=null;return {state:next,kind:'waiting',vertical:a,reason:'Vuelve a la postura neutral antes de desplazar el teléfono.'};}
 if(Math.abs(a)<=c.shakeRestThreshold){next.restSince??=time;if(time-next.restSince>=c.shakeRestMs)next.ready=true;}
 else if(!next.ready)next.restSince=null;
 if(!next.ready)return {state:next,kind:'waiting',vertical:a,reason:'Mantén quieto y neutral 350 ms antes de cada intento.'};
 if(Math.abs(a)>=c.shakeThreshold){
  next.phase={sign:Math.sign(a),time,peak:Math.abs(a),impulse:0,brakeSince:null};next.ready=false;next.restSince=null;
  return {state:next,kind:'pending',vertical:a,reason:a>0?'Impulso ARRIBA; esperando frenado.':'Impulso ABAJO; esperando frenado.'};
 }
 return {state:next,kind:'ready',vertical:a,reason:'Listo: un desplazamiento corto arriba o abajo, sin inclinar.'};
}
// Muestra sintética completa, nunca una lectura del teléfono ni un envío a AWS.
export function simulateShake(sign){let state=initialShake(),last;const samples=[];for(let t=0;t<=650;t+=10){const vertical=t<400?0:t<530?8*sign:t<610?-6*sign:0;last=detectShake(state,{vertical,time:t});samples.push({vertical:last.vertical??vertical,time:t});state=last.state;if(last.kind==='command')return {...last,samples};}return {...last,samples};}

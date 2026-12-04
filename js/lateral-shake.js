import {validOrientation} from './orientation-engine.js?v=restore-r3';
export const initialLateral=()=>({phase:null,lastTime:null,value:0,restSince:null,ready:false,blockedUntil:0});
// Proyecta X del teléfono sobre el plano horizontal para separar sacudida lateral de vertical.
export function horizontalAcceleration(a,o){
 if(!validOrientation(o)||!a||!['x','y','z'].every(k=>typeof a[k]==='number'&&Number.isFinite(a[k])))return null;
 const b=o.beta*Math.PI/180,g=o.gamma*Math.PI/180;
 const up=[-Math.cos(b)*Math.sin(g),Math.sin(b),Math.cos(b)*Math.cos(g)];
 const length=Math.sqrt(Math.max(0,1-up[0]**2));if(length<.7)return null;
 return ((1-up[0]**2)*a.x-up[0]*up[1]*a.y-up[0]*up[2]*a.z)/length;
}
export function detectLateral(state,{lateral,time,neutral=true},threshold=4.5){
 const s={...state,phase:state.phase?{...state.phase}:null},dt=state.lastTime===null?0:time-state.lastTime;
 if(typeof lateral!=='number'||!Number.isFinite(lateral)||!Number.isFinite(time)||state.lastTime!==null&&(dt<=0||dt>150))return {state:initialLateral(),kind:'invalid',reason:'Esperando aceleración lateral reciente.'};
 s.lastTime=time;const v=s.value=state.value+(dt>0?1-Math.exp(-dt/15):1)*(lateral-state.value);
 if(time<s.blockedUntil)return {state:s,kind:'cooldown',reason:'Espera y vuelve a neutral; el frenado no activa otra función.'};
 const finish=(kind,reason,command)=>{s.phase=null;s.ready=false;s.restSince=null;s.blockedUntil=time+800;return {state:s,kind,reason,command};};
 if(s.phase){
  const p=s.phase,elapsed=time-p.time;p.impulse+=(Math.max(0,state.value*p.sign)+Math.max(0,v*p.sign))*.5*dt/1000;
  if(elapsed>300)return finish('rejected','No se reconoció el frenado. Haz un solo desplazamiento corto y termina quieto.');
  if(v*p.sign< -threshold*.4)p.brakeSince??=time;else p.brakeSince=null;
  if(p.brakeSince!==null&&time-p.brakeSince>=20){
   if(elapsed<100||p.impulse<.1)return finish('rejected','Sólo se detectó un pico breve. Repite desde reposo.');
   const command=p.sign<0?'SUBIR_HORQUILLA':'BAJAR_HORQUILLA';return finish('command',p.sign<0?'Sacudida IZQUIERDA: SUBIR horquilla.':'Sacudida DERECHA: BAJAR horquilla.',command);
  }
  return {state:s,kind:'pending',reason:p.sign<0?'Impulso a la izquierda; esperando frenado.':'Impulso a la derecha; esperando frenado.'};
 }
 if(!neutral){s.ready=false;s.restSince=null;return {state:s,kind:'waiting',reason:'Vuelve a la postura neutral para sacudir lateralmente.'};}
 if(Math.abs(v)<1.3){s.restSince??=time;if(time-s.restSince>=200)s.ready=true;}else if(!s.ready)s.restSince=null;
 if(!s.ready)return {state:s,kind:'waiting',reason:'Mantén el teléfono quieto un instante antes del gesto.'};
 if(Math.abs(v)>=threshold){s.phase={time,sign:Math.sign(v),impulse:0,brakeSince:null};s.ready=false;s.restSince=null;return {state:s,kind:'pending',reason:v<0?'Impulso a la izquierda; esperando frenado.':'Impulso a la derecha; esperando frenado.'};}
 return {state:s,kind:'ready',reason:'Listo: desplaza brevemente a izquierda para SUBIR o a derecha para BAJAR.'};
}
export function simulateLateral(sign){let s=initialLateral(),r;for(let time=0;time<750;time+=10){r=detectLateral(s,{time,lateral:time<300?0:time<430?8*sign:time<550?-6*sign:0});s=r.state;if(r.command)return r;}return r;}

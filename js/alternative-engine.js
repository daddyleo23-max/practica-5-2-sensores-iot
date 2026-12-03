import {interpret,validOrientation,relative} from './orientation-engine.js';
// Dirección física de la parte superior del teléfono; funciona incluso con autorrotación bloqueada.
export function phonePose(s){
 if(!validOrientation(s))return {kind:'invalid'};
 const b=s.beta*Math.PI/180,g=s.gamma*Math.PI/180;
 const upX=-Math.cos(b)*Math.sin(g),upY=Math.sin(b),vertical=Math.hypot(upX,upY);
 if(vertical<.35)return {kind:'flat',roll:0};
 const roll=Math.atan2(-upX,upY)*180/Math.PI;
 if(vertical>=.65&&roll>=-120&&roll<=-60)return {kind:'left',roll};
 if(vertical>=.65&&roll>=60&&roll<=120)return {kind:'right',roll};
 if(Math.abs(roll)<45)return {kind:'portrait',roll};
 return {kind:'transition',roll};
}
export function interpretAlternative(sample,neutral,options={}){
 const now=options.now??sample?.time;
 if(!validOrientation(sample)||now-sample.time>600||now<sample.time)return {kind:'invalid',command:'DETENER',label:'Sin orientación reciente'};
 if(!neutral)return {kind:'invalid',command:'DETENER',label:'Calibra primero con el teléfono vertical'};
 const pose=phonePose(sample),delta={...relative(sample,neutral),roll:pose.roll,sideways:['left','right'].includes(pose.kind)};
 if(pose.kind==='left'||pose.kind==='right')return {kind:'command',command:pose.kind==='left'?'SUBIR_HORQUILLA':'BAJAR_HORQUILLA',label:pose.kind==='left'?'Horizontal · parte superior a la IZQUIERDA · SUBIR':'Horizontal · parte superior a la DERECHA · BAJAR',delta};
 if(pose.kind!=='portrait')return {kind:'neutral',command:'DETENER',label:'Transición de postura: DETENER. Mantén la pantalla mirando hacia ti.',delta};
 const r=interpret(sample,neutral,{...options,screenAngle:0,yawEnter:180});return {...r,delta};
}
export const initialHorn=()=>({restSince:null,ready:false,started:null,lastTime:null,blockedUntil:0});
export function detectHorn(state,{acceleration,time},threshold=5){
 const s={...state};
 if(!acceleration||!['x','y','z'].every(k=>Number.isFinite(acceleration[k]))||!Number.isFinite(time)||s.lastTime!==null&&(time<=s.lastTime||time-s.lastTime>150))return {state:initialHorn(),kind:'invalid'};
 const magnitude=Math.hypot(acceleration.x,acceleration.y,acceleration.z);s.lastTime=time;
 if(time<s.blockedUntil)return {state:s,kind:'cooldown',magnitude};
 if(magnitude<1.5){s.restSince??=time;if(time-s.restSince>=200)s.ready=true;s.started=null;}
 else if(!s.ready)s.restSince=null;
 if(s.ready&&magnitude>=threshold){s.started??=time;if(time-s.started>=20){s.started=null;s.ready=false;s.restSince=null;s.blockedUntil=time+1000;return {state:s,kind:'command',command:'SONIDO',magnitude};}}
 else if(magnitude<threshold)s.started=null;
 return {state:s,kind:s.ready?'ready':'waiting',magnitude};
}

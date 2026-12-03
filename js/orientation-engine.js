import {config} from './config.js';
export const circular=x=>((x+180)%360+360)%360-180;
export const validOrientation=s=>Boolean(s&&['alpha','beta','gamma','time'].every(k=>typeof s[k]==='number'&&Number.isFinite(s[k]))&&Math.abs(s.beta)<=180&&Math.abs(s.gamma)<=90&&s.alpha>=0&&s.alpha<=360);
export function relative(sample,neutral){return {alpha:circular(sample.alpha-neutral.alpha),beta:circular(sample.beta-neutral.beta),gamma:circular(sample.gamma-neutral.gamma)};}
export function smooth(sample,previous,weight){if(!previous)return {...sample};if(weight===undefined){const dt=sample.time-previous.time;if(dt<=0||dt>config.staleMs)return {...sample};weight=1-Math.exp(-dt/50);}return {...sample,...Object.fromEntries(['alpha','beta','gamma'].map(k=>[k,previous[k]+weight*circular(sample[k]-previous[k])])),alpha:((previous.alpha+weight*circular(sample.alpha-previous.alpha))%360+360)%360};}
export function calibrate(samples){
 if(samples.length<15||samples.some(s=>!validOrientation(s)))throw new Error('Mantén el teléfono estable para calibrar.');
 const ref=samples[0],mean={time:samples.at(-1).time};
 // Mediana circular y percentiles: tolera temblor y una lectura atípica aislada.
 for(const k of ['alpha','beta','gamma']){const values=samples.map(s=>circular(s[k]-ref[k])).sort((a,b)=>a-b);const lo=values[Math.floor((values.length-1)*.1)],hi=values[Math.floor((values.length-1)*.9)];if(hi-lo>10)throw new Error('Hubo un cambio grande de postura. Mantén una postura cómoda y vuelve a calibrar.');const mid=Math.floor(values.length/2);mean[k]=ref[k]+(values.length%2?values[mid]:(values[mid-1]+values[mid])/2);}
 mean.alpha=(mean.alpha+360)%360;return mean;
}
export function interpret(sample,neutral,{now=sample?.time,screenAngle=0,previous=null,invertForward=false,invertTurn=false,...settings}={}){
 const c={...config,...settings};
 if(!validOrientation(sample)||!Number.isFinite(now)||now-sample.time>c.staleMs||now<sample.time)return {kind:'invalid',command:'DETENER',label:'Sin orientación reciente'};
 if(screenAngle!==0)return {kind:'invalid',command:'DETENER',label:'Usa el teléfono en vertical, parte superior hacia arriba'};
 if(!neutral)return {kind:'invalid',command:'DETENER',label:'Falta calibrar'};
 const d=relative(sample,neutral),b=d.beta*(invertForward?-1:1),g=d.gamma*(invertTurn?-1:1);
 const betaLimit=(b<0&&previous==='ADELANTE'||b>0&&previous==='ATRAS')?c.tiltExit:c.tiltEnter,gammaLimit=(g<0&&previous==='GIRAR_IZQUIERDA'||g>0&&previous==='GIRAR_DERECHA')?c.tiltExit:c.tiltEnter;
 if(Math.abs(d.alpha)>c.yawEnter)return {kind:'conflict',command:'DETENER',label:'Rotación de cabina: no aplica al montacargas',delta:d};
 if(Math.abs(b)>betaLimit&&Math.abs(g)>gammaLimit)return {kind:'conflict',command:'DETENER',label:'Inclina en un solo eje',delta:d};
 const command=Math.abs(b)>betaLimit?(b<0?'ADELANTE':'ATRAS'):Math.abs(g)>gammaLimit?(g<0?'GIRAR_IZQUIERDA':'GIRAR_DERECHA'):'DETENER';
 return {kind:command==='DETENER'?'neutral':'command',command,label:command==='DETENER'?'Posición neutral':command.replaceAll('_',' '),delta:d};
}
// Tercera fila de Rz(alpha) Rx(beta) Ry(gamma): proyección al eje vertical del mundo.
export function verticalAcceleration(acceleration,orientation){
 if(!validOrientation(orientation)||!acceleration||!['x','y','z'].every(k=>typeof acceleration[k]==='number'&&Number.isFinite(acceleration[k])))return null;
 const b=orientation.beta*Math.PI/180,g=orientation.gamma*Math.PI/180;
 return -Math.cos(b)*Math.sin(g)*acceleration.x+Math.sin(b)*acceleration.y+Math.cos(b)*Math.cos(g)*acceleration.z;
}

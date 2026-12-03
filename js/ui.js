export const $=id=>document.getElementById(id);
export const text=(id,value)=>{$(id).textContent=String(value);};
export function log(message){const li=document.createElement('li');li.textContent=`${new Date().toLocaleTimeString('es-MX')} · ${message}`;$('log').prepend(li);while($('log').children.length>100)$('log').lastChild.remove();}
export function notice(message){text('notice',message);}
export function render(sample,motion,delta){
 const number=v=>typeof v==='number'&&Number.isFinite(v)?v.toFixed(1):'—';
 for(const k of ['alpha','beta','gamma'])text(k,number(sample?.[k])+'°');
 for(const k of ['x','y','z'])text('acc-'+k,number(motion?.acceleration?.[k])+' m/s²');
 text('gravity',motion?.gravity?Object.entries(motion.gravity).map(([k,v])=>`${k.toUpperCase()} ${number(v)}`).join(' · ')+' m/s²':'Sin lectura');
 text('rate',motion?.rotation?['alpha','beta','gamma'].map(k=>`${k} ${number(motion.rotation[k])}`).join(' · ')+' °/s':'Sin lectura');
 text('relative',delta?`Frente ${number(delta.beta)}° · lateral ${number(delta.gamma)}°`:'Sin calibrar');
 text('heading',delta?number(delta.alpha)+'°':'—');
 $('compass-needle').style.transform=`rotate(${delta?.alpha||0}deg)`;
 $('phone').style.transform=`perspective(700px) rotateZ(${delta?.roll||0}deg) rotateX(${-Math.max(-45,Math.min(45,delta?.sideways?0:delta?.beta||0))}deg) rotateY(${Math.max(-45,Math.min(45,delta?.sideways?0:delta?.gamma||0))}deg)`;
}

export function drawShake(points,threshold){
 const canvas=$('shake-chart'),ctx=canvas.getContext('2d');if(!ctx)return;const w=canvas.width,h=canvas.height;ctx.clearRect(0,0,w,h);const y=v=>h/2-Math.max(-14,Math.min(14,v))*h/30;
 ctx.strokeStyle='#52604d';ctx.beginPath();ctx.moveTo(0,h/2);ctx.lineTo(w,h/2);ctx.stroke();ctx.strokeStyle='#ba943f';ctx.setLineDash([5,5]);for(const v of [threshold,-threshold]){ctx.beginPath();ctx.moveTo(0,y(v));ctx.lineTo(w,y(v));ctx.stroke();}ctx.setLineDash([]);
 if(points.length>1){const end=points.at(-1).time,start=end-2200;ctx.strokeStyle='#83d1ae';ctx.lineWidth=2;ctx.beginPath();points.forEach((p,i)=>{const x=(p.time-start)/2200*w;i?ctx.lineTo(x,y(p.vertical)):ctx.moveTo(x,y(p.vertical));});ctx.stroke();}
 ctx.fillStyle='#bac7ae';ctx.font='12px monospace';ctx.fillText('ARRIBA (+)',8,15);ctx.fillText('ABAJO (−)',8,h-8);
}

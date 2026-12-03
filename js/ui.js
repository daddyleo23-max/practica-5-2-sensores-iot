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
 $('phone').style.transform=`perspective(700px) rotateX(${-Math.max(-45,Math.min(45,delta?.beta||0))}deg) rotateY(${Math.max(-45,Math.min(45,delta?.gamma||0))}deg)`;
}

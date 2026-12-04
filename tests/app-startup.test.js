import test from 'node:test';import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
test('inicio sólo consulta salud pública, sin sensores, login ni movimientos',async()=>{
 const html=await readFile(new URL('../index.html',import.meta.url),'utf8');
 class Element extends EventTarget{constructor(){super();this.children=[];this.style={};this.checked=false;this.value='';this.disabled=false;this.hidden=false;this.textContent='';this.classList={toggle(){}};}append(...nodes){this.children.push(...nodes);}prepend(node){this.children.unshift(node);}replaceChildren(...nodes){this.children=nodes;}}
 const nodes=new Map([...html.matchAll(/\bid="([^"]+)"/g)].map(m=>[m[1],new Element()]));
 const previous={document:globalThis.document,window:globalThis.window,screen:globalThis.screen,setInterval:globalThis.setInterval,fetch:globalThis.fetch,isSecureContext:globalThis.isSecureContext,DeviceOrientationEvent:globalThis.DeviceOrientationEvent,DeviceMotionEvent:globalThis.DeviceMotionEvent,Option:globalThis.Option,WebSocket:globalThis.WebSocket};const requests=[],intervals=[];
 globalThis.document=Object.assign(new EventTarget(),{getElementById:id=>{assert.ok(nodes.has(id),'Elemento existente: '+id);return nodes.get(id);},createElement:()=>new Element()});globalThis.window=new EventTarget();globalThis.screen={};globalThis.setInterval=fn=>{intervals.push(fn);return 0;};globalThis.fetch=async(url,options)=>{requests.push({url,options});return {ok:true,status:200,json:async()=>url.endsWith('/health/db')?{conectado:true}:url.endsWith('/auth/login')?{access_token:'token-sintetico',usuario:{nombre:'Prueba',rol:'USUARIO'}}:url.endsWith('/mis-vehiculos')?{vehiculos:[{id_vehiculo:25,nombre:'Software'}]}:url.endsWith('/vehiculos/25/comandos')?{comandos:['DETENER','SUBIR_HORQUILLA','BAJAR_HORQUILLA','SONIDO','VELOCIDAD'].map((nombre,i)=>({nombre,id_comando:i+1,activo:true}))}:{estado:'funcionando'}};};
 try{await import('../js/app.js');await new Promise(r=>setTimeout(r,0));assert.equal(nodes.get('state').textContent,'LOCAL');assert.equal(nodes.get('hold').disabled,true);assert.equal(nodes.get('reserve').disabled,true);assert.equal(nodes.get('calibrate').disabled,true);assert.equal(nodes.get('api-state').textContent,'Disponible');assert.equal(nodes.get('db-state').textContent,'Disponible');assert.equal(requests.length,2);assert.ok(requests.every(r=>r.options.method==='GET'&&!r.options.headers.Authorization));assert.ok(requests[1].url.endsWith('/health/db'));assert.match(nodes.get('readiness').textContent,/activa sensores/);
  globalThis.isSecureContext=true;globalThis.DeviceOrientationEvent=class{};globalThis.DeviceMotionEvent=class{};
  await nodes.get('activate').onclick();
  assert.equal(nodes.get('sensor-state').textContent,'Esperando lecturas');
  const emptyOrientation=new Event('deviceorientation');Object.assign(emptyOrientation,{alpha:null,beta:null,gamma:null});window.dispatchEvent(emptyOrientation);
  const emptyMotion=new Event('devicemotion');Object.assign(emptyMotion,{acceleration:null,accelerationIncludingGravity:null,rotationRate:null});window.dispatchEvent(emptyMotion);
  intervals[0]();assert.equal(nodes.get('calibrate').disabled,true);assert.match(nodes.get('shake-state').textContent,/deshabilitadas/);
  const orientation=new Event('deviceorientation');Object.assign(orientation,{alpha:0,beta:45,gamma:0});window.dispatchEvent(orientation);
  const motion=new Event('devicemotion');Object.assign(motion,{acceleration:{x:0,y:0,z:0},accelerationIncludingGravity:null,rotationRate:null});window.dispatchEvent(motion);
  intervals[0]();assert.equal(nodes.get('calibrate').disabled,false);assert.equal(nodes.get('sensor-state').textContent,'Activos · datos recientes');assert.equal(requests.length,2);
  nodes.get('calibrate').onclick();
  for(let i=0;i<20;i++){const e=new Event('deviceorientation');Object.assign(e,{alpha:0,beta:45,gamma:0});window.dispatchEvent(e);}
  intervals[0]();assert.match(nodes.get('calibration-note').textContent,/guardada/);
  window.dispatchEvent(emptyOrientation);intervals[0]();assert.match(nodes.get('calibration-note').textContent,/guardada/);assert.equal(nodes.get('hold').disabled,true);
  window.dispatchEvent(orientation);window.dispatchEvent(motion);intervals[0]();assert.equal(nodes.get('gesture').textContent,'Posición neutral');
  window.orientation=90;window.dispatchEvent(new Event('orientationchange'));intervals[0]();assert.match(nodes.get('calibration-note').textContent,/guardada/);assert.equal(nodes.get('hold').disabled,true);
  window.orientation=0;window.dispatchEvent(new Event('orientationchange'));window.dispatchEvent(orientation);window.dispatchEvent(motion);intervals[0]();assert.equal(nodes.get('gesture').textContent,'Posición neutral');assert.match(nodes.get('calibration-note').textContent,/guardada/);
  nodes.get('sensitivity').value='12';nodes.get('sensitivity').onchange();assert.match(nodes.get('calibration-note').textContent,/guardada/);assert.equal(requests.length,2);
  globalThis.Option=class{constructor(text,value){this.textContent=text;this.value=value;}};
  class Socket{static OPEN=1;static last;constructor(){Socket.last=this;this.readyState=1;}send(){}close(){this.readyState=3;}}
  globalThis.WebSocket=Socket;
  nodes.get('email').value='prueba@example.com';nodes.get('password').value='sintetica';await nodes.get('login').onsubmit({preventDefault(){}});
  nodes.get('unit').value='25';const selecting=nodes.get('unit').onchange();await new Promise(r=>setImmediate(r));Socket.last.onopen();Socket.last.onmessage({data:JSON.stringify({tipo:'estado_inicial',id_vehiculo:25})});await selecting;
  assert.deepEqual(nodes.get('mechanisms').children.map(b=>b.textContent),['Claxon corto','VELOCIDAD']);assert.equal(requests.some(r=>r.url.includes('/movimientos')||r.url.includes('/reservar')),false);
  await nodes.get('logout').onclick();nodes.get('deactivate').onclick();
 }
 finally{Object.assign(globalThis,previous);}
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {Channel} from '../js/ws-client.js';
class FakeSocket{
 static OPEN=1;static last;
 constructor(url){this.url=url;this.sent=[];this.readyState=1;FakeSocket.last=this;}
 send(value){this.sent.push(JSON.parse(value));}
 close(){this.closed=true;this.readyState=3;}
 message(data){this.onmessage?.({data:JSON.stringify(data)});}
}
async function scenario(fn){const previous=globalThis.WebSocket;globalThis.WebSocket=FakeSocket;const events=[],faults=[];const channel=new Channel({onEvent:e=>events.push(e),onFault:e=>faults.push(e)});try{await fn(channel,events,faults);}finally{channel.close();globalThis.WebSocket=previous;}}
test('socket se autentica por primer mensaje y espera autorización de unidad',async()=>{await scenario(async(channel,events)=>{const pending=channel.open('/ws/vehiculos/22','token-sintetico',22);const socket=FakeSocket.last;assert.equal(socket.url.includes('token-sintetico'),false);socket.onopen();assert.deepEqual(socket.sent,[{tipo:'autenticar',token:'token-sintetico'}]);assert.equal(channel.ready,false);socket.message({tipo:'estado_inicial',id_vehiculo:22,estado:null});await pending;assert.equal(channel.ready,true);assert.equal(events.length,1);});});
test('eventos de otra unidad no llegan a UI',async()=>{await scenario(async(channel,events)=>{const pending=channel.open('/ws/vehiculos/22','token-sintetico',22);const socket=FakeSocket.last;socket.message({tipo:'estado_inicial',id_vehiculo:22});await pending;socket.message({tipo:'movimiento',id_vehiculo:99,comando:'ADELANTE'});assert.equal(events.length,1);});});
test('canal de control sólo se habilita con control_autorizado',async()=>{await scenario(async(channel)=>{const pending=channel.open('/ws/control/80','token-sintetico',22,{control:true});const socket=FakeSocket.last;socket.message({tipo:'estado_inicial',id_vehiculo:22});assert.equal(channel.ready,false);socket.message({tipo:'control_autorizado',id_vehiculo:22,id_control:80});await pending;assert.equal(channel.ready,true);});});
test('error de autorización rechaza el canal y notifica fallo',async()=>{await scenario(async(channel,events,faults)=>{const pending=channel.open('/ws/vehiculos/22','token-sintetico',22);const rejected=assert.rejects(pending,/rechazó/);FakeSocket.last.message({tipo:'error',mensaje:'Prohibido'});await rejected;assert.equal(channel.ready,false);assert.equal(faults.length,1);});});
test('JSON corrupto rechaza conexión sin simular evento autorizado',async()=>{await scenario(async(channel,events,faults)=>{const pending=channel.open('/ws/vehiculos/22','token-sintetico',22);const rejected=assert.rejects(pending,/inválido/);FakeSocket.last.onmessage({data:'no-json'});await rejected;assert.deepEqual(events,[]);assert.equal(faults.length,1);});});
test('cierre después de autorización invalida ready y exige recuperación',async()=>{await scenario(async(channel,events,faults)=>{const pending=channel.open('/ws/vehiculos/22','token-sintetico',22);const socket=FakeSocket.last;socket.message({tipo:'estado_inicial',id_vehiculo:22});await pending;socket.onclose();assert.equal(channel.ready,false);assert.equal(faults.length,1);});});

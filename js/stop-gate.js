// Reúne paradas concurrentes y recuerda una parada confirmada sólo hasta el próximo intento de movimiento.
export class StopGate{
 constructor({send,key}){Object.assign(this,{send,key});this.revision=0;this.confirmed=null;this.pending=new Map();}
 invalidate(){this.revision++;this.confirmed=null;}
 request(key=this.key()){
  const revision=this.revision;
  if(this.confirmed?.key===key&&this.confirmed.revision===revision)return Promise.resolve();
  const pendingKey=key+'|'+revision;
  if(this.pending.has(pendingKey))return this.pending.get(pendingKey);
  const promise=Promise.resolve().then(()=>this.send()).then(()=>{if(this.revision===revision)this.confirmed={key,revision};}).finally(()=>{this.pending.delete(pendingKey);});
  this.pending.set(pendingKey,promise);return promise;
 }
}
export function uniqueMovementEvent(seen,data){
 if(!['movimiento','demo_movimiento','demo_fin','demo_cancelada'].includes(data.tipo)||!data.timestamp)return true;
 const key=JSON.stringify([data.tipo,data.id_vehiculo,data.id_comando,data.codigo,data.comando,data.timestamp]);
 if(seen.has(key))return false;
 seen.add(key);if(seen.size>100)seen.delete(seen.values().next().value);return true;
}

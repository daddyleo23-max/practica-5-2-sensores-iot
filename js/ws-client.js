import {config} from './config.js?v=restore-r2-stable';
export class Channel{
 constructor({onEvent=()=>{},onFault=()=>{},onStatus=()=>{}}={}){Object.assign(this,{onEvent,onFault,onStatus});this.generation=0;this.socket=null;this.ready=false;this.timer=null;}
 open(path,token,unit,{control=false}={}){
  this.close();const generation=this.generation;this.unit=unit;this.onStatus('Conectando');
  return new Promise((resolve,reject)=>{
   const socket=new WebSocket(config.apiBase.replace(/^https:/,'wss:')+path);this.socket=socket;
   let settled=false,ack=performance.now();
   const timeout=setTimeout(()=>fault(new Error('Tiempo de autorización WSS agotado.')),10000);
   const fault=e=>{
    if(generation!==this.generation)return;
    clearTimeout(timeout);if(!settled){settled=true;reject(e);}
    this.close();this.onStatus('Desconectado');this.onFault(e);
   };
   socket.onopen=()=>{if(generation===this.generation)socket.send(JSON.stringify({tipo:'autenticar',token}));};
   socket.onmessage=event=>{
    if(generation!==this.generation)return;
    let data;try{data=JSON.parse(event.data);}catch{return fault(new Error('Evento WSS inválido.'));}
    if(data.tipo==='error')return fault(new Error('El servidor rechazó el canal WSS.'));
    const id=data.id_vehiculo??data.estado?.id_vehiculo;
    if(id!==undefined&&Number(id)!==unit)return;
    if((control&&data.tipo==='control_autorizado')||(!control&&data.tipo==='estado_inicial')){
     if(Number(id)!==unit)return fault(new Error('La autorización WSS no identifica la unidad esperada.'));
     this.ready=true;ack=performance.now();clearTimeout(timeout);this.onStatus('Autorizado');
     if(!settled){settled=true;resolve(data);}
    }
    if(control&&data.tipo==='control_renovado')ack=performance.now();
    this.onEvent(data);
   };
   socket.onerror=()=>fault(new Error('Error de conexión WSS.'));
   socket.onclose=()=>fault(new Error('Canal WSS cerrado; requiere rearme.'));
   this.timer=setInterval(()=>{
    if(generation!==this.generation||socket.readyState!==WebSocket.OPEN||!this.ready)return;
    if(control){if(performance.now()-ack>25000)return fault(new Error('Reserva sin renovación confirmada.'));socket.send(JSON.stringify({tipo:'renovar'}));}
    else socket.send(JSON.stringify({tipo:'ping'}));
   },control?10000:15000);
  });
 }
 close(){this.generation++;this.ready=false;clearInterval(this.timer);if(this.socket){this.socket.onclose=null;this.socket.onerror=null;this.socket.onmessage=null;this.socket.onopen=null;this.socket.close();}this.socket=null;}
}

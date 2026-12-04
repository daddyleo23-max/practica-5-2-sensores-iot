import {config} from './config.js?v=restore-r2-stable';
export class CommandController{
 constructor({send,stop,onState=()=>{},onError=()=>{},onLocal=()=>{}}){Object.assign(this,{send,stop,onState,onError,onLocal});this.state='DESARMADO';this.epoch=0;this.busy=false;this.active=null;this.candidate=null;this.held=false;this.mode='LOCAL';this.lastLocal=null;this.timer=null;this.pulsing=false;this.stopping=false;}
 setState(s){this.state=s;this.onState(s);}
 halt(next='DESARMADO'){
  this.pulsing=false;const remote=this.held||this.active||this.busy;this.epoch++;this.held=false;this.active=null;this.candidate=null;clearTimeout(this.timer);this.setState(next);
  if(remote&&this.mode==='AWS')Promise.resolve().then(()=>this.stop()).catch(e=>this.onError(e));
 }
 local(){this.halt('LOCAL');this.mode='LOCAL';this.lastLocal=null;}
 iniciar({neutral,authorized,simulation}){if(this.busy)throw new Error('Espera a que termine la solicitud pendiente.');if(simulation||!authorized)throw new Error('Revisa reserva, conexión y lecturas reales recientes para habilitar.');if(!neutral)throw new Error('Vuelve a la postura neutral guardada. No hace falta recalibrar para cada gesto.');this.epoch++;this.mode='AWS';this.held=true;this.active=null;this.candidate=null;this.setState('ARMADO');}
 detener(){this.halt();}
 async execute(command,{pulse=false}={}){
  if(!this.held||this.busy)return;const epoch=this.epoch;this.busy=true;this.stopping=command==='DETENER';if(pulse)this.pulsing=true;this.setState('ENVIANDO');
  try{
   if(this.active||command==='DETENER')await this.stop();
   if(epoch!==this.epoch)return;
   this.active=null;
   if(command!=='DETENER'){await this.send(command);if(epoch!==this.epoch)return;this.active=command;}
   this.setState('ARMADO');
   if(pulse)this.timer=setTimeout(()=>{if(epoch===this.epoch)this.halt();},config.pulseMs);
  }catch(e){if(epoch===this.epoch){this.halt('ERROR');this.onError(e);}}
  finally{this.stopping=false;this.busy=false;if(epoch!==this.epoch)try{await this.stop();}catch(e){this.onError(e);}}
 }
 async actualizar(result,now){
  if(!result||!Number.isFinite(now))return this.halt('ERROR');
  if(this.mode==='LOCAL'){
   if(result.kind==='command'){
    if(this.candidate?.name!==result.command){this.candidate={name:result.command,time:now};return;}
    if(now-this.candidate.time<config.stableMs)return;
   }else this.candidate=null;
   if(result.command&&result.command!==this.lastLocal){this.lastLocal=result.command;this.onLocal(result.command);}return;
  }
  if(!this.held)return;
  if(this.pulsing)return;
  if(result.kind==='shake_pending'){this.candidate=null;if(this.active&&!this.busy)await this.execute('DETENER');return;}
  if(['invalid','conflict'].includes(result.kind)){this.halt();return;}
  if(result.kind==='shake'){this.candidate=null;await this.execute(result.command,{pulse:true});return;}
  if(result.kind==='neutral'){
   this.candidate=null;
   if(this.busy){if(!this.stopping)this.halt();return;}
   if(this.active)await this.execute('DETENER');return;
  }
  if(result.kind!=='command')return;
  if(this.candidate?.name!==result.command){this.candidate={name:result.command,time:now};return;}
  if(now-this.candidate.time>=config.stableMs&&this.active!==result.command)await this.execute(result.command);
 }
}

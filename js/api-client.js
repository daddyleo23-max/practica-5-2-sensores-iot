import {config} from './config.js?v=restore-r2-stable';
export class API{
 constructor(onHTTP=()=>{}){this.token='';this.unit=null;this.commands=[];this.onHTTP=onHTTP;}
 async request(path,{method='GET',body,auth=true}={}){
  const headers={Accept:'application/json'};
  if(auth){if(!this.token)throw new Error('Inicia sesión primero.');headers.Authorization='Bearer '+this.token;}
  if(body!==undefined)headers['Content-Type']='application/json';
  const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),config.timeoutMs);
  try{
   const response=await fetch(config.apiBase+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:controller.signal,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
   let data;try{data=await response.json();}catch{throw new Error('La API devolvió JSON inválido.');}
   this.onHTTP({method,path,status:response.status});
   if(!response.ok)throw new Error(`HTTP ${response.status}: ${typeof data.detail==='string'?data.detail:'solicitud rechazada'}`);
   return data;
  }catch(e){if(e.name==='AbortError')throw new Error(method==='GET'?'Tiempo de espera de la consulta HTTP agotado.':'Tiempo de espera HTTP agotado; una escritura podría haberse procesado.');if(e instanceof TypeError)throw new Error('No se pudo consultar la API. Revisa conexión, certificado y origen CORS.');throw e;}
  finally{clearTimeout(timeout);}
 }
 async login(email,password){const d=await this.request('/auth/login',{method:'POST',body:{correo:email,password},auth:false});if(typeof d.access_token!=='string'||!d.usuario)throw new Error('Contrato de login inválido.');this.token=d.access_token;return d.usuario;}
 units(){return this.request('/mis-vehiculos');}
 async catalog(unit){const d=await this.request(`/vehiculos/${unit}/comandos`);if(!Array.isArray(d.comandos))throw new Error('Catálogo inválido.');return d.comandos;}
 command(name){return this.commands.find(c=>c.nombre===name&&c.activo!==false&&c.activo!==0);}
 async move(name){const c=this.command(name);if(!this.unit||!c)throw new Error(`Comando ${name} no habilitado para esta unidad.`);return this.request(`/vehiculos/${this.unit}/movimientos`,{method:'POST',body:{id_comando:c.id_comando}});}
 stop(){return this.move('DETENER');}
 reserve(){return this.request(`/vehiculos/${this.unit}/control/reservar`,{method:'POST'});}
 closeLease(id){return this.request(`/control/${id}/cerrar`,{method:'POST'});}
 async logout(){try{if(this.token)await this.request('/auth/logout',{method:'POST'});}finally{this.token='';this.unit=null;this.commands=[];}}
}

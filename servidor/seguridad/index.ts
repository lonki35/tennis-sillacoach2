// Las operaciones públicas solo aceptan un enlace de un uso o devuelven una
// respuesta uniforme. No registrar cuerpos, tokens, direcciones ni respuestas de Auth.
const origen='https://lonki35.github.io';
const headers={'Content-Type':'application/json','Cache-Control':'no-store',
 'Access-Control-Allow-Origin':origen,'Access-Control-Allow-Methods':'POST, OPTIONS',
 'Access-Control-Allow-Headers':'apikey,authorization,content-type'};
const answer=(body:object,status=200)=>new Response(JSON.stringify(body),{status,headers});
const error=(code:string)=>answer({error:code});
const base=Deno.env.get('SUPABASE_URL')!;
const secret=JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default||Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const key=JSON.parse(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')||'{}').default||Deno.env.get('SUPABASE_ANON_KEY')!;
const api=Deno.env.get('BREVO_API_KEY')?.trim();
const emisor=Deno.env.get('BREVO_SENDER')?.toLowerCase().trim();
const gmail=/^[a-z0-9](?:[a-z0-9]|\.(?=[a-z0-9])){0,63}@gmail\.com$/;
const str=(x:unknown)=>typeof x==='string'?x:'';
const hex=(b:Uint8Array)=>Array.from(b,n=>n.toString(16).padStart(2,'0')).join('');
const enc=new TextEncoder();
const digest=async (s:string)=>hex(new Uint8Array(await crypto.subtle.digest('SHA-256',enc.encode(s))));
const pass=(p:string)=>p.length>=12&&enc.encode(p).length<=72&&!p.includes('\u0000');
const success={ok:true};
async function supa(path:string,body:object,bearer?:string,method='POST',anon=false){
 const apikey=bearer||anon?key:secret;
 const authorization=bearer||(!apikey.startsWith('sb_')?'Bearer '+apikey:'');
 return fetch(base+path,{method,body:JSON.stringify(body),signal:AbortSignal.timeout(6500),redirect:'error',
   headers:{'Content-Type':'application/json',apikey,...(authorization?{Authorization:authorization}:{})}});
}
async function db(accion:string,args:object){
 const res=await supa('/rest/v1/rpc/silla_seguridad',{accion,args});
 if(!res.ok)throw Error('db');
 return await res.json();
}
async function cuenta(req:Request){
 const bearer=req.headers.get('Authorization')||'';
 if(!/^Bearer [a-zA-Z0-9_.-]+$/i.test(bearer))return;
 const r=await supa('/rest/v1/rpc/sillacoach',{accion:'estado',args:{}},bearer);
 if(!r.ok)return;
 const c=await r.json();
 return c?.id&&!c.error?c:null;
}
async function revalidar(c:{usuario:string,id:string},password:string){
 if(!pass(password))return false;
 const res=await supa('/auth/v1/token?grant_type=password',{email:c.usuario+'@jugadores.invalid',password},undefined,'POST',true);
 if(!res.ok)return false;
 const fresh=await res.json();
 if(!fresh.access_token)return false;
 const out=await supa('/auth/v1/logout?scope=local',{},'Bearer '+fresh.access_token);
 return out.ok&&fresh.user?.id===c.id;
}
let cache:{email:string,until:number}|undefined;
let proximaConsulta=0;
async function remitente(){
 if(!api)return;
 if(cache&&cache.until>Date.now())return cache.email;
 if(proximaConsulta>Date.now())return;
 proximaConsulta=Date.now()+30000;
 const r=await fetch('https://api.brevo.com/v3/senders',{headers:{'api-key':api,accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(4500)});
 if(!r.ok){console.warn('SILLA_REMITENTE',r.status);return;}
 const data=await r.json();
 const list=(data.senders||[]).filter((s:{active:boolean,email:string})=>s.active&&s.email&&(!emisor||s.email.toLowerCase()===emisor));
 if(list.length!==1)return;
 cache={email:list[0].email,until:Date.now()+300000};
 return cache.email;
}
type Clase='vincular'|'cambiar'|'recuperar';
async function enviar(clase:Clase,args:object){
 const token=hex(crypto.getRandomValues(new Uint8Array(32)));
 const huella=await digest(token);
 const dest=await db(clase,{...args,huella});
 if(dest.error)return dest;
 try{
   const email=await remitente();
   if(!email)throw Error('remitente');
   const link=origen+'/tennis-sillacoach2/seguridad.html#'+clase+'='+token;
   const titulo={vincular:'Confirma tu Gmail',cambiar:'Actualiza tu usuario o contraseña',recuperar:'Recupera tu contraseña'}[clase];
   const texto=titulo+' en Tennis SillaCoach\n\nUsuario: '+dest.usuario+'\n\n'+
     'Abre este enlace para continuar. Vence en 20 minutos y se puede usar una sola vez.\n\n'+link+
     '\n\nSi no lo solicitaste, ignora este mensaje. No compartas este enlace con nadie.';
   const res=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',redirect:'error',signal:AbortSignal.timeout(6000),
     headers:{'Content-Type':'application/json','api-key':api},
     body:JSON.stringify({sender:{name:'Tennis SillaCoach',email},to:[{email:dest.correo}],subject:titulo+' · Tennis SillaCoach',textContent:texto})});
   await res.body?.cancel();
   if(res.ok)return success;
   console.warn('SILLA_ENVIO',res.status);
 }catch{console.warn('SILLA_ENVIO_NO_DISPONIBLE');}
 await db('cancelar',{huella});
 return {error:'envio'};
}
Deno.serve(async(req:Request)=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST')return answer({},405);
 if(req.headers.has('origin')&&req.headers.get('origin')!==origen)return answer({},403);
 if(!req.headers.get('content-type')?.startsWith('application/json')||Number(req.headers.get('content-length'))>2048)return answer({},400);
 try{
   const b=await req.json();
   if(!b||typeof b!=='object'||JSON.stringify(b).length>2048)return error('invalido');
   const a=str(b.accion),correo=str(b.correo).trim().toLowerCase();
   if(a==='disponibilidad')return answer({ok:!!(await remitente())});
   if(a==='recuperar'){
     if(!gmail.test(correo))return error('correo');
     if(!await remitente())return error('envio');
     // Desacoplar la entrega de la respuesta evita divulgar quién tiene cuenta.
     const tarea=enviar('recuperar',{correo}).catch(()=>{console.warn('SILLA_RECUPERAR');});
     EdgeRuntime.waitUntil(tarea);
     return answer(success);
   }
   if(a==='verificar'||a==='guardar'){
     if(!/^[a-f0-9]{64}$/.test(str(b.token)))return error('vencido');
     const huella=await digest(b.token);
     if(a==='verificar')return answer(await db('verificar',{huella}));
     const password=str(b.password),usuario=str(b.usuario).trim().toLowerCase();
     if((!password&&!usuario)||(password&&!pass(password))||(usuario&&!/^[a-z0-9][a-z0-9_-]{3,23}$/.test(usuario)))return error('invalido');
     const permiso=await db('autorizar',{huella,usuario,clave:!!password});
     if(permiso.error)return error(permiso.error);
     const update={...(usuario?{email:usuario+'@jugadores.invalid',email_confirm:true}:{}),...(password?{password}:{})};
     const saved=await supa('/auth/v1/admin/users/'+permiso.id,update,undefined,'PUT');
     if(!saved.ok){console.warn('SILLA_CAMBIO',saved.status);return error('fallo_cambio');}
     const who=await saved.json();
     if(who.id!==permiso.id||who.email!==permiso.usuario+'@jugadores.invalid')return error('fallo_cambio');
     return answer({ok:true,usuario:permiso.usuario});
   }
   if(!['estado','vincular','cambiar'].includes(a))return error('invalido');
   const c=await cuenta(req);
   if(!c)return error('sesion');
   if(a==='estado')return answer({...await db('estado',{id:c.id}),configurado:!!api});
   if(!api)return error('envio');
   if(a==='vincular'){
     if(!gmail.test(correo))return error('correo');
     if(!await revalidar(c,str(b.actual)))return error('actual');
     return answer(await enviar('vincular',{id:c.id,correo}));
   }
   return answer(await enviar('cambiar',{id:c.id}));
 }catch{return error('servicio');}
});

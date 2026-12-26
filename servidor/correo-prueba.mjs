// Supabase local real + proveedor postal simulado en memoria. Nunca registra las credenciales.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const url='http://127.0.0.1:54321';
const env=JSON.parse(execFileSync('supabase',['status','-o','json'],{encoding:'utf8'}));
const key=env.PUBLISHABLE_KEY||env.ANON_KEY;
assert.ok(key&&env.DB_URL?.includes('127.0.0.1:54322')&&env.SERVICE_ROLE_KEY);
let handle;
const values={SUPABASE_URL:url,SUPABASE_SERVICE_ROLE_KEY:env.SERVICE_ROLE_KEY,
 BREVO_API_KEY:'prueba',SILLA_REMITENTE:'tenis@example.org'};
globalThis.Deno={serve:f=>{handle=f},env:{get:k=>values[k]}};
const outbox=[],request=globalThis.fetch;
globalThis.fetch=async(path,opts)=>{
 if(path==='https://api.brevo.com/v3/smtp/email'){
   outbox.push(JSON.parse(opts.body));return new Response('{}',{status:201});
 }
 assert.ok(path.startsWith(url+'/'));
 return request(path,opts);
};
await import('./identidad/index.ts');
const post=async(path,body,token,method='POST')=>{
 const resp=await fetch(url+path,{method,body:JSON.stringify(body),headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}});
 if(!resp.ok)throw Error(path+' · HTTP '+resp.status);
 return resp.json();
};
const send=async(body,token)=>{
 const resp=await handle(new Request(url+'/functions/v1/identidad',{method:'POST',headers:{apikey:key,...(token?{Authorization:'Bearer '+token}:{})},body:JSON.stringify(body)}));
 return resp.json();
};
const ticket=tipo=>{
 const m=outbox.at(-1);
 assert.equal(m.to[0].email,'correo@example.org');
 const codigo=m.textContent.split('#'+tipo+'.')[1].slice(0,64);
 assert.equal(codigo.length,64);return codigo;
};
const login=async(user,password)=>(await post('/auth/v1/token?grant_type=password',{email:user+'@jugadores.invalid',password})).access_token;
const rpc=(token,accion,args={})=>post('/rest/v1/rpc/sillacoach',{accion,args},token);
const usuario='pruebacorreo',codigo=randomUUID().replaceAll('-',''),password=randomUUID();
const {numero}=await post('/rest/v1/rpc/silla_solicitud',{accion:'solicitar',args:{codigo,usuario,nombre:'Prueba'}});
assert.match(numero,/^[a-f0-9]{8}$/);
execFileSync('psql',[env.DB_URL,'-v','ON_ERROR_STOP=1','-c',"update silla.solicitudes set estado='Aprobada' where usuario='pruebacorreo'"]);
await post('/functions/v1/activar',{usuario,codigo,password});
const original=await login(usuario,password);
const saved=await rpc(original,'guardar',{revision:0,operacion:randomUUID(),datos:{version:2,history:[],rivals:[{name:'Rival'}]}});
assert.equal(saved.revision,1);
const link={accion:'enviar',tipo:'vincular',correo:'correo@example.org',actual:password};
assert.equal((await send(link)).error,'sesion');
assert.equal((await send({...link,actual:'error'},original)).error,'actual');
assert.deepEqual(await send(link,original),{ok:true});
const verify={accion:'confirmar',tipo:'vincular',codigo:ticket('vincular')};
assert.deepEqual(await send(verify),{ok:true});
assert.equal((await send(verify)).error,'invalido');
assert.equal((await send({accion:'estado'},original)).correo,link.correo);
console.log('Vinculación con sesión, contraseña actual y enlace de un solo uso.');
const recovery={accion:'enviar',tipo:'recuperar',usuario:link.correo};
assert.deepEqual(await send({...recovery,usuario:'desconocido'}),{ok:true});assert.equal(outbox.length,1);
assert.deepEqual(await send(recovery),{ok:true});
const secret=randomUUID(),recover={accion:'confirmar',tipo:'recuperar',codigo:ticket('recuperar'),password:secret};
assert.equal((await send({...recover,tipo:'usuario',usuario:'intento'})).error,'invalido');
assert.equal((await send({...recover,password:'corta'})).error,'longitud');
assert.deepEqual(await send(recover),{ok:true,usuario});
assert.equal((await send(recover)).error,'invalido');
await assert.rejects(login(usuario,password));
let sesion=await login(usuario,secret);
assert.equal((await rpc(sesion,'abrir')).datos.rivals[0].name,'Rival');
console.log('Recuperación verificada. Contraseña anterior rechazada.');
await assert.rejects(post('/auth/v1/user',{password:randomUUID()},sesion,'PUT'));
let alias=usuario,clave=secret;
for(const tipo of ['usuario','clave','ambos']){
 const current=await login(alias,clave);
 assert.deepEqual(await send({accion:'enviar',tipo},current),{ok:true});
 const next=tipo==='clave'?alias:alias+'x',pass=tipo==='usuario'?clave:randomUUID();
 const params={accion:'confirmar',tipo,codigo:ticket(tipo),usuario:next,password:pass};
 if(tipo!=='clave')assert.equal((await send({...params,usuario:'titular'})).error,'usuario');
 assert.deepEqual(await send(params),{ok:true,usuario:next});
 assert.equal((await send(params)).error,'invalido');
 await assert.rejects(login(alias,clave));
 const fresh=await login(next,pass);
 const check=await rpc(fresh,'abrir');assert.equal(check.usuario,next);assert.equal(check.datos.rivals.length,1);
 assert.equal((await send({accion:'estado'},fresh)).correo,link.correo);
 alias=next;clave=pass;
 console.log('Cambio de '+tipo+' confirmado y datos conservados.');
}
const exp={accion:'enviar',tipo:'clave'};
await send(exp,await login(alias,clave));
const expired=ticket('clave');
execFileSync('psql',[env.DB_URL,'-c',"update silla.correo set vence=now()-interval '1 minute'"]);
assert.equal((await send({accion:'confirmar',tipo:'clave',codigo:expired,password:randomUUID()})).error,'invalido');
delete values.BREVO_API_KEY;
assert.equal((await send(recovery)).error,'remitente');
console.log('Enlaces vencidos y ausencia de proveedor controlados.');

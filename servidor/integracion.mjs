// Se ejecuta exclusivamente contra Supabase local, con datos sintéticos.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {randomUUID} from 'node:crypto';
const base='http://127.0.0.1:54321';
const env=JSON.parse(execFileSync('supabase',['status','-o','json'],{encoding:'utf8'}));
const key=env.PUBLISHABLE_KEY||env.ANON_KEY;
assert.ok(key&&env.DB_URL?.includes('127.0.0.1:54322'));
const post=async(path,body,token)=>{
 const resp=await fetch(base+path,{method:'POST',body:JSON.stringify(body),headers:{apikey:key,'Content-Type':'application/json',...(token?{Authorization:'Bearer '+token}:{})}});
 if(!resp.ok)throw Error(path+' · HTTP '+resp.status);
 return resp.json();
};
const create=async usuario=>{
 const codigo=randomUUID().replaceAll('-',''),password=randomUUID();
 const {numero,estado}=await post('/rest/v1/rpc/silla_solicitud',{accion:'solicitar',args:{codigo,usuario,nombre:usuario}});
 assert.equal(estado,'Pendiente');assert.match(numero,/^[a-f0-9]{8}$/);
 const activate=()=>post('/functions/v1/activar',{usuario,codigo,password});
 const login=async()=>{
   const {access_token}=await post('/auth/v1/token?grant_type=password',{email:usuario+'@jugadores.invalid',password});
   return (accion,args={})=>post('/rest/v1/rpc/sillacoach',{accion,args},access_token);
 };
 return {numero,activate,login};
};
const owner=await create('titular');
await assert.rejects(owner.activate(),/403/);
execFileSync('psql',[env.DB_URL,'-v','ON_ERROR_STOP=1','-c',"select silla.designar_titular('titular','"+owner.numero+"')"]);
await owner.activate();
const admin=await owner.login();
assert.equal((await admin('abrir')).admin,true);
console.log('Titular confirmado. Alta no autorizada rechazada.');
const one=await create('jugadoruno');
const two=await create('jugadordos');
const {items}=await admin('lista');
for(const row of items)assert.ok((await admin('aprobar',{id:row.id})).ok);
assert.equal(items.length,2);
await one.activate();await two.activate();
const a=await one.login(),b=await two.login();
assert.equal((await a('lista')).error,'prohibido');
assert.equal((await a('guardar',{datos:{version:2,history:[],rivals:[{name:'Rival'}]},revision:0,operacion:randomUUID()})).revision,1);
assert.equal((await b('abrir')).datos,null);
assert.equal((await a('abrir')).datos.rivals.length,1);
console.log('Sesiones y datos de dos jugadores independientes.');
const cuentas=(await admin('lista')).items;
const id=cuentas.find(row=>row.usuario==='jugadoruno').id;
assert.notEqual(id,items.find(row=>row.usuario==='jugadoruno').id);
assert.ok((await admin('bloquear',{id})).ok);
assert.equal((await a('abrir')).error,'denegado');
assert.ok((await admin('desbloquear',{id})).ok);
assert.equal((await a('abrir')).error,'denegado');
const reentry=await one.login();
assert.equal((await reentry('abrir')).revision,1);
assert.ok((await admin('bloquear',{id})).ok);
assert.ok((await admin('eliminar',{id,confirmacion:'jugadoruno'})).ok);
assert.equal((await reentry('abrir')).error,'denegado');
assert.equal((await admin('lista')).items.length,1);
assert.equal((await b('abrir')).usuario,'jugadordos');
console.log('Bloqueo, reingreso y eliminación verificados.');

// Autorización de correo simulada solo en la base efímera. Auth ejecuta los cambios reales.
const sql=q=>execFileSync('psql',[env.DB_URL,'-v','ON_ERROR_STOP=1','-Aqt','-c',q],{encoding:'utf8'}).trim();
const userId=(await b('estado')).id;
const safeRole=env.SERVICE_ROLE_KEY||env.SECRET_KEY;
assert.ok(safeRole);
const authHeaders={apikey:safeRole,...(!safeRole.startsWith('sb_')?{Authorization:'Bearer '+safeRole}:{}),'Content-Type':'application/json'};
const service=async (accion,args)=>{
 const r=await fetch(base+'/rest/v1/rpc/silla_seguridad',{method:'POST',headers:authHeaders,body:JSON.stringify({accion,args})});
 assert.ok(r.ok);return r.json();
};
let args={id:userId,correo:'cuenta.sintetica@gmail.com',huella:'a'.repeat(64)};
assert.equal((await service('vincular',args)).correo,args.correo);
assert.ok((await service('verificar',args)).ok);
assert.ok((await service('verificar',args)).error);
const autorizar=async(accion,usuario,clave)=>{
 sql("update silla.enlaces set creado=creado-interval '2 minutes';");
 args.huella=(randomUUID()+randomUUID()).replaceAll('-','');
 assert.equal((await service(accion,args)).correo,args.correo);
 assert.equal((await service('autorizar',{...args,usuario,clave})).id,userId);
};
const update=async body=>{
 const r=await fetch(base+'/auth/v1/admin/users/'+userId,{method:'PUT',headers:authHeaders,body:JSON.stringify(body)});
 if(!r.ok)throw Error('Error de actualización en Auth '+r.status);
 assert.equal((await r.json()).id,userId);
};
let password=randomUUID();
await autorizar('recuperar','',true);
await update({password});
assert.equal((await b('estado')).error,'denegado');
const loginAs=async alias=>{
 const {access_token}=await post('/auth/v1/token?grant_type=password',{email:alias+'@jugadores.invalid',password});
 const status=await post('/rest/v1/rpc/sillacoach',{accion:'abrir'},access_token);
 assert.equal(status.usuario,alias);assert.equal(status.id,userId);
};
await loginAs('jugadordos');
await autorizar('cambiar','aliasnuevo',false);
await update({email:'aliasnuevo@jugadores.invalid',email_confirm:true});
await loginAs('aliasnuevo');
await autorizar('cambiar','aliasfinal',true);
password=randomUUID();
await update({email:'aliasfinal@jugadores.invalid',email_confirm:true,password});
await loginAs('aliasfinal');
await assert.rejects(loginAs('aliasnuevo'));
console.log('Gmail verificado, recuperación, cambio de usuario y cambio conjunto comprobados con Auth local.');

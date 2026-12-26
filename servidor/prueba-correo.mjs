// Prueba del manejador de Edge Functions en Node 24, sin red ni credenciales reales.
import assert from 'node:assert/strict';
import {stripTypeScriptTypes} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash,randomUUID} from 'node:crypto';
const mail='pruebas@gmail.com',host='https://test.supabase.co',uid=randomUUID(),secret=randomUUID(),actual=randomUUID();
let handler,task,linked=false,hash='',sent=[],last,notifications=0;
const env={SUPABASE_URL:host,SUPABASE_SERVICE_ROLE_KEY:secret,SUPABASE_ANON_KEY:'anon',BREVO_API_KEY:randomUUID()};
globalThis.Deno={env:{get:k=>env[k]},serve:f=>handler=f};
globalThis.EdgeRuntime={waitUntil:t=>task=t};
const json=(a,s=200)=>Response.json(a,{status:s});
globalThis.fetch=async(url,init)=>{
 const body=init.body?JSON.parse(init.body):{};
 if(url===host+'/rest/v1/rpc/sillacoach'){
  return init.headers.Authorization==='Bearer original'?json({id:uid,usuario:'pruebas'}):json({},401);
 }
 if(url===host+'/auth/v1/token?grant_type=password'){
  return body.password===actual?json({access_token:'efimero',user:{id:uid}}):json({},400);
 }
 if(url===host+'/auth/v1/logout?scope=local'){
   assert.equal(init.headers.Authorization,'Bearer efimero');
   return new Response(null,{status:204});
 }
 if(url===host+'/rest/v1/rpc/silla_seguridad'){
   assert.equal(init.headers.apikey,secret);
   const {accion,args}=body;
   assert.ok(!args.token&&!args.password);
   if(accion==='estado')return json({correo:linked?mail:null});
   if(accion==='verificar'||accion==='autorizar'){
    if(!hash||args.huella!==hash)return json({error:'vencido'});
    hash='';
    if(accion==='verificar'){linked=true;return json({ok:true});}
    return json({id:uid,usuario:args.usuario||'pruebas'});
   }
   if(accion==='recuperar'&&(!linked||args.correo!==mail))return json({error:'vencido'});
   hash=args.huella;return json({correo:mail,usuario:'pruebas'});
 }
 if(url==='https://api.brevo.com/v3/senders'){
   assert.equal(init.headers['api-key'],env.BREVO_API_KEY);
   return json({senders:[{active:true,email:'pruebas@example.com'}]});
 }
 if(url==='https://api.brevo.com/v3/smtp/email'){
   assert.equal(init.headers['api-key'],env.BREVO_API_KEY);
   assert.equal(body.to[0].email,mail);
   assert.ok(!init.body.includes(actual));
   const m=body.textContent.match(/seguridad\.html#(\w+)=([0-9a-f]{64})/);
   assert.equal(hash,createHash('sha256').update(m[2]).digest('hex'));sent.push(m[2]);notifications++;
   return json({},201);
 }
 if(url===host+'/auth/v1/admin/users/'+uid){
  assert.equal(init.method,'PUT');assert.equal(init.headers.apikey,secret);last=body;
  return json({id:uid,email:body.email||'pruebas@jugadores.invalid'});
 }
 throw Error('Petición inesperada');
};
const source=readFileSync(new URL('./seguridad/index.ts',import.meta.url),'utf8');
new Function(stripTypeScriptTypes(source))();
const test=async(accion,args={},auth=false)=>{
 let res=await handler(new Request(host+'/functions/v1/seguridad',{method:'POST',headers:{'Content-Type':'application/json',...(auth?{Authorization:'Bearer original'}:{})},body:JSON.stringify({accion,...args})}));
 const body=await res.json();
 assert.ok(!body.id&&!body.token&&!body.huella&&!body.password);
 return body;
};
assert.equal((await test('estado')).error,'sesion');
assert.equal((await test('vincular',{correo:mail,actual:randomUUID()},true)).error,'actual');
assert.ok((await test('vincular',{correo:mail,actual},true)).ok);
assert.equal(notifications,1);
assert.ok((await test('verificar',{token:sent[0]})).ok);
assert.equal((await test('verificar',{token:sent[0]})).error,'vencido');
assert.equal((await test('estado',{},true)).correo,mail);
const unknown=await test('recuperar',{correo:'inexistente@gmail.com'});await task;assert.equal(notifications,1);
const ok=await test('recuperar',{correo:mail});await task;assert.deepEqual(ok,unknown);assert.equal(notifications,2);
assert.equal((await test('guardar',{token:sent[1],password:'corta'})).error,'invalido');
assert.ok((await test('guardar',{token:sent[1],password:actual})).ok);
assert.deepEqual(last,{password:actual});
assert.ok((await test('cambiar',{},true)).ok);assert.equal(notifications,3);
assert.ok((await test('guardar',{token:sent[2],usuario:'actualizado',password:actual})).ok);
assert.deepEqual(last,{email:'actualizado@jugadores.invalid',password:actual,email_confirm:true});
console.log('OK · Verificación y enlaces, remitente simulado, privacidad de la respuesta y actualización en Auth.');

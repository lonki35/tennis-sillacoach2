// Verificación de la API publicada sin crear cuentas, solicitudes ni partidas.
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
global.window={};
await import('../config.js');
const {url,key}=window.SILLA_CONFIG;
assert.match(url,/^https:\/\/[a-z0-9]+\.supabase\.co$/);
assert.ok(key.startsWith('sb_publishable_'));
const origin='https://lonki35.github.io';
async function check(path,body){
 const res=await fetch(url+path,{method:'POST',headers:{apikey:key,Origin:origin,'Content-Type':'application/json'},
   body:JSON.stringify(body),signal:AbortSignal.timeout(15000)});
 console.log(path,res.status);
 assert.ok([origin,'*'].includes(res.headers.get('Access-Control-Allow-Origin')));
 return res;
}
const codigo=randomUUID().replaceAll('-','');
const status=await check('/rest/v1/rpc/silla_solicitud',{accion:'consultar',args:{codigo}});
assert.equal(status.status,200);
assert.equal((await status.json()).error,'vencida');
const gated=await check('/rest/v1/rpc/sillacoach',{accion:'abrir'});
assert.ok([401,403].includes(gated.status));
const activation=await check('/functions/v1/activar',{usuario:'comprobar',codigo,password:randomUUID()});
assert.equal(activation.status,403);
console.log('Servidor disponible. Solicitudes públicas, datos protegidos y validación de altas en línea.');

const privado=await check('/rest/v1/rpc/silla_seguridad',{accion:'estado',args:{}});
assert.ok([401,403].includes(privado.status));
const seguridad=async body=>(await check('/functions/v1/seguridad',body)).json();
assert.equal((await seguridad({accion:'estado'})).error,'sesion');
assert.equal((await seguridad({accion:'verificar',token:codigo+codigo})).error,'vencido');
const prueba=await seguridad({accion:'disponibilidad'});
assert.equal(typeof prueba.ok,'boolean');
console.log(prueba.ok?'Brevo reconoce el remitente activo.':'Brevo pendiente de configuración. No se envió ningún correo.');

// Únicamente el servidor conoce las claves del proveedor y las referencias de autorización.
const origen='https://lonki35.github.io';
const pagina=origen+'/tennis-sillacoach2/seguridad.html';
const headers={'Access-Control-Allow-Origin':origen,'Access-Control-Allow-Headers':'apikey,authorization,content-type',
  'Access-Control-Allow-Methods':'POST, OPTIONS','Content-Type':'application/json','Cache-Control':'no-store'};
const answer=(obj:unknown)=>new Response(JSON.stringify(obj),{headers});
const fail=(error:string)=>answer({error});
const text=(s:unknown)=>typeof s==='string'?s.trim().toLowerCase():'';
const correoValido=(s:string)=>s.length<=254&&/^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(s);
const asuntos:Record<string,string>={
 vincular:'Verifica tu correo',recuperar:'Recupera tu contraseña',clave:'Cambia tu contraseña',
 usuario:'Cambia tu nombre de usuario',ambos:'Cambia tu usuario y contraseña'
};
async function enviar(apiKey:string,from:string,correo:string,usuario:string,tipo:string,codigo:string){
 const enlace=pagina+'#'+tipo+'.'+codigo;
 const subject=asuntos[tipo]+' · Tennis SillaCoach';
 const texto=['Hola, @'+usuario+'.',asuntos[tipo]+' en Tennis SillaCoach.',
   'Abre el enlace y confirma la operación. Es de un solo uso y vence en 15 minutos.',enlace,
   'Si no lo solicitaste, ignora este mensaje. No reenvíes el enlace ni compartas tus claves.'].join('\n\n');
 const res=await fetch('https://api.brevo.com/v3/smtp/email',{method:'POST',signal:AbortSignal.timeout(8500),
   headers:{'Content-Type':'application/json','api-key':apiKey},body:JSON.stringify({
     sender:{name:'Tennis SillaCoach',email:from},to:[{email:correo}],subject,textContent:texto,
     htmlContent:'<div style="max-width:480px;font:16px/1.5 Arial;color:#111827"><p style="background:#101415;color:#edff00;padding:18px;font-size:20px"><b>Tennis SillaCoach</b></p><h2>'+asuntos[tipo]+'</h2><p>Cuenta <b>@'+usuario+'</b></p><p>Este enlace vence en 15 minutos y solo se puede usar una vez.</p><p><a href="'+enlace+'" style="display:inline-block;padding:14px 24px;color:#121212;background:#edff00;font-weight:bold;text-decoration:none;border-radius:8px">'+asuntos[tipo]+'</a></p><p>Si no lo solicitaste, ignora el mensaje. No reenvíes el enlace ni compartas tus claves.</p></div>'
   })});
 await res.body?.cancel();return res.ok;
}
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
 if(req.method!=='POST'||Number(req.headers.get('content-length'))>3072)return fail('invalido');
 try{
  const url=Deno.env.get('SUPABASE_URL');
  const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default;
  const apiKey=Deno.env.get('BREVO_API_KEY')?.trim(),from=text(Deno.env.get('SILLA_REMITENTE'));
  const listo=!!apiKey&&correoValido(from);
  if(!url||!key)return fail('servicio');
  const admin:Record<string,string>={'Content-Type':'application/json',apikey:key};
  if(!key.startsWith('sb_secret_'))admin.Authorization='Bearer '+key;
  const input=await req.json(),{accion,tipo}=input;
  if(accion==='disponible')return answer({listo});
  const rpc=async (op:string,datos:Record<string,unknown>)=>{
    const r=await fetch(url+'/rest/v1/rpc/silla_correo',{method:'POST',headers:admin,body:JSON.stringify({accion:op,datos})});
    if(!r.ok)throw Error('datos');return r.json();
  };
  if(accion==='confirmar'){
    const {codigo,password}=input,usuario=text(input.usuario);
    if(!Object.hasOwn(asuntos,tipo)||typeof codigo!=='string'||!/^[a-f0-9]{64}$/.test(codigo))return fail('invalido');
    const cambiaClave=['clave','recuperar','ambos'].includes(tipo);
    if(cambiaClave&&(typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72))return fail('longitud');
    const cambio=await rpc('confirmar',{tipo,codigo,usuario});
    if(cambio.error)return fail(cambio.error);
    if(tipo==='vincular')return answer({ok:true});
    if(!cambio.id||!cambio.permiso)return fail('invalido');
    const r=await fetch(url+'/auth/v1/admin/users/'+cambio.id,{method:'PUT',headers:admin,
      body:JSON.stringify({app_metadata:{silla_operacion:cambio.permiso},
        ...(cambiaClave?{password}:{}),...(cambio.nuevo?{email:cambio.nuevo+'@jugadores.invalid',email_confirm:true}:{})})});
    await r.body?.cancel();
    return r.ok?answer({ok:true,usuario:cambio.nuevo||cambio.usuario}):fail('cambio');
  }
  if(accion!=='estado'&&(accion!=='enviar'||!Object.hasOwn(asuntos,tipo)))return fail('invalido');
  const recupera=accion==='enviar'&&tipo==='recuperar';
  let id;
  if(!recupera){
    const bearer=req.headers.get('Authorization');
    if(!bearer?.startsWith('Bearer '))return fail('sesion');
    const apikey=req.headers.get('apikey');
    if(!apikey)return fail('sesion');
    const status=await fetch(url+'/rest/v1/rpc/sillacoach',{method:'POST',
      headers:{'Content-Type':'application/json',apikey,Authorization:bearer},body:JSON.stringify({accion:'estado'})});
    if(!status.ok)return fail('sesion');
    const user=await status.json();if(!user.id)return fail('sesion');
    id=user.id;
    if(accion==='estado')return answer({...await rpc('estado',{id}),listo});
    if(!listo)return fail('remitente');
    if(tipo==='vincular'){
      if(!correoValido(text(input.correo)))return fail('direccion');
      if(!input.actual||typeof input.actual!=='string')return fail('actual');
      const fresh=await fetch(url+'/auth/v1/token?grant_type=password',{method:'POST',
        headers:{'Content-Type':'application/json',apikey},body:JSON.stringify({email:user.usuario+'@jugadores.invalid',password:input.actual})});
      if(!fresh.ok)return fail('actual');
      const token=await fresh.json();
      if(token.user?.id!==id||!token.access_token)return fail('actual');
      await fetch(url+'/auth/v1/logout?scope=local',{method:'POST',headers:{apikey,Authorization:'Bearer '+token.access_token}});
    }
  }
  if(!listo)return fail('remitente');
  const codigo=(crypto.randomUUID()+crypto.randomUUID()).replaceAll('-','');
  const procesar=async()=>{
    const r=await rpc('emitir',{tipo,id,codigo,correo:text(input.correo),usuario:text(input.usuario)});
    if(r.error)return fail(r.error);
    if(!correoValido(r.correo)||!/^[a-z0-9_-]{4,24}$/.test(r.usuario))return fail('invalido');
    const ok=await enviar(apiKey!,from,r.correo,r.usuario,tipo,codigo).catch(()=>false);
    if(!ok){
      await rpc('fallo',{tipo,codigo});console.warn('Envío de correo rechazado por el proveedor.');
      return fail('envio');
    }
    return answer({ok:true});
  };
  if(recupera){
    // La misma respuesta para correos registrados, desconocidos o bloqueados.
    const task=procesar().catch(()=>{console.warn('No se pudo procesar la recuperación.');});
    if(typeof EdgeRuntime!=='undefined')EdgeRuntime.waitUntil(task);else await task;
    return answer({ok:true});
  }
  return await procesar();
 }catch{return fail('servicio');}
});

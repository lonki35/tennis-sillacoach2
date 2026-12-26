// Función activar. No exige una sesión previa: la autorización es el código privado
// de una solicitud aprobada, consumido en la transacción de alta de auth.users.
const headers = {
  'Content-Type':'application/json',
  'Cache-Control':'no-store',
  'Access-Control-Allow-Origin':'https://lonki35.github.io',
  'Access-Control-Allow-Methods':'POST, OPTIONS',
  'Access-Control-Allow-Headers':'apikey,content-type,authorization'
};
Deno.serve(async req=>{
  const answer=(status:number,ok=false)=>new Response(JSON.stringify({ok}),{status,headers});
  if(req.method==='OPTIONS')return new Response(null,{status:204,headers});
  if(req.method!=='POST')return answer(405);
  try{
    if(Number(req.headers.get('content-length'))>2048)return answer(413);
    const {usuario,codigo,password}=await req.json();
    if(typeof usuario!=='string'||!/^[a-z0-9][a-z0-9_-]{3,23}$/.test(usuario)||
       typeof codigo!=='string'||!/^[0-9a-f]{32}$/.test(codigo)||
       typeof password!=='string'||password.length<12||new TextEncoder().encode(password).length>72)return answer(400);
    const url=Deno.env.get('SUPABASE_URL');
    const key=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')||JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS')||'{}').default;
    if(!key||!url)return answer(503);
    const auth:Record<string,string>={'Content-Type':'application/json',apikey:key};
    if(!key.startsWith('sb_secret_'))auth.Authorization='Bearer '+key;
    const reservation=await fetch(url+'/rest/v1/rpc/silla_reservar',{method:'POST',headers:auth,
      body:JSON.stringify({alias_solicitado:usuario,codigo})});
    if(!reservation.ok)return answer(503);
    const id=await reservation.json();
    if(typeof id!=='string')return answer(403);
    const result=await fetch(url+'/auth/v1/admin/users',{method:'POST',headers:auth,
      body:JSON.stringify({email:usuario+'@jugadores.invalid',password,email_confirm:true,id})});
    if(!result.ok){
      const err=await result.json().catch(()=>({}));
      const label=String(err.error_code||'unknown').replace(/[^a-z_]/g,'').slice(0,50);
      console.warn('SILLA_AUTH '+result.status+' '+label);
    }else await result.body?.cancel();
    return result.ok?answer(200,true):answer(403);
  }catch{return answer(400);}
});

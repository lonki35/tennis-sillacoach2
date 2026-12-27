// Pruebas locales de interfaz con respuestas simuladas. No envía datos al exterior.
const {chromium}=require('playwright'),assert=require('node:assert/strict'),http=require('node:http'),fs=require('node:fs');
const players=new Map(),invites=new Map(),errors=[];
const player=(id,admin=false)=>({id,usuario:id,nombre:id,admin,revision:0,datos:null,ultima:null});
players.set('admin',player('admin',true));players.set('dos2',player('dos2'));
let vinculado=false,cambios=0;
let version=1,offline=false,broken=false;
const server=http.createServer((req,res)=>{
 const path=new URL(req.url,'http://localhost').pathname.slice(1)||'index.html';
 if(!/^[a-z0-9.-]+$/.test(path)||broken&&path==='mobile.js'){res.writeHead(404);return res.end();}
 if(path.endsWith('.png'))return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lPkAAAAASUVORK5CYII=','base64'));
 if(!fs.existsSync(path)){res.writeHead(404);return res.end();}
 res.setHeader('Content-Type',({'html':'text/html','js':'text/javascript','css':'text/css','webmanifest':'application/manifest+json'})[path.split('.').pop()]+';charset=UTF-8');
 if(path==='config.js')return res.end("window.SILLA_CONFIG={url:'https://test.supabase.co',key:'sb_publishable_prueba'};");
 res.end(fs.readFileSync(path,'utf8').replace('https://fbvuhppnyacvgfjetvwn.supabase.co','https://test.supabase.co').replace('<title>Tennis','<title>'+version+' Tennis'));
});
async function mock(route){
 if(offline)return route.abort();
 const req=route.request(),id=req.headers().authorization?.split(' ')[1],user=players.get(id);
 const done=(json,status=200)=>route.fulfill({json,status,headers:{'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'*'}});
 if(req.method()==='OPTIONS')return done({});
 const {email,usuario,codigo,accion,args}=req.postDataJSON();
 if(req.url().includes('/seguridad')){
   const b=req.postDataJSON();
   if(accion==='estado')return done({correo:vinculado?'prueba@gmail.com':null});
   if(accion==='vincular')return done({ok:true});
   if(accion==='verificar'){vinculado=true;return done({ok:true});}
   if(accion==='guardar'){cambios++;return done({ok:true,usuario:b.usuario||'admin'});}
   if(accion==='cambiar'||accion==='recuperar')return done({ok:true});
   return done({error:'invalido'});
 }
 if(accion==='solicitar'){
   invites.set(args.usuario,{id:args.usuario,nombre:args.nombre,usuario:args.usuario,codigo:args.codigo,estado:'Pendiente',vence:new Date()});
   return done(invites.get(args.usuario));
 }
 if(accion==='consultar')return done([...invites.values()].find(i=>i.codigo===args.codigo)||{error:'vencida'});
 if(req.url().includes('/activar')){
   const s=invites.get(usuario);
   if(!s||s.codigo!==codigo||s.estado!=='Aprobada')return done({},403);
   players.set(usuario,player(usuario));invites.delete(usuario);return done({ok:true});
 }
 if(req.url().includes('/logout'))return done({});
 if(req.url().includes('/auth/')){
  const name=email.split('@')[0];
  if(!players.has(name))return done({},400);
  return done({access_token:name,refresh_token:'t',expires_at:Math.floor(Date.now()/1000)+3600});
 }
 if(!user||user.blocked)return done({error:'denegado'});
 if(accion==='abrir'||accion==='estado')return done(user);
 if(accion==='guardar'){
  if(user.revision!==args.revision)return done({error:'conflicto'});
  user.datos=args.datos;user.revision++;user.ultima=args.operacion;return done(user);
 }
 if(!user.admin)return done({error:'prohibido'});
 if(['aprobar','rechazar'].includes(accion)){invites.get(args.id).estado=accion==='aprobar'?'Aprobada':'Rechazada';return done({ok:true});}
 if(accion==='lista')return done({items:[...invites.values(),...[...players.values()].filter(p=>!p.admin).map(p=>({...p,estado:p.blocked?'Bloqueado':'Activo'}))]});
 if(accion==='eliminar'){assert.equal(args.confirmacion,players.get(args.id).usuario);players.delete(args.id);}
 else players.get(args.id).blocked=accion==='bloquear';
 return done({ok:true});
}
(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port+'/';
 const browser=await chromium.launch({executablePath:process.env.CHROME,headless:true});
 try{
  const ctx=await browser.newContext({viewport:{width:360,height:780}});
  await ctx.route('https://test.supabase.co/**',mock);
  const p=await ctx.newPage();p.setDefaultTimeout(6500);
  p.on('pageerror',e=>{errors.push(e.message);console.log(e.stack);});
  p.on('dialog',d=>d.accept(d.type()==='prompt'?'uno1':''));
  const click=s=>p.locator(s).first().click(),wait=s=>p.locator(s).first().waitFor();
  const login=async(name)=>{

   await p.fill('#accountUser',name);await p.fill('#accountPass','contraseña-prueba');await click('#enter');
  };
  const exit=async()=>{await click('#openPanel');await click('#signOut');await wait('#enter');};
  const noOverflow=async()=>assert.ok(await p.evaluate(()=>document.body.scrollWidth<=innerWidth));
  await p.goto(origin);await wait('#enter');await noOverflow();
  const snapshot=async(name)=>{if(process.env.CAPTURAR)await p.screenshot({path:'../'+name+'.png'});};
  await snapshot('login');
  await click('#forgot');await wait('#recoverForm');await noOverflow();
  await p.fill('#recoveryEmail','prueba@example.org');await click('#sendRecovery');
  await wait('#accessMsg:has-text("válida de Gmail")');
  await p.fill('#recoveryEmail','prueba@gmail.com');await click('#sendRecovery');
  await wait('#accessMsg:has-text("Si ese Gmail")');await snapshot('solicitud');await click('#switchMode');
  const mail=await ctx.newPage();
  mail.setDefaultTimeout(5000);
  const openMail=async kind=>{
    await mail.goto('about:blank');await mail.goto(origin+'seguridad.html#'+kind+'='+'a'.repeat(64));await mail.waitForSelector('#confirm');
    assert.equal(mail.url(),origin+'seguridad.html');
  };
  await openMail('recuperar');await mail.fill('#newPass','password-prueba');
  await mail.fill('#repeatPass','otra');await mail.click('#confirm');
  await mail.waitForSelector('#finishNote:has-text("no coinciden")');assert.equal(cambios,0);
  await mail.fill('#repeatPass','password-prueba');await mail.click('#confirm');
  await mail.waitForSelector('#heading:has-text("Cambios guardados")');assert.equal(cambios,1);
  await mail.goto('about:blank');await mail.goto(origin+'seguridad.html#recuperar=mal');await mail.waitForSelector('#heading:has-text("no disponible")');
  await login('dos2');await wait('#quickRival');await click('#openPanel');await click('#securityBox summary');
  await wait('#bindPass');await p.fill('#bindEmail','prueba@gmail.com');await p.fill('#bindPass','password-prueba');
  await click('#bindSend');await wait('#mailNote:has-text("Enlace enviado")');await noOverflow();
  assert.equal(await p.inputValue('#bindPass'),'');await openMail('vincular');assert.ok(!vinculado);
  await mail.click('#confirm');await mail.waitForSelector('#heading:has-text("Gmail verificado")');
  await click('#refreshMail');await wait('#changeLogin');await snapshot('configurar');
  await click('#changeLogin');await wait('#mailNote:has-text("Enlace enviado")');
  await openMail('cambiar');await mail.fill('#newAlias','usuario2');await mail.click('#confirm');
  await mail.waitForSelector('#purpose:has-text("usuario2")');assert.equal(cambios,2);
  await mail.close();await click('#signOut');await wait('#enter');
  console.log('OK · Gmail, recuperación, cambio de usuario, limpieza de enlace y errores');

  await p.evaluate(()=>localStorage.setItem('sillacoach-completa-v1',JSON.stringify({version:2,next:1,history:[],active:null,rivals:[{id:'old',name:'Antiguo'}]})));
  await login('admin');await wait('#importLegacy');await click('#importLegacy');await wait('#quickRival');
  assert.equal(players.get('admin').datos.rivals[0].name,'Antiguo');

  await exit();
  await click('#switchMode');await p.fill('#accountUser','uno1');await p.fill('#accountName','Jugador de prueba');
  await click('#enter');await wait('#accessMsg:has-text("pendiente de aprobación")');
  await login('admin');await click('#openPanel');await wait('#members button:has-text("Aprobar")');await snapshot('panel');await click('#members button:has-text("Aprobar")');await wait('#members small:has-text("Aprobada")');
  await click('#dismissPanel');await exit();
  await click('#tracking summary');await click('#lookUp');await wait('#accessTitle:has-text("Solicitud aprobada")');
  await p.fill('#accountPass','clave-de-prueba');await click('#enter');
  await wait('#quickRival');assert.equal(await p.locator('#rivalSelect option').count(),1);
  await click('#openPanel');assert.ok(await p.isHidden('#ownerTools'));assert.ok(await p.isHidden('#legacy'));await click('#dismissPanel');
  await click('#quickRival');await p.fill('#rivalForm [name=name]','Nuevo');await click('#rivalForm .primary');await click('#setupForm .primary');
  await click('#meUp');await wait('#syncMsg:has-text("Sincronizado")');await noOverflow();
  assert.equal(players.get('uno1').datos.active.sets[0].me,1);
  const mark=(name,value)=>click('[data-read="'+name+'"][data-value="'+value+'"]');
  const synced=()=>p.waitForFunction(()=>document.getElementById('syncMsg').textContent.includes('Sincronizado'));
  await click('#rest');await wait('#bench');await noOverflow();
  assert.equal(await p.textContent('#benchPhase'),'Descanso');
  await mark('rev','short');await wait('#gamePlan:has-text("espera la corta")');
  await mark('rev','hit');await wait('#gamePlan:has-text("derecha")');
  assert.equal(await p.evaluate(()=>active().observations.length),1);
  await click('#undoRead');await wait('#gamePlan:has-text("espera la corta")');
  await click('#iReturn');await wait('#planStart:has-text("Resta")');
  await click('[data-page=play]');await mark('serve','strong');await wait('#planStart:has-text("Bloquea")');
  await click('[data-page=self]');await mark('fatigue','3');await wait('#planWhy:has-text("Fatiga")');
  await mark('fatigue','3');await click('[data-page=rule]');assert.equal(await p.locator('.risk-row').count(),5);
  await click('[data-page=rival]');
  for(const [width,height] of [[320,640],[360,780],[390,844],[412,815]]){
    await p.setViewportSize({width,height});await noOverflow();
    assert.ok(await p.evaluate(()=>[...document.querySelectorAll('[data-read]')].every(b=>b.offsetHeight>=44)));
    await snapshot('descanso-'+width);
  }
  await p.setViewportSize({width:360,height:780});
  await synced();await p.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await p.reload();await wait('#bench');
  await wait('[data-read=rev][data-value=short][aria-pressed=true]');
  assert.equal(await p.getAttribute('#iReturn','aria-pressed'),'true');
  await click('#returnToPlay');await wait('#meUp');await synced();
  assert.equal(players.get('uno1').datos.active.observations.length,1);
  assert.equal(players.get('uno1').datos.active.restStarted,null);
  console.log('OK · Descanso, correcciones, saque, tácticas, sensaciones, tamaños móviles y reanudación');
  offline=true;await click('#rivalUp');await wait('#syncMsg:has-text("pendientes")');offline=false;await click('#syncMsg');await wait('#syncMsg:has-text("Sincronizado")');
  assert.equal(players.get('uno1').datos.active.sets[0].rival,1);
  console.log('OK · Migración, solicitud y aprobación, rival, marcador, pérdida de red y sincronización');
  await p.evaluate(async()=>{await navigator.serviceWorker.ready;});
  await p.reload();await wait('#meUp');assert.equal(await p.title(),'1 Tennis SillaCoach');
  version=2;broken=true;await p.reload();await wait('#meUp');assert.equal(await p.title(),'1 Tennis SillaCoach');broken=false;
  await p.evaluate(()=>navigator.serviceWorker.controller.postMessage('revisar'));
  await wait('#upgrade');assert.equal(await p.title(),'1 Tennis SillaCoach');await click('#upgrade');assert.equal(await p.title(),'1 Tennis SillaCoach');
  await p.reload();await wait('#meUp');assert.equal(await p.title(),'2 Tennis SillaCoach');
  assert.equal(await p.textContent('#me'),'1');
  console.log('OK · Actualización incompleta descartada, aviso en partido, nueva versión al reabrir');
  offline=true;await click('#next');await wait('#bench');await mark('rev','float');await wait('#planPace:has-text("Patrón repetido")');
  await wait('#planWhy:has-text("2 indicios")');await wait('#iServe[aria-pressed=true]');
  await click('#returnToPlay');await wait('#syncMsg:has-text("pendientes")');
  offline=false;await click('#syncMsg');await wait('#syncMsg:has-text("Sincronizado")');
  assert.equal(players.get('uno1').datos.active.observations.length,2);
  await click('#undo');await wait('#next');await click('#next');
  await wait('#iReturn[aria-pressed=true]');await wait('#planPace:has-text("Primer indicio")');
  assert.equal(await p.evaluate(()=>active().observations.length),1);
  await click('#returnToPlay');
  for(let i=0;i<5;i++)await click('#meUp');
  await click('#confirmSet');await wait('#setEvolution');await click('#rest');await wait('#bench');
  assert.equal(await p.evaluate(()=>active().restDuration),120000);
  await p.evaluate(()=>tick(active().restEnd+1));await wait('#marker');
  assert.equal(await p.evaluate(()=>active().restStarted),null);
  await click('#next');await click('[data-page=self]');await click('#optional summary');
  await p.selectOption('#extraShot [name=shot]','Paralelo');
  await p.selectOption('#extraShot [name=quality]','Fallando');await wait('#planClose:has-text("líneas")');
  await click('#returnToPlay');
  for(let i=0;i<6;i++)await click('#meUp');
  await click('#confirmSet');await wait('#finish:has-text("CONFIRMAR RESULTADO")');
  await click('#finish');await click('#closeForm .primary');
  await wait('#reportBody:has-text("Entrenamiento semanal")');await snapshot('resumen-cancha');
  await wait('#reportBody:has-text("Lecturas y plan de juego")');await click('#consultCoach');await wait('#coachText');
  const prompt=await p.inputValue('#coachText');assert.match(prompt,/courtReadings/);assert.match(prompt,/Alta a su revés/);assert.doesNotMatch(prompt,/Nuevo|uno1|Jugador de prueba/);
  await click('#tabMatch');await wait('#quickRival');await synced();
  console.log('OK · Observaciones sin red, deshacer, descanso entre sets, fin automático, informe y consulta sin nombres');
  await exit();await click('#switchMode');await p.fill('#accountUser','otros');await p.fill('#accountName','Otra solicitud');
  await click('#enter');await wait('#accessMsg:has-text("pendiente de aprobación")');
  await login('admin');await click('#openPanel');await click('#members button:has-text("Rechazar")');await wait('#panelMsg:has-text("Cambio guardado")');
  await click('#dismissPanel');await exit();await click('#tracking summary');await click('#lookUp');await wait('#accessMsg:has-text("rechazada")');
  await login('dos2');await wait('#quickRival');assert.equal(await p.locator('#rivalSelect option').count(),1);
  await click('#tabHistory');await wait('#historyScreen');await noOverflow();
  players.get('dos2').revision++;await click('#syncMsg');await wait('#getRemote');await click('#getRemote');await wait('#quickRival');
  await exit();await login('admin');await wait('#quickRival');await click('#openPanel');
  const member='#members article:has-text("uno1") ';
  await click(member+'button:has-text("Bloquear")');await wait(member+'button:has-text("Desbloquear")');
  await click('#dismissPanel');await exit();await login('uno1');await wait('#accessMsg:has-text("suspendió")');
  await login('admin');await click('#openPanel');
  await click(member+'button:has-text("Desbloquear")');await click(member+'button:has-text("Bloquear")');await wait(member+'button:has-text("Desbloquear")');
  await click(member+'button:has-text("Eliminar")');await wait('#panelMsg:has-text("eliminada")');
  assert.ok(!players.has('uno1'));assert.ok(players.has('dos2'));assert.deepEqual(errors,[]);
  console.log('OK · Rechazo, aislamiento de interfaz, conflicto, bloqueo, reactivación y eliminación');
 }finally{await browser.close();}
})().catch(err=>{console.error(err);process.exitCode=1;}).finally(()=>server.close());

'use strict';
(() => {
  const $ = id => document.getElementById(id);
  const cfg = window.SILLA_CONFIG;
  const configured = /^https:\/\/[a-z0-9-]+\.supabase\.co$/.test(cfg.url) && /^sb_publishable_[\w-]+$/.test(cfg.key);
  const root = 'silla38:' + location.pathname.replace(/(?:index|acceso)\.html$/, '') + ':' + cfg.url + ':';
  const sessionKey = root + 'sesion';
  const legacyKey = 'sillacoach-completa-v1';
  let session, refreshing, current, draftKey, local, revision, pending, posting, checking, retry, stopped=false;
  let mode='login', conflict=false, updateReady=false, booted=false, releaseLock;
  const blank = () => ({version:2,history:[],rivals:[],active:null,next:1});
  const explain = {
    ocupado_usuario:'Ese usuario no está disponible. Si ya solicitaste acceso, consulta tu solicitud.',
    vencida:'Solicitud vencida, ya utilizada o código incorrecto.',limite:'Hay muchas solicitudes. Reintenta más tarde.',
    ausente:'La solicitud o cuenta cambió. Actualiza la lista.',
    prohibido:'Acción reservada al administrador.', denegado:'La sesión terminó o el administrador suspendió tu acceso.',
    invalido:'Revisa los datos o su tamaño. Descarga una copia antes de continuar.',
    red:'No se pudo conectar. Comprueba tu conexión y reintenta.',
    sesion:'Vuelve a iniciar sesión.', base:'El servidor no pudo completar la operación. Revisa la configuración.',
    conflicto:'Hay una versión distinta en otro dispositivo.', ocupado:'Esta cuenta está abierta en otra pestaña. Ciérrala antes de reintentar.',
    correo:'Ingresa una dirección válida de Gmail, sin espacios ni alias con +.',
    sin_correo:'Primero verifica tu Gmail en Configuración.',
    actual:'Revisa tu contraseña actual e inténtalo de nuevo.',
    envio:'El envío de correos aún no está disponible. Intenta más tarde o avisa al administrador.',
    servicio:'No se pudo completar la operación. Vuelve a intentarlo.',
    local:'No se pudo abrir el borrador local. Conserva los datos del navegador.'
  };
  function failure(key){return Object.assign(new Error(explain[key]||explain.base),{key});}
  function sync(msg,warn=false){
    $('syncMsg').textContent=msg;
    $('syncMsg').classList.toggle('attention',warn);
  }
  function download(record,tag){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)],{type:'application/json'}));
    a.download='SillaCoach-'+tag+'-'+new Date().toISOString().slice(0,10)+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  async function post(path,body,bearer){
    let response;
    try{
      response=await fetch(cfg.url+path,{method:'POST',cache:'no-store',credentials:'omit',
        signal:AbortSignal.timeout(18000),
        headers:{'Content-Type':'application/json',apikey:cfg.key,...(bearer?{Authorization:'Bearer '+bearer}:{})},
        keepalive:path.includes('/logout'),body:JSON.stringify(body)});
    }catch{throw failure('red');}
    if(response.status===401)throw failure('sesion');
    if(!response.ok)throw failure(response.status>=502?'red':'base');
    return response.status===204?null:response.json();
  }
  function remember(s){
    if(stopped)return;
    session={access_token:s.access_token,refresh_token:s.refresh_token,expires_at:s.expires_at};
    sessionStorage.setItem(sessionKey,JSON.stringify(session));
  }
  async function refresh(){
    if(!refreshing)refreshing=post('/auth/v1/token?grant_type=refresh_token',{refresh_token:session.refresh_token})
      .then(remember).catch(e=>{throw e.key==='red'?e:failure('sesion');}).finally(()=>{refreshing=null;});
    await refreshing;
  }
  function stop(message){
    if(stopped)return;
    stopped=true;clearTimeout(retry);sessionStorage.removeItem(sessionKey);
    releaseLock?.();
    sessionStorage.setItem(root+'aviso',message);
    location.reload();
  }
  async function rpc(accion,args={}){
    try{
      if(!session||stopped)throw failure('sesion');
      if(session.expires_at*1000<Date.now()+45000)await refresh();
      const run=()=>post('/rest/v1/rpc/sillacoach',{accion,args},session.access_token);
      let result;
      try{result=await run();}catch(e){if(e.key!=='sesion')throw e;await refresh();result=await run();}
      if(stopped)throw failure('sesion');
      if(result?.error)throw failure(result.error);
      return result;
    }catch(e){
      if(['denegado','sesion'].includes(e.key))stop(e.message);
      throw e;
    }
  }
  function showLogin(msg=''){
    $('authBox').hidden=false;$('accessMsg').textContent=msg;
    $('retryLogin').hidden=true;$('cancelLogin').hidden=true;
  }
  const ticketKey=root+'solicitud';
  function modeForm(next){
    mode=next;
    const recover=mode==='recover';
    $('sign').hidden=recover;$('forgot').hidden=mode!=='login';
    $('recoverForm').hidden=!recover;
    $('accountUser').disabled=recover;
    const signup=mode==='request',activate=mode==='activate';
    $('accountName').required=signup;$('nameGroup').hidden=!signup;
    $('accountPass').required=!signup;$('passGroup').hidden=signup;
    $('accountPass').autocomplete=activate?'new-password':'current-password';
    $('accountPass').minLength=activate?12:1;$('accountPass').value='';
    $('accountUser').readOnly=activate;
    $('accessTitle').textContent=signup?'Solicitar acceso':activate?'Solicitud aprobada':'Entrar a la cancha';
    $('accessHint').textContent=signup?'El administrador revisará tu nombre y usuario. Al aprobarte podrás crear tu contraseña.':activate?'Crea una contraseña de al menos 12 caracteres para activar tu cuenta.':'Accede a tus partidos, rivales y estadísticas.';
    $('enter').textContent=signup?'Enviar solicitud':activate?'Activar mi cuenta':'Iniciar sesión';
    $('switchMode').textContent=next==='login'?'Solicitar acceso':'Volver al inicio de sesión';
    if(recover){
      $('accessTitle').textContent='Recuperar contraseña';
      $('accessHint').textContent='Escribe el Gmail que verificaste en Cuenta → Configuración. El enlace dura 20 minutos.';
      $('recoveryEmail').focus();
    }
    $('tracking').hidden=next!=='login';$('tracking').open=false;$('accessMsg').textContent='';
  }
  $('switchMode').onclick=()=>modeForm(mode==='login'?'request':'login');
  $('forgot').onclick=()=>modeForm('recover');
  const normalizeMail=input=>{
    const correo=input.value.trim().toLowerCase();
    if(!/^[a-z0-9](?:[a-z0-9]|\.(?=[a-z0-9])){0,63}@gmail\.com$/.test(correo))throw failure('correo');
    return correo;
  };
  async function security(accion,datos={}){
    const auth=accion!=='recuperar';
    if(auth&&session.expires_at*1000<Date.now()+60000)await refresh();
    const r=await post('/functions/v1/seguridad',{accion,...datos},auth?session.access_token:null);
    if(r.error==='limite')throw Error('Espera un minuto para reenviar. Hay un límite diario de solicitudes.');
    if(r.error)throw failure(r.error);
    return r;
  }
  $('recoverForm').onsubmit=async e=>{
    e.preventDefault();
    $('sendRecovery').disabled=$('switchMode').disabled=true;
    $('accessMsg').textContent='Solicitando enlace…';
    try{
      await security('recuperar',{correo:normalizeMail($('recoveryEmail'))});
      $('recoverForm').reset();
      $('accessMsg').textContent='Si ese Gmail está verificado y la cuenta está activa, recibirás un enlace. Revisa también Spam. Si no llega, espera un minuto antes de reintentar.';
    }catch(err){$('accessMsg').textContent=err.message;}
    finally{$('sendRecovery').disabled=$('switchMode').disabled=false;}
  };
  const mailNote=(msg,done=false)=>{
    $('mailNote').textContent=msg;$('mailNote').classList.toggle('done',done);
  };
  async function mailStatus(){
    $('refreshMail').disabled=true;
    $('bindForm').hidden=$('changeLogin').hidden=true;
    $('mailStatus').textContent='Consultando tu cuenta…';mailNote('');
    try{
      const {correo,configurado}=await security('estado');
      if(configurado===false){
        $('mailStatus').textContent=current.admin?'Falta activar el envío de correos en Supabase. Guarda BREVO_API_KEY en Edge Functions → Secrets y vuelve a comprobar.':'El envío de Gmail está pendiente de activación por el administrador.';
        $('refreshMail').textContent='Volver a comprobar';return;
      }
      $('mailStatus').textContent=correo?'Gmail verificado · '+correo+'. Te enviaremos un enlace para cambiar uno o ambos datos.':
        'Vincula tu Gmail para recuperar la contraseña y cambiar tus datos de acceso. Confirma el enlace solo si reconoces tu usuario.';
      $('bindForm').hidden=!!correo;$('changeLogin').hidden=!correo;
      $('refreshMail').textContent=correo?'Actualizar estado':'Ya confirmé mi Gmail';
    }catch(e){$('mailStatus').textContent=e.message;$('refreshMail').textContent='Reintentar';}
    finally{$('refreshMail').disabled=false;}
  }
  $('securityBox').ontoggle=()=>{
    if($('securityBox').open)void mailStatus();
    else $('bindPass').value='';
  };
  $('myPanel').addEventListener('close',()=>{$('securityBox').open=false;$('bindForm').reset();mailNote('');});
  $('refreshMail').onclick=mailStatus;
  async function sendSecurity(bind){
    $('bindSend').disabled=$('changeLogin').disabled=$('refreshMail').disabled=true;
    mailNote('Solicitando enlace…');
    try{
      if(bind)await security('vincular',{correo:normalizeMail($('bindEmail')),actual:$('bindPass').value});
      else{
        if(pending||posting||conflict||local?.active)throw Error('Finaliza el partido y sincroniza los cambios antes de actualizar tus credenciales.');
        await security('cambiar');
      }
      mailNote('Enlace enviado. Revisa tu Gmail y la carpeta Spam. Tienes 20 minutos. '+(bind?'Confirma el enlace y pulsa «Ya confirmé mi Gmail».':'Al guardar el cambio tendrás que volver a iniciar sesión.'),true);
    }catch(e){mailNote(e.message);}
    finally{
      $('bindPass').value='';
      $('bindSend').disabled=$('changeLogin').disabled=$('refreshMail').disabled=false;
    }
  }
  $('bindForm').onsubmit=e=>{e.preventDefault();void sendSecurity(true);};
  $('changeLogin').onclick=()=>sendSecurity(false);
  async function track(accion,args){
    const r=await post('/rest/v1/rpc/silla_solicitud',{accion,args});
    if(r.error)throw failure(r.error);
    $('accountUser').value=r.usuario;
    if(r.estado==='Aprobada'){
      localStorage.setItem(ticketKey,args.codigo);$('ticket').value=args.codigo;
      modeForm('activate');$('accountPass').focus();return;
    }
    modeForm('login');
    if(r.estado==='Rechazada'){
      localStorage.removeItem(ticketKey);$('ticket').value='';
      showLogin('Solicitud rechazada por el administrador.');return;
    }
    localStorage.setItem(ticketKey,args.codigo);$('ticket').value=args.codigo;
    $('tracking').open=true;
    showLogin('Solicitud N.º '+r.numero+' pendiente de aprobación hasta el '+new Date(r.vence).toLocaleDateString('es-CL')+'. Guarda el código privado que aparece arriba. Vuelve aquí y pulsa «Ver estado».');
  }
  $('lookUp').onclick=async()=>{
    $('lookUp').disabled=true;
    try{await track('consultar',{codigo:$('ticket').value.trim()});}
    catch(e){showLogin(e.message);}finally{$('lookUp').disabled=false;}
  };
  $('sign').onsubmit=async e=>{
    e.preventDefault();
    const usuario=$('accountUser').value.trim().toLowerCase(),password=$('accountPass').value;
    $('enter').disabled=$('switchMode').disabled=true;$('accessMsg').textContent='Validando…';
    try{
      if(mode==='request'){
        if(localStorage.getItem(ticketKey)&&!confirm('¿Crear otra solicitud? Guarda antes tu código anterior para poder consultarla.')){showLogin();return;}
        await track('solicitar',{usuario,nombre:$('accountName').value.trim(),codigo:crypto.randomUUID().replaceAll('-','')});
        return;
      }
      if(mode==='activate'){
        if(new TextEncoder().encode(password).length>72){showLogin('La contraseña supera los 72 bytes. Elige una más corta.');return;}
        await post('/functions/v1/activar',{usuario,password,codigo:$('ticket').value.trim()});
        localStorage.removeItem(ticketKey);$('ticket').value='';modeForm('login');
      }
      const result=await post('/auth/v1/token?grant_type=password',{email:usuario+'@jugadores.invalid',password});
      remember(result);$('sign').reset();await boot();
    }catch(e){
      if(!stopped)showLogin(e.key==='red'||mode==='request'?e.message:mode==='activate'?'La activación falló. Verifica tu solicitud. Si ya creaste tu contraseña, intenta iniciar sesión.':'Revisa tu usuario y contraseña o consulta al administrador.');
    }finally{if(!stopped)$('enter').disabled=$('switchMode').disabled=false;}
  };
  async function logout(){
    if(pending&&!confirm('Hay cambios pendientes en este dispositivo. Volverán a sincronizarse al iniciar sesión con esta cuenta. ¿Salir?'))return;
    const token=session?.access_token;
    if(token)void post('/auth/v1/logout?scope=local',{},token).catch(()=>{});
    stop('Sesión cerrada en este dispositivo.');
  }
  $('signOut').onclick=$('cancelLogin').onclick=logout;
  $('retryLogin').onclick=()=>location.reload();

  function showConflict(){
    conflict=true;clearTimeout(retry);
    sync('Hay cambios en otro dispositivo. Toca aquí para descargar tu copia.',true);
    $('getRemote').hidden=false;
  }
  $('getRemote').onclick=()=>{
    if(!confirm('Se descargará tu copia local y se abrirán los datos del servidor. Tus cambios pendientes dejarán de sincronizarse. ¿Continuar?'))return;
    download(local,'copia-local');localStorage.removeItem(draftKey);location.reload();
  };
  function persist(){
    localStorage.setItem(draftKey,JSON.stringify(pending));
  }
  function save(data){
    if(stopped)return false;
    const record=JSON.parse(JSON.stringify(data));
    const before=pending;
    pending={revision,operacion:crypto.randomUUID(),datos:record,previa:posting?.operacion||pending?.previa};
    try{persist();}catch{
      pending=before;sync('Sin espacio para guardar. Descarga un respaldo en Cuenta.',true);return false;
    }
    local=record;
    if(conflict)return true;
    sync('Guardado en este dispositivo · Sincronizando…',true);
    clearTimeout(retry);retry=setTimeout(flush,550);
    return true;
  }
  async function flush(){
    if(stopped||posting||!pending||conflict)return;
    posting=pending;
    let again=false;
    try{
      const result=await rpc('guardar',posting);
      revision=result.revision;
      if(pending.operacion===posting.operacion){
        localStorage.removeItem(draftKey);pending=null;sync('✓ Sincronizado');
      }else{
        pending.revision=revision;delete pending.previa;persist();again=true;
      }
    }catch(e){
      if(stopped)return;
      if(e.key==='conflicto'&&posting.previa){
        try{
          const remote=await rpc('estado');
          if(remote.ultima===posting.previa){
            revision=remote.revision;pending.revision=revision;delete pending.previa;persist();again=true;return;
          }
        }catch{if(stopped)return;}
      }
      if(e.key==='conflicto')showConflict();
      else if(e.key==='invalido')sync(e.message,true);
      else{sync('Cambios locales pendientes · Reintentar',true);clearTimeout(retry);retry=setTimeout(flush,15000);}
    }finally{posting=null;if(again)void flush();}
  }
  async function check(){
    if(checking||!booted||stopped||document.hidden)return;
    checking=true;
    try{
      const status=await rpc('estado');
      if(status.id!==current.id){stop('Cambió la sesión.');return;}
      if(posting||conflict)return;
      if(status.revision>revision){
        if(pending&&pending.previa&&pending.previa===status.ultima){
          revision=status.revision;pending.revision=revision;delete pending.previa;persist();
        }else if(!pending||pending.operacion!==status.ultima){showConflict();return;}
      }
      if(pending)await flush();else sync('✓ Sincronizado');
    }catch{if(!stopped&&!conflict)sync('Sin conexión al servidor · Reintentar',true);}
    finally{checking=false;}
  }
  $('syncMsg').onclick=()=>conflict?download(local,'copia-local'):check();
  window.addEventListener('online',check);
  window.addEventListener('offline',()=>{if(booted&&!stopped)sync('Sin conexión · Guardado local',true);});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){if(pending)void flush();}else void check();});
  window.addEventListener('pageshow',e=>{if(e.persisted)location.reload();});
  function readLegacy(){
    const data=JSON.parse(localStorage.getItem(legacyKey));
    return data&&Array.isArray(data.history)?data:null;
  }
  function migration(){
    $('legacy').hidden=true;
    if(!current.admin||revision!==0||pending||conflict)return;
    let old;
    try{old=readLegacy();}catch{$('panelMsg').textContent='No se pudo leer el original de este navegador.';return;}
    if(!old)return;
    $('legacy').hidden=false;
    $('legacyTotals').textContent=old.history.length+' partidos y '+(old.rivals?.length||0)+' rivales'+(old.active?' • Hay un partido en curso.':'.');
    $('exportLegacy').onclick=()=>download(old,'original');
    $('importLegacy').onclick=async()=>{
      if(revision!==0||pending||conflict||!confirm('¿Copiar este perfil, partidos y rivales a '+current.usuario+'?'))return;
      const migrated=SillaScore.migrate({...old,history:[...old.history]});
      if(!save(migrated))return;
      $('importLegacy').disabled=true;
      await flush();if(!stopped)location.reload();
    };
  }

  function notice(msg){if(!stopped)$('panelMsg').textContent=msg;}
  function action(text,run,danger=false){
    const b=document.createElement('button');b.type='button';b.textContent=text;
    if(danger)b.className='danger';
    b.onclick=async()=>{
      b.disabled=true;notice('');
      try{await run();}catch(e){notice(e.message);}finally{b.disabled=false;}
    };return b;
  }
  async function list(){
    const {items}=await rpc('lista');
    const target=$('members');target.replaceChildren();
    $('openPanel').textContent=items.some(i=>i.estado==='Pendiente')?'Cuenta •':'Cuenta';
    $('memberCount').textContent=['Pendiente','Activo','Bloqueado'].map(state=>{
      const n=items.filter(i=>i.estado===state).length;
      return n+' '+state.toLowerCase()+(n===1?'':'s');
    }).join(' · ');
    if(!items.length)target.textContent='Aún no hay solicitudes.';
    for(const item of items){
      const row=document.createElement('article'),email=document.createElement('p'),status=document.createElement('small'),controls=document.createElement('div');
      controls.className='row';row.dataset.state=item.estado;email.textContent=item.nombre+' · @'+item.usuario;
      status.textContent=item.estado+(item.vence?' · N.º '+item.id.slice(0,8)+' · Hasta '+new Date(item.vence).toLocaleString('es-CL'):'');
      if(item.estado==='Bloqueado')status.className='warn';
      const change=async (kind,question)=>{
        if(!confirm(question+' '+item.usuario+'?'))return;
        await rpc(kind,{id:item.id});await list();notice('Cambio guardado.');
      };
      if(item.vence){
        if(item.estado==='Pendiente')controls.append(action('Aprobar',()=>change('aprobar','¿Aprobar la solicitud de')));
        controls.append(action(item.estado==='Pendiente'?'Rechazar':'Revocar',()=>change('rechazar','¿Denegar acceso a'),true));
      }
      else{
        controls.append(item.estado==='Activo'?action('Bloquear',()=>change('bloquear','¿Bloquear el acceso de')):action('Desbloquear',()=>change('desbloquear','¿Restituir el acceso de')));
        controls.append(action('Eliminar',async()=>{
          if(item.estado!=='Bloqueado'){notice('Primero bloquea la cuenta para evitar una eliminación accidental.');return;}
          const input=prompt('Se eliminarán definitivamente la cuenta, partidos, perfil y rivales del servidor. Para confirmar escribe '+item.usuario);
          if(input===null)return;
          if(input.trim().toLowerCase()!==item.usuario.toLowerCase()){notice('El usuario no coincide.');return;}
          await rpc('eliminar',{id:item.id,confirmacion:input.trim()});await list();notice('Cuenta eliminada.');
        },true));
      }
      row.append(status,email,controls);target.append(row);
    }
  }
  $('openPanel').onclick=()=>{
    notice('');$('myPanel').showModal();migration();
    if(current.admin)list().catch(e=>notice(e.message));
  };
  $('dismissPanel').onclick=()=>$('myPanel').close();
  $('refreshList').onclick=()=>list().catch(e=>notice(e.message));
  $('exportMine').onclick=()=>download(local,'respaldo');
  function script(file){
    return new Promise((resolve,reject)=>{
      const s=document.createElement('script');s.src='./'+file;s.onload=resolve;s.onerror=reject;document.head.append(s);
    });
  }
  async function lock(){
    if(!navigator.locks)return;
    await new Promise((resolve,reject)=>{
      navigator.locks.request(draftKey,{ifAvailable:true},held=>{
        if(!held){reject(failure('ocupado'));return;}
        return new Promise(done=>{releaseLock=done;resolve();});
      }).catch(reject);
    });
  }
  async function boot(){
    $('authBox').hidden=true;$('accessMsg').textContent='Abriendo tu historial…';
    try{
      current=await rpc('abrir');draftKey=root+'borrador:'+current.id;
      await lock();revision=current.revision;
      try{pending=JSON.parse(localStorage.getItem(draftKey));}catch{throw failure('local');}
      if(pending&&pending.operacion===current.ultima){pending=null;localStorage.removeItem(draftKey);}
      if(pending&&pending.revision!==revision){
        if(pending.previa&&pending.previa===current.ultima){pending.revision=revision;delete pending.previa;persist();}
        else showConflict();
      }
      local=pending?.datos||current.datos||blank();
      window.SillaAccount=Object.freeze({initial:()=>structuredClone(local),save});
      $('identityName').textContent=current.usuario+(current.admin?' · Administrador':' · Jugador');
      $('ownerTools').hidden=!current.admin;
      await script('partido.js');await script('mobile.js');
      $('access').hidden=true;$('tennis').hidden=false;booted=true;
      if(!conflict){if(pending)void flush();else sync('✓ Sincronizado');}
      migration();
      if(!$('legacy').hidden)$('openPanel').click();
      if(current.admin)void list().catch(()=>{});
      setInterval(check,45000);
    }catch(err){
      if(stopped)return;
      $('accessMsg').textContent=err.key?err.message:'No fue posible abrir tu cuenta. Reintenta sin borrar datos.';
      $('retryLogin').hidden=$('cancelLogin').hidden=false;
    }
  }

  // En una sesión en curso nunca se recarga la pantalla sin la acción del jugador.
  $('upgrade').onclick=()=>{
    if(pending||posting||conflict){alert('Sincroniza primero tus cambios.');return;}
    if(local?.active){alert('Termina el partido antes de actualizar.');return;}
    if(confirm('Se recargará la aplicación. Guarda antes cualquier formulario abierto. ¿Continuar?'))location.reload();
  };
  if('serviceWorker' in navigator&&!location.pathname.endsWith('/acceso.html')){
    navigator.serviceWorker.addEventListener('message',event=>{
      if(event.data==='actualizacion'&&!stopped){updateReady=true;$('updateBar').hidden=false;}
    });
    navigator.serviceWorker.register('./sw.js',{updateViaCache:'none'}).then(reg=>{
      const review=()=>{
        if(document.hidden||!navigator.onLine||updateReady)return;
        reg.update().catch(()=>{});reg.active?.postMessage('revisar');
      };
      document.addEventListener('visibilitychange',review);
      window.addEventListener('online',review);setInterval(review,300000);
    }).catch(()=>{});
  }
  if(!configured){
    $('accessMsg').textContent='Acceso aún no habilitado. Falta configurar el servidor de cuentas. Los datos anteriores siguen en este dispositivo.';
    return;
  }
  try{session=JSON.parse(sessionStorage.getItem(sessionKey));}catch{}
  if(session?.access_token)void boot();else{
    const message=sessionStorage.getItem(root+'aviso');sessionStorage.removeItem(root+'aviso');
    $('ticket').value=localStorage.getItem(ticketKey)||'';
    if(location.pathname.endsWith('/acceso.html')&&!message){
      if($('ticket').value)$('lookUp').click();else modeForm('request');
    }
    showLogin(message||($('ticket').value?'Tienes una solicitud guardada. Consulta el estado para activar tu cuenta.':''));
  }
})();

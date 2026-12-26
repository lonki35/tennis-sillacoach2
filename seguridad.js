'use strict';
(()=>{
  const $=id=>document.getElementById(id);
  const match=location.hash.match(/^#(vincular|recuperar|cambiar)=([0-9a-f]{64})$/);
  history.replaceState(null,'',location.pathname);
  const invalid=()=>{
    $('heading').textContent='Enlace no disponible';
    $('purpose').textContent='El enlace está incompleto, venció o ya se utilizó. Solicita uno nuevo desde la aplicación.';
    $('finish').hidden=true;
  };
  if(!match||window.top!==window.self){invalid();return;}
  const bind=match[1]==='vincular',reset=match[1]==='recuperar';
  $('heading').textContent=bind?'Confirma tu Gmail':reset?'Crea una contraseña':'Actualiza tu acceso';
  $('purpose').textContent=bind?'Confirma solo si solicitaste vincular este Gmail al usuario indicado en el correo.':
    reset?'Elige una nueva contraseña para volver a entrar con tu usuario.':'Completa solo lo que quieras cambiar. Al guardar se cerrarán las sesiones anteriores.';
  $('confirm').textContent=bind?'Confirmar mi Gmail':reset?'Guardar contraseña':'Guardar cambios';
  $('credentials').hidden=bind;$('aliasLine').hidden=reset;
  $('newPass').required=$('repeatPass').required=reset;
  $('finish').hidden=false;
  $('finish').onsubmit=async e=>{
    e.preventDefault();
    const note=$('finishNote');
    const password=bind?'':$('newPass').value;
    const usuario=bind||reset?'':$('newAlias').value.toLowerCase().trim();
    if(!bind){
      if(!password&&!usuario){note.textContent='Escribe el nuevo usuario o una nueva contraseña.';return;}
      if(password!==$('repeatPass').value){note.textContent='Las contraseñas no coinciden.';return;}
      if(new TextEncoder().encode(password).length>72){note.textContent='La contraseña supera 72 bytes. Usa una más corta.';return;}
    }
    $('confirm').disabled=true;note.textContent='Guardando…';
    const cfg=window.SILLA_CONFIG;
    try{
      const r=await fetch(cfg.url+'/functions/v1/seguridad',{method:'POST',cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',
        signal:AbortSignal.timeout(18000),headers:{'Content-Type':'application/json',apikey:cfg.key},
        body:JSON.stringify({accion:bind?'verificar':'guardar',token:match[2],password,usuario})});
      if(!r.ok)throw Error();
      const result=await r.json();
      if(result.error==='ocupado_usuario'){note.textContent='Ese usuario ya está ocupado. Prueba otro o déjalo en blanco.';return;}
      if(result.error==='invalido'){note.textContent='Revisa el usuario y la longitud de la contraseña.';return;}
      if(result.error==='vencido'){note.textContent='';invalid();return;}
      if(result.error==='ocupado'||result.error==='fallo_cambio'){
        note.textContent=bind?'No se pudo vincular ese Gmail. Comprueba si ya está asociado a otra cuenta.':'No se pudo completar el cambio. Solicita un nuevo enlace y elige una contraseña diferente.';
        $('finish').hidden=true;return;
      }
      if(!result.ok)throw Error();
      $('finish').reset();$('finish').hidden=true;note.textContent='';
      $('heading').textContent=bind?'Gmail verificado':'Cambios guardados';
      $('purpose').textContent=bind?'Regresa a Cuenta → Configuración y pulsa «Ya confirmé mi Gmail». Ya puedes recuperar tu contraseña.':
        'Inicia sesión con el usuario '+result.usuario+' y tu contraseña. Tu historial se conserva.';
      $('home').textContent=bind?'Volver a la aplicación':'Iniciar sesión';
    }catch{note.textContent='No se pudo confirmar el resultado. Comprueba tu conexión y vuelve a intentarlo.';}
    finally{$('confirm').disabled=false;}
  };
})();

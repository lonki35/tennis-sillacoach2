-- Solo para una base local vacía y desechable. Simula las tablas esenciales de Auth.
\set ON_ERROR_STOP on
create role service_role nologin;
create role anon nologin;
create role authenticated nologin;
create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(),email text,encrypted_password text,raw_app_meta_data jsonb);
create table auth.sessions(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users(id) on delete cascade,created_at timestamptz default clock_timestamp());
create function auth.uid() returns uuid language sql as $$ select current_setting('test.uid',true)::uuid $$;
create function auth.jwt() returns jsonb language sql as $$ select jsonb_build_object('session_id',current_setting('test.sid',true)) $$;
\ir instalar.sql
\ir seguridad.sql
do $$
declare
  propietario uuid;
  jugador uuid;
  sesion_admin uuid;
  sesion_jugador uuid;
  solicitud uuid;
  resultado jsonb;
  cambios jsonb;
  prueba text:=repeat('a',32);
  segunda text:=repeat('b',32);
  tercera text:=repeat('c',32);
begin
  assert not has_function_privilege('anon','public.silla_reservar(text,text)','execute');
  assert not has_function_privilege('authenticated','public.silla_reservar(text,text)','execute');
  assert not has_schema_privilege('anon','silla','usage');
  assert not has_table_privilege('authenticated','silla.datos','select');
  assert not has_function_privilege('anon','public.sillacoach(text,jsonb)','execute');
  assert has_function_privilege('anon','public.silla_solicitud(text,jsonb)','execute');
  assert has_function_privilege('authenticated','public.sillacoach(text,jsonb)','execute');
  assert not has_function_privilege('authenticated','silla.designar_titular(text,text)','execute');
  resultado:=public.silla_solicitud('solicitar',jsonb_build_object('usuario','prueba1','nombre','Administrador','codigo',prueba));
  assert (resultado->>'estado'='Pendiente');
  begin
    insert into auth.users(email,raw_app_meta_data) values('prueba1@jugadores.invalid',jsonb_build_object('alta_silla',prueba));
    raise exception 'La cuenta pendiente no debe entrar';
  exception when raise_exception then
    if sqlerrm<>'Alta no autorizada' then raise; end if;
  end;
  perform silla.designar_titular('prueba1',resultado->>'numero');
  insert into auth.users(email,id) values('prueba1@jugadores.invalid',public.silla_reservar('prueba1',prueba)) returning id into propietario;
  insert into auth.sessions(user_id) values(propietario) returning id into sesion_admin;
  perform set_config('test.uid',propietario::text,true),set_config('test.sid',sesion_admin::text,true);
  assert (public.sillacoach('abrir')->>'admin')::boolean;
  assert public.sillacoach('bloquear',jsonb_build_object('id',propietario))->>'error'='prohibido';
  perform public.silla_solicitud('solicitar',jsonb_build_object('usuario','prueba2','nombre','Jugador','codigo',segunda));
  select id into solicitud from silla.solicitudes where usuario='prueba2';
  assert public.sillacoach('aprobar',jsonb_build_object('id',solicitud))->>'ok'='true';
  assert public.silla_solicitud('consultar',jsonb_build_object('codigo',segunda))->>'estado'='Aprobada';
  insert into auth.users(email,id) values('prueba2@jugadores.invalid',public.silla_reservar('prueba2',segunda)) returning id into jugador;
  assert public.silla_solicitud('consultar',jsonb_build_object('codigo',segunda))->>'error'='vencida';
  perform public.silla_solicitud('solicitar',jsonb_build_object('usuario','prueba3','nombre','Otro','codigo',tercera));
  select id into solicitud from silla.solicitudes where usuario='prueba3';
  assert public.sillacoach('rechazar',jsonb_build_object('id',solicitud))->>'ok'='true';
  assert public.silla_solicitud('consultar',jsonb_build_object('codigo',tercera))->>'estado'='Rechazada';
  insert into auth.sessions(user_id) values(jugador) returning id into sesion_jugador;
  perform set_config('test.uid',jugador::text,true),set_config('test.sid',sesion_jugador::text,true);
  assert public.sillacoach('lista')->>'error'='prohibido';
  assert public.sillacoach('eliminar',jsonb_build_object('id',propietario))->>'error'='prohibido';
  cambios:=jsonb_build_object('revision',0,'operacion',gen_random_uuid(),'id',propietario,'datos','{"version":2,"history":[],"rivals":[{"name":"Ana"}]}'::jsonb);
  assert public.sillacoach('guardar',cambios)->>'revision'='1';
  assert public.sillacoach('guardar',cambios)->>'revision'='1';
  assert public.sillacoach('guardar',cambios||jsonb_build_object('operacion',gen_random_uuid()))->>'error'='conflicto';
  assert public.sillacoach('abrir')->'datos'->'rivals'->0->>'name'='Ana';
  perform set_config('test.uid',propietario::text,true),set_config('test.sid',sesion_admin::text,true);
  assert public.sillacoach('abrir',jsonb_build_object('id',jugador))->>'revision'='0';
  assert jsonb_array_length(public.sillacoach('lista')->'items')=1;
  assert public.sillacoach('bloquear',jsonb_build_object('id',jugador))->>'ok'='true';
  perform set_config('test.uid',jugador::text,true),set_config('test.sid',sesion_jugador::text,true);
  assert public.sillacoach('abrir')->>'error'='denegado';
  assert public.sillacoach('guardar',cambios)->>'error'='denegado';
  perform set_config('test.uid',propietario::text,true),set_config('test.sid',sesion_admin::text,true);
  assert public.sillacoach('desbloquear',jsonb_build_object('id',jugador))->>'ok'='true';
  assert public.sillacoach('eliminar',jsonb_build_object('id',jugador,'confirmacion','prueba2'))->>'error'='ausente';
  assert public.sillacoach('bloquear',jsonb_build_object('id',jugador))->>'ok'='true';
  assert public.sillacoach('eliminar',jsonb_build_object('id',jugador,'confirmacion','prueba2'))->>'ok'='true';
  assert not exists(select 1 from silla.datos where usuario=jugador);
  assert exists(select 1 from silla.datos where usuario=propietario);
end $$;

begin;

do $prueba$
declare
  u uuid; p text:=substr(replace(gen_random_uuid()::text,'-',''),1,16);
  q text:='test'||p;
  m text:=p||'@gmail.com';
  r jsonb;
  h text:=repeat('a',64);
  args jsonb;
begin
  assert not has_function_privilege('anon','public.silla_seguridad(text,jsonb)','execute');
  assert not has_function_privilege('authenticated','public.silla_seguridad(text,jsonb)','execute');
  assert has_function_privilege('service_role','public.silla_seguridad(text,jsonb)','execute');
  assert not has_table_privilege('authenticated','silla.correos','select');
  insert into silla.solicitudes(usuario,nombre,estado,huella) values(p,'Prueba efímera','Aprobada',sha256(convert_to(p,'UTF8'))) returning alta into u;
  insert into auth.users(id,email) values(u,p||'@jugadores.invalid');
  args:=jsonb_build_object('id',u,'correo',m,'huella',h);
  assert public.silla_seguridad('vincular',args)->>'correo'=m;
  assert public.silla_seguridad('recuperar',args) ? 'error';
  assert public.silla_seguridad('verificar',args)->>'ok'='true';
  assert public.silla_seguridad('verificar',args) ? 'error';
  assert public.silla_seguridad('estado',args)->>'correo'=m;
  assert public.silla_seguridad('recuperar',args)->>'error'='limite';
  update silla.enlaces set creado=now()-interval '2 minutes' where cuenta=u;
  args:=args||jsonb_build_object('huella',repeat('b',64));
  assert public.silla_seguridad('recuperar',args)->>'correo'=m;
  assert public.silla_seguridad('autorizar',args||jsonb_build_object('usuario',q)) ? 'error';
  update silla.enlaces set creado=now()-interval '21 minutes' where cuenta=u;
  assert public.silla_seguridad('autorizar',args||'{"clave":true}') ? 'error';
  args:=args||jsonb_build_object('huella',repeat('c',64));
  assert public.silla_seguridad('cambiar',args)->>'correo'=m;
  assert public.silla_seguridad('autorizar',args||jsonb_build_object('usuario',p))->>'error'='ocupado_usuario';
  assert public.silla_seguridad('autorizar',args||jsonb_build_object('usuario',q,'clave',true))->>'id'=u::text;
  assert public.silla_seguridad('autorizar',args||'{"clave":true}') ? 'error';
  update auth.users set email=q||'@jugadores.invalid',encrypted_password='simulacion' where id=u;
  assert exists(select from silla.cuentas where id=u and usuario=q and corte is not null);
  assert not exists(select from silla.permisos where cuenta=u);
  assert exists(select from silla.datos where usuario=u);
  begin
    update auth.users set email=p||'@jugadores.invalid' where id=u;
    raise exception 'Fallo del control de cambios';
  exception when raise_exception then
    if sqlerrm<>'Cambio no autorizado' then raise; end if;
  end;
  update silla.cuentas set bloqueada=true where id=u;
  assert public.silla_seguridad('recuperar',args) ? 'error';
end $prueba$;

rollback;

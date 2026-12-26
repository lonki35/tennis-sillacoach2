-- Ejecutar una sola vez después de instalar.sql. No modifica partidos ni cuentas.
begin;
create table silla.correos (
  cuenta uuid primary key references silla.cuentas(id) on delete cascade,
  correo text unique not null,
  verificado timestamptz not null default now()
);
create table silla.enlaces (
  huella text primary key check(huella ~ '^[0-9a-f]{64}$'),
  cuenta uuid not null references silla.cuentas(id) on delete cascade,
  clase text not null check(clase in ('vincular','cambiar','recuperar')),
  destino text not null,
  creado timestamptz not null default clock_timestamp(),
  usado boolean not null default false
);
create index enlaces_cuenta on silla.enlaces(cuenta,creado);
create table silla.permisos (
  cuenta uuid primary key references silla.cuentas(id) on delete cascade,
  alias_nuevo text unique,
  clave boolean not null,
  vence timestamptz not null default clock_timestamp()+interval '45 seconds'
);
alter table silla.correos enable row level security;
alter table silla.enlaces enable row level security;
alter table silla.permisos enable row level security;
revoke all on silla.correos,silla.enlaces,silla.permisos from public,anon,authenticated,service_role;

-- Solo la función de servidor usa este servicio. Recibe huellas, nunca contraseñas ni enlaces.
create function silla_api.silla_seguridad(accion text, args jsonb) returns jsonb
language plpgsql security definer set search_path='' as $$
declare
  c silla.cuentas%rowtype;
  e silla.enlaces%rowtype;
  h text:=args->>'huella';
  nuevo text:=nullif(args->>'usuario','');
  con_clave boolean:=coalesce((args->>'clave')::boolean,false);
  destino_email text:=lower(btrim(args->>'correo'));
  correo_actual text;
  quien uuid;
  t timestamptz:=clock_timestamp();
  invalido jsonb:='{"error":"vencido"}';
begin
  if accion='estado' then
    select correo into correo_actual from silla.correos where cuenta=(args->>'id')::uuid;
    return jsonb_build_object('correo',correo_actual);
  end if;
  if h is null or h !~ '^[0-9a-f]{64}$' then return invalido; end if;
  if accion='cancelar' then
    delete from silla.enlaces where huella=h and not usado;
    return '{"ok":true}';
  end if;
  perform pg_advisory_xact_lock(380362);
  if accion='recuperar' then
    select cuenta into quien from silla.correos where correo=destino_email;
  elsif accion in ('vincular','cambiar') then
    quien:=(args->>'id')::uuid;
  else
    select cuenta into quien from silla.enlaces where huella=h;
  end if;
  select * into c from silla.cuentas where id=quien and not bloqueada for update;
  if not found then return invalido; end if;
  select correo into correo_actual from silla.correos where cuenta=c.id;
  if accion in ('vincular','cambiar','recuperar') then
    if accion='vincular' then
      if correo_actual is not null or destino_email is null or destino_email !~ '^[a-z0-9][a-z0-9.]{0,63}@gmail\.com$'
        or destino_email like '%..%' or destino_email like '%.@%' then return '{"error":"correo"}'; end if;
    else
      destino_email:=correo_actual;
      if destino_email is null then return '{"error":"sin_correo"}'; end if;
    end if;
    delete from silla.enlaces where creado<t-interval '24 hours';
    if exists(select 1 from silla.enlaces where (cuenta=c.id or destino_email=silla.enlaces.destino) and creado>t-interval '60 seconds')
      or (select count(*) from silla.enlaces where cuenta=c.id or destino_email=silla.enlaces.destino)>=8
      or (select count(*) from silla.enlaces)>=240 then return '{"error":"limite"}'; end if;
    insert into silla.enlaces(huella,cuenta,clase,destino) values(h,c.id,accion,destino_email);
    return jsonb_build_object('correo',destino_email,'usuario',c.usuario);
  end if;
  select * into e from silla.enlaces where huella=h and cuenta=c.id and not usado
    and creado>t-interval '20 minutes' and (c.corte is null or creado>c.corte) for update;
  if not found then return invalido; end if;
  if accion='verificar' and e.clase='vincular' and correo_actual is null then
    insert into silla.correos(cuenta,correo) values(c.id,e.destino);
    update silla.enlaces set usado=true where cuenta=c.id;
    return '{"ok":true}';
  end if;
  if accion is distinct from 'autorizar' or e.clase not in ('cambiar','recuperar')
     or correo_actual is distinct from e.destino or (e.clase='recuperar' and nuevo is not null)
     or (nuevo is null and not con_clave) then return invalido; end if;
  delete from silla.permisos where vence<=t;
  if nuevo is not null and (nuevo !~ '^[a-z0-9][a-z0-9_-]{3,23}$'
     or exists(select 1 from silla.cuentas where usuario=nuevo)
     or exists(select 1 from silla.solicitudes where usuario=nuevo and estado<>'Rechazada' and vence>t)
     or exists(select 1 from silla.permisos where alias_nuevo=nuevo)) then
    return '{"error":"ocupado_usuario"}';
  end if;
  insert into silla.permisos(cuenta,alias_nuevo,clave) values(c.id,nuevo,con_clave);
  update silla.enlaces set usado=true where cuenta=c.id;
  return jsonb_build_object('id',c.id,'usuario',coalesce(nuevo,c.usuario));
exception when unique_violation then return '{"error":"ocupado"}';
end $$;
revoke all on function silla_api.silla_seguridad(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function silla_api.silla_seguridad(text,jsonb) to service_role;
create function public.silla_seguridad(accion text,args jsonb) returns jsonb
language sql security invoker set search_path='' as $$
  select silla_api.silla_seguridad($1,$2);
$$;
revoke all on function public.silla_seguridad(text,jsonb) from public,anon,authenticated,service_role;
grant execute on function public.silla_seguridad(text,jsonb) to service_role;

-- GoTrue conserva el UUID y gestiona la contraseña. El alias y el corte de sesiones
-- se actualizan en la misma transacción que las credenciales.
create or replace function silla.alias_fijo() returns trigger language plpgsql security definer set search_path='' as $$
declare
  cambio_alias boolean:=new.email is distinct from old.email;
  cambio_clave boolean:=new.encrypted_password is distinct from old.encrypted_password;
  p silla.permisos%rowtype;
begin
  if not cambio_alias and not cambio_clave then return new; end if;
  perform pg_advisory_xact_lock(380362);
  perform 1 from silla.cuentas where id=old.id and not bloqueada for update;
  if not found then raise exception 'Cuenta no disponible'; end if;
  select * into p from silla.permisos where cuenta=old.id and vence>clock_timestamp() for update;
  if not found or (cambio_alias and (p.alias_nuevo is null or new.email is distinct from (p.alias_nuevo||'@jugadores.invalid')))
     or (cambio_clave and not p.clave) then raise exception 'Cambio no autorizado'; end if;
  if cambio_alias and exists(select 1 from silla.solicitudes where usuario=p.alias_nuevo and estado<>'Rechazada'
      and vence>clock_timestamp()) then raise exception 'Usuario reservado'; end if;
  update silla.cuentas set corte=clock_timestamp(),usuario=case when cambio_alias then p.alias_nuevo else usuario end where id=old.id;
  update silla.enlaces set usado=true where cuenta=old.id and not usado;
  update silla.permisos set clave=clave and not cambio_clave,
    alias_nuevo=case when cambio_alias then null else alias_nuevo end where cuenta=old.id;
  delete from silla.permisos where cuenta=old.id and not clave and alias_nuevo is null;
  return new;
end $$;
drop trigger silla_alias on auth.users;
create trigger silla_alias before update of email,encrypted_password on auth.users for each row execute function silla.alias_fijo();
notify pgrst,'reload schema';
commit;

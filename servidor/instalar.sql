-- Tennis SillaCoach. Instalación única en un proyecto Supabase NUEVO.
-- Proyecto vacío. La designación del titular se realiza en el servidor,
-- tras verificar personalmente el número de solicitud del propietario.
begin;
create schema silla;
create schema silla_api;
revoke all on schema silla_api from public, anon, authenticated, service_role;
grant usage on schema silla_api to anon, authenticated, service_role;
revoke all on schema silla from public, anon, authenticated;
create table silla.cuentas (
  id uuid primary key references auth.users(id) on delete cascade,
  usuario text unique not null,
  nombre text not null,
  administrador boolean not null default false,
  bloqueada boolean not null default false,
  corte timestamptz,
  check (not (administrador and bloqueada))
);
create unique index un_solo_administrador on silla.cuentas(administrador) where administrador;
create table silla.solicitudes (
  id uuid primary key default gen_random_uuid(),
  usuario text not null,
  nombre text not null,
  estado text not null default 'Pendiente' check(estado in ('Pendiente','Aprobada','Rechazada')),
  titular boolean not null default false,
  alta uuid unique not null default gen_random_uuid(),
  huella bytea unique not null,
  creada timestamptz not null default now(),
  vence timestamptz not null default now()+interval '7 days'
);
create unique index una_solicitud on silla.solicitudes(usuario) where estado<>'Rechazada';
create unique index un_titular on silla.solicitudes(titular) where titular;
create table silla.datos (
  usuario uuid primary key references silla.cuentas(id) on delete cascade,
  revision bigint not null default 0,
  ultima uuid,
  contenido jsonb
);
revoke all on all tables in schema silla from public, anon, authenticated;
alter table silla.cuentas enable row level security;
alter table silla.solicitudes enable row level security;
alter table silla.datos enable row level security;

-- El código de seguimiento es privado. El administrador solo ve el número de solicitud.
create function silla_api.silla_solicitud(accion text, args jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  alias_jugador text:=lower(btrim(args->>'usuario'));
  nombre_jugador text:=btrim(args->>'nombre');
  secreto text:=args->>'codigo';
  r silla.solicitudes%rowtype;
begin
  if secreto is null or secreto !~ '^[0-9a-f]{32}$' then return jsonb_build_object('error','invalido'); end if;
  select * into r from silla.solicitudes s where s.huella=sha256(convert_to(secreto,'UTF8'));
  if not found and accion='solicitar' then
    if alias_jugador is null or alias_jugador !~ '^[a-z0-9][a-z0-9_-]{3,23}$'
       or nombre_jugador is null or length(nombre_jugador) not between 2 and 60 or nombre_jugador ~ '[[:cntrl:]]' then
      return jsonb_build_object('error','invalido'); end if;
    perform pg_advisory_xact_lock(380362);
    delete from silla.solicitudes where vence<=now();
    if (select count(*) from silla.solicitudes where creada>now()-interval '1 hour')>=80
       or (select count(*) from silla.solicitudes where estado='Pendiente')>=500 then
      return jsonb_build_object('error','limite'); end if;
    if exists(select 1 from silla.cuentas where usuario=alias_jugador) then return jsonb_build_object('error','ocupado_usuario'); end if;
    insert into silla.solicitudes(usuario,nombre,huella)
      values(alias_jugador,nombre_jugador,sha256(convert_to(secreto,'UTF8'))) returning * into r;
  elsif not found or r.vence<=now() then return jsonb_build_object('error','vencida'); end if;
  return jsonb_build_object('numero',left(r.id::text,8),'estado',r.estado,'usuario',r.usuario,'vence',r.vence);
exception when unique_violation then return jsonb_build_object('error','ocupado_usuario');
end $$;
revoke all on function silla_api.silla_solicitud(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function silla_api.silla_solicitud(text,jsonb) to anon;
create function public.silla_solicitud(accion text, args jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select silla_api.silla_solicitud($1,$2);
$$;
revoke all on function public.silla_solicitud(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.silla_solicitud(text,jsonb) to anon;

-- La referencia de alta solo se entrega al servidor. No viaja al navegador.
create function silla_api.silla_reservar(alias_solicitado text, codigo text) returns uuid
language sql security definer set search_path = '' as $$
  select s.alta from silla.solicitudes s
    where s.usuario=alias_solicitado and s.estado='Aprobada' and s.vence>clock_timestamp()
      and s.huella=sha256(convert_to(codigo,'UTF8'));
$$;
revoke all on function silla_api.silla_reservar(text,text) from public, anon, authenticated, service_role;
grant execute on function silla_api.silla_reservar(text,text) to service_role;
create function public.silla_reservar(alias_solicitado text, codigo text) returns uuid
language sql security invoker set search_path = '' as $$
  select silla_api.silla_reservar($1,$2);
$$;
revoke all on function public.silla_reservar(text,text) from public, anon, authenticated, service_role;
grant execute on function public.silla_reservar(text,text) to service_role;

-- El UUID privado se consume una sola vez, dentro de la transacción de Auth.
create function silla.alta() returns trigger language plpgsql
security definer set search_path = '' as $$
declare
  r silla.solicitudes%rowtype;
begin
  delete from silla.solicitudes s
    where s.estado='Aprobada' and s.vence>clock_timestamp()
      and s.usuario||'@jugadores.invalid'=lower(new.email)
      and s.alta=new.id returning * into r;
  if not found then raise exception 'Alta no autorizada'; end if;
  insert into silla.cuentas(id,usuario,nombre,administrador)
    values (new.id,r.usuario,r.nombre,r.titular);
  insert into silla.datos(usuario) values (new.id);
  return new;
end $$;
create trigger silla_crear after insert on auth.users for each row execute function silla.alta();
-- Evita el cambio del alias interno desde el API de autenticación.
create function silla.alias_fijo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.email is distinct from old.email then raise exception 'Usuario inmutable'; end if;
  return new;
end $$;
create trigger silla_alias before update of email on auth.users for each row execute function silla.alias_fijo();

-- Exclusivo del operador del proyecto. Nunca se ofrece por la API.
create function silla.designar_titular(alias_confirmado text, numero_confirmado text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(380362);
  if exists(select 1 from silla.cuentas where administrador) or exists(select 1 from silla.solicitudes where titular and vence>now()) then
    raise exception 'Ya existe un administrador o una autorización en curso';
  end if;
  delete from silla.solicitudes where titular and vence<=now();
  update silla.solicitudes set titular=true,estado='Aprobada',vence=now()+interval '7 days'
    where usuario=lower(alias_confirmado) and left(id::text,8)=lower(numero_confirmado) and vence>now() and estado='Pendiente';
  if not found then raise exception 'No coincide la solicitud del titular'; end if;
end $$;
revoke all on all functions in schema silla from public, anon, authenticated;

-- Única puerta pública. El usuario del historial proviene siempre de la sesión.
create function silla_api.sillacoach(accion text, args jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  yo uuid := auth.uid();
  cuenta silla.cuentas%rowtype;
  d silla.datos%rowtype;
  otro uuid;
  operacion uuid;
  jugadores jsonb;
  solicitudes jsonb;
  acceso jsonb;
begin
  select * into cuenta from silla.cuentas c where c.id=yo for update;
  if not found or cuenta.bloqueada or not exists(
    select 1 from auth.sessions s where s.user_id=yo and s.id=(auth.jwt()->>'session_id')::uuid
      and (cuenta.corte is null or s.created_at>cuenta.corte)
  ) then return jsonb_build_object('error','denegado'); end if;

  if accion in ('abrir','estado','guardar') then
    select * into strict d from silla.datos where usuario=yo;
    acceso:=jsonb_build_object('id',yo,'admin',cuenta.administrador,'revision',d.revision,'ultima',d.ultima,
      'usuario',cuenta.usuario,'nombre',cuenta.nombre);
    if accion='abrir' then return acceso||jsonb_build_object('datos',d.contenido); end if;
    if accion='estado' then return acceso; end if;
    operacion:=(args->>'operacion')::uuid;
    if operacion is null then return jsonb_build_object('error','invalido'); end if;
    if d.ultima=operacion then return acceso; end if;
    if (args->>'revision')::bigint is distinct from d.revision then
      return jsonb_build_object('error','conflicto');
    end if;
    if jsonb_typeof(args->'datos'->'history') is distinct from 'array'
       or coalesce(jsonb_typeof(args->'datos'->'rivals'),'array')<>'array'
       or (args->'datos'->>'version') is distinct from '2'
       or octet_length((args->'datos')::text)>12582912 then
      return jsonb_build_object('error','invalido');
    end if;
    update silla.datos set contenido=args->'datos',revision=revision+1,ultima=operacion where usuario=yo;
    return jsonb_build_object('revision',d.revision+1,'ultima',operacion);
  end if;

  if not cuenta.administrador then return jsonb_build_object('error','prohibido'); end if;
  if accion='lista' then
    select coalesce(jsonb_agg(jsonb_build_object('id',c.id,'usuario',c.usuario,'nombre',c.nombre,
       'estado',case when c.bloqueada then 'Bloqueado' else 'Activo' end) order by c.usuario),'[]'::jsonb)
    into jugadores from silla.cuentas c where not c.administrador;
    select coalesce(jsonb_agg(jsonb_build_object('id',i.id,'usuario',i.usuario,'nombre',i.nombre,'vence',i.vence,
       'estado',i.estado) order by i.creada),'[]'::jsonb)
    into solicitudes from silla.solicitudes i where i.vence>now() and i.estado<>'Rechazada' and not i.titular;
    return jsonb_build_object('items',solicitudes||jugadores);
  end if;
  otro:=(args->>'id')::uuid;
  if accion in ('aprobar','rechazar') then
    update silla.solicitudes set estado=case when accion='aprobar' then 'Aprobada' else 'Rechazada' end,
      vence=now()+interval '7 days'
      where id=otro and not titular and vence>now() and
        (estado='Pendiente' or (estado='Aprobada' and accion='rechazar'));
  elsif accion in ('bloquear','desbloquear','eliminar') then
    perform 1 from silla.cuentas c where c.id=otro and not c.administrador for update;
    if not found then return jsonb_build_object('error','prohibido'); end if;
    if accion='eliminar' then
      delete from auth.users u using silla.cuentas c where u.id=otro and c.id=u.id and c.bloqueada
        and c.usuario=lower(args->>'confirmacion');
    else
      update silla.cuentas set bloqueada=(accion='bloquear'),corte=clock_timestamp() where id=otro;
    end if;
  else
    return jsonb_build_object('error','invalido');
  end if;
  if not found then return jsonb_build_object('error','ausente'); end if;
  return jsonb_build_object('ok',true);
end $$;
revoke all on function silla_api.sillacoach(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function silla_api.sillacoach(text,jsonb) to authenticated;
create function public.sillacoach(accion text, args jsonb default '{}'::jsonb) returns jsonb
language sql security invoker set search_path = '' as $$
  select silla_api.sillacoach($1,$2);
$$;
revoke all on function public.sillacoach(text,jsonb) from public, anon, authenticated, service_role;
grant execute on function public.sillacoach(text,jsonb) to authenticated;
notify pgrst,'reload schema';
commit;

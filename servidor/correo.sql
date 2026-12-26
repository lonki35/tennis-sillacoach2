-- Aplicar después de instalar.sql. No modifica perfiles ni identificadores existentes.
alter table silla.cuentas add column correo_verificado text unique;
create table silla.correo (
  titular uuid not null references silla.cuentas(id) on delete cascade,
  canal text not null check (canal in ('personal','recuperar')),
  tipo text not null check (tipo in ('vincular','clave','usuario','ambos','recuperar')),
  direccion text not null,
  huella bytea unique,
  emitido timestamptz not null default clock_timestamp(),
  vence timestamptz not null default clock_timestamp()+interval '15 minutes',
  ventana timestamptz not null default clock_timestamp(),
  veces int not null default 1,
  permiso uuid unique,
  alias_nuevo text,
  clave boolean not null default false,
  primary key(titular,canal)
);
alter table silla.correo enable row level security;
revoke all on silla.correo from public,anon,authenticated;
create policy sin_acceso_directo on silla.correo for all to anon, authenticated using (false) with check(false);

-- Las consultas de sesión siguen pasando por sillacoach('estado').
-- La función de servidor ya validó la sesión o recibió una solicitud pública de recuperación.
create function silla_api.correo(accion text,datos jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid:=(datos->>'id')::uuid;
  tipo_p text:=datos->>'tipo';
  canal_p text:=case when tipo_p='recuperar' then 'recuperar' else 'personal' end;
  nombre_p text:=lower(trim(datos->>'usuario'));
  dir_p text:=lower(trim(datos->>'correo'));
  codigo text:=datos->>'codigo';
  h bytea:=sha256(convert_to(codigo,'UTF8'));
  c silla.cuentas%rowtype;
  e silla.correo%rowtype;
  ahora timestamptz:=clock_timestamp();
  llave uuid;
  invalido jsonb:='{"error":"invalido"}';
begin
  if accion='emitir' and tipo_p='recuperar' then
    select id into uid from silla.cuentas where correo_verificado=nombre_p or usuario=nombre_p;
  elsif accion in ('confirmar','fallo') then
    select titular into uid from silla.correo where huella=h;
  end if;
  select * into c from silla.cuentas where id=uid for update;
  if not found or c.bloqueada then return invalido; end if;
  if accion='estado' then return jsonb_build_object('correo',c.correo_verificado); end if;
  if codigo is null or codigo !~ '^[a-f0-9]{64}$' or tipo_p is null
     or tipo_p not in ('recuperar','vincular','usuario','clave','ambos') then return invalido; end if;
  if accion='fallo' then
    delete from silla.correo where titular=c.id and huella=h;
    return '{}'::jsonb;
  end if;
  select * into e from silla.correo where titular=c.id and canal=canal_p for update;
  if accion='emitir' then
    if tipo_p='vincular' then
      if c.correo_verificado is not null or dir_p is null or length(dir_p)>254
        or dir_p !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' then return invalido; end if;
    else
      dir_p:=c.correo_verificado;
      if dir_p is null then return '{"error":"sin_correo"}'::jsonb; end if;
    end if;
    if e.emitido>ahora-interval '60 seconds' or (e.ventana>ahora-interval '1 hour' and e.veces>=5)
       or e.permiso is not null and e.vence>ahora then return '{"error":"espera"}'::jsonb; end if;
    delete from silla.correo where titular=c.id and canal=canal_p;
    insert into silla.correo(titular,canal,tipo,direccion,huella,veces,ventana)
      values(c.id,canal_p,tipo_p,dir_p,h,
        case when e.ventana>ahora-interval '1 hour' then e.veces+1 else 1 end,
        case when e.ventana>ahora-interval '1 hour' then e.ventana else ahora end);
    return jsonb_build_object('correo',dir_p,'usuario',c.usuario);
  end if;
  if accion<>'confirmar' or e.huella is distinct from h or e.tipo<>tipo_p or e.vence<=ahora
     or (c.corte is not null and e.emitido<=c.corte) then return invalido; end if;
  if tipo_p='vincular' then
    if c.correo_verificado is not null then return invalido; end if;
    update silla.cuentas set correo_verificado=e.direccion where id=c.id;
    delete from silla.correo where titular=c.id;
    return '{"ok":true}'::jsonb;
  end if;
  if e.direccion is distinct from c.correo_verificado then return invalido; end if;
  if tipo_p in ('usuario','ambos') then
    if nombre_p is null or nombre_p !~ '^[a-z0-9][a-z0-9_-]{3,23}$' or nombre_p=c.usuario
       or exists(select 1 from silla.cuentas where usuario=nombre_p)
       or exists(select 1 from silla.solicitudes where usuario=nombre_p and estado<>'Rechazada' and vence>ahora)
      then return '{"error":"usuario"}'::jsonb; end if;
  else nombre_p:=null; end if;
  -- Consumir una sola vez y autorizar únicamente esta operación en Supabase Auth.
  llave:=gen_random_uuid();
  delete from silla.correo where titular=c.id and canal<>canal_p;
  update silla.correo set huella=null,permiso=llave,vence=ahora+interval '60 seconds',
    alias_nuevo=nombre_p,clave=tipo_p in ('recuperar','clave','ambos') where titular=c.id and canal=canal_p;
  return jsonb_build_object('id',c.id,'permiso',llave,'nuevo',nombre_p,'usuario',c.usuario);
exception when unique_violation then return '{"error":"ocupado"}'::jsonb;
end $$;
create function public.silla_correo(accion text,datos jsonb) returns jsonb
language sql security invoker set search_path = '' as $$ select silla_api.correo($1,$2); $$;
revoke all on function public.silla_correo(text,jsonb), silla_api.correo(text,jsonb) from public,anon,authenticated;
grant execute on function public.silla_correo(text,jsonb), silla_api.correo(text,jsonb) to service_role;

-- Auth escribe nombre y contraseña antes de guardar app_metadata. Validar al confirmar la transacción.
drop trigger silla_alias on auth.users;
drop function silla.alias_fijo();
create function silla.cambio_autorizado() returns trigger language plpgsql
security definer set search_path = '' as $$
declare
  marca text;
  nuevo text;
  cambia_alias boolean:=new.email is distinct from old.email;
  cambia_clave boolean:=new.encrypted_password is distinct from old.encrypted_password;
  e silla.correo%rowtype;
begin
  if not cambia_alias and not cambia_clave then return null; end if;
  select raw_app_meta_data->>'silla_operacion',email into marca,nuevo from auth.users where id=new.id;
  perform 1 from silla.cuentas where id=new.id and not bloqueada for update;
  if not found then raise exception 'Cuenta no autorizada'; end if;
  select * into e from silla.correo where titular=new.id and permiso::text=marca and vence>clock_timestamp() for update;
  if not found or (cambia_alias and (e.alias_nuevo is null or nuevo is distinct from e.alias_nuevo||'@jugadores.invalid'))
    or (cambia_clave and not e.clave) then raise exception 'Confirma el cambio desde el correo'; end if;
  if cambia_alias then
    perform pg_advisory_xact_lock(380362);
    if exists(select 1 from silla.solicitudes where usuario=e.alias_nuevo and vence>now() and estado<>'Rechazada')
      then raise exception 'Nombre de usuario no disponible'; end if;
    update silla.cuentas set usuario=e.alias_nuevo where id=new.id;
  end if;
  update silla.cuentas set corte=clock_timestamp() where id=new.id;
  update silla.correo set alias_nuevo=case when cambia_alias then null else alias_nuevo end,
     clave=clave and not cambia_clave where titular=new.id and permiso=e.permiso;
  delete from silla.correo where titular=new.id and permiso=e.permiso and alias_nuevo is null and not clave;
  return null;
end $$;
revoke all on function silla.cambio_autorizado() from public,anon,authenticated;
create constraint trigger silla_cambio after update of email,encrypted_password on auth.users
deferrable initially deferred for each row execute function silla.cambio_autorizado();
create function silla.limpiar_enlaces() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.bloqueada is distinct from old.bloqueada then delete from silla.correo where titular=new.id; end if;
  return null;
end $$;
revoke all on function silla.limpiar_enlaces() from public,anon,authenticated;
create trigger silla_cerrar_enlaces after update of bloqueada on silla.cuentas for each row execute function silla.limpiar_enlaces();
notify pgrst,'reload schema';

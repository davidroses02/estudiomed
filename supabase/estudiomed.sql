-- =====================================================================
-- EstudioMed — base de datos para sincronizar el progreso (Supabase)
-- ---------------------------------------------------------------------
-- Cómo usarlo: en tu proyecto de Supabase, abre "SQL Editor", pega
-- TODO este fichero y pulsa "Run". Se puede ejecutar más de una vez.
--
-- Qué crea:
--   - Una tabla em_progreso con una fila por usuario (su progreso en JSON).
--   - Dos funciones, em_leer y em_guardar, que son la ÚNICA forma de
--     leer o escribir esa tabla desde la web. Piden usuario y contraseña.
--   - La tabla tiene RLS activado y ninguna política: con la clave
--     publicable nadie puede hacer SELECT/INSERT/UPDATE sobre ella.
--
-- Las contraseñas se guardan como hash bcrypt (pgcrypto), nunca en claro.
-- Ahora mismo son iguales al nombre de usuario, igual que en la web
-- (js/config.js). Si las cambias allí, cámbialas también aquí:
--   update public.em_progreso
--     set clave_hash = extensions.crypt('nueva', extensions.gen_salt('bf'))
--     where usuario = 'isa';
-- =====================================================================

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.em_progreso (
  usuario      text primary key,
  clave_hash   text not null,
  datos        jsonb not null default '{}'::jsonb,
  version      bigint not null default 0,
  actualizado  timestamptz not null default now()
);

alter table public.em_progreso enable row level security;
revoke all on table public.em_progreso from anon, authenticated;

-- Usuarios de la web (contraseña = usuario). No borra el progreso que ya haya.
insert into public.em_progreso (usuario, clave_hash)
select u, extensions.crypt(u, extensions.gen_salt('bf'))
from unnest(array['isa', 'david', 'lucia', 'lucip', 'alba', 'natalia']) as u
on conflict (usuario) do nothing;

-- ---------------------------------------------------------------------
-- em_leer: devuelve { version, datos }. Si p_version ya es la última,
-- datos = null (así no se descarga todo el progreso cada vez).
-- ---------------------------------------------------------------------
create or replace function public.em_leer(p_usuario text, p_clave text, p_version bigint default null)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  fila public.em_progreso;
begin
  select * into fila from public.em_progreso where usuario = lower(p_usuario);
  if not found or fila.clave_hash <> extensions.crypt(coalesce(p_clave, ''), fila.clave_hash) then
    raise exception 'Usuario o contraseña incorrectos' using errcode = '28000';
  end if;
  return jsonb_build_object(
    'version', fila.version,
    'datos', case when p_version is not distinct from fila.version then null else fila.datos end
  );
end;
$$;

-- ---------------------------------------------------------------------
-- em_guardar: guarda si p_version coincide con la de la nube.
-- Si otro dispositivo guardó antes, NO escribe y devuelve
-- { conflicto: true, version, datos } para que la web junte y reintente.
-- ---------------------------------------------------------------------
create or replace function public.em_guardar(p_usuario text, p_clave text, p_datos jsonb, p_version bigint)
returns jsonb
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  fila public.em_progreso;
  nueva bigint;
begin
  select * into fila from public.em_progreso where usuario = lower(p_usuario) for update;
  if not found or fila.clave_hash <> extensions.crypt(coalesce(p_clave, ''), fila.clave_hash) then
    raise exception 'Usuario o contraseña incorrectos' using errcode = '28000';
  end if;
  if jsonb_typeof(p_datos) <> 'object' or octet_length(p_datos::text) > 8000000 then
    raise exception 'Datos no válidos o demasiado grandes' using errcode = '22023';
  end if;
  if p_version is distinct from fila.version then
    return jsonb_build_object('conflicto', true, 'version', fila.version, 'datos', fila.datos);
  end if;
  update public.em_progreso
     set datos = p_datos, version = fila.version + 1, actualizado = now()
   where usuario = fila.usuario
  returning version into nueva;
  return jsonb_build_object('conflicto', false, 'version', nueva);
end;
$$;

revoke all on function public.em_leer(text, text, bigint) from public;
revoke all on function public.em_guardar(text, text, jsonb, bigint) from public;
grant execute on function public.em_leer(text, text, bigint) to anon, authenticated;
grant execute on function public.em_guardar(text, text, jsonb, bigint) to anon, authenticated;

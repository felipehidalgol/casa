-- Perfil privado de cada persona: movimientos, ingresos y presupuesto propios.
-- La sesión de la casa no basta: cada sesión debe abrirse además con la clave personal.
create table private.perfiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  clave text not null, rescate text not null,
  fallos int not null default 0, hasta timestamptz,
  enlace text unique, creado timestamptz not null default now());
create table private.sesiones (
  session_id uuid primary key, vence timestamptz not null,
  user_id uuid not null references private.perfiles(user_id) on delete cascade);
create index sesiones_user_id on private.sesiones(user_id);
alter table private.perfiles enable row level security;
alter table private.sesiones enable row level security;
revoke all on private.perfiles, private.sesiones from anon, authenticated;

create table public.propios (
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  col text not null check (col in ('movs','incomes','budgets','rules')),
  id text not null check (length(id) between 1 and 200),
  data jsonb not null check (jsonb_typeof(data) = 'object' and pg_column_size(data) < 10000),
  updated_at timestamptz not null default now(),
  primary key (user_id, col, id));
alter table public.propios enable row level security;
revoke all on public.propios from anon, authenticated;
grant select, insert, update, delete on public.propios to authenticated;

create function private.perfil_abierto() returns boolean language sql stable security definer set search_path to '' as $$
  select private.es_miembro() and exists (select 1 from private.sesiones s
    where s.session_id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid() and s.vence > now()) $$;
revoke all on function private.perfil_abierto() from public, anon;
grant execute on function private.perfil_abierto() to authenticated;

create policy leer on public.propios for select to authenticated using (user_id = (select auth.uid()) and (select private.perfil_abierto()));
create policy crear on public.propios for insert to authenticated with check (user_id = (select auth.uid()) and (select private.perfil_abierto()));
create policy cambiar on public.propios for update to authenticated using (user_id = (select auth.uid()) and (select private.perfil_abierto())) with check (user_id = (select auth.uid()) and (select private.perfil_abierto()));
create policy borrar on public.propios for delete to authenticated using (user_id = (select auth.uid()) and (select private.perfil_abierto()));

create function private.abrir_sesion() returns void language sql security definer set search_path to '' as $$
  insert into private.sesiones(session_id,user_id,vence) values ((auth.jwt()->>'session_id')::uuid, auth.uid(), now() + interval '7 days')
  on conflict (session_id) do update set user_id = excluded.user_id, vence = excluded.vence $$;
create function private.codigo() returns text language sql volatile set search_path to '' as $$
  select encode(extensions.gen_random_bytes(8),'hex') $$;
-- Compara la clave (o el código de rescate) y frena los intentos: 5 fallos cierran 15 minutos.
create function private.probar(prueba text, con_rescate boolean) returns text language plpgsql security definer set search_path to '' as $$
declare p private.perfiles; begin
  if not private.es_miembro() then return 'sesion'; end if;
  select * into p from private.perfiles where user_id = auth.uid() for update;
  if p.user_id is null then return 'falta'; end if;
  if p.hasta > now() then return 'espera'; end if;
  if p.clave = extensions.crypt(coalesce(prueba,''), p.clave)
     or (con_rescate and p.rescate = extensions.crypt(regexp_replace(lower(coalesce(prueba,'')),'[^0-9a-f]','','g'), p.rescate)) then
    update private.perfiles set fallos = 0, hasta = null where user_id = p.user_id; return 'ok'; end if;
  update private.perfiles set fallos = case when p.fallos >= 4 then 0 else p.fallos + 1 end,
    hasta = case when p.fallos >= 4 then now() + interval '15 minutes' end where user_id = p.user_id;
  return 'mala'; end $$;
revoke all on function private.abrir_sesion(), private.codigo(), private.probar(text,boolean) from public, anon, authenticated;

create function public.perfil_estado() returns jsonb language sql stable security definer set search_path to '' as $$
  select jsonb_build_object('creado', exists (select 1 from private.perfiles where user_id = auth.uid()), 'abierto', private.perfil_abierto(),
    'conectado', exists (select 1 from private.perfiles where user_id = auth.uid() and enlace is not null)) $$;
create function public.perfil_crear(clave text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare c text := private.codigo(); begin
  if not private.es_miembro() then return '{"r":"sesion"}'; end if;
  if length(coalesce(clave,'')) not between 8 and 72 then return '{"r":"corta"}'; end if;
  insert into private.perfiles(user_id,clave,rescate) values (auth.uid(), extensions.crypt(clave, extensions.gen_salt('bf',10)), extensions.crypt(c, extensions.gen_salt('bf',10))) on conflict do nothing;
  if not found then return '{"r":"ya"}'; end if;
  perform private.abrir_sesion(); return jsonb_build_object('r','ok','rescate',c); end $$;
create function public.perfil_abrir(clave text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r text := private.probar(clave,false); begin
  if r = 'ok' then perform private.abrir_sesion(); end if; return jsonb_build_object('r',r); end $$;
-- Cambiar la clave cierra el perfil en los demás equipos y entrega un código de rescate nuevo.
create function public.perfil_cambiar(prueba text, nueva text) returns jsonb language plpgsql security definer set search_path to '' as $$
declare r text; c text := private.codigo(); begin
  if length(coalesce(nueva,'')) not between 8 and 72 then return '{"r":"corta"}'; end if;
  r := private.probar(prueba,true); if r <> 'ok' then return jsonb_build_object('r',r); end if;
  update private.perfiles p set clave = extensions.crypt(nueva, extensions.gen_salt('bf',10)), rescate = extensions.crypt(c, extensions.gen_salt('bf',10)) where p.user_id = auth.uid();
  delete from private.sesiones where user_id = auth.uid(); perform private.abrir_sesion();
  return jsonb_build_object('r','ok','rescate',c); end $$;
create function public.perfil_cerrar() returns void language sql security definer set search_path to '' as $$
  delete from private.sesiones where user_id = auth.uid() and session_id = (auth.jwt()->>'session_id')::uuid $$;
-- Llave con la que el correo de cada uno entrega movimientos. Solo permite agregar; se guarda su huella.
create function public.perfil_enlace() returns jsonb language plpgsql security definer set search_path to '' as $$
declare t text := encode(extensions.gen_random_bytes(24),'hex'); begin
  if not private.perfil_abierto() then return '{"r":"cerrado"}'; end if;
  update private.perfiles set enlace = encode(extensions.digest(t,'sha256'),'hex') where user_id = auth.uid();
  return jsonb_build_object('r','ok','enlace',t); end $$;
create function public.perfil_desconectar() returns jsonb language plpgsql security definer set search_path to '' as $$ begin
  if not private.perfil_abierto() then return '{"r":"cerrado"}'; end if;
  update private.perfiles set enlace = null where user_id = auth.uid(); return '{"r":"ok"}'; end $$;
create function public.perfil_recibir(enlace text, movimientos jsonb) returns jsonb language plpgsql security definer set search_path to '' as $$
declare u uuid; n int; begin
  select p.user_id into u from private.perfiles p where length(perfil_recibir.enlace) = 48 and p.enlace = encode(extensions.digest(perfil_recibir.enlace,'sha256'),'hex');
  if u is null then return '{"r":"enlace"}'; end if;
  if jsonb_typeof(movimientos) is distinct from 'array' or jsonb_array_length(movimientos) > 100 then return '{"r":"datos"}'; end if;
  if (select count(*) from public.propios where user_id = u) > 20000 then return '{"r":"lleno"}'; end if;
  insert into public.propios(user_id,col,id,data)
  select u, 'movs', x->>'id', jsonb_build_object('amount',(x->>'amount')::bigint,'note',left(coalesce(x->>'note',''),120),'date',x->>'date','kind',x->>'kind','src','correo','dest','','cat','','at',(extract(epoch from now())*1000)::bigint)
  from jsonb_array_elements(movimientos) x
  where x->>'id' ~ '^[\w-]{6,80}$' and x->>'amount' ~ '^[1-9]\d{0,9}$' and x->>'date' ~ '^\d{4}-(0[1-9]|1[0-2])-([0-2]\d|3[01])$' and x->>'kind' in ('gasto','ingreso')
  on conflict do nothing;
  get diagnostics n = row_count; return jsonb_build_object('r','ok','nuevos',n); end $$;
revoke all on function public.perfil_estado(), public.perfil_crear(text), public.perfil_abrir(text), public.perfil_cambiar(text,text), public.perfil_cerrar(), public.perfil_enlace(), public.perfil_desconectar(), public.perfil_recibir(text,jsonb) from public, anon, authenticated;
grant execute on function public.perfil_estado(), public.perfil_crear(text), public.perfil_abrir(text), public.perfil_cambiar(text,text), public.perfil_cerrar(), public.perfil_enlace(), public.perfil_desconectar() to authenticated;
grant execute on function public.perfil_recibir(text,jsonb) to anon, authenticated;

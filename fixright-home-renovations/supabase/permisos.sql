-- Permisos por persona. Se ejecuta una vez, después de fixright.sql, administradores.sql e inventario.sql.
-- El dueño elige qué partes abre cada administrador. Aquí se cumple; la página solo esconde lo que no toca.
--   clientes     crear y cambiar obras, datos del cliente y su entrada
--   avances      avances, fotos y videos
--   pagos        estimados, sus PDF y pagos (de ahí sale el balance)
--   sugerencias  leer y contestar las sugerencias de los clientes
--   inventario   herramientas, materiales y almacén
begin;
alter table public.fr_staff add column parts text[] not null default '{}'
  check(parts <@ array['clientes','avances','pagos','sugerencias','inventario'] and array_position(parts,null) is null);
-- Quien ya era administrador conserva todo hasta que el dueño lo cambie.
update public.fr_staff set parts=array['clientes','avances','pagos','sugerencias','inventario'] where role='admin';

-- ¿La persona que pregunta puede con alguna de estas partes? El dueño siempre puede.
create function fr_private.may(variadic p_parts text[]) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.fr_staff
    where user_id=(select auth.uid()) and role='admin' and (owner or parts && p_parts))
$$;
revoke all on function fr_private.may(text[]) from public;
grant execute on function fr_private.may(text[]) to authenticated;
-- Desde ahora es solo para clientes. Antes dejaba pasar también a cualquier administrador.
create or replace function fr_private.can_see(p text) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.fr_members where project_id::text=p and user_id=(select auth.uid()))
$$;

-- El nombre y la dirección de la obra los ve quien trabaja con cualquier parte de ella.
create policy staff_read on public.fr_projects for select to authenticated
  using((select fr_private.may('clientes','avances','pagos','sugerencias')));
alter policy staff_all on public.fr_projects using((select fr_private.may('clientes'))) with check((select fr_private.may('clientes')));
alter policy staff_all on public.fr_access using((select fr_private.may('clientes'))) with check((select fr_private.may('clientes')));
alter policy staff_read on public.fr_login_attempts using((select fr_private.may('clientes')));
alter policy staff_unlock on public.fr_login_attempts using((select fr_private.may('clientes')));
alter policy staff_all on public.fr_updates using((select fr_private.may('avances'))) with check((select fr_private.may('avances')));
alter policy staff_all on public.fr_media using((select fr_private.may('avances'))) with check((select fr_private.may('avances')));
alter policy staff_all on public.fr_estimates using((select fr_private.may('pagos'))) with check((select fr_private.may('pagos')));
alter policy staff_all on public.fr_payments using((select fr_private.may('pagos'))) with check((select fr_private.may('pagos')));
alter policy staff_read on public.fr_suggestions using((select fr_private.may('sugerencias')));
alter policy staff_answer on public.fr_suggestions using((select fr_private.may('sugerencias'))) with check((select fr_private.may('sugerencias')));
alter policy staff_remove on public.fr_suggestions using((select fr_private.may('sugerencias')));
alter policy staff_all on public.fr_inventory using((select fr_private.may('inventario'))) with check((select fr_private.may('inventario')));
alter policy staff_all on public.fr_warehouse using((select fr_private.may('inventario'))) with check((select fr_private.may('inventario')));

-- En el depósito, los PDF son los estimados; lo demás son fotos y videos.
create function fr_private.may_file(p_name text) returns boolean language sql stable set search_path='' as $$
  select case when lower(p_name) like '%.pdf' then fr_private.may('pagos') else fr_private.may('avances') end
$$;
revoke all on function fr_private.may_file(text) from public;
grant execute on function fr_private.may_file(text) to authenticated;
alter policy fr_files_read on storage.objects
  using(bucket_id='fixright-obras' and (fr_private.can_see((storage.foldername(name))[1]) or fr_private.may_file(name)));
alter policy fr_files_add on storage.objects with check(bucket_id='fixright-obras' and fr_private.may_file(name));
alter policy fr_files_remove on storage.objects using(bucket_id='fixright-obras' and fr_private.may_file(name));
-- Ya nada la usa. Si algo quedara con la regla vieja, esta línea falla y no se aplica ningún cambio.
drop function fr_private.is_admin();

-- La misma lista de antes, ahora con las partes de cada persona.
drop function public.fr_team();
create function public.fr_team() returns table(user_id uuid,name text,email text,owner boolean,entered boolean,parts text[])
language sql stable security definer set search_path='' as $$
  select s.user_id,s.name,u.email::text,s.owner,u.last_sign_in_at is not null,s.parts
  from public.fr_staff s join auth.users u on u.id=s.user_id
  where fr_private.is_owner() and s.role='admin' order by s.owner desc,s.created_at
$$;
-- Cambia lo que otra persona puede abrir. Vale al instante, aunque tenga la sesión abierta.
create function public.fr_team_set(p_user uuid,p_parts text[]) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not fr_private.is_owner() then return false; end if;
  update public.fr_staff set parts=p_parts where user_id=p_user and role='admin' and not owner;
  return found;
end $$;
revoke all on function public.fr_team(),public.fr_team_set(uuid,text[]) from public,anon;
grant execute on function public.fr_team(),public.fr_team_set(uuid,text[]) to authenticated;
grant insert(parts) on public.fr_staff to service_role;
commit;

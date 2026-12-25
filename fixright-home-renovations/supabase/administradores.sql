-- Administradores del portal. Se ejecuta una vez, después de fixright.sql.
-- El dueño agrega y quita administradores; los demás no pueden, ni quitarle el acceso a él.
begin;
alter table public.fr_staff add column owner boolean not null default false,
  add constraint owner_is_admin check(not owner or role='admin');
create unique index one_owner on public.fr_staff(owner) where owner;
-- El primer administrador, si es el único, queda como dueño.
update public.fr_staff set owner=true where role='admin' and (select count(*) from public.fr_staff)=1;

create function fr_private.is_owner() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.fr_staff where user_id=(select auth.uid()) and owner)
$$;
-- La lista sale vacía para quien no es el dueño. La función de Netlify también la usa para
-- comprobar quién pide el enlace.
create function public.fr_team() returns table(user_id uuid,name text,email text,owner boolean,entered boolean)
language sql stable security definer set search_path='' as $$
  select s.user_id,s.name,u.email::text,s.owner,u.last_sign_in_at is not null
  from public.fr_staff s join auth.users u on u.id=s.user_id
  where fr_private.is_owner() and s.role='admin' order by s.owner desc,s.created_at
$$;
-- Borra la cuenta completa: deja de entrar al instante y sus enlaces ya no sirven.
create function public.fr_team_remove(p_user uuid) returns boolean
language plpgsql security definer set search_path='' as $$
begin
  if not fr_private.is_owner() then return false; end if;
  delete from auth.users where id=(select user_id from public.fr_staff where user_id=p_user and role='admin' and not owner);
  return found;
end $$;
revoke all on function fr_private.is_owner(),public.fr_team(),public.fr_team_remove(uuid) from public,anon;
grant execute on function public.fr_team(),public.fr_team_remove(uuid) to authenticated;
-- Lo que usa la función de Netlify que crea la cuenta de un administrador.
grant insert(user_id,name,role) on public.fr_staff to service_role;
commit;

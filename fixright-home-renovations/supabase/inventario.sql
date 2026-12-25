-- Inventario de herramientas y materiales. Se ejecuta una vez, después de fixright.sql.
-- Solo lo ven y lo cambian los administradores: ni clientes ni empleados.
begin;
create table public.fr_inventory(
  id uuid primary key default gen_random_uuid(),
  kind text not null check(kind in ('tool','material')),
  name text not null check(length(name) between 1 and 140),
  quantity numeric(12,2) not null default 1 check(quantity>=0),
  -- Materiales: cajas, galones, bolsas... y desde qué cantidad hay que comprar más.
  unit text not null default '' check(length(unit)<=30),
  minimum numeric(12,2) check(minimum>=0),
  status text not null default 'available' check(status in ('available','in_use','repair','lost')),
  location text not null default '' check(length(location)<=140),
  -- Posición en el almacén, como en una hoja de cálculo: A1, B3... Vacía si no tiene.
  spot text not null default '' check(spot ~ '^([A-Z][1-9][0-9]?)?$'),
  note text not null default '' check(length(note)<=1000),
  created_at timestamptz not null default now()
);
-- Tamaño del almacén: una sola fila. Las letras son columnas y los números, filas.
create table public.fr_warehouse(
  id boolean primary key default true check(id),
  letters integer not null default 6 check(letters between 1 and 26),
  numbers integer not null default 6 check(numbers between 1 and 99)
);
insert into public.fr_warehouse default values;
alter table public.fr_warehouse enable row level security;
revoke all on public.fr_warehouse from public,anon,authenticated;
grant select,update(letters,numbers) on public.fr_warehouse to authenticated;
create policy staff_all on public.fr_warehouse for all to authenticated using((select fr_private.is_admin())) with check((select fr_private.is_admin()));
alter table public.fr_inventory enable row level security;
revoke all on public.fr_inventory from public,anon,authenticated;
grant select,insert,update,delete on public.fr_inventory to authenticated;
create policy staff_all on public.fr_inventory for all to authenticated using((select fr_private.is_admin())) with check((select fr_private.is_admin()));

-- Suma o resta en la base de datos, para que dos personas a la vez no se borren la cuenta.
-- Usa los permisos de quien la llama: las reglas de arriba también valen aquí.
create function public.fr_inventory_move(p_id uuid,p_change numeric) returns setof public.fr_inventory
language sql set search_path='' as $$
  update public.fr_inventory set quantity=greatest(quantity+p_change,0) where id=p_id returning *
$$;
revoke all on function public.fr_inventory_move(uuid,numeric) from public,anon;
grant execute on function public.fr_inventory_move(uuid,numeric) to authenticated;
commit;

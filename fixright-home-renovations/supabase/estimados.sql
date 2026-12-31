-- Estimados hechos en el portal. Se ejecuta una vez, después de permisos.sql y antes de publicar la página que los usa.
-- Se guardan en fr_estimates, con renglones. Los que ya existían no cambian.
begin;
alter table public.fr_estimates
  -- Cada renglón: {"description":"Piso","quantity":120,"unit":"sq ft","price":4.5}
  add column items jsonb not null default '[]' check(jsonb_typeof(items)='array' and jsonb_array_length(items)<=100),
  add column discount_usd numeric(12,2) not null default 0 check(discount_usd>=0),
  add column client_name text not null default '' check(length(client_name)<=120),
  add column terms text not null default '' check(length(terms)<=4000),
  add column valid_until date,
  add constraint fr_estimates_dates check(valid_until>=issued_on);
-- El borrador lo ve solo el equipo. No lleva PDF: el cliente sí podría abrir los archivos de su obra.
alter table public.fr_estimates drop constraint fr_estimates_status_check;
alter table public.fr_estimates add constraint fr_estimates_status_check check(status in ('draft','pending','approved','declined')),
  add constraint fr_estimates_draft_file check(status<>'draft' or file_path is null);
alter policy client_read on public.fr_estimates using(status<>'draft' and fr_private.can_see(project_id::text));

-- El total sale de los renglones, así nunca dice algo distinto de lo que suman. Cada renglón se redondea al centavo.
create function fr_private.quote_total() returns trigger language plpgsql set search_path='' as $$
declare i jsonb; subtotal numeric:=0;
begin
  -- Sin renglones vale el monto escrito a mano. Lo que no sea una lista lo rechaza la regla de la columna.
  if new.items='[]' or jsonb_typeof(new.items)<>'array' then return new; end if;
  for i in select value from jsonb_array_elements(new.items) loop
    if (jsonb_typeof(i->'description')='string' and length(i->>'description') between 1 and 500
      and jsonb_typeof(i->'unit')='string' and length(i->>'unit')<=30
      and jsonb_typeof(i->'quantity')='number' and jsonb_typeof(i->'price')='number') is not true
    then raise exception 'Renglón incompleto' using errcode='check_violation'; end if;
    if (i->>'quantity')::numeric<=0 or (i->>'price')::numeric<0 then raise exception 'Renglón con números negativos' using errcode='check_violation'; end if;
    subtotal:=subtotal+round((i->>'quantity')::numeric*(i->>'price')::numeric,2);
  end loop;
  new.amount_usd:=subtotal-new.discount_usd;
  return new;
end $$;
create trigger quote_total before insert or update on public.fr_estimates for each row execute function fr_private.quote_total();
commit;

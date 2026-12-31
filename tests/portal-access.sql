-- Prueba de aislamiento del portal. La ejecuta tests/portal-access.sh en una base temporal.
\set ON_ERROR_STOP on
insert into auth.users(id) values('00000000-0000-0000-0000-00000000000a'),('00000000-0000-0000-0000-0000000000c1'),('00000000-0000-0000-0000-0000000000c2'),('00000000-0000-0000-0000-0000000000ff');
insert into public.fr_staff(user_id,role,owner) values('00000000-0000-0000-0000-00000000000a','admin',true);
insert into auth.users(id) values('00000000-0000-0000-0000-0000000000e1');
insert into public.fr_staff(user_id) values('00000000-0000-0000-0000-0000000000e1');
create function pg_temp.as_user(u text) returns void language sql as $$ select set_config('request.jwt.claim.sub',u,false) $$;
create function pg_temp.denied(q text) returns void language plpgsql as $$
declare n bigint;
begin
  begin execute q; get diagnostics n=row_count;
  exception when insufficient_privilege or check_violation or foreign_key_violation then return; end;
  if n>0 then raise exception 'Debió negarse: %',q; end if;
end $$;
create function pg_temp.rows(q text,want bigint) returns void language plpgsql as $$
declare n bigint; begin execute 'select count(*) from '||q into n; if n<>want then raise exception '% devolvió % filas, se esperaban %',q,n,want; end if; end $$;

-- El equipo crea dos obras completas.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.fr_projects(id,title) values('11111111-1111-1111-1111-111111111111','Obra 1'),('22222222-2222-2222-2222-222222222222','Obra 2');
insert into public.fr_updates(id,project_id,progress,note) select gen_random_uuid(),id,40,'Avance' from public.fr_projects;
insert into public.fr_media(project_id,kind,path) select id,'photo',id||'/a.jpg' from public.fr_projects;
insert into public.fr_estimates(project_id,title,amount_usd,status) select id,'Estimado',1000,'approved' from public.fr_projects;
insert into public.fr_payments(project_id,amount_usd) select id,250 from public.fr_projects;
insert into storage.objects(bucket_id,name) select 'fixright-obras',id||'/a.jpg' from public.fr_projects;
-- Una foto no puede colgar del avance de otra obra.
select pg_temp.denied($$insert into public.fr_media(project_id,update_id,kind,path) select '22222222-2222-2222-2222-222222222222',id,'photo','22222222-2222-2222-2222-222222222222/b.jpg' from public.fr_updates where project_id='11111111-1111-1111-1111-111111111111'$$);
-- El equipo escribe factura y teléfono; la sesión del cliente la abre solo Netlify.
insert into public.fr_access(project_id,name,phone,invoice) values('11111111-1111-1111-1111-111111111111','Ana','4045554821','FR-1024'),('22222222-2222-2222-2222-222222222222','Luis','4045550007','FR-1025');
select pg_temp.denied($$insert into public.fr_members(project_id,user_id,email) values('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000c1','x')$$);
set role service_role;
insert into public.fr_members(project_id,user_id,email) values('11111111-1111-1111-1111-111111111111','00000000-0000-0000-0000-0000000000c1','c1@example.com'),('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-0000000000c2','c2@example.com');

-- El cliente 2 deja una sugerencia que el cliente 1 no debe ver.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
insert into public.fr_suggestions(project_id,body) values('22222222-2222-2222-2222-222222222222','Privada');

-- El cliente 1 ve solo su obra y solo puede escribir sugerencias en ella.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
insert into public.fr_suggestions(project_id,body) values('11111111-1111-1111-1111-111111111111','Hola');
select pg_temp.rows('public.'||t,1) from unnest(array['fr_projects','fr_members','fr_updates','fr_media','fr_estimates','fr_payments','fr_suggestions']) t;
select pg_temp.rows('public.'||t||$$ where project_id='22222222-2222-2222-2222-222222222222'$$,0) from unnest(array['fr_members','fr_updates','fr_media','fr_estimates','fr_payments','fr_suggestions']) t;
select pg_temp.rows('storage.objects',1);
select pg_temp.rows('public.'||t,0) from unnest(array['fr_staff','fr_access','fr_login_attempts']) t;
select pg_temp.denied(q) from unnest(array[
  $$insert into public.fr_suggestions(project_id,body) values('22222222-2222-2222-2222-222222222222','x')$$,
  $$insert into public.fr_suggestions(project_id,body,status) values('11111111-1111-1111-1111-111111111111','x','accepted')$$,
  $$update public.fr_suggestions set reply='x'$$,
  $$delete from public.fr_suggestions$$,
  $$insert into public.fr_payments(project_id,amount_usd) values('11111111-1111-1111-1111-111111111111',999)$$,
  $$update public.fr_payments set amount_usd=999$$,
  $$delete from public.fr_payments$$,
  $$update public.fr_estimates set status='declined'$$,
  $$update public.fr_estimates set amount_usd=1$$,
  $$update public.fr_projects set title='x'$$,
  $$insert into public.fr_projects(title) values('x')$$,
  $$insert into public.fr_updates(project_id,progress,note) values('11111111-1111-1111-1111-111111111111',1,'x')$$,
  $$delete from public.fr_media$$,
  $$insert into public.fr_members(project_id,user_id,email) values('22222222-2222-2222-2222-222222222222','00000000-0000-0000-0000-0000000000c1','x')$$,
  $$select public.fr_login('FR-1025','0007','x')$$,
  $$insert into public.fr_access(project_id,name,phone,invoice) values('22222222-2222-2222-2222-222222222222','Z','4045551111','Z1')$$,
  $$update public.fr_access set phone='4045551111'$$,
  $$delete from public.fr_login_attempts$$,
  $$insert into public.fr_staff(user_id) values('00000000-0000-0000-0000-0000000000c1')$$,
  $$insert into storage.objects(bucket_id,name) values('fixright-obras','11111111-1111-1111-1111-111111111111/x.jpg')$$,
  $$delete from storage.objects$$]) q;

-- Estimados con renglones: el total sale de los renglones y el borrador no lo ve el cliente.
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.fr_estimates(id,project_id,title,amount_usd,status,discount_usd,items) values('44444444-4444-4444-4444-444444444444','11111111-1111-1111-1111-111111111111','Baño',1,'draft',10,
  '[{"description":"Cerámica","quantity":12.5,"unit":"sq ft","price":4.33},{"description":"Pintura","quantity":1,"unit":"","price":300}]');
select pg_temp.rows($$public.fr_estimates where status='draft' and amount_usd=344.13$$,1);
update public.fr_estimates set amount_usd=5 where status='draft';
select pg_temp.rows($$public.fr_estimates where status='draft' and amount_usd=344.13$$,1);
select pg_temp.denied('update public.fr_estimates set '||x||$$ where status='draft'$$) from unnest(array['discount_usd=400','valid_until=issued_on-1',$$file_path=project_id||'/z.pdf'$$,$$items='{}'$$,
  $$items='[{"description":"","quantity":1,"unit":"","price":1}]'$$,$$items='[{"description":"x","quantity":-1,"unit":"","price":1}]'$$,$$items='[{"description":"x","quantity":1,"price":1}]'$$,$$items='[{"description":"x","quantity":"1","unit":"","price":1}]'$$,$$items='[7]'$$]) x;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.rows('public.fr_estimates',1);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
update public.fr_estimates set status='pending' where status='draft';
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c1');
select pg_temp.rows($$public.fr_estimates where jsonb_array_length(items)=2$$,1);
select pg_temp.denied($$update public.fr_estimates set items='[]'$$);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.rows('public.fr_estimates',1);

-- Una cuenta sin obra no ve nada; sin sesión no hay ni permiso de lectura.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000ff');
select pg_temp.rows('public.'||t,0) from unnest(array['fr_staff','fr_projects','fr_members','fr_access','fr_login_attempts','fr_updates','fr_media','fr_estimates','fr_payments','fr_suggestions']) t;
select pg_temp.rows('storage.objects',0);
-- Un empleado todavía no ve ninguna obra ni monto.
select pg_temp.as_user('00000000-0000-0000-0000-0000000000e1');
select pg_temp.rows('public.'||t,0) from unnest(array['fr_projects','fr_access','fr_updates','fr_media','fr_estimates','fr_payments','fr_suggestions']) t;
select pg_temp.denied($$update public.fr_staff set role='admin'$$);
set role anon;
select pg_temp.as_user('');
select pg_temp.denied('select * from public.'||t) from unnest(array['fr_staff','fr_projects','fr_members','fr_access','fr_login_attempts','fr_updates','fr_media','fr_estimates','fr_payments','fr_suggestions']) t;

-- Inventario: solo los administradores. Se prueba con un cliente, un empleado y sin sesión.
reset role;
insert into public.fr_inventory(id,kind,name,quantity,minimum) values('33333333-3333-3333-3333-333333333333','material','Boquilla',2,3);
create function pg_temp.moved(change numeric,want numeric) returns void language plpgsql as $$
declare got numeric:=(select quantity from public.fr_inventory_move('33333333-3333-3333-3333-333333333333',change));
begin if got is distinct from want then raise exception 'Mover % dio %, se esperaba %',change,got,want; end if; end $$;
set role authenticated;
create function pg_temp.no_inventory(u text) returns void language plpgsql as $$
begin
  perform pg_temp.as_user(u);
  perform pg_temp.rows('public.fr_inventory',0);
  perform pg_temp.moved(5,null);
  perform pg_temp.denied($q$insert into public.fr_inventory(kind,name) values('tool','x')$q$);
  perform pg_temp.denied($q$update public.fr_inventory set quantity=9$q$);
  perform pg_temp.denied($q$delete from public.fr_inventory$q$);
  perform pg_temp.rows('public.fr_warehouse',0);
  perform pg_temp.denied($q$update public.fr_warehouse set letters=1$q$);
end $$;
select pg_temp.no_inventory(u) from unnest(array['00000000-0000-0000-0000-0000000000c1','00000000-0000-0000-0000-0000000000e1','00000000-0000-0000-0000-0000000000ff']) u;
set role anon;
select pg_temp.as_user('');
select pg_temp.denied('select * from public.'||t) from unnest(array['fr_inventory','fr_warehouse']) t;
select pg_temp.denied($$select * from public.fr_inventory_move('33333333-3333-3333-3333-333333333333',1)$$);
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
insert into public.fr_inventory(kind,name,status) values('tool','Sierra','repair');
select pg_temp.rows('public.fr_inventory',2);
select pg_temp.moved(1.5,3.5);
update public.fr_inventory set spot='B3';
select pg_temp.denied($$update public.fr_inventory set spot='3B'$$);
update public.fr_warehouse set letters=8,numbers=10;
select pg_temp.rows('public.fr_warehouse where letters=8 and numbers=10',1);
select pg_temp.denied($$insert into public.fr_warehouse default values$$);
select pg_temp.moved(-10,0);
delete from public.fr_inventory where kind='tool';
select pg_temp.rows('public.fr_inventory',1);

-- El equipo ve las dos obras y contesta.
set role authenticated;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.rows('public.fr_projects',2);
select pg_temp.rows('public.fr_suggestions',2);
update public.fr_suggestions set status='accepted',reply='Ok';
delete from public.fr_updates;
select pg_temp.rows('public.fr_media',2);

-- Entrada con factura y teléfono.
create function pg_temp.login(inv text,pin text,ip text,want text) returns void language plpgsql as $$
declare r jsonb:=public.fr_login(inv,pin,ip); begin if r->>'status'<>want then raise exception '% % % dio %, se esperaba %',inv,pin,ip,r,want; end if; end $$;
set role service_role;
select pg_temp.login('#fr 1024','4821','a','ok');
select pg_temp.login('FR-1025','4821','a','wrong');
select pg_temp.login('FR-1025','0007','a','ok');
-- Cinco fallos cierran una hora, aunque después acierte y venga de otra conexión.
select pg_temp.login('FR-1024','0000','b'||n,'wrong') from generate_series(1,5) n;
select pg_temp.login('FR-1024','4821','c','locked');
select pg_temp.login('NOEXISTE','0000','n'||n,'wrong') from generate_series(1,5) n;
select pg_temp.login('NOEXISTE','0000','c','locked');
-- Pasa la hora; cinco fallos más la cierran hasta que el equipo la desbloquee.
reset role; update public.fr_login_attempts set locked_until=now()-interval '1 minute' where key='inv:FR1024'; set role service_role;
select pg_temp.login('FR-1024','0000','d'||n,'wrong') from generate_series(1,5) n;
reset role; update public.fr_login_attempts set since=now()-interval '90 days' where key='inv:FR1024'; set role service_role;
select pg_temp.login('FR-1024','4821','c','locked');
set role authenticated;
delete from public.fr_login_attempts where key='inv:FR1024';
set role service_role;
select pg_temp.login('FR-1024','4821','c','ok');
-- Una conexión que prueba muchas facturas también se cierra.
select pg_temp.login('X'||n,'0000','robot','wrong') from generate_series(1,20) n;
select pg_temp.login('FR-1025','0007','robot','locked');
select pg_temp.login('FR-1025','0007','c','ok');
-- Cambiar el teléfono corta la sesión abierta.
set role authenticated;
update public.fr_access set phone='4045559999' where invoice_key='FR1024';
reset role;
select pg_temp.rows($$public.fr_members where project_id='11111111-1111-1111-1111-111111111111'$$,0);
select pg_temp.rows('public.fr_members',1);

-- Administradores: solo el dueño ve la lista y quita a otros; nadie lo quita a él.
insert into auth.users(id,email) values('00000000-0000-0000-0000-0000000000b1','b1@example.com');
set role service_role;
insert into public.fr_staff(user_id,name,role,parts) values('00000000-0000-0000-0000-0000000000b1','Eva','admin',array['clientes']);
set role authenticated;
create function pg_temp.removes(u uuid,want boolean) returns void language plpgsql as $$
begin if public.fr_team_remove(u)<>want then raise exception 'Quitar % no dio %',u,want; end if; end $$;
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.rows('public.fr_projects',2);
select pg_temp.rows('public.fr_team()',0);
select pg_temp.removes('00000000-0000-0000-0000-00000000000a',false);
select pg_temp.denied($$update public.fr_staff set owner=true$$);
select pg_temp.denied($$insert into public.fr_staff(user_id,role) values('00000000-0000-0000-0000-0000000000c1','admin')$$);
create function pg_temp.sets(u uuid,p text[],want boolean) returns void language plpgsql as $$
begin if public.fr_team_set(u,p)<>want then raise exception 'Cambiar % a % no dio %',u,p,want; end if; end $$;
select pg_temp.sets('00000000-0000-0000-0000-0000000000b1',array['pagos'],false);
select pg_temp.denied($$update public.fr_staff set parts=array['pagos']$$);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000c2');
select pg_temp.rows('public.fr_team()',0);
select pg_temp.removes('00000000-0000-0000-0000-0000000000b1',false);
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.rows('public.fr_team()',2);
select pg_temp.removes('00000000-0000-0000-0000-00000000000a',false);
select pg_temp.removes('00000000-0000-0000-0000-0000000000c2',false);
select pg_temp.sets('00000000-0000-0000-0000-00000000000a',array[]::text[],false);
select pg_temp.sets('00000000-0000-0000-0000-0000000000e1',array['pagos'],false);
select pg_temp.denied($$select public.fr_team_set('00000000-0000-0000-0000-0000000000b1',array['todo'])$$);
select pg_temp.denied($$select public.fr_team_set('00000000-0000-0000-0000-0000000000b1',array[null])$$);

-- Permisos por persona: las 32 combinaciones de casillas. Cada una abre lo suyo y nada más.
reset role;
insert into public.fr_updates(project_id,progress,note) select id,50,'Avance' from public.fr_projects;
insert into storage.objects(bucket_id,name) select 'fixright-obras',id||'/e.PDF' from public.fr_projects;
insert into public.fr_login_attempts(key,failures) values('inv:PRUEBA',1);
-- Lee y luego intenta escribir en todo. La excepción del final deshace lo que escribió.
create function pg_temp.tries(q text) returns bigint language plpgsql as $$
declare n bigint;
begin
  begin execute q; get diagnostics n=row_count; raise exception using errcode='P0099';
  exception when sqlstate 'P0099' then return n; when insufficient_privilege then return 0; end;
end $$;
create function pg_temp.sees(q text) returns bigint language plpgsql as $$ declare n bigint; begin execute 'select count(*) from '||q into n; return n; end $$;
create table pg_temp.asks(part text,q text,write boolean);
insert into pg_temp.asks select part,'public.'||t,false from (values('clientes','fr_access'),('clientes','fr_login_attempts'),('avances','fr_updates'),('avances','fr_media'),
  ('pagos','fr_estimates'),('pagos','fr_payments'),('sugerencias','fr_suggestions'),('inventario','fr_inventory'),('inventario','fr_warehouse')) x(part,t);
insert into pg_temp.asks values
  ('avances',$$storage.objects where name like '%.jpg'$$,false),('pagos',$$storage.objects where name like '%.PDF'$$,false),
  ('clientes',$$insert into public.fr_projects(title) values('x')$$,true),('clientes',$$update public.fr_projects set title='x'$$,true),
  ('clientes',$$update public.fr_access set name='x'$$,true),('clientes',$$delete from public.fr_access$$,true),('clientes',$$delete from public.fr_login_attempts$$,true),
  ('avances',$$insert into public.fr_updates(project_id,progress,note) values('11111111-1111-1111-1111-111111111111',1,'x')$$,true),
  ('avances',$$update public.fr_updates set progress=1$$,true),('avances',$$delete from public.fr_media$$,true),
  ('avances',$$insert into public.fr_media(project_id,kind,path) values('11111111-1111-1111-1111-111111111111','photo','11111111-1111-1111-1111-111111111111/z.jpg')$$,true),
  ('avances',$$insert into storage.objects(bucket_id,name) values('fixright-obras','11111111-1111-1111-1111-111111111111/z.mp4')$$,true),
  ('avances',$$delete from storage.objects where name like '%.jpg'$$,true),
  ('pagos',$$insert into public.fr_estimates(project_id,title,amount_usd) values('11111111-1111-1111-1111-111111111111','x',1)$$,true),
  ('pagos',$$update public.fr_estimates set amount_usd=1$$,true),
  ('pagos',$$insert into public.fr_payments(project_id,amount_usd) values('11111111-1111-1111-1111-111111111111',1)$$,true),('pagos',$$delete from public.fr_payments$$,true),
  ('pagos',$$insert into storage.objects(bucket_id,name) values('fixright-obras','11111111-1111-1111-1111-111111111111/z.pdf')$$,true),
  ('pagos',$$delete from storage.objects where name like '%.PDF'$$,true),
  ('sugerencias',$$update public.fr_suggestions set reply='x'$$,true),('sugerencias',$$delete from public.fr_suggestions$$,true),
  ('inventario',$$insert into public.fr_inventory(kind,name) values('tool','x')$$,true),('inventario',$$update public.fr_warehouse set letters=2$$,true),
  ('inventario',$$select * from public.fr_inventory_move('33333333-3333-3333-3333-333333333333',1)$$,true);
grant select on pg_temp.asks to authenticated;
do $$ declare a record; begin for a in select * from pg_temp.asks where not write loop
  if pg_temp.sees(a.q)=0 then raise exception 'Sin datos para probar: %',a.q; end if; end loop; end $$;
create function pg_temp.check_parts(mine text[]) returns void language plpgsql as $$
declare a record; got boolean;
begin
  perform pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
  perform pg_temp.sets('00000000-0000-0000-0000-0000000000b1',mine,true);
  perform pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
  perform pg_temp.rows('public.fr_projects',case when mine && array['clientes','avances','pagos','sugerencias'] then 2 else 0 end);
  for a in select * from pg_temp.asks loop
    got:=case when a.write then pg_temp.tries(a.q) else pg_temp.sees(a.q) end>0;
    if got<>(a.part=any(mine)) then raise exception 'Con % dio % en: %',mine,got,a.q; end if;
  end loop;
end $$;
set role authenticated;
select pg_temp.check_parts(array(select p from unnest(array['clientes','avances','pagos','sugerencias','inventario']) with ordinality u(p,i) where n & (1<<(i-1)::int)>0)) from generate_series(0,31) n;
select pg_temp.as_user('00000000-0000-0000-0000-00000000000a');
select pg_temp.rows($$public.fr_team() where name='Eva' and cardinality(parts)=5$$,1);
-- El dueño puede con todo aunque no tenga ninguna parte marcada.
do $$ declare a record; begin for a in select * from pg_temp.asks loop
  if (case when a.write then pg_temp.tries(a.q) else pg_temp.sees(a.q) end)=0 then raise exception 'El dueño no pudo: %',a.q; end if; end loop; end $$;
select pg_temp.removes('00000000-0000-0000-0000-0000000000b1',true);
select pg_temp.as_user('00000000-0000-0000-0000-0000000000b1');
select pg_temp.rows('public.fr_projects',0);
set role anon;
select pg_temp.denied('select * from public.fr_team()');
reset role;
\echo AISLAMIENTO OK

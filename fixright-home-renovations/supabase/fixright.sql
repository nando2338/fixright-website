-- Portal de clientes de FixRight ("Mi obra").
-- Ejecutar una sola vez en un proyecto de Supabase vacío y exclusivo de FixRight.
-- Pasos completos: docs/portal-clientes.md
begin;
create schema if not exists fr_private;

-- Equipo de FixRight: ve y edita todas las obras.
create table public.fr_staff(
  user_id uuid primary key references auth.users on delete cascade,
  created_at timestamptz not null default now()
);
create table public.fr_projects(
  id uuid primary key default gen_random_uuid(),
  title text not null check(length(title) between 1 and 140),
  address text not null default '' check(length(address)<=200),
  status text not null default 'active' check(status in ('planning','active','paused','done')),
  start_date date,
  target_date date,
  created_at timestamptz not null default now()
);
-- Clientes: cada fila da acceso a una sola obra.
create table public.fr_members(
  project_id uuid not null references public.fr_projects on delete cascade,
  user_id uuid not null references auth.users on delete cascade,
  email text not null,
  created_at timestamptz not null default now(),
  primary key(project_id,user_id)
);
create table public.fr_updates(
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.fr_projects on delete cascade,
  happened_on date not null default current_date,
  progress integer not null check(progress between 0 and 100),
  note text not null check(length(note) between 1 and 2000),
  created_at timestamptz not null default now(),
  unique(id,project_id)
);
create table public.fr_media(
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.fr_projects on delete cascade,
  update_id uuid,
  kind text not null check(kind in ('photo','video')),
  path text not null unique,
  caption text not null default '' check(length(caption)<=200),
  created_at timestamptz not null default now(),
  -- Una foto solo puede colgar de un avance de su misma obra.
  foreign key(update_id,project_id) references public.fr_updates(id,project_id) on delete set null(update_id),
  check(split_part(path,'/',1)=project_id::text)
);
create table public.fr_estimates(
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.fr_projects on delete cascade,
  title text not null check(length(title) between 1 and 140),
  detail text not null default '' check(length(detail)<=4000),
  amount_usd numeric(12,2) not null check(amount_usd>=0),
  status text not null default 'pending' check(status in ('pending','approved','declined')),
  issued_on date not null default current_date,
  file_path text check(file_path is null or split_part(file_path,'/',1)=project_id::text),
  created_at timestamptz not null default now()
);
create table public.fr_payments(
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.fr_projects on delete cascade,
  paid_on date not null default current_date,
  amount_usd numeric(12,2) not null check(amount_usd>0),
  method text not null default 'other' check(method in ('cash','check','zelle','card','transfer','other')),
  note text not null default '' check(length(note)<=300),
  created_at timestamptz not null default now()
);
create table public.fr_suggestions(
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.fr_projects on delete cascade,
  author uuid default auth.uid() references auth.users on delete set null,
  body text not null check(length(body) between 1 and 1500),
  status text not null default 'new' check(status in ('new','reviewing','accepted','declined')),
  reply text not null default '' check(length(reply)<=1500),
  created_at timestamptz not null default now()
);
create index on public.fr_members(user_id);
create index on public.fr_updates(project_id);
create index on public.fr_media(project_id);
create index on public.fr_estimates(project_id);
create index on public.fr_payments(project_id);
create index on public.fr_suggestions(project_id);

-- Estas dos funciones deciden todo el acceso. Son "security definer" para poder
-- leer fr_staff y fr_members sin depender de las reglas de esas tablas.
create function fr_private.is_staff() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.fr_staff where user_id=(select auth.uid()))
$$;
create function fr_private.can_see(p text) returns boolean language sql stable security definer set search_path='' as $$
  select fr_private.is_staff() or exists(
    select 1 from public.fr_members where project_id::text=p and user_id=(select auth.uid()))
$$;
revoke all on function fr_private.is_staff(),fr_private.can_see(text) from public;
grant usage on schema fr_private to authenticated;
grant execute on function fr_private.is_staff(),fr_private.can_see(text) to authenticated;

alter table public.fr_staff enable row level security;
alter table public.fr_projects enable row level security;
alter table public.fr_members enable row level security;
alter table public.fr_updates enable row level security;
alter table public.fr_media enable row level security;
alter table public.fr_estimates enable row level security;
alter table public.fr_payments enable row level security;
alter table public.fr_suggestions enable row level security;

revoke all on public.fr_staff,public.fr_projects,public.fr_members,public.fr_updates,public.fr_media,
  public.fr_estimates,public.fr_payments,public.fr_suggestions from public,anon,authenticated;
grant select on public.fr_staff to authenticated;
grant select,insert,update on public.fr_projects to authenticated;
grant select,delete on public.fr_members to authenticated;
grant select,insert,update,delete on public.fr_updates,public.fr_media,public.fr_estimates,public.fr_payments to authenticated;
grant select,delete on public.fr_suggestions to authenticated;
-- El cliente escribe su sugerencia; el estado y la respuesta solo los cambia el equipo.
grant insert(project_id,body),update(status,reply) on public.fr_suggestions to authenticated;
-- Lo que usa la función de Netlify que crea los accesos.
grant select on public.fr_staff,public.fr_projects to service_role;
grant select,insert,update on public.fr_members to service_role;

create policy own_staff_row on public.fr_staff for select to authenticated using(user_id=(select auth.uid()));
create policy staff_all on public.fr_projects for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_all on public.fr_members for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_all on public.fr_updates for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_all on public.fr_media for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_all on public.fr_estimates for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_all on public.fr_payments for all to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_read on public.fr_suggestions for select to authenticated using((select fr_private.is_staff()));
create policy staff_answer on public.fr_suggestions for update to authenticated using((select fr_private.is_staff())) with check((select fr_private.is_staff()));
create policy staff_remove on public.fr_suggestions for delete to authenticated using((select fr_private.is_staff()));

create policy client_read on public.fr_projects for select to authenticated using(fr_private.can_see(id::text));
create policy client_read on public.fr_members for select to authenticated using(user_id=(select auth.uid()));
create policy client_read on public.fr_updates for select to authenticated using(fr_private.can_see(project_id::text));
create policy client_read on public.fr_media for select to authenticated using(fr_private.can_see(project_id::text));
create policy client_read on public.fr_estimates for select to authenticated using(fr_private.can_see(project_id::text));
create policy client_read on public.fr_payments for select to authenticated using(fr_private.can_see(project_id::text));
create policy client_read on public.fr_suggestions for select to authenticated using(fr_private.can_see(project_id::text));
create policy client_suggest on public.fr_suggestions for insert to authenticated
  with check(author=(select auth.uid()) and fr_private.can_see(project_id::text));

-- Fotos, videos y PDF: depósito privado. La primera carpeta es el id de la obra.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('fixright-obras','fixright-obras',false,52428800,
  array['image/jpeg','image/png','image/webp','video/mp4','video/quicktime','video/webm','application/pdf']);
create policy fr_files_read on storage.objects for select to authenticated
  using(bucket_id='fixright-obras' and fr_private.can_see((storage.foldername(name))[1]));
create policy fr_files_add on storage.objects for insert to authenticated
  with check(bucket_id='fixright-obras' and (select fr_private.is_staff()));
create policy fr_files_remove on storage.objects for delete to authenticated
  using(bucket_id='fixright-obras' and (select fr_private.is_staff()));
commit;

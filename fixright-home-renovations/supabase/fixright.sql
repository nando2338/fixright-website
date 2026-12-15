-- Run once in an empty, dedicated Supabase project. Confirm email verification is enabled.
begin;
create schema if not exists fr_private;
create table public.fr_projects(id uuid primary key default gen_random_uuid(), title text not null check(length(title) between 1 and 140), created_at timestamptz default now());
create table public.fr_members(project_id uuid references public.fr_projects on delete cascade, member uuid references auth.users on delete cascade, role text not null check(role in ('admin','client','crew','guest')), primary key(project_id,member));
create table public.fr_reports(id uuid primary key default gen_random_uuid(), project_id uuid not null references public.fr_projects on delete cascade, author uuid not null default auth.uid() references auth.users, progress integer not null check(progress between 0 and 100), note text not null check(length(note) between 1 and 1500), approved boolean not null default false, created_at timestamptz not null default now());
create table public.fr_messages(id uuid primary key default gen_random_uuid(), project_id uuid not null references public.fr_projects on delete cascade, author uuid not null default auth.uid() references auth.users, body text not null check(length(body) between 1 and 1500), created_at timestamptz not null default now());
create table public.fr_payments(id uuid primary key default gen_random_uuid(), project_id uuid not null references public.fr_projects on delete cascade, description text not null, amount_usd numeric(12,2) not null check(amount_usd>=0), paid boolean default false);
alter table public.fr_members enable row level security;
alter table public.fr_projects enable row level security;
alter table public.fr_reports enable row level security;
alter table public.fr_messages enable row level security;
alter table public.fr_payments enable row level security;
revoke all on public.fr_members,public.fr_projects,public.fr_reports,public.fr_messages,public.fr_payments from public,anon,authenticated;
grant select on public.fr_members,public.fr_projects,public.fr_reports,public.fr_messages,public.fr_payments to authenticated;
grant insert(project_id,progress,note),update(approved) on public.fr_reports to authenticated;
grant insert(project_id,body) on public.fr_messages to authenticated;
create policy own_roles on public.fr_members for select to authenticated using(member=(select auth.uid()));
create function fr_private.my_role(p uuid) returns text language sql stable security invoker set search_path='' as $$
select role from public.fr_members where project_id=p and member=(select auth.uid())
$$;
revoke all on function fr_private.my_role(uuid) from public;
grant usage on schema fr_private to authenticated;
grant execute on function fr_private.my_role(uuid) to authenticated;
create policy member_project on public.fr_projects for select to authenticated using(fr_private.my_role(id) is not null);
create policy read_reports on public.fr_reports for select to authenticated using(fr_private.my_role(project_id) in ('admin','crew') or (approved and fr_private.my_role(project_id) in ('client','guest')));
create policy write_report on public.fr_reports for insert to authenticated with check(author=(select auth.uid()) and not approved and fr_private.my_role(project_id) in ('admin','crew'));
create policy approve_report on public.fr_reports for update to authenticated using(fr_private.my_role(project_id)='admin') with check(fr_private.my_role(project_id)='admin');
create policy read_messages on public.fr_messages for select to authenticated using(fr_private.my_role(project_id) in ('admin','client'));
create policy send_messages on public.fr_messages for insert to authenticated with check(author=(select auth.uid()) and fr_private.my_role(project_id) in ('admin','client'));
create policy billing on public.fr_payments for select to authenticated using(fr_private.my_role(project_id) in ('client','admin'));
commit;

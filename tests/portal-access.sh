#!/usr/bin/env bash
# Comprueba en un PostgreSQL temporal que cada cliente vea solo su obra.
# Necesita PostgreSQL 15 o más nuevo instalado. No toca Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
bin=${PG_BIN:-$(ls -d /usr/lib/postgresql/*/bin | sort -V | tail -1)}
dir=$(mktemp -d); run=(); [ "$(id -u)" = 0 ] && { chown postgres "$dir"; run=(runuser -u postgres --); }
trap '"${run[@]}" "$bin/pg_ctl" -D "$dir/db" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$dir"' EXIT
"${run[@]}" "$bin/initdb" -D "$dir/db" -U postgres >/dev/null
"${run[@]}" "$bin/pg_ctl" -D "$dir/db" -o "-k $dir -c listen_addresses=''" -l "$dir/log" -w start >/dev/null
sql=("$bin/psql" -h "$dir" -U postgres -q -v ON_ERROR_STOP=1 -o /dev/null)
# Lo mínimo de Supabase que usa el archivo SQL.
"${run[@]}" "${sql[@]}" <<'SQL'
create role anon; create role authenticated; create role service_role bypassrls;
create schema auth; create schema storage;
create table auth.users(id uuid primary key,email varchar(255),last_sign_in_at timestamptz);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name,'/'))[1:array_length(string_to_array(name,'/'),1)-1] $$;
grant usage on schema auth,storage to anon,authenticated,service_role;
grant all on storage.objects to anon,authenticated;
-- Supabase puede dar permisos de más a las tablas nuevas; el SQL debe quitarlos.
alter default privileges in schema public grant all on tables to anon,authenticated,service_role;
SQL
"${run[@]}" "${sql[@]}" < fixright-home-renovations/supabase/fixright.sql
"${run[@]}" "${sql[@]}" < fixright-home-renovations/supabase/administradores.sql
"${run[@]}" "${sql[@]}" < fixright-home-renovations/supabase/inventario.sql
"${run[@]}" "${sql[@]}" < fixright-home-renovations/supabase/permisos.sql
"${run[@]}" "${sql[@]}" < tests/portal-access.sql

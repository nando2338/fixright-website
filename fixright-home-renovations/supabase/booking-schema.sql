-- Apply only to a verified, dedicated FixRight database.
-- No existing tables are changed. No access from browsers.
begin;
create table public.fixright_booking_slots (
  request_id uuid primary key,
  fingerprint text not null check (fingerprint ~ '^[a-f0-9]{64}$'),
  slot_start timestamptz not null,
  slot_end timestamptz not null,
  event_id text not null unique check (event_id ~ '^[a-f0-9]{64}$'),
  state text not null check (state in ('holding','confirmed','uncertain','released','canceled')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (slot_end = slot_start + interval '60 minutes'),
  check (extract(isodow from slot_start at time zone 'America/New_York') between 1 and 5),
  check ((slot_start at time zone 'America/New_York')::time >= time '09:00'),
  check ((slot_start at time zone 'America/New_York')::time <= time '16:00'),
  check (extract(minute from slot_start at time zone 'America/New_York') in (0,30)),
  check (extract(second from slot_start at time zone 'America/New_York') = 0),
  constraint fixright_no_overlap exclude using gist
    (tstzrange(slot_start, slot_end, '[)') with &&)
    where (state in ('holding','confirmed','uncertain'))
);
alter table public.fixright_booking_slots enable row level security;
revoke all on public.fixright_booking_slots from public, anon, authenticated;
grant select, insert, update on public.fixright_booking_slots to service_role;
commit;

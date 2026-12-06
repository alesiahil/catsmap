-- CatMap: начальная схема (MVP: фазы 1–2)
-- Все обращения к данным идут через сервер с service role; RLS включён без политик как страховка.

create extension if not exists postgis;
create extension if not exists pgcrypto;

-- ---------- Пользователи ----------
create table users (
  id              uuid primary key default gen_random_uuid(),
  telegram_id     bigint not null unique,
  display_name    text not null,
  username        text,
  photo_url       text,
  notify_visits    boolean not null default true,  -- новые отметки на моих точках
  notify_reminders boolean not null default true,  -- напоминания о моих визитах
  notify_messages  boolean not null default true,  -- сообщения в обсуждениях
  created_at      timestamptz not null default now()
);

-- ---------- Точки кормления ----------
create table points (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(name) between 1 and 80),
  location        geography(Point, 4326) not null,
  place_hint      text,                       -- «за гаражами, у третьего подъезда»
  photo_path      text,
  stale_after_hours int not null default 24 check (stale_after_hours between 1 and 168),
  created_by      uuid not null references users(id),
  created_at      timestamptz not null default now(),
  is_demo         boolean not null default false
);
create index points_location_idx on points using gist (location);

create type member_role as enum ('owner', 'admin', 'member');

create table point_members (
  point_id        uuid not null references points(id) on delete cascade,
  user_id         uuid not null references users(id) on delete cascade,
  role            member_role not null default 'member',
  notify          boolean not null default true,
  joined_at       timestamptz not null default now(),
  primary key (point_id, user_id)
);
create index point_members_user_idx on point_members (user_id);

create table point_invites (
  token           text primary key default encode(gen_random_bytes(12), 'hex'),
  point_id        uuid not null references points(id) on delete cascade,
  created_by      uuid not null references users(id),
  expires_at      timestamptz not null default now() + interval '14 days',
  created_at      timestamptz not null default now()
);

-- ---------- Коты ----------
create type cat_sex as enum ('unknown', 'male', 'female');
create type cat_origin as enum ('unknown', 'likely_stray', 'likely_owned', 'owned_confirmed');
create type cat_sterilized as enum ('unknown', 'yes', 'no');

create table cats (
  id              uuid primary key default gen_random_uuid(),
  name            text,                        -- кличка необязательна
  color           text not null,               -- «серый, белая грудка»
  features        text,                        -- «белые передние лапы»
  sex             cat_sex not null default 'unknown',
  age_hint        text,
  behavior        text,
  origin          cat_origin not null default 'unknown',
  sterilized      cat_sterilized not null default 'unknown',
  main_photo_path text,
  merged_into     uuid references cats(id),   -- для объединения дублей с сохранением истории
  created_by      uuid not null references users(id),
  created_at      timestamptz not null default now(),
  is_demo         boolean not null default false
);

create table cat_photos (
  id              uuid primary key default gen_random_uuid(),
  cat_id          uuid not null references cats(id) on delete cascade,
  path            text not null,
  uploaded_by     uuid not null references users(id),
  created_at      timestamptz not null default now()
);

-- Один кот может жить/появляться на нескольких точках
create table cat_points (
  cat_id          uuid not null references cats(id) on delete cascade,
  point_id        uuid not null references points(id) on delete cascade,
  added_at        timestamptz not null default now(),
  primary key (cat_id, point_id)
);
create index cat_points_point_idx on cat_points (point_id);

-- ---------- Визиты (append-only журнал) ----------
create type food_state as enum ('present', 'absent', 'unknown');

create table visits (
  id                uuid primary key default gen_random_uuid(),
  point_id          uuid not null references points(id) on delete cascade,
  user_id           uuid not null references users(id),
  visited_at        timestamptz not null default now(),   -- можно указать прошедшее время
  food_on_arrival   food_state not null default 'unknown',
  left_food         boolean not null default false,
  added_water       boolean not null default false,
  cleaned_up        boolean not null default false,
  food_after        food_state not null default 'unknown',
  food_note         text,                                 -- «пакетик влажного + горсть сухого»
  comment           text,
  photo_path        text,
  client_request_id uuid not null unique,                 -- защита от двойного «Сохранить»
  created_at        timestamptz not null default now(),
  is_demo           boolean not null default false,
  check (visited_at <= now() + interval '5 minutes')
);
create index visits_point_time_idx on visits (point_id, visited_at desc);

create type sighting_status as enum ('ate', 'seen', 'not_seen', 'unsure');

create table visit_cats (
  visit_id        uuid not null references visits(id) on delete cascade,
  cat_id          uuid not null references cats(id) on delete cascade,
  status          sighting_status not null,
  primary key (visit_id, cat_id)
);
create index visit_cats_cat_idx on visit_cats (cat_id);

-- ---------- График ----------
create type plan_status as enum ('planned', 'done', 'cancelled');

create table planned_visits (
  id              uuid primary key default gen_random_uuid(),
  point_id        uuid not null references points(id) on delete cascade,
  user_id         uuid not null references users(id) on delete cascade,
  plan_date       date not null,                       -- дата по Europe/Minsk
  time_of_day     text check (time_of_day in ('morning', 'day', 'evening')),
  status          plan_status not null default 'planned',
  visit_id        uuid references visits(id),          -- связь с фактом выполнения
  reminded_at     timestamptz,
  created_at      timestamptz not null default now()
);
create index planned_visits_point_date_idx on planned_visits (point_id, plan_date);

-- ---------- Обсуждение ----------
create table point_messages (
  id              uuid primary key default gen_random_uuid(),
  point_id        uuid not null references points(id) on delete cascade,
  user_id         uuid not null references users(id),
  body            text not null check (char_length(body) between 1 and 2000),
  created_at      timestamptz not null default now()
);
create index point_messages_point_time_idx on point_messages (point_id, created_at desc);

-- ---------- Производные представления ----------

-- Последнее наблюдение каждого кота (ate/seen) — для «последний раз видели»
create view cat_last_seen as
select vc.cat_id,
       max(v.visited_at) as last_seen_at
from visit_cats vc
join visits v on v.id = vc.visit_id
where vc.status in ('ate', 'seen')
group by vc.cat_id;

-- Статус точки для карты (см. docs/ARCHITECTURE.md)
create view point_status as
with last_visit as (
  select distinct on (point_id) *
  from visits
  order by point_id, visited_at desc
),
fed_today as (
  select point_id, max(visited_at) as last_fed_at
  from visits
  where left_food
    and (visited_at at time zone 'Europe/Minsk')::date = (now() at time zone 'Europe/Minsk')::date
  group by point_id
)
select p.id as point_id,
       lv.visited_at as last_visit_at,
       lv.food_after as last_food_after,
       ft.last_fed_at,
       (select count(*) from cat_points cp where cp.point_id = p.id) as cats_count,
       case
         when lv.id is null then 'unknown'
         when ft.last_fed_at is not null then 'fed_today'
         when lv.visited_at < now() - make_interval(hours => p.stale_after_hours) then 'stale'
         when lv.food_after = 'present' then 'food_present'
         when lv.food_after = 'absent' then 'no_food'
         else 'stale'
       end as status
from points p
left join last_visit lv on lv.point_id = p.id
left join fed_today ft on ft.point_id = p.id;

-- Поиск точек рядом (проверка дублей при создании)
create function points_nearby(lat double precision, lng double precision, radius_m double precision default 50)
returns table (id uuid, name text, distance_m double precision)
language sql stable as $$
  select p.id, p.name,
         st_distance(p.location, st_setsrid(st_makepoint(lng, lat), 4326)::geography) as distance_m
  from points p
  where st_dwithin(p.location, st_setsrid(st_makepoint(lng, lat), 4326)::geography, radius_m)
  order by distance_m;
$$;

-- ---------- RLS: включён, политик нет → anon/authenticated ничего не видят ----------
alter table users           enable row level security;
alter table points          enable row level security;
alter table point_members   enable row level security;
alter table point_invites   enable row level security;
alter table cats            enable row level security;
alter table cat_photos      enable row level security;
alter table cat_points      enable row level security;
alter table visits          enable row level security;
alter table visit_cats      enable row level security;
alter table planned_visits  enable row level security;
alter table point_messages  enable row level security;

-- Представления выполняются с правами вызывающего, чтобы не обходить RLS
alter view cat_last_seen set (security_invoker = true);
alter view point_status  set (security_invoker = true);
revoke execute on function points_nearby from anon, authenticated, public;

-- Доступ к API только у сервера (service_role), независимо от настроек проекта
revoke all on all tables in schema public from anon, authenticated;
grant all on all tables in schema public to service_role;
grant execute on function points_nearby to service_role;

-- ---------- Storage ----------
insert into storage.buckets (id, name, public)
values ('photos', 'photos', false)
on conflict (id) do nothing;

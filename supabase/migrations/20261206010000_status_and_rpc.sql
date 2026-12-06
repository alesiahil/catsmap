-- Статус точки по времени последнего кормления + серверные функции для атомарных операций.
-- Кормят по-разному (раз в несколько дней, раз в день, дважды в день), поэтому показываем
-- «сколько прошло с последнего кормления», а не только «кормили сегодня: да/нет».

alter table points
  add column recent_hours int not null default 6 check (recent_hours between 1 and 48);

drop view point_status;

create view point_status with (security_invoker = true) as
with last_visit as (
  select distinct on (point_id)
         point_id, visited_at,
         -- состояние корма после визита; если не отмечено — то, что было при приходе
         case when food_after <> 'unknown' then food_after else food_on_arrival end as food_state
  from visits
  order by point_id, visited_at desc
),
last_fed as (
  select point_id, max(visited_at) as last_fed_at
  from visits
  where left_food
  group by point_id
)
select p.id as point_id,
       lv.visited_at as last_visit_at,
       lv.food_state as last_food_state,
       lf.last_fed_at,
       (select count(*) from cat_points cp where cp.point_id = p.id) as cats_count,
       case
         when lv.visited_at is null then 'unknown'
         when lf.last_fed_at > now() - make_interval(hours => p.recent_hours) then 'fed_recently'
         when (lf.last_fed_at at time zone 'Europe/Minsk')::date = (now() at time zone 'Europe/Minsk')::date then 'fed_today'
         when lv.visited_at < now() - make_interval(hours => p.stale_after_hours) then 'stale'
         when lv.food_state = 'present' then 'food_present'
         when lv.food_state = 'absent' then 'no_food'
         else 'visited'
       end as status
from points p
left join last_visit lv on lv.point_id = p.id
left join last_fed lf on lf.point_id = p.id;

-- Точки пользователя (или одна точка) с координатами, ролью и статусом.
-- Координаты отдаются только участникам — функция возвращает лишь точки, где пользователь состоит.
create function points_for_user(p_user_id uuid, p_point_id uuid default null)
returns table (
  id uuid, name text, place_hint text, lat double precision, lng double precision,
  recent_hours int, stale_after_hours int, role member_role, members_count bigint,
  status text, last_visit_at timestamptz, last_fed_at timestamptz, last_food_state food_state,
  cats_count bigint, is_demo boolean
)
language sql stable as $$
  select p.id, p.name, p.place_hint,
         st_y(p.location::geometry), st_x(p.location::geometry),
         p.recent_hours, p.stale_after_hours, m.role,
         (select count(*) from point_members pm where pm.point_id = p.id),
         s.status, s.last_visit_at, s.last_fed_at, s.last_food_state, s.cats_count, p.is_demo
  from point_members m
  join points p on p.id = m.point_id
  join point_status s on s.point_id = p.id
  where m.user_id = p_user_id
    and (p_point_id is null or p.id = p_point_id)
  order by p.name;
$$;

-- Создание точки и назначение автора владельцем одной транзакцией
create function create_point(p_user_id uuid, p_name text, p_lat double precision, p_lng double precision, p_place_hint text)
returns uuid
language plpgsql as $$
declare
  new_id uuid;
begin
  insert into points (name, location, place_hint, created_by)
  values (p_name, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography, nullif(p_place_hint, ''), p_user_id)
  returning id into new_id;

  insert into point_members (point_id, user_id, role) values (new_id, p_user_id, 'owner');
  return new_id;
end;
$$;

-- Сохранение визита вместе с отметками котов. Идемпотентно по client_request_id:
-- повторная отправка той же формы вернёт уже созданный визит, а не дубль.
create function create_visit(
  p_point_id uuid, p_user_id uuid, p_client_request_id uuid, p_visited_at timestamptz,
  p_food_on_arrival food_state, p_left_food boolean, p_added_water boolean, p_cleaned_up boolean,
  p_food_after food_state, p_food_note text, p_comment text, p_photo_path text, p_cats jsonb
)
returns table (visit_id uuid, created boolean)
language plpgsql as $$
declare
  new_id uuid;
begin
  insert into visits (point_id, user_id, client_request_id, visited_at, food_on_arrival, left_food,
                      added_water, cleaned_up, food_after, food_note, comment, photo_path)
  values (p_point_id, p_user_id, p_client_request_id, coalesce(p_visited_at, now()), p_food_on_arrival,
          p_left_food, p_added_water, p_cleaned_up, p_food_after, nullif(p_food_note, ''),
          nullif(p_comment, ''), p_photo_path)
  on conflict (client_request_id) do nothing
  returning id into new_id;

  if new_id is null then
    return query select v.id, false from visits v where v.client_request_id = p_client_request_id;
    return;
  end if;

  -- только коты, привязанные к этой точке
  insert into visit_cats (visit_id, cat_id, status)
  select new_id, x.cat_id, x.status
  from jsonb_to_recordset(coalesce(p_cats, '[]'::jsonb)) as x(cat_id uuid, status sighting_status)
  join cat_points cp on cp.cat_id = x.cat_id and cp.point_id = p_point_id
  on conflict do nothing;

  -- запланированный на этот день визит считается выполненным
  update planned_visits
     set status = 'done', visit_id = new_id
   where point_id = p_point_id and user_id = p_user_id and status = 'planned'
     and plan_date = (coalesce(p_visited_at, now()) at time zone 'Europe/Minsk')::date;

  return query select new_id, true;
end;
$$;

-- Создание кота сразу с привязкой к точке
create function create_cat(
  p_user_id uuid, p_point_id uuid, p_name text, p_color text, p_features text,
  p_sex cat_sex, p_origin cat_origin, p_main_photo_path text
)
returns uuid
language plpgsql as $$
declare
  new_id uuid;
begin
  insert into cats (name, color, features, sex, origin, main_photo_path, created_by)
  values (nullif(p_name, ''), p_color, nullif(p_features, ''), p_sex, p_origin, p_main_photo_path, p_user_id)
  returning id into new_id;

  insert into cat_points (cat_id, point_id) values (new_id, p_point_id);
  if p_main_photo_path is not null then
    insert into cat_photos (cat_id, path, uploaded_by) values (new_id, p_main_photo_path, p_user_id);
  end if;
  return new_id;
end;
$$;

-- Права: функции вызывает только сервер
revoke execute on function points_for_user, create_point, create_visit, create_cat from public, anon, authenticated;
grant execute on function points_for_user, create_point, create_visit, create_cat to service_role;
revoke all on point_status from anon, authenticated;
grant select on point_status to service_role;

-- Архив котов: погиб, забрали домой, нашлись хозяева, давно пропал.
-- История наблюдений сохраняется; кот просто не показывается среди котов точки.
-- Повторный запуск безопасен.

alter table cats add column if not exists archived_at timestamptz;
alter table cats add column if not exists archive_reason text
  check (archive_reason in ('died', 'adopted', 'owner_found', 'missing', 'other'));
alter table cats add column if not exists archive_note text;

-- Число котов точки — без архивных и объединённых дублей (остальное как в 20261206010000)
create or replace view point_status with (security_invoker = true) as
with last_visit as (
  select distinct on (point_id)
         point_id, visited_at,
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
       (select count(*)
          from cat_points cp
          join cats c on c.id = cp.cat_id
         where cp.point_id = p.id and c.archived_at is null and c.merged_into is null) as cats_count,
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

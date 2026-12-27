-- How the app is used, one row a week, for the last 12 weeks. Only reads, and shows totals only: no names or answers.
-- Run it in Supabase: SQL Editor, paste, Run. Saving it there under a name keeps it one click away.
--
-- A student is anyone whose profile doesn't say teacher. Test accounts count too, until they're deleted.
-- Weeks start on Monday, Bulgarian time. The newest one isn't over yet.
with students as (
  select id, (created_at at time zone 'Europe/Sofia')::date as joined from public.profiles where not is_teacher
), weeks as (
  select generate_series(
    greatest(date_trunc('week', now() at time zone 'Europe/Sofia') - interval '11 weeks', (select date_trunc('week', min(created_at) at time zone 'Europe/Sofia') from public.profiles)),
    date_trunc('week', now() at time zone 'Europe/Sofia'), interval '1 week')::date as week
), answered as materialized (
  select a.*, coalesce(a.custom_word_id::text, a.word_id || ' ' || a.synset_id) as key,
    (a.created_at at time zone 'Europe/Sofia')::date as day,
    date_trunc('week', a.created_at at time zone 'Europe/Sofia')::date as week
  from public.answers a join students s on s.id = a.user_id
), days as materialized (
  select distinct user_id, week, day from answered
), active as (
  select week, count(*) as students, count(*) filter (where days >= 2) as regular
  from (select week, user_id, count(*) as days from days group by week, user_id) d group by week
), joined as (
  -- Came back: practised 7 to 13, and 28 to 34, days after signing up.
  select date_trunc('week', s.joined)::date as week, count(*) as students,
    count(*) filter (where exists (select from days d where d.user_id = s.id and d.day between s.joined + 7 and s.joined + 13)) as week_1,
    count(*) filter (where exists (select from days d where d.user_id = s.id and d.day between s.joined + 28 and s.joined + 34)) as week_4
  from students s group by 1
), played as (
  -- Begun: at least one answer. A practice where every word was "I know it already" is finished without any.
  select week,
    max(text) filter (where mode = 'practice') as practice, max(text) filter (where mode = 'sprint') as sprint,
    max(text) filter (where mode = 'match') as match, max(text) filter (where mode = 'spelling') as spelling
  from (
    select date_trunc('week', r.created_at at time zone 'Europe/Sofia')::date as week, r.mode,
      concat_ws(' / ', count(*), count(*) filter (where r.finished_at is not null or exists (select from public.answers a where a.round_id = r.id)), count(r.finished_at)) as text
    from public.rounds r join students s on s.id = r.user_id group by 1, 2
  ) r group by week
), misses as (
  select a.*, r.mode, coalesce(max(a.id) filter (where not a.correct) over (partition by a.user_id, a.key), 0) as last_miss
  from answered a join public.rounds r on r.id = a.round_id where a.attempt = 0 or r.mode <> 'match'
), proven as (
  -- "Ready" as in my_lists and group_progress. A test checks that they agree.
  select user_id, key, bool_or(correct) as ever_right,
    count(distinct day) filter (where correct and id > last_miss) >= 2 and (
      count(distinct kind) filter (where correct and id > last_miss) >= 2
      or (bool_or(custom_word_id is not null) and count(distinct day) filter (where correct and id > last_miss and kind in ('spelling', 'gap')) >= 2)
    ) as ready
  from misses group by user_id, key
), words as (
  select date_trunc('week', c.created_at at time zone 'Europe/Sofia')::date as week, count(*) as started,
    count(*) filter (where (c.status = 'known' and p.ever_right) or p.ready) as ready
  from public.cards c join students s on s.id = c.user_id
  left join proven p on p.user_id = c.user_id and p.key = coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id)
  group by 1
), new_lists as (
  select date_trunc('week', created_at at time zone 'Europe/Sofia')::date as week, count(*) as lists from public.lists group by 1
), taught as (
  select a.week, count(distinct a.user_id) as students
  from answered a
  join public.memberships m on m.user_id = a.user_id and m.role = 'student'
  join public.list_items i on i.group_id = m.group_id and coalesce(i.custom_word_id::text, i.word_id || ' ' || i.synset_id) = a.key
  group by a.week
)
select to_char(w.week, 'YYYY-MM-DD') || case when w.week + 7 > (now() at time zone 'Europe/Sofia')::date then ' (so far)' else '' end as "week from",
  coalesce(a.students, 0) as "students who practised",
  coalesce(a.regular, 0) as "on 2 or more days",
  coalesce(j.students, 0) as "new students",
  -- Empty until everyone who joined that week has had the time.
  case when w.week + 19 < (now() at time zone 'Europe/Sofia')::date then j.week_1 end as "of them, back in week 1",
  case when w.week + 40 < (now() at time zone 'Europe/Sofia')::date then j.week_4 end as "of them, back in week 4",
  coalesce(p.practice, '0 / 0 / 0') as "practice: opened / begun / finished",
  coalesce(p.sprint, '0 / 0 / 0') as "synonym sprint",
  coalesce(p.match, '0 / 0 / 0') as "match",
  coalesce(p.spelling, '0 / 0 / 0') as "spelling",
  coalesce(o.started, 0) as "words started",
  coalesce(o.ready, 0) as "of them, ready today",
  coalesce(l.lists, 0) as "lists added",
  coalesce(t.students, 0) as "students who practised list words"
from weeks w
left join active a using (week) left join joined j using (week) left join played p using (week)
left join words o using (week) left join new_lists l using (week) left join taught t using (week)
order by w.week desc;

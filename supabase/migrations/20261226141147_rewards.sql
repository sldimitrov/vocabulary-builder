-- What someone did on each day, counted from their saved answers. XP, streaks, quests and stamps are worked out
-- from this in frontend/src/lib/rewards.ts, so nothing about rewards is stored.
-- Only ever their own: the function takes no person, just the timezone that decides where a day begins.
create function public.my_rewards(timezone text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
declare
  me uuid := auth.uid();
  zone text := coalesce(my_rewards.timezone, 'UTC');
begin
  begin
    perform now() at time zone zone;
  exception when invalid_parameter_value then
    zone := 'UTC'; -- some browsers don't know where they are
  end;

  return (
    with recursive counted as materialized (
      -- A missed question comes back once, and that counts too. In Match only the first try does,
      -- because trying the rest until one fits proves nothing.
      select a.id, a.round_id, a.attempt, a.kind, a.correct, a.created_at, a.created_at at time zone zone as local,
        coalesce(a.custom_word_id::text, a.word_id || ' ' || a.synset_id) as word,
        count(*) filter (where not a.correct) over (order by a.id) as misses_so_far
      from public.answers a
      join public.rounds r on r.id = a.round_id
      where a.user_id = me and a.attempt <= case r.mode when 'match' then 0 else 1 end
    ), with_runs as (
      select *, count(*) filter (where correct) over (partition by misses_so_far order by id) as run from counted
    ), by_day as (
      select local::date as day,
        count(*) as answers,
        count(*) filter (where correct) as correct,
        count(*) filter (where correct and kind = 'spelling') as spelling,
        count(*) filter (where correct and kind in ('synonym', 'match')) as synonyms,
        max(run) as combo,
        bool_or(extract(hour from local) < 4) as night,
        bool_or(extract(hour from local) in (5, 6)) as early
      from with_runs group by 1
    ),

    -- Each word's schedule, played again answer by answer, to find when it became known or was won back.
    -- The same rules as supabase/functions/practice/schedule.ts; rewards.test.ts checks that they agree.
    steps as materialized (
      select c.id as card, c.created_at as added, a.correct, a.created_at as at, a.local,
        row_number() over (partition by c.id order by a.id) as nr
      from public.cards c
      join counted a on a.word = coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id) and a.created_at >= c.created_at
      where c.user_id = me
    ), replay (card, nr, days, ease, lapses, due, local, mastered, comeback) as (
      -- A card is added by its first answer, or before any answer by "I know it already".
      select s.card, 0::bigint, case when s.at = s.added then 0 else 60 end, case when s.at = s.added then 2.3 else 2.5 end::float8, 0,
        case when s.at = s.added then s.added else s.added + interval '1440 hours' end, null::timestamp, false, false
      from steps s where s.nr = 1
      union all
      select s.card, s.nr,
        case when not s.correct then 0 when x.proved then x.longer else r.days end,
        case when not s.correct then greatest(1.3, r.ease - 0.2) when x.proved then least(2.8, r.ease + 0.03) else r.ease end,
        r.lapses + case when s.correct then 0 else 1 end,
        case when not s.correct then s.at + interval '10 minutes' when x.proved then s.at + x.longer * interval '24 hours' else r.due end,
        s.local,
        x.proved and r.days < 21 and x.longer >= 21,
        x.proved and r.days < 1 and r.lapses >= 2
      from replay r
      join steps s on s.card = r.card and s.nr = r.nr + 1
      cross join lateral (
        select s.correct and s.at >= r.due as proved,
          case when r.days < 1 then 1 when r.days < 3 then 3 else least(365, floor(r.days * r.ease + 0.5)::int) end as longer
      ) x
    ), words_by_day as (
      select local::date as day, count(*) filter (where mastered) as mastered, count(*) filter (where comeback) as comeback
      from replay where nr > 0 group by 1
    ),

    finished as (
      select (r.finished_at at time zone zone)::date as day, r.mode, r.score,
        count(a.id) filter (where a.attempt = 0) >= 5 and bool_and(a.correct) as clean,
        bool_and(a.correct) as no_misses
      from public.rounds r
      left join counted a on a.round_id = r.id
      where r.user_id = me and r.finished_at is not null
      group by r.id
    ), rounds_by_day as (
      select day,
        count(*) filter (where mode in ('practice', 'spelling') and clean) as perfect,
        max(score) filter (where mode = 'sprint') as sprint,
        max(score) filter (where mode = 'match') as match,
        count(*) filter (where mode = 'match') as matches,
        count(*) filter (where mode = 'match' and no_misses) as clean_matches
      from finished group by 1
    )
    select jsonb_build_object(
      'words', (select count(*) from public.cards c where c.user_id = me),
      'days', coalesce(jsonb_agg(jsonb_build_object(
        'day', day,
        'answers', coalesce(d.answers, 0), 'correct', coalesce(d.correct, 0), 'spelling', coalesce(d.spelling, 0),
        'synonyms', coalesce(d.synonyms, 0), 'combo', coalesce(d.combo, 0),
        'night', coalesce(d.night, false), 'early', coalesce(d.early, false),
        'mastered', coalesce(w.mastered, 0), 'comeback', coalesce(w.comeback, 0),
        'perfect', coalesce(f.perfect, 0), 'sprint', coalesce(f.sprint, 0), 'match', coalesce(f.match, 0),
        'matches', coalesce(f.matches, 0), 'cleanMatches', coalesce(f.clean_matches, 0)
      ) order by day), '[]')
    )
    from by_day d
    full join rounds_by_day f using (day)
    left join words_by_day w using (day)
  );
end
$$;

revoke execute on function public.my_rewards(text) from public, anon;
grant execute on function public.my_rewards(text) to authenticated;

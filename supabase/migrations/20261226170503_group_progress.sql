-- What a teacher sees of their group: which days each student practised, and how each word on the group's lists is going.
-- Nothing about words that aren't on those lists. Students are told all this in frontend/src/TeacherSees.tsx; keep the two in step.
-- Null for anyone who doesn't teach the group.
create function public.group_progress(group_id uuid, timezone text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  this_group uuid := group_progress.group_id;
  zone text := coalesce(group_progress.timezone, 'UTC');
begin
  if not exists (select from private.my_groups('teacher') g where g = this_group) then
    return null;
  end if;
  begin
    perform now() at time zone zone;
  exception when invalid_parameter_value then
    zone := 'UTC';
  end;

  return (
    with students as (
      select m.user_id as id from public.memberships m where m.group_id = this_group and m.role = 'student'
    ), items as (
      select coalesce(i.custom_word_id::text, i.word_id || ' ' || i.synset_id) as key, i.word_id, i.synset_id, i.custom_word_id, min(i.id) as first
      from public.list_items i where i.group_id = this_group
      group by i.word_id, i.synset_id, i.custom_word_id
    ), counted as materialized (
      -- In Match only the first try counts, because trying the rest until one fits proves nothing.
      select a.id, a.user_id, i.key, a.kind, a.correct, a.given, a.created_at,
        (a.created_at at time zone zone)::date as day,
        i.custom_word_id is not null as own,
        coalesce(max(a.id) filter (where not a.correct) over (partition by a.user_id, i.key), 0) as last_miss
      from students s
      join public.answers a on a.user_id = s.id
      join public.rounds r on r.id = a.round_id
      join items i on i.key = coalesce(a.custom_word_id::text, a.word_id || ' ' || a.synset_id)
      where a.attempt = 0 or r.mode <> 'match'
    ), by_word as (
      select user_id, key,
        bool_or(correct) as ever_right,
        count(*) filter (where not correct and created_at > now() - interval '30 days') as misses,
        -- Ready: right in two kinds of question on two different days, with no mistake since.
        -- The group's own words are always typed, so for those two days are enough.
        count(distinct kind) filter (where correct and id > last_miss) >= case when bool_or(own) then 1 else 2 end
          and count(distinct day) filter (where correct and id > last_miss) >= 2 as ready
      from counted group by user_id, key
    ), mistakes as (
      -- The latest three different wrong words. Wrong definitions, opposites and empty answers say little.
      select user_id, key, jsonb_agg(jsonb_build_object('given', given, 'typed', typed) order by id desc) as given
      from (
        select *, row_number() over (partition by user_id, key order by id desc) as nr
        from (
          select user_id, key, given, own or kind = 'spelling' as typed, max(id) as id
          from counted
          where not correct and created_at > now() - interval '30 days' and trim(given) <> ''
            and (own or kind in ('spelling', 'word', 'gap', 'synonym', 'match'))
          group by 1, 2, 3, 4
        ) different
      ) ranked
      where nr <= 3 group by user_id, key
    ), cells as (
      select s.id as user_id, i.key, jsonb_build_object(
        'state', case
          when c.status = 'known' and b.ever_right then 'known'
          when c.status = 'known' then 'claimed' -- "I know it already", not shown yet
          when b.ready then 'ready'
          when b.misses >= 3 then 'missing'
          else 'learning'
        end,
        'misses', coalesce(b.misses, 0),
        'mistakes', coalesce(w.given, '[]')
      ) as cell
      from students s
      cross join items i
      left join public.cards c on c.user_id = s.id and coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id) = i.key
      left join by_word b on b.user_id = s.id and b.key = i.key
      left join mistakes w on w.user_id = s.id and w.key = i.key
      where c.id is not null or b.key is not null -- no cell means not started
    )
    select jsonb_build_object(
      'words', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'key', i.key, 'wordId', i.word_id, 'term', coalesce(d.lemma, u.term), 'meaning', coalesce(y.gloss, u.explanation)
        ) order by i.first), '[]')
        from items i
        left join public.words d on d.id = i.word_id
        left join public.synsets y on y.id = i.synset_id
        left join public.custom_words u on u.id = i.custom_word_id
      ),
      'students', (
        select coalesce(jsonb_agg(jsonb_build_object(
          'id', s.id,
          'days', (
            select coalesce(jsonb_agg(d.day order by d.day), '[]')
            from (
              select distinct (a.created_at at time zone zone)::date as day from public.answers a
              where a.user_id = s.id and a.created_at > now() - interval '28 days'
            ) d
          ),
          'lastDay', (select (max(a.created_at) at time zone zone)::date from public.answers a where a.user_id = s.id),
          'words', (select coalesce(jsonb_object_agg(c.key, c.cell), '{}') from cells c where c.user_id = s.id)
        ) order by s.id), '[]')
        from students s
      )
    )
  );
end
$$;

revoke execute on function public.group_progress(uuid, text) from public, anon;
grant execute on function public.group_progress(uuid, text) to authenticated;

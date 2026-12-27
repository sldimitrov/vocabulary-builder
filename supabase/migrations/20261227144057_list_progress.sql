-- How far a student has got with each list their teachers gave them, and practice with one list only.
-- No new tables: both read what's already saved.

-- In the order practice brings new words: the nearest date first, then the oldest list. Only ever the caller's own progress.
create function public.my_lists(timezone text) returns jsonb
language plpgsql stable security definer set search_path = ''
as $$
#variable_conflict use_column
declare
  zone text := coalesce(my_lists.timezone, 'UTC');
begin
  begin
    perform now() at time zone zone;
  exception when invalid_parameter_value then
    zone := 'UTC';
  end;

  return (
    with items as (
      select i.list_id, i.id, coalesce(i.custom_word_id::text, i.word_id || ' ' || i.synset_id) as key
      from public.memberships m
      join public.lists l on l.group_id = m.group_id
      join public.list_items i on i.list_id = l.id
      where m.user_id = auth.uid() and m.role = 'student'
    ), counted as materialized (
      select a.id, k.key, a.kind, a.correct,
        (a.created_at at time zone zone)::date as day,
        a.custom_word_id is not null as own,
        coalesce(max(a.id) filter (where not a.correct) over (partition by k.key), 0) as last_miss
      from public.answers a
      join public.rounds r on r.id = a.round_id
      join (select distinct key from items) k on k.key = coalesce(a.custom_word_id::text, a.word_id || ' ' || a.synset_id)
      where a.user_id = auth.uid() and (a.attempt = 0 or r.mode <> 'match')
    ), by_word as (
      -- "Ready" has to mean the same as in group_progress, which the teacher sees. A test checks that they agree.
      select key,
        bool_or(correct) as ever_right,
        count(distinct day) filter (where correct and id > last_miss) >= 2 and (
          count(distinct kind) filter (where correct and id > last_miss) >= 2
          or (bool_or(own) and count(distinct day) filter (where correct and id > last_miss and kind in ('spelling', 'gap')) >= 2)
        ) as ready
      from counted group by key
    ), by_list as (
      -- Started means it's in their practice. An answer in a game isn't enough, because the word is still to be introduced.
      select i.list_id,
        min(i.id) as first,
        count(*) as total,
        count(c.id) as started,
        count(*) filter (where c.id is not null and ((c.status = 'known' and b.ever_right) or b.ready)) as ready
      from items i
      left join public.cards c on c.user_id = auth.uid() and coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id) = i.key
      left join by_word b on b.key = i.key
      group by i.list_id
    )
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', l.id, 'title', l.title, 'total', p.total, 'started', p.started, 'ready', p.ready
    ) order by case when l.due_on >= current_date then l.due_on end nulls last, p.first), '[]')
    from by_list p join public.lists l on l.id = p.list_id
  );
end
$$;

revoke execute on function public.my_lists(text) from public, anon;
grant execute on function public.my_lists(text) to authenticated;


-- For the practice function only: the words on one list, if this person learns in its group.
create function public.practice_list(person uuid, list uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(coalesce(i.custom_word_id::text, i.word_id || ' ' || i.synset_id)), '[]')
  from public.list_items i
  join public.lists l on l.id = i.list_id
  join public.memberships m on m.group_id = l.group_id
  where l.id = practice_list.list and m.user_id = practice_list.person and m.role = 'student'
$$;

revoke execute on function public.practice_list(uuid, uuid) from public, anon, authenticated;
grant execute on function public.practice_list(uuid, uuid) to service_role;

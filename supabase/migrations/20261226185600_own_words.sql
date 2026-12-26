-- Learning without a teacher, or next to one: words people pick themselves, and the level they start from.
-- "Own" means a dictionary word that's on none of their groups' lists. Teachers never see how those are going.

-- 1 to 6 for A1 to C2, empty until someone does the placement or picks one.
alter table public.profiles add column level smallint check (level between 1 and 6);
grant update (level) on public.profiles to authenticated;
-- Teachers can read their students' profiles, so the level is left out of what anyone can read there.
-- People get their own through practice_summary.
revoke select on public.profiles from authenticated;
grant select (id, name, is_teacher, created_at) on public.profiles to authenticated;
grant select (id, level), update (level) on public.profiles to service_role;

create table public.own_words (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  word_id text not null references public.words (id),
  synset_id text not null references public.synsets (id),
  added_at timestamptz not null default now(),
  primary key (user_id, word_id, synset_id)
);
create index own_words_word on public.own_words (word_id);
create index own_words_synset on public.own_words (synset_id);

alter table public.own_words enable row level security;
revoke all on public.own_words from anon, authenticated;
grant select, insert (word_id, synset_id) on public.own_words to authenticated;
grant select on public.own_words to service_role;
create policy "See your own words" on public.own_words
for select to authenticated using (user_id = (select auth.uid()));
create policy "Add your own words" on public.own_words
for insert to authenticated with check (user_id = (select auth.uid()));


-- What someone practises -------------------------------------------------------------------------

-- Words on the lists of the groups they learn in, words they picked themselves, and every word they have a card for.
-- Words of a group's own disappear when they leave it.
drop function private.practice_words(uuid);
create function private.practice_words(person uuid)
returns table (
  word_id text, synset_id text, custom_word_id uuid, due_on date, listed bigint, card_id bigint, due_at timestamptz,
  own boolean, added_at timestamptz
)
language sql stable set search_path = ''
as $$
  with listed as (
    select coalesce(i.custom_word_id::text, i.word_id || ' ' || i.synset_id) as key, i.word_id, i.synset_id, i.custom_word_id,
      min(l.due_on) filter (where l.due_on >= current_date) as due_on, -- a date that has passed is no hurry
      min(i.id) as listed
    from public.memberships m
    join public.lists l on l.group_id = m.group_id
    join public.list_items i on i.list_id = l.id
    where m.user_id = person and m.role = 'student'
    group by i.word_id, i.synset_id, i.custom_word_id
  ), mine as (
    select coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id) as key, c.* from public.cards c
    where c.user_id = person and (
      c.custom_word_id is null
      or exists (
        select 1 from public.custom_words w
        join public.memberships m on m.group_id = w.group_id and m.user_id = person
        where w.id = c.custom_word_id
      )
    )
  ), picked as (
    select o.word_id || ' ' || o.synset_id as key, o.* from public.own_words o where o.user_id = person
  )
  select coalesce(l.word_id, c.word_id, o.word_id), coalesce(l.synset_id, c.synset_id, o.synset_id), coalesce(l.custom_word_id, c.custom_word_id),
    l.due_on, l.listed, c.id, c.due_at,
    l.key is null and c.custom_word_id is null, coalesce(c.created_at, o.added_at)
  from listed l
  full join mine c on c.key = l.key
  full join picked o on o.key = coalesce(l.key, c.key)
$$;
revoke execute on function private.practice_words(uuid) from public;
grant execute on function private.practice_words(uuid) to service_role;

-- For the home screen. 'due' and 'fresh' count everything; 'own' is the part no teacher gave them.
create or replace function public.practice_summary() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'due', count(*) filter (where p.due_at <= now()),
    'fresh', count(*) filter (where p.card_id is null),
    'own', jsonb_build_object(
      'due', count(*) filter (where p.own and p.due_at <= now()),
      'fresh', count(*) filter (where p.own and p.card_id is null)
    ),
    'level', (select u.level from public.profiles u where u.id = auth.uid()),
    'best', (
      select coalesce(jsonb_object_agg(b.mode, b.score), '{}')
      from (select r.mode, max(r.score) as score from public.rounds r where r.user_id = auth.uid() and r.score is not null group by r.mode) b
    )
  )
  from private.practice_words(auth.uid()) p
$$;

-- Every word someone has practised or picked. Only ever their own: there's no person to fill in.
create or replace function public.my_words() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'wordId', p.word_id,
    'synsetId', p.synset_id,
    'term', coalesce(w.lemma, u.term),
    'pos', w.pos,
    'level', w.level,
    'meaning', coalesce(y.gloss, u.explanation),
    'own', p.own,
    'started', c.id is not null,
    'known', coalesce(c.status = 'known', false),
    'days', coalesce(c.interval_days, 0),
    'dueAt', c.due_at,
    'addedAt', p.added_at
  ) order by lower(coalesce(w.lemma, u.term)), c.id), '[]')
  from private.practice_words(auth.uid()) p
  left join public.cards c on c.id = p.card_id
  left join public.words w on w.id = p.word_id
  left join public.synsets y on y.id = p.synset_id
  left join public.custom_words u on u.id = p.custom_word_id
  where p.added_at is not null -- leaves out listed words that haven't been started
$$;

-- Stops practising a word, and forgets how it was going. A word on a group's list keeps its progress, because the teacher follows it.
create function public.remove_own_word(word_id text, synset_id text) returns void
language plpgsql volatile security definer set search_path = ''
as $$
begin
  delete from public.cards c where c.id in (
    select p.card_id from private.practice_words(auth.uid()) p
    where p.own and p.word_id = remove_own_word.word_id and p.synset_id = remove_own_word.synset_id
  );
  delete from public.own_words o
  where o.user_id = auth.uid() and o.word_id = remove_own_word.word_id and o.synset_id = remove_own_word.synset_id;
end
$$;

-- Eight words from each level, easy to hard, to tap the ones you know.
create function public.placement_words() returns jsonb
language sql volatile set search_path = ''
as $$
  select jsonb_agg(jsonb_build_object('wordId', w.id, 'lemma', w.lemma, 'level', w.level) order by w.level, w.rank)
  from generate_series(1, 6) as step (level)
  cross join lateral (
    select * from public.words t where t.teachable and t.lang = 'en' and t.level = step.level order by random() limit 8
  ) w
$$;

revoke execute on function public.remove_own_word(text, text), public.placement_words() from public, anon;
grant execute on function public.remove_own_word(text, text), public.placement_words() to authenticated;


-- For the practice function only ------------------------------------------------------------------

create or replace function public.practice_queue(person uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'wordId', p.word_id, 'synsetId', p.synset_id, 'customWordId', p.custom_word_id,
    'level', w.level,
    'dueAt', p.due_at,
    'started', p.card_id is not null,
    'own', p.own
  ) order by p.due_on nulls last, p.due_at, p.listed, p.added_at), '[]')
  from private.practice_words(person) p
  left join public.words w on w.id = p.word_id
$$;

create function public.practice_level(person uuid) returns int
language sql stable set search_path = ''
as $$
  select p.level from public.profiles p where p.id = person
$$;

-- Words they haven't met, from their level up: a higher level only once the one below is used up.
create function public.suggest_words(person uuid, from_level int, amount int) returns jsonb
language sql volatile set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('wordId', w.id, 'synsetId', w.main_synset, 'customWordId', null, 'level', w.level)), '[]')
  from (
    select * from public.words t
    where t.teachable and t.lang = 'en' and t.level >= from_level
      and t.id not in (select p.word_id from private.practice_words(person) p where p.word_id is not null)
    order by t.level, random() limit amount
  ) w
$$;

-- Keeps the level, and the words they said they know, so those aren't taught. Words they already practise stay as they are.
create function public.save_placement(person uuid, level int, known text[], card jsonb) returns void
language sql volatile set search_path = ''
as $$
  update public.profiles p set level = save_placement.level where p.id = person;

  insert into public.cards (user_id, word_id, synset_id, status, interval_days, ease, lapses, due_at)
  select person, w.id, w.main_synset,
    card ->> 'status', (card ->> 'interval_days')::int, (card ->> 'ease')::float8, (card ->> 'lapses')::int, (card ->> 'due_at')::timestamptz
  from public.words w where w.id = any (known) and w.teachable
  on conflict do nothing;
$$;

revoke execute on function public.practice_level(uuid), public.suggest_words(uuid, int, int), public.save_placement(uuid, int, text[], jsonb)
from public, anon, authenticated;
grant execute on function public.practice_level(uuid), public.suggest_words(uuid, int, int), public.save_placement(uuid, int, text[], jsonb)
to service_role;

-- Practice: every person's cards, their rounds, and every answer they give.
-- Only the practice function on the server (supabase/functions/practice) reads or writes these, as service_role.
-- The app itself gets nothing but practice_summary, so nobody can invent results.

-- One word in one person's practice, with when it comes back.
create table public.cards (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  word_id text references public.words (id),
  synset_id text references public.synsets (id),
  custom_word_id uuid references public.custom_words (id) on delete cascade,
  status text not null check (status in ('learning', 'known')),
  interval_days integer not null,
  ease double precision not null,
  lapses integer not null,
  due_at timestamptz not null,
  created_at timestamptz not null default now(),
  check (
    (word_id is not null and synset_id is not null and custom_word_id is null)
    or (word_id is null and synset_id is null and custom_word_id is not null)
  ),
  unique nulls not distinct (user_id, word_id, synset_id, custom_word_id)
);
create index cards_word on public.cards (word_id);
create index cards_synset on public.cards (synset_id);
create index cards_custom_word on public.cards (custom_word_id);

-- One session or game. The questions are kept only while it's being played, to check the answers against.
create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  mode text not null check (mode in ('practice', 'sprint', 'match', 'spelling')),
  questions jsonb,
  score integer,
  created_at timestamptz not null default now(),
  finished_at timestamptz
);
create index rounds_user on public.rounds (user_id, mode);

create table public.answers (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  round_id uuid not null references public.rounds (id) on delete cascade,
  position smallint not null, -- which question of the round
  attempt smallint not null, -- 0 the first time it was asked
  word_id text references public.words (id),
  synset_id text references public.synsets (id),
  custom_word_id uuid references public.custom_words (id) on delete cascade,
  kind text not null,
  given text not null,
  correct boolean not null,
  created_at timestamptz not null default now(),
  unique (round_id, position, attempt)
);
create index answers_user on public.answers (user_id, created_at);
create index answers_word on public.answers (word_id);
create index answers_synset on public.answers (synset_id);
create index answers_custom_word on public.answers (custom_word_id);

alter table public.cards enable row level security;
alter table public.rounds enable row level security;
alter table public.answers enable row level security;
revoke all on public.cards, public.rounds, public.answers from anon, authenticated;


-- What someone practises -------------------------------------------------------------------------

-- Words on the lists of the groups they learn in, and every word they have a card for.
-- Words of a group's own disappear when they leave it.
create function private.practice_words(person uuid)
returns table (word_id text, synset_id text, custom_word_id uuid, due_on date, listed bigint, card_id bigint, due_at timestamptz)
language sql stable set search_path = ''
as $$
  with listed as (
    select i.word_id, i.synset_id, i.custom_word_id,
      min(l.due_on) filter (where l.due_on >= current_date) as due_on, -- a date that has passed is no hurry
      min(i.id) as listed
    from public.memberships m
    join public.lists l on l.group_id = m.group_id
    join public.list_items i on i.list_id = l.id
    where m.user_id = person and m.role = 'student'
    group by i.word_id, i.synset_id, i.custom_word_id
  ), mine as (
    select c.* from public.cards c
    where c.user_id = person and (
      c.custom_word_id is null
      or exists (
        select 1 from public.custom_words w
        join public.memberships m on m.group_id = w.group_id and m.user_id = person
        where w.id = c.custom_word_id
      )
    )
  )
  select coalesce(l.word_id, c.word_id), coalesce(l.synset_id, c.synset_id), coalesce(l.custom_word_id, c.custom_word_id),
    l.due_on, l.listed, c.id, c.due_at
  from listed l
  full join mine c on
    coalesce(l.custom_word_id::text, l.word_id || ' ' || l.synset_id) = coalesce(c.custom_word_id::text, c.word_id || ' ' || c.synset_id)
$$;

-- For the home screen.
create function public.practice_summary() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'due', count(*) filter (where p.due_at <= now()),
    'fresh', count(*) filter (where p.card_id is null),
    'best', (
      select coalesce(jsonb_object_agg(b.mode, b.score), '{}')
      from (select r.mode, max(r.score) as score from public.rounds r where r.user_id = auth.uid() and r.score is not null group by r.mode) b
    )
  )
  from private.practice_words(auth.uid()) p
$$;


-- For the practice function only ------------------------------------------------------------------
-- They return JSON, because the API cuts longer lists of rows off at 1000.

create function public.practice_queue(person uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'wordId', p.word_id, 'synsetId', p.synset_id, 'customWordId', p.custom_word_id,
    'level', w.level,
    'dueAt', p.due_at,
    'started', p.card_id is not null
  ) order by p.due_on nulls last, p.due_at, p.listed), '[]')
  from private.practice_words(person) p
  left join public.words w on w.id = p.word_id
$$;

-- Everything needed to ask about these dictionary words, each in the meaning given.
create function public.word_facts(refs jsonb) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'wordId', w.id, 'synsetId', y.id, 'lemma', w.lemma, 'pos', w.pos, 'level', w.level,
    'gloss', y.gloss, 'examples', y.examples,
    -- Good synonyms, exact ones first. The meaning has to matter to the synonym too: "sky" can mean "toss",
    -- but that would only confuse.
    'synonyms', (
      select coalesce(jsonb_agg(jsonb_build_object('wordId', o.id, 'lemma', o.lemma, 'mainSynset', o.main_synset) order by o.near, o.rank nulls last, o.id), '[]')
      from (
        select o.id, o.lemma, o.main_synset, o.rank, min(o.near) as near
        from (
          select o.*, 0 as near
          from public.senses s join public.words o on o.id = s.word_id
          where s.synset_id = y.id and s.ord <= 1
          union all
          select o.*, 1
          from public.relations r
          join public.synsets ry on ry.id = r.to_id and not ry.sensitive
          join public.senses s on s.synset_id = r.to_id and s.ord = 0
          join public.words o on o.id = s.word_id
          where w.pos = 'a' and r.from_id = y.id and r.type = 'similar'
            and not exists (select 1 from public.senses own where own.word_id = o.id and own.synset_id = y.id)
        ) o
        where o.teachable and o.lang = w.lang and o.id <> w.id
        group by o.id, o.lemma, o.main_synset, o.rank
      ) o
    ),
    'opposites', (
      select coalesce(jsonb_agg(jsonb_build_object('wordId', o.id, 'lemma', o.lemma, 'mainSynset', o.main_synset) order by o.rank, o.id), '[]')
      from (
        select distinct o.id, o.lemma, o.main_synset, o.rank
        from public.relations r
        join public.senses s on s.synset_id = r.to_id
        join public.words o on o.id = s.word_id and o.lang = w.lang and o.rank is not null
        where r.from_id = y.id and r.type = 'antonym'
          and (r.from_lemma is null or r.from_lemma = w.lemma)
          and (r.to_lemma is null or r.to_lemma = o.lemma)
      ) o
    )
  )), '[]')
  from jsonb_to_recordset(refs) as ref ("wordId" text, "synsetId" text)
  join public.words w on w.id = ref."wordId"
  join public.synsets y on y.id = ref."synsetId"
$$;

create function public.custom_word_facts(ids uuid[]) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object('customWordId', c.id, 'term', c.term, 'explanation', c.explanation, 'example', c.example)), '[]')
  from public.custom_words c where c.id = any (ids)
$$;

-- For each word, every word that could be defended as related to it, so it's never a wrong option.
-- Covers all parts of speech, because players see only "face", not whether we meant the noun or the verb.
create function public.related_words(lemmas text[]) returns jsonb
language sql stable set search_path = ''
as $$
  select coalesce(jsonb_object_agg(asked.lemma, (
    with own as (
      select distinct s.synset_id as id
      from public.words f
      join public.words w on w.lang = f.lang and w.folded = f.folded
      join public.senses s on s.word_id = w.id
      where f.lang = 'en' and f.lemma = asked.lemma
        and f.folded = lower(regexp_replace(normalize(asked.lemma, nfd), '[\u0300-\u036f]', '', 'g')) collate "C" -- uses the index
    ), near as (
      select id from own union select r.to_id from own join public.relations r on r.from_id = own.id
    ), far as (
      select id from near union select r.to_id from near join public.relations r on r.from_id = near.id and r.type = 'similar'
    )
    select coalesce(jsonb_agg(distinct w.lemma), '[]')
    from far join public.senses s on s.synset_id = far.id join public.words w on w.id = s.word_id and w.lang = 'en'
  )), '{}')
  from (select distinct unnest(lemmas) as lemma) asked
$$;

-- Random words worth teaching. Each wish is {"pos": "n" or null for any, "from": 1, "to": 3, "count": 80}; one array comes back per wish.
create function public.random_words(wishes jsonb) returns jsonb
language sql volatile set search_path = ''
as $$
  select coalesce(jsonb_agg(picked.words order by wish.nr), '[]')
  from jsonb_array_elements(wishes) with ordinality as wish (want, nr)
  cross join lateral (
    select coalesce(jsonb_agg(jsonb_build_object('wordId', w.id, 'synsetId', y.id, 'lemma', w.lemma, 'gloss', y.gloss)), '[]') as words
    from (
      select * from public.words t
      where t.teachable and t.lang = 'en'
        and t.level between (wish.want ->> 'from')::int and (wish.want ->> 'to')::int
        and (wish.want ->> 'pos' is null or t.pos = wish.want ->> 'pos')
      order by random() limit (wish.want ->> 'count')::int
    ) w
    join public.synsets y on y.id = w.main_synset
  ) picked
$$;

create function public.create_round(person uuid, mode text, questions jsonb) returns uuid
language sql volatile set search_path = ''
as $$
  -- Rounds nobody finished don't need their questions any more.
  update public.rounds r set questions = null
  where r.user_id = person and r.questions is not null and r.created_at < now() - interval '1 day';

  insert into public.rounds (user_id, mode, questions) values (person, create_round.mode, create_round.questions) returning id;
$$;

-- A round being played. Null when it isn't theirs or is over.
create function public.open_round(person uuid, round uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object('mode', r.mode, 'questions', r.questions)
  from public.rounds r
  where r.id = round and r.user_id = person and r.finished_at is null and r.questions is not null
$$;

create function public.find_card(person uuid, word jsonb) returns jsonb
language sql stable set search_path = ''
as $$
  select to_jsonb(c) from public.cards c
  where c.user_id = person
    and c.word_id is not distinct from word ->> 'wordId'
    and c.synset_id is not distinct from word ->> 'synsetId'
    and c.custom_word_id is not distinct from (word ->> 'customWordId')::uuid
$$;

create function public.save_card(person uuid, word jsonb, card jsonb) returns void
language sql volatile set search_path = ''
as $$
  insert into public.cards (user_id, word_id, synset_id, custom_word_id, status, interval_days, ease, lapses, due_at)
  values (
    person, word ->> 'wordId', word ->> 'synsetId', (word ->> 'customWordId')::uuid,
    card ->> 'status', (card ->> 'interval_days')::int, (card ->> 'ease')::float8, (card ->> 'lapses')::int, (card ->> 'due_at')::timestamptz
  )
  on conflict (user_id, word_id, synset_id, custom_word_id) do update set
    status = excluded.status, interval_days = excluded.interval_days, ease = excluded.ease, lapses = excluded.lapses, due_at = excluded.due_at
$$;

-- Records an answer, and the word's new schedule with it. Does nothing if this answer was already saved.
create function public.save_answer(
  person uuid, round uuid, at int, attempt int, word jsonb, kind text, given text, correct boolean, card jsonb
) returns void
language plpgsql volatile set search_path = ''
as $$
#variable_conflict use_column
begin
  insert into public.answers (user_id, round_id, position, attempt, word_id, synset_id, custom_word_id, kind, given, correct)
  values (
    person, round, at, save_answer.attempt, word ->> 'wordId', word ->> 'synsetId', (word ->> 'customWordId')::uuid,
    save_answer.kind, save_answer.given, save_answer.correct
  )
  on conflict (round_id, position, attempt) do nothing;
  if found and card is not null then
    perform public.save_card(person, word, card);
  end if;
end
$$;

-- What the score is made from. Also works for a finished round, so asking twice is safe.
create function public.round_answers(person uuid, round uuid) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'mode', r.mode, 'score', r.score, 'finished', r.finished_at is not null,
    'questions', jsonb_array_length(r.questions),
    'best', (
      select max(o.score) from public.rounds o
      where o.user_id = person and o.mode = r.mode and o.created_at < r.created_at
    ),
    'answers', (
      select coalesce(jsonb_agg(jsonb_build_object(
        'position', a.position, 'attempt', a.attempt, 'correct', a.correct,
        'seconds', extract(epoch from a.created_at - r.created_at)
      ) order by a.position, a.attempt), '[]')
      from public.answers a where a.round_id = r.id
    )
  )
  from public.rounds r where r.id = round and r.user_id = person
$$;

create function public.close_round(person uuid, round uuid, score int) returns void
language sql volatile set search_path = ''
as $$
  update public.rounds r set finished_at = now(), score = close_round.score, questions = null
  where r.id = round and r.user_id = person and r.finished_at is null
$$;


-- Who may do what -------------------------------------------------------------------------------

revoke execute on function private.practice_words(uuid) from public;
grant usage on schema private to service_role;
grant execute on function private.practice_words(uuid) to service_role;

revoke execute on function public.practice_summary() from public, anon;
grant execute on function public.practice_summary() to authenticated;

revoke execute on function
  public.practice_queue(uuid), public.word_facts(jsonb), public.custom_word_facts(uuid[]), public.related_words(text[]),
  public.random_words(jsonb), public.create_round(uuid, text, jsonb), public.open_round(uuid, uuid), public.find_card(uuid, jsonb),
  public.save_card(uuid, jsonb, jsonb), public.save_answer(uuid, uuid, int, int, jsonb, text, text, boolean, jsonb),
  public.round_answers(uuid, uuid), public.close_round(uuid, uuid, int)
from public, anon, authenticated;
grant execute on function
  public.practice_queue(uuid), public.word_facts(jsonb), public.custom_word_facts(uuid[]), public.related_words(text[]),
  public.random_words(jsonb), public.create_round(uuid, text, jsonb), public.open_round(uuid, uuid), public.find_card(uuid, jsonb),
  public.save_card(uuid, jsonb, jsonb), public.save_answer(uuid, uuid, int, int, jsonb, text, text, boolean, jsonb),
  public.round_answers(uuid, uuid), public.close_round(uuid, uuid, int)
to service_role;
grant select, insert, update, delete on public.cards, public.rounds, public.answers to service_role;

-- The English dictionary. Read-only for everyone in the app; filled by supabase/dictionary/load.sql.

-- One row per meaning. Several words can share it, which is what makes them synonyms.
create table public.synsets (
  id text primary key,
  pos text not null check (pos in ('n', 'v', 'a', 'r')), -- noun, verb, adjective, adverb
  gloss text not null,
  examples jsonb not null default '[]',
  sensitive boolean not null default false -- never taught or used in questions
);

create table public.words (
  id text primary key, -- readable and stable: "en:beautiful:a"
  lang text not null,
  lemma text not null,
  folded text collate "C" not null, -- lower case without accents, for searching
  pos text not null check (pos in ('n', 'v', 'a', 'r')),
  rank integer, -- 1 is the most common word; empty when rare
  level smallint check (level between 1 and 6), -- A1 to C2, estimated from rank
  teachable boolean not null,
  main_synset text not null references public.synsets (id)
);
create index words_search on public.words (lang, folded);
create index words_teach on public.words (lang, level, pos) where teachable;
create index words_main_synset on public.words (main_synset);

-- Which meanings a word has, the main one first (ord 0).
create table public.senses (
  word_id text not null references public.words (id) on delete cascade,
  synset_id text not null references public.synsets (id),
  ord smallint not null,
  primary key (word_id, ord)
);
create index senses_synset on public.senses (synset_id);

create table public.relations (
  id bigint generated always as identity primary key,
  from_id text not null references public.synsets (id),
  to_id text not null references public.synsets (id),
  type text not null check (type in ('similar', 'antonym')),
  -- Opposites hold between two particular words, not between every word with that meaning.
  from_lemma text,
  to_lemma text
);
create index relations_from on public.relations (from_id, type);
create index relations_to on public.relations (to_id);


-- Finding words ---------------------------------------------------------------------------------

-- Words starting with the text, exact matches first, then the most common, then the ones worth teaching.
create function public.search_words(query text)
returns table (id text, lemma text, pos text, level smallint, gloss text)
language sql stable set search_path = ''
as $$
  with typed as (
    select lower(regexp_replace(normalize(trim(query), nfd), '[\u0300-\u036f]', '', 'g')) collate "C" as folded
  )
  select w.id, w.lemma, w.pos, w.level, s.gloss
  from typed
  join public.words w on w.lang = 'en' and w.folded >= typed.folded and w.folded < typed.folded || chr(1114111)
  join public.synsets s on s.id = w.main_synset
  where typed.folded <> ''
  order by w.folded <> typed.folded, w.rank nulls last, w.teachable desc, w.folded, w.id
  limit 20
$$;

-- Everything the word page shows. Null when there is no such word.
create function public.word_details(word_id text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'lemma', w.lemma, 'pos', w.pos, 'level', w.level,
    'moreSenses', greatest(0, (select count(*) from public.senses s where s.word_id = w.id) - 6),
    'senses', (
      select jsonb_agg(jsonb_build_object(
        'gloss', y.gloss,
        'examples', y.examples,
        'synonyms', (
          select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'lemma', o.lemma) order by o.rank nulls last, o.id), '[]')
          from (
            select o.* from public.senses os join public.words o on o.id = os.word_id
            where os.synset_id = y.id and o.lang = w.lang and o.id <> w.id
            order by o.rank nulls last, o.id limit 8
          ) o
        ),
        'similar', (
          select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'lemma', o.lemma) order by o.rank nulls last, o.id), '[]')
          from (
            select distinct o.id, o.lemma, o.rank
            from public.relations r
            join public.synsets rs on rs.id = r.to_id and not rs.sensitive
            join public.senses os on os.synset_id = r.to_id
            join public.words o on o.id = os.word_id and o.lang = w.lang
            where r.from_id = y.id and r.type = 'similar'
              and not exists (select 1 from public.senses own where own.word_id = o.id and own.synset_id = y.id)
            order by o.rank nulls last, o.id limit 8
          ) o
        ),
        'antonyms', (
          select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'lemma', o.lemma) order by o.rank nulls last, o.id), '[]')
          from (
            select distinct o.id, o.lemma, o.rank
            from public.relations r
            join public.senses os on os.synset_id = r.to_id
            join public.words o on o.id = os.word_id and o.lang = w.lang
            where r.from_id = y.id and r.type = 'antonym'
              and (r.from_lemma is null or r.from_lemma = w.lemma)
              and (r.to_lemma is null or r.to_lemma = o.lemma)
            order by o.rank nulls last, o.id limit 4
          ) o
        )
      ) order by m.ord)
      from (select * from public.senses s where s.word_id = w.id order by s.ord limit 6) m
      join public.synsets y on y.id = m.synset_id
    )
  )
  from public.words w
  where w.id = word_details.word_id
$$;


-- Who may do what -------------------------------------------------------------------------------

alter table public.synsets enable row level security;
alter table public.words enable row level security;
alter table public.senses enable row level security;
alter table public.relations enable row level security;

revoke all on public.synsets, public.words, public.senses, public.relations from anon, authenticated;
grant select on public.synsets, public.words, public.senses, public.relations to authenticated;

revoke execute on function public.search_words(text), public.word_details(text) from public, anon;
grant execute on function public.search_words(text), public.word_details(text) to authenticated;

create policy "Signed-in people read the dictionary" on public.synsets for select to authenticated using (true);
create policy "Signed-in people read the dictionary" on public.words for select to authenticated using (true);
create policy "Signed-in people read the dictionary" on public.senses for select to authenticated using (true);
create policy "Signed-in people read the dictionary" on public.relations for select to authenticated using (true);

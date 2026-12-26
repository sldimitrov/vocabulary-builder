-- Word lists that teachers give their groups.

create table public.lists (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  title text not null check (char_length(trim(title)) between 1 and 80),
  due_on date, -- know the words by this day; empty when there's no hurry
  created_at timestamptz not null default now(),
  unique (id, group_id) -- lets list_items check that both belong to the same group
);
create index lists_group on public.lists (group_id);

-- A teacher's own words and phrases, for what the dictionary doesn't have or explains badly.
-- They belong to the group, not to one list, so they can be used again and outlive the list.
create table public.custom_words (
  id uuid primary key default gen_random_uuid(),
  group_id uuid not null references public.groups (id) on delete cascade,
  term text not null check (char_length(trim(term)) between 1 and 80),
  explanation text not null check (char_length(trim(explanation)) between 1 and 300),
  example text check (char_length(example) <= 300),
  created_at timestamptz not null default now(),
  unique (id, group_id)
);
create index custom_words_group on public.custom_words (group_id);

-- One word on a list: a dictionary word in one of its meanings, or a custom word.
create table public.list_items (
  id bigint generated always as identity primary key, -- also the order they were added in
  list_id uuid not null,
  group_id uuid not null,
  word_id text references public.words (id),
  synset_id text references public.synsets (id),
  custom_word_id uuid,
  foreign key (list_id, group_id) references public.lists (id, group_id) on delete cascade,
  foreign key (custom_word_id, group_id) references public.custom_words (id, group_id) on delete cascade,
  check (
    (word_id is not null and synset_id is not null and custom_word_id is null)
    or (word_id is null and synset_id is null and custom_word_id is not null)
  ),
  unique (list_id, word_id, synset_id),
  unique (list_id, custom_word_id)
);
create index list_items_custom_word on public.list_items (custom_word_id);
create index list_items_word on public.list_items (word_id);
create index list_items_synset on public.list_items (synset_id);


-- Now also gives each meaning's id, so a teacher can pick the right one for a list.
create or replace function public.word_details(word_id text) returns jsonb
language sql stable set search_path = ''
as $$
  select jsonb_build_object(
    'id', w.id, 'lemma', w.lemma, 'pos', w.pos, 'level', w.level,
    'moreSenses', greatest(0, (select count(*) from public.senses s where s.word_id = w.id) - 6),
    'senses', (
      select jsonb_agg(jsonb_build_object(
        'id', y.id,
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
-- Everyone in the group reads; only its teacher changes anything.

alter table public.lists enable row level security;
alter table public.custom_words enable row level security;
alter table public.list_items enable row level security;

revoke all on public.lists, public.custom_words, public.list_items from anon, authenticated;
grant select, delete on public.lists, public.custom_words, public.list_items to authenticated;
grant insert (group_id, title, due_on), update (title, due_on) on public.lists to authenticated;
grant insert (group_id, term, explanation, example), update (term, explanation, example) on public.custom_words to authenticated;
grant insert (list_id, group_id, word_id, synset_id, custom_word_id) on public.list_items to authenticated;

create policy "Members see their lists" on public.lists
for select to authenticated using (group_id in (select private.my_groups()));
create policy "Teachers add lists" on public.lists
for insert to authenticated with check (group_id in (select private.my_groups('teacher')));
create policy "Teachers change lists" on public.lists
for update to authenticated using (group_id in (select private.my_groups('teacher')));
create policy "Teachers delete lists" on public.lists
for delete to authenticated using (group_id in (select private.my_groups('teacher')));

create policy "Members see their group's words" on public.custom_words
for select to authenticated using (group_id in (select private.my_groups()));
create policy "Teachers add words" on public.custom_words
for insert to authenticated with check (group_id in (select private.my_groups('teacher')));
create policy "Teachers change words" on public.custom_words
for update to authenticated using (group_id in (select private.my_groups('teacher')));
create policy "Teachers delete words" on public.custom_words
for delete to authenticated using (group_id in (select private.my_groups('teacher')));

create policy "Members see what's on their lists" on public.list_items
for select to authenticated using (group_id in (select private.my_groups()));
create policy "Teachers add to lists" on public.list_items
for insert to authenticated with check (group_id in (select private.my_groups('teacher')));
create policy "Teachers remove from lists" on public.list_items
for delete to authenticated using (group_id in (select private.my_groups('teacher')));

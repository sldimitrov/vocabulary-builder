-- Fills the dictionary from the CSV files made by build.mts. Run from the project folder, with psql:
--   psql "<connection string>" -f supabase/dictionary/load.sql
-- Safe to run again: words are updated in place, so lists and practice that point to them stay intact.
-- A word that is gone from the new files stays readable too, but is no longer taught.
-- It all happens in one transaction, so a failure halfway changes nothing.
\set ON_ERROR_STOP on
begin;
set local statement_timeout = 0;

create temp table new_synsets (like public.synsets) on commit drop;
create temp table new_words (like public.words) on commit drop;

\copy new_synsets (id, pos, gloss, examples, sensitive) from 'supabase/dictionary/data/synsets.csv' csv encoding 'utf8'
\copy new_words (id, lang, lemma, folded, pos, rank, level, teachable, main_synset) from 'supabase/dictionary/data/words.csv' csv encoding 'utf8'

insert into public.synsets select * from new_synsets
on conflict (id) do update set
  pos = excluded.pos, gloss = excluded.gloss, examples = excluded.examples, sensitive = excluded.sensitive;

insert into public.words select * from new_words
on conflict (id) do update set
  lemma = excluded.lemma, folded = excluded.folded, pos = excluded.pos, rank = excluded.rank,
  level = excluded.level, teachable = excluded.teachable, main_synset = excluded.main_synset;

update public.words w set teachable = false where not exists (select 1 from new_words n where n.id = w.id);

-- Nothing else points to these two, so they are simply replaced.
delete from public.senses s using new_words n where n.id = s.word_id;
delete from public.relations;
\copy public.senses (word_id, synset_id, ord) from 'supabase/dictionary/data/senses.csv' csv encoding 'utf8'
\copy public.relations (from_id, to_id, type, from_lemma, to_lemma) from 'supabase/dictionary/data/relations.csv' csv encoding 'utf8'

commit;
analyze public.synsets, public.words, public.senses, public.relations;
select count(*) as words, count(*) filter (where teachable) as teachable from public.words;

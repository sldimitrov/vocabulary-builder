-- Every word someone has practised, for their "My words" page. Only ever their own:
-- the function takes no person, so there's nothing to fill in someone else's id for.
create function public.my_words() returns jsonb
language sql stable security definer set search_path = ''
as $$
  select coalesce(jsonb_agg(jsonb_build_object(
    'id', c.id,
    'wordId', c.word_id,
    'term', coalesce(w.lemma, u.term),
    'pos', w.pos,
    'level', w.level,
    'meaning', coalesce(y.gloss, u.explanation),
    'known', c.status = 'known',
    'days', c.interval_days,
    'dueAt', c.due_at,
    'addedAt', c.created_at
  ) order by lower(coalesce(w.lemma, u.term)), c.id), '[]')
  from private.practice_words(auth.uid()) p
  join public.cards c on c.id = p.card_id
  left join public.words w on w.id = c.word_id
  left join public.synsets y on y.id = c.synset_id
  left join public.custom_words u on u.id = c.custom_word_id
$$;

revoke execute on function public.my_words() from public, anon;
grant execute on function public.my_words() to authenticated;

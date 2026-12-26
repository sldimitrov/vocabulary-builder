-- The practice function builds rounds from the dictionary and from the lists of the groups someone learns in.
-- In this project service_role gets no access to a new table by default. For these it only needs to read.
grant select on
  public.words, public.synsets, public.senses, public.relations,
  public.memberships, public.lists, public.list_items, public.custom_words
to service_role;

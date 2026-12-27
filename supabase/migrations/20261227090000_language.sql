-- The language of the app's own texts: Bulgarian unless someone picks English, at sign-up or in their profile.
alter table public.profiles add column language text not null default 'bg' check (language in ('bg', 'en'));
grant select (language), update (language) on public.profiles to authenticated;

create or replace function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name, is_teacher, language)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'name'), 60), ''), 'New learner'),
    coalesce(new.raw_user_meta_data ->> 'is_teacher' = 'true', false),
    case when new.raw_user_meta_data ->> 'language' = 'en' then 'en' else 'bg' end
  );
  return new;
end
$$;

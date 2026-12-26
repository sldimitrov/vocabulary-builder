-- Whether someone teaches: chosen at sign-up, and changed in the profile whenever they like.
-- It only decides who can create groups. What someone may do in a group still comes from their membership.
alter table public.profiles add column is_teacher boolean not null default false;
grant update (is_teacher) on public.profiles to authenticated;

update public.profiles set is_teacher = true
where id in (select user_id from public.memberships where role = 'teacher');

create or replace function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name, is_teacher)
  values (
    new.id,
    coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'name'), 60), ''), 'New learner'),
    coalesce(new.raw_user_meta_data ->> 'is_teacher' = 'true', false)
  );
  return new;
end
$$;

create or replace function public.create_group(name text) returns public.groups
language plpgsql security definer set search_path = ''
as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no I, O, 0 or 1, which look alike
  random_bytes constant bytea := extensions.gen_random_bytes(8);
  code text := '';
  created public.groups;
begin
  if not exists (select from public.profiles p where p.id = auth.uid() and p.is_teacher) then
    raise exception 'Only teachers can create groups';
  end if;
  for i in 0..7 loop
    code := code || substr(letters, get_byte(random_bytes, i) % 32 + 1, 1);
  end loop;
  insert into public.groups (name, join_code) values (trim(create_group.name), code) returning * into created;
  insert into public.memberships (group_id, user_id, role) values (created.id, auth.uid(), 'teacher');
  return created;
end
$$;

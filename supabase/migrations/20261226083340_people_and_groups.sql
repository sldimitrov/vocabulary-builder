-- People, groups and who belongs to which group.
-- The browser talks to these tables directly, so the policies below are what protects the data.

create schema private; -- helpers the API can't call

-- One row per account. Email addresses stay in auth.users, where other people can't read them.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  created_at timestamptz not null default now()
);

-- A one-to-one student is simply a group of one.
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 80),
  join_code text not null unique,
  created_at timestamptz not null default now()
);

-- The role belongs to the membership, so the same person can teach one group and learn in another.
create table public.memberships (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('teacher', 'student')),
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);
create index memberships_user_id on public.memberships (user_id);


-- Helpers ---------------------------------------------------------------------------------------

-- Skips the policies on memberships, which would otherwise call themselves without end.
create function private.my_groups(as_role text default null) returns setof uuid
language sql stable security definer set search_path = ''
as $$
  select group_id from public.memberships
  where user_id = auth.uid() and (as_role is null or role = as_role)
$$;

create function private.create_profile() returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(nullif(left(trim(new.raw_user_meta_data ->> 'name'), 60), ''), 'New learner'));
  return new;
end
$$;

create trigger create_profile after insert on auth.users
for each row execute function private.create_profile();


-- Actions ---------------------------------------------------------------------------------------
-- Memberships can only be added through these two, so nobody can make themselves a teacher.

create function public.create_group(name text) returns public.groups
language plpgsql security definer set search_path = ''
as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no I, O, 0 or 1, which look alike
  random_bytes constant bytea := extensions.gen_random_bytes(8);
  code text := '';
  created public.groups;
begin
  for i in 0..7 loop
    code := code || substr(letters, get_byte(random_bytes, i) % 32 + 1, 1);
  end loop;
  insert into public.groups (name, join_code) values (trim(create_group.name), code) returning * into created;
  insert into public.memberships (group_id, user_id, role) values (created.id, auth.uid(), 'teacher');
  return created;
end
$$;

create function public.join_group(code text) returns public.groups
language plpgsql security definer set search_path = ''
as $$
declare
  found_group public.groups;
begin
  select * into found_group from public.groups where join_code = upper(regexp_replace(code, '[\s-]', '', 'g'));
  if found_group.id is null then
    raise exception 'No group has that code';
  end if;
  -- Joining twice changes nothing, and a teacher stays a teacher.
  insert into public.memberships (group_id, user_id, role) values (found_group.id, auth.uid(), 'student')
  on conflict do nothing;
  return found_group;
end
$$;


-- Who may do what -------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.memberships enable row level security;

revoke all on public.profiles, public.groups, public.memberships from anon, authenticated;
grant select on public.profiles, public.groups, public.memberships to authenticated;
grant update (name) on public.profiles, public.groups to authenticated;
grant delete on public.memberships to authenticated;

revoke execute on all functions in schema private from public;
grant usage on schema private to authenticated;
grant execute on function private.my_groups(text) to authenticated;

revoke execute on function public.create_group(text), public.join_group(text) from public, anon;
grant execute on function public.create_group(text), public.join_group(text) to authenticated;

create policy "Members see their groups" on public.groups
for select to authenticated using (id in (select private.my_groups()));

create policy "Teachers rename their groups" on public.groups
for update to authenticated using (id in (select private.my_groups('teacher')));

-- Students see their teacher but not each other.
create policy "See yourself, your students and your teachers" on public.memberships
for select to authenticated using (
  user_id = (select auth.uid())
  or group_id in (select private.my_groups('teacher'))
  or (role = 'teacher' and group_id in (select private.my_groups()))
);

create policy "Students leave, and teachers remove students" on public.memberships
for delete to authenticated using (
  role = 'student'
  and (user_id = (select auth.uid()) or group_id in (select private.my_groups('teacher')))
);

-- Reads memberships through the policy above, so names follow the same rule.
create policy "See your own name and those of people you can see" on public.profiles
for select to authenticated using (
  id = (select auth.uid()) or id in (select user_id from public.memberships)
);

create policy "Change your own name" on public.profiles
for update to authenticated using (id = (select auth.uid()));

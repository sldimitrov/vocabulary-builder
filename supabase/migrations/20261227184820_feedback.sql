-- What people think of the app: one set of answers per person and form, which they can change later.
-- Only they can read it in the app. The owner reads it with supabase/queries/feedback.sql.
create table public.feedback (
  user_id uuid not null default auth.uid() references public.profiles (id) on delete cascade,
  form text not null check (form in ('student', 'teacher')),
  -- 1 is very hard, 5 is very easy. The only question that needs an answer.
  ease smallint not null check (ease between 1 and 5),
  -- The rest, by the ids in frontend/src/lib/feedback.ts, so changing a question needs no migration.
  answers jsonb not null default '{}' check (jsonb_typeof(answers) = 'object' and octet_length(answers::text) <= 20000),
  may_contact boolean not null default false,
  sent_at timestamptz not null default now(),
  primary key (user_id, form)
);

alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select, insert, update on public.feedback to authenticated;
create policy "See your own feedback" on public.feedback
for select to authenticated using (user_id = (select auth.uid()));
create policy "Give your own feedback" on public.feedback
for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Change your own feedback" on public.feedback
for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

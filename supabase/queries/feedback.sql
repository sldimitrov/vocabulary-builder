-- What people answered on the feedback form, newest first. Only reads.
-- Shows an email address only for people who said we may write to them about their answers.
select to_char(f.sent_at at time zone 'Europe/Sofia', 'YYYY-MM-DD') as "sent",
  f.form as "who",
  f.ease as "easy to use, 1 to 5",
  f.answers ->> 'confused' as "what was confusing",
  f.answers ->> 'change' as "one thing to change",
  (select string_agg(x, ', ') from jsonb_array_elements_text(f.answers -> 'helps') x) as "students: what helps",
  f.answers ->> 'words' as "students: the words are",
  (select string_agg(x, ', ') from jsonb_array_elements_text(f.answers -> 'stops') x) as "students: what stops them",
  f.answers ->> 'before' as "teachers: before Staywords",
  f.answers ->> 'progress' as "teachers: look at progress",
  f.answers ->> 'lesson' as "teachers: changed in a lesson",
  f.answers ->> 'again' as "teachers: use it again",
  case when f.may_contact then u.email end as "may write to"
from public.feedback f join auth.users u on u.id = f.user_id
order by f.sent_at desc;

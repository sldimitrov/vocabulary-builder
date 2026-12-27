# Architecture

How the app is built, what has been decided, and what is still open.
What it should do is in [APP.md](APP.md).

## Overview

```
frontend/  React, TypeScript, Vite
   │  supabase-js, signed in as the person using the app
   ▼
Supabase   sign-in, Postgres, access rules, and the practice function
   ▲
supabase/migrations/   every database change, as SQL
supabase/queries/      what the owner runs by hand to look at the data
```

The browser talks to the database directly, except for practice and games (see below). So **the access rules in the database are the only thing protecting the data**. Hiding something in the interface protects nothing.

## Tables

| Table | Holds |
| --- | --- |
| `auth.users` | Email and password. Managed by Supabase, never readable by other people |
| `profiles` | One per account: the name, whether they teach, the app’s language, and their level. Created automatically at sign-up |
| `groups` | Name and join code |
| `memberships` | Who is in which group, and their role there |
| `synsets` | Dictionary meanings: explanation, examples, and whether it's too sensitive to teach |
| `words` | English words and phrases, with estimated level and whether they're good enough to teach |
| `senses` | Which meanings a word has, the main one first |
| `relations` | Similar and opposite meanings |
| `lists` | A group's word lists: title and the day to know them by |
| `custom_words` | A group's own words and phrases, with an explanation or a translation |
| `list_items` | What's on a list: a dictionary word in one meaning, or a custom word |
| `own_words` | Dictionary words people picked themselves, in one meaning |
| `cards` | One word in one person's practice, with when it's due |
| `rounds` | One session or game, and its score. Its questions are dropped when it ends |
| `answers` | Every answer given: question type, what was given, right or wrong, when |
| `feedback` | What someone thinks of the app: one row per person and form, with the answers as JSON |

How access works:

- Memberships are added only by the functions `create_group` and `join_group`, so nobody can make themselves the teacher of someone else's group. `create_group` refuses anyone whose profile doesn't say teacher. `is_teacher` only decides that and what the app shows: **never use it to give access to a group**, because people can switch it themselves. Supabase's security check warns about these two functions; that's expected.
- Policies ask `private.my_groups(role)` which groups the person is in. Reuse it for new tables that belong to a group.
- Lists, their words and custom words carry a `group_id`: members read, the teacher changes. `list_items` has to match the group of both its list and its custom word, so groups can't be mixed.
- `import_lists` turns a pasted table into lists, all or nothing. It runs with the caller's own rights, so the policies above decide. `frontend/src/lib/paste.ts` reads the table in the browser.
- `feedback` can only be read, added to and changed by its owner. The questions are in `frontend/src/lib/feedback.ts`; a new one needs no migration, only a line in `supabase/queries/feedback.sql`, where we read the answers.
- `own_words` can only be read and added to by their owner, and are removed through `remove_own_word`, which also drops the card.
- **`profiles` is read column by column**, because teachers can read their students' rows. `level` is left out, and people get their own through `practice_summary`. A new column is private until it's granted.
- Everyone signed in can read the dictionary, and nobody can change it from the app. The app reads it through `search_words` and `word_details`.

## Practice and games

`supabase/functions/practice/` is a Supabase Edge Function, the only code we run on a server.

- It picks the words, builds the questions, judges each answer, moves the word's schedule and works out the score. The browser only sends what was tapped or typed, so nobody can send in a made-up score.
- The right answers do travel to the browser with the questions, so that play reacts at once. A student who digs in the browser's tools could read them.
- `index.ts` checks who is asking. It uses the secret key, which skips the access rules, so every database function it calls gets that person's id.
- `cards`, `rounds` and `answers` can't be read or changed from the app. The home screen gets its numbers from `practice_summary`, My words comes from `my_words`, rewards from `my_rewards`, and a student's progress in each list from `my_lists`. All four only ever return the caller's own; Supabase's security check warns about them, as expected.
- `private.practice_words` decides what counts as someone's own word and what as their group's. Home, My words and practice all use it.
- Teachers get their view from `group_progress`. It returns nothing to anyone who doesn't teach that group, and nothing about words that aren't on its lists. `frontend/src/TeacherSees.tsx` tells students what it shows, so **change them together**.
- `my_lists` repeats what "ready" means from `group_progress`, so change them together. A test checks that they agree.
- Rewards aren't stored. `my_rewards` counts what someone did each day, and `frontend/src/lib/rewards.ts` turns that into XP, quests and stamps. **Changing a rule there changes everyone's past rewards**, including which quests they had. `my_rewards` also repeats the rules of `schedule.ts` in SQL; a test checks that they agree.
- `rules.ts` is shared with the browser. Keep it free of imports.
- `practice.test.ts` plays whole rounds against the in-memory database. After changing `index.ts`, also run `deno check` on it.

## Word data

`supabase/dictionary/build.mts` makes the dictionary from three public sources, each pinned to one version:

| Source | Gives us | Licence |
| --- | --- | --- |
| [Open English WordNet](https://en-word.net/), 2026 | Words, meanings, examples, similar words, opposites | CC BY 4.0, on top of the WordNet licence |
| [Princeton WordNet 3.0](https://wordnet.princeton.edu/) | How often each meaning is used, which decides the main one | WordNet licence |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords), 2018 | How common a word is, which decides its level | CC BY-SA 4.0 |

All three allow commercial use if they're credited; the dictionary screen does that in short, and the credits page in full. The licence texts are in `frontend/public/licences/`. The one for software and fonts, `software.txt`, is written by `npm run build`, so its link doesn't work on the development server. The last one also asks that a *published* copy of data made from it keeps the same licence. That's about the word data, not our code.

- **Levels** come from how common a word is, not from an official list. New words get too high a level: "smartphone" is C2, because the list is from 2018.
- **Worth teaching** leaves out rare words, names, grammar words, phrases, rude words and a word's rare uses.
- **Our own fixes** go in `corrections.mts`: a wrong main meaning, a word to teach or never teach, a missing word.

To build and load, from the project folder:

1. `node supabase/dictionary/build.mts` downloads the sources once and writes CSV files (not kept in git). The dictionary tests need them, and are skipped without them.
2. `psql "<connection string>" -f supabase/dictionary/load.sql` loads them. The owner runs this, because it needs the database password.

Loading again updates words in place, so anything pointing to them stays intact. It takes about 70 MB in the database, indexes included, and up to twice that for a while after loading again.

For a new edition, change the address and checksum in `build.mts`. Meaning ids stay the same between editions, apart from a few dozen.

## Changing the database

1. Add a file to `supabase/migrations/`, named `<YYYYMMDDHHMMSS>_<what_it_does>.sql`. Applied files stay as they are; a correction is a new file.
2. In the file: switch on row level security, revoke the default grants, grant only what's needed, then add policies. `service_role` gets nothing by default either: grant it every table a server function reads.
3. Add tests in `frontend/test/` for who can and who can't. `fake-supabase.ts` runs every migration on a throwaway Postgres in memory.
4. After the owner approves, apply it to the live project. Supabase stamps its own version number: rename the file to match.
5. Regenerate `frontend/src/lib/database.types.ts`.

A change to the practice function is deployed separately, also after the owner approves. When it needs a database change, that goes first.

The dashboard is for looking, not for changing the structure. The exception is emails: their text is pasted in under Authentication, Emails. Keep a copy in `supabase/templates/`. They’re in Bulgarian with a short English version below, because the templates don’t know which language someone reads. **Leave the person's name out of them**: anyone can sign up with someone else's address and put a message in the name.

## Frontend conventions

- Screens and their addresses are in `src/router.tsx`. What a person would want to link to or go back to, such as a search, belongs in the address.
- All reads and changes of data go through hooks in `src/lib/queries.ts`, using TanStack Query. Components call `supabase` directly only for signing in and out.
- Rounds go through `src/lib/practice.ts`, which saves answers in the background and tries again when the connection drops.
- No axios: supabase-js already sends the requests and attaches the sign-in token.
- **Every text goes through `t()`** from `src/lib/i18n.ts`, or `tx()` when there's a link or bold words in it: `t('Hello, {name}', { name })`. The English is in the code and its Bulgarian in `src/lib/bg.ts`; without one the build fails. Call them while drawing, never when a file loads. The privacy notice, credits and guide are whole pages in each language: `Legal.tsx` and `LegalBg.tsx`, `Guide.tsx` and `GuideBg.tsx`.
- One stylesheet, `src/index.css`, with the colours as variables for light and dark.
- Icons are our own, in `src/Icon.tsx`. A screen that's loading shows `Loader`, part of one `Dots`, and a failed load `Failed`, all from `src/Status.tsx`.
- Errors are shown as plain sentences that say what to do next.

## Trying things out

There is **one Supabase project, and it's the live one**. Test access rules with the in-memory database, and screens with simulated replies. Create accounts or data in the live project only when the owner asks.

## Decisions taken

| Date | Decision | Why |
| --- | --- | --- |
| 2026-12-26 | React and Supabase | Accounts, database and hosting it come ready-made. Django was started and dropped; it's in `experiment/backend` |
| 2026-12-26 | Email and password, plus a join code | Students keep their account for months and need to reset passwords |
| 2026-12-26 | The role belongs to the membership | One person can teach and learn |
| 2026-12-26 | Students in a group can't see each other | Chosen as the private default; the owner hasn't confirmed it |
| 2026-12-26 | TanStack Query without axios | See the conventions above |
| 2026-12-26 | Learning and game rules start identical to the experiment | The owner likes how they work |
| 2026-12-26 | All of English in Supabase tables (was D1) | Teachers can find nearly any word |
| 2026-12-26 | Questions and answers are handled by an Edge Function in TypeScript (was D2) | The experiment's rules move over, and results can be trusted |
| 2026-12-26 | Practice starts in English only | We don't know the students' first language yet. Translations stay open as D4 |
| 2026-12-26 | Custom words belong to the group, not to one list | They can be used again, and progress can outlive a deleted list |
| 2026-12-26 | Students see lists right away, without drafts | Nothing for the teacher to forget |
| 2026-12-26 | Word data is built in the app, from Open English WordNet | The experiment's data was from 2006 and missed modern words, and the experiment will be deleted after the MVP |
| 2026-12-26 | TanStack Router (was D5) | Checks links and parameters with types, and fits TanStack Query |
| 2026-12-26 | The frontend is hosted on Vercel (was half of D6) | The owner's choice. `frontend/vercel.json` sends every address to the app. The project's root directory is `frontend`, and files outside it must stay included, because the app shares `rules.ts` with the practice function |
| 2026-12-26 | People say at sign-up whether they teach, and can switch in their profile | Students were confused by being able to create groups. Someone who picks wrong can fix it themselves |
| 2026-12-26 | Teachers see a "ready" status, not only "known" (was D3) | "Known" takes weeks, too slow for "by Thursday" |
| 2026-12-26 | Teachers paste word tables, and see a preview before anything is saved | The first teacher's material is a table of 617 pairs. Pasting needs no dependency or service; file upload can use the same preview later |
| 2026-12-26 | A teacher's translation is saved as the explanation of the group's own word (part of D4) | No new tables, and no wrong guesses: matching her words to dictionary meanings by their Bulgarian found 358 of 530, some of them wrong |
| 2026-12-26 | A Gmail account sends the emails for now, through custom SMTP in Supabase | There's no name or domain yet, and Resend only reaches students with a domain. Only Supabase settings change when that's decided (D6) |
| 2026-12-26 | Own words have their own practice, next to the group's (was one queue) | A pasted table can hold 600 words: mixed together, own words would wait for months or slow down the homework |
| 2026-12-26 | Own words come from the dictionary only, for now | Typed ones belong to a group today, so personal ones need more tables and access rules |
| 2026-12-26 | Rewards are worked out from saved answers, not stored (was D7) | No new tables, and past practice counts |
| 2026-12-26 | The app is called Staywords, at `staywords.app` (was half of D6) | It says what the app is for. The domain is registered at Porkbun. On 2026-12-27 we found an Instagram account announcing another English-learning app called Staywords, in Turkish; `staywords.com` is taken too. The owner knows, and keeps the name for now. Look at it again if that app comes out, before paying for promotion or print, and before an app store release |
| 2026-12-26 | Resend sends the emails, from `hello@staywords.app` (was the rest of D6) | It replaces the Gmail stopgap. Supabase reaches it through custom SMTP, so no code changed. Emails to `hello@` are forwarded by Porkbun to the owner's Gmail. The Site URL in Supabase is `https://www.staywords.app`, because Vercel sends the plain address there |
| 2026-12-27 | The app is in Bulgarian or English, chosen in the profile, and starts in Bulgarian | The owner's choice: the first users are Bulgarian, many of them older, some at A2. A column on `profiles`, so the choice follows people to other devices |
| 2026-12-27 | Translations are our own two small files, without a library | Two languages need little more than a list of texts, and TypeScript finds a missing one. A third language would mean one more file |
| 2026-12-27 | Students see their progress in each list, as words started and ready, and can practise one list | The owner's choice. Counting only known words would look stuck, because a word takes about four weeks to become known |
| 2026-12-27 | Teachers always see their groups first on Home | The owner's choice. Before, a teacher who played one game lost that view |
| 2026-12-27 | The owner reads how the app is used from a saved query, `supabase/queries/weekly_numbers.sql`, in Supabase. No analytics service, and no admin screen yet | Nearly everything is already saved, and the site promises no tracking. An admin screen needs a new permission; it waits until real use shows which numbers matter |
| 2026-12-27 | The feedback form is part of the app, not Google Forms | The owner's choice, for a simpler experience. Answers stay in our own database, and are deleted with the account |

## Decisions open

The owner decides these. Each is due before the roadmap step it names.

**D4. Translations of dictionary words** *(when a teacher needs them)*
Teachers can already bring their own translations. Dictionary words are still explained in English, also when the app is in Bulgarian, which is too hard at A1 and hard at A2. The first teacher's material is in Bulgarian; the experiment used the BulTreeBank WordNet (CC BY 3.0) for it, which numbers its meanings differently from our dictionary.

**D8. What closing a group does** *(before step 8)*
For a teacher who starts a new group for the next level. **Recommended: close it, but keep everything.** Nobody can join, its unstarted words stop, words already started keep coming back, everyone can still look at it, and the teacher can reopen it. Needs a `closed_at` column on `groups` and changed access rules. Deleting is simpler, but also erases the group's own words and every answer given on them.

**D9. Keeping the database awake and backed up** *(before step 8)*
On the free plan, Supabase pauses a project after about a week with little activity, and makes no backups. It emails a warning about a week before; a paused project can be resumed from the dashboard for up to a year, with its data. A few database requests a day are usually enough to stay awake.
**Recommended: stay on the free plan while testing, and move to Pro ($25 a month) before real students join.** Pro never pauses and makes daily backups. A scheduled daily request would be free, but Supabase doesn't promise that it's enough, and there would still be no backups.

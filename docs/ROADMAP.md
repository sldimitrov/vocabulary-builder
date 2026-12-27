# Roadmap

For every idea, ask: **does it help a student remember a word next month?**

## The MVP

**Goal:** one teacher uses the app with a real group for two weeks, and students practise between lessons.

| Step | What | Done when | Needs |
| --- | --- | --- | --- |
| 1 ✓ | Sign-up, sign-in, creating and joining groups | Built. Still to try with two real accounts | |
| 2 ✓ | **Dictionary** in the new app | A signed-in person can search a word and see its meanings. Built and live. Still to try with a real account | |
| 3 ✓ | **Lists** | A teacher adds dictionary and custom words to a group, with or without a date, and students see them. Built and live. Still to try with real accounts. Pasting a word table is built too | 2 |
| 4 ✓ | **Practice** | A student does a 3-minute session on listed words; every answer is recorded, and words come back on schedule. Built and live. So is My words. Both still to try with a real student account | 3 |
| 5 ✓ | **Teacher's view** | The teacher sees who practised, how each word is going, and regular mistakes. Built and live. Still to try with a real teacher account | 4 |
| 6 | **Own words** | Someone without a teacher takes the placement, adds words and gets new ones at their level. Built; the database and the practice function are live, the new screens go live with the next deploy | 4 |
| 7 ✓ | **Games and rewards** | Sprint, Match and Spelling are built and live. So are XP, streak, ranks, quests and stamps. Still to try with a real student account | 4 |
| 8 | **Ready for students** | The checklist below is done | D8, D9 |

The `D` numbers are open decisions in [PLAN.md](PLAN.md#decisions-open).

Step 5 closes the core loop. If time gets short, steps 6 and 7 can follow the first real group.

## Before real students join

- [x] Emails reach students, and new accounts confirm theirs
- [x] The links in those emails open the app
- [x] Emails come from `hello@staywords.app`
- [ ] Forgotten passwords can be reset. Built; still to try with a real email
- [x] The app is published on Vercel at `staywords.app`
- [ ] The app in Bulgarian. Live. The two email templates still have to be pasted into Supabase again
- [x] Progress in each list, and practising one list
- [ ] A form for people's opinion. The database part is live; the app still has to be deployed. The owner still has to approve the questions and the lines added to the privacy notice
- [x] Rename a group, remove a student, leave a group
- [ ] Close a group, and give it a new join code
- [ ] People can delete their account and their data, in place of the note on the profile
- [x] Students are told what their teacher can see
- [ ] A short privacy notice. Built; it says who runs the app and gives `hello@staywords.app` as the contact. The owner still has to approve the text
- [ ] Database backups, and keeping Supabase from pausing the project when it's quiet (D9)
- [x] Credits for the word data, fonts and software, with the full licence texts (sources are in [PLAN.md](PLAN.md#word-data))

## After the MVP

- A teacher's own words on the welcome page, once the first group has used the app and the teacher agrees to be quoted
- Delete `experiment/`, once practice, games and rewards have moved over
- Give a list to chosen students, for groups with mixed levels
- Paste a lesson text and pick the words from it
- A shared weekly goal for a group
- An admin screen with the weekly numbers, for the owner only. Until then: `supabase/queries/weekly_numbers.sql`
- Personal statistics, and a round built from your trouble words
- Reminders to practise, and an installable app
- A "something's wrong with this question" button
- Suggest moving up or down a level
- Topic packs: food, travel, work
- Google sign-in
- Several languages, with warnings for look-alike words
- A version for kids

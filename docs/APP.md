# Staywords product guide

What the app is, who can do what, and the rules of learning and play.
How it's built is in [PLAN.md](PLAN.md). The order of work is in [ROADMAP.md](ROADMAP.md).

## What it's for

A free tool that gets students to **practise between lessons**, using their own teacher's words.

- **First users:** one private tutor and 10–20 students aged 16 or over, from A2 to C1, who lack vocabulary.
- **Languages:** people learn English. The app itself is in Bulgarian, or in English for those who choose it.
- **Devices:** students on phones, teachers on laptops. Both in the browser.
- **The core loop:** the teacher adds words → students practise → the teacher sees what to teach next.
- People can also learn alone, without a teacher.

## Words we use

| Term | Meaning |
| --- | --- |
| **Person** | One account, which says whether they're a student or a teacher. They pick at sign-up and can switch in their profile. Only teachers can create groups |
| **Group** | A teacher and their students. A one-to-one student is a group of one |
| **Teacher**, **student** | A person's role *in one group*. The same person can teach one group and learn in another |
| **Join code** | Eight characters, shown as `ABCD-2345`, that let someone join a group as a student |
| **List** | Words a teacher gives a group, with or without a date |
| **Card** | One word in one person's practice, with when it's due |
| **Own word** | A dictionary word someone practises that's on none of their groups' lists: one they picked, one we suggested, or one left from an old list. A *group's* own words are something else: the teacher's additions to the dictionary |
| **Known** | A card whose gap between reviews has reached 21 days |
| **Ready** | Right in two kinds of question on two different days, with no mistake since. A group's own words also count as ready when they were typed right on two different days, because without a translation they can only be typed |

## Users, groups and access

**Accounts.** Visitors start on a welcome page. Signing up has two steps: student or teacher, then a name, email and password. The name is visible to your teachers and students; the email is visible to nobody. A new account is confirmed through a link sent by email, and a forgotten password is replaced the same way, which signs the person out everywhere else.

**Groups.** A teacher creates a group and teaches it. Everyone else joins with the code, as a student. Teachers can also join someone else's group to learn, and switching to student keeps the groups they already teach.

| | Teacher of the group | Student in the group | Anyone else |
| --- | --- | --- | --- |
| See the group's name and join code | Yes | Yes | No |
| See who teaches it | Yes | Yes | No |
| See its students | Yes | Only themselves | No |
| Rename it | Yes | No | No |
| Remove a student | Yes | Only themselves (leaving) | No |
| See its lists | Yes | Yes | No |
| Create, change and delete lists | Yes | No | No |
| See a student's progress | On listed words, plus days practised | Only their own | No |

A student's **own words and level stay private** from the teacher, and students are told what the teacher can see when they join and on the group's page.

Someone who leaves or is removed keeps their account. They stop getting the group's words, and the teacher stops seeing their progress. Joining again brings both back.

Not possible yet: closing or deleting a group, changing its code, or a teacher leaving it. A removed student can rejoin with the old code.

## Lists

- A list goes to the whole group, with a date to know it by, or without one.
- Words come from our dictionary, where the teacher picks the right meaning. Teachers can also add their own words and phrases, with their own explanation. These belong to the group, so they can be used again in later lists.
- **Pasting a word table** makes one list per topic. The teacher copies it from Word, Excel, Google Docs or a PDF, checks every pair, picks the topics and can rename them. Each pair becomes one of the group's own words; one that's already there is used again. Repeated words and verb forms ("go – went") are left out, and the teacher sees which lines were.
- Students see a list, and every change to it, right away. There are no drafts.
- Deleting a list keeps the group's own words.
- A group's own words are typed, from the explanation or from a gap in the example, because we have no synonyms or safe wrong answers for them.
- **Translations** can also be chosen, in both directions. An explanation that starts in another alphabet, such as "маса" for "table", counts as a translation. Wrong options are the group's other translated words, never one that shares a translation ("чаша" is both "glass" and "cup") or is close in meaning. With fewer than three that fit, the word is typed.
- In "flat / apartment" either word is right: a typed question asks for one of them, and its first letter shows which.
- Everyone gets the same list. Someone who says they already know a word is asked about it less often.

## What the teacher sees

- **Home:** groups come first for every teacher, with creating one at the top. Their own practice and games are below. Each card says how many practised in the last 7 days, the list the group is working on with how many of its words a student has started on average, and how many words need going over. Its lists fold open and closed, and start closed, for students too.
- **Group page:** who practised on which of the last 7 days, those who did least first. Then regular mistakes: words that went wrong in the last 30 days for two students or more, or at least three times for one. A word leaves once they're ready.
- **List page:** every word against every student. A word is not started, practising, keeps missing it (3 mistakes in 30 days), says they know it, ready, or known. Someone who tapped "I know it already" counts as known only after a right answer.
- **Student page:** the same for one student, with the wrong words they chose or typed.
- Practising words from elsewhere counts as a day practised, but the teacher doesn't see which words. They don't see scores, XP or streaks either.

## Practice

- **Group words and own words are practised apart.** The main button on Home practises the words on the lists of every group the person learns in, nearest date first. Own words have a button of their own, on My words and smaller on Home. Without a teacher, own words are the main practice.
- **New words come list by list:** the nearest date first, then the oldest list, and inside a list in the order the teacher added them. Repeats from any list are mixed in.
- **Progress in a list:** a bar shows the words started, and in a stronger colour those that are ready, which means the same as it does to the teacher. It's on Home for the list the new words come from, on every list, and after a practice that started new words.
- **Practising one list:** a student can choose a list themselves. When few of its words are due, the others are asked early, so there's always something to go over before a lesson. A right answer that's early doesn't change when the word comes back.
- **A word that's both** is learned once and counts as the group's. The teacher then sees every answer on it, also the ones from before it was listed, and students are told so.
- **Own words** are picked in the dictionary, in one meaning. When there are fewer than five new ones, practice adds words from the person's level, but only while the words that are due leave room. Removing an own word forgets its progress. Typing in words that aren't in the dictionary isn't possible yet.
- A session takes about **3 minutes**: up to 5 new words, shown first and then asked in two ways, and words that are due, up to 15 questions together.
- Words stay in the queue after a list's date and keep coming back. A group's own words stop when the person leaves the group.
- **Every answer is recorded:** person, word, question type, right or wrong, and when. Statistics and regular mistakes depend on it.
- **Typed answers** are filled in letter by letter: the first letter is given, with a box for each of the others.
- **Right and wrong answers have a short sound**, in practice and every game. The button at the top right turns sounds off, and the device remembers it.
- **After Sprint and Match**, the missed words can be opened one by one. The results stay underneath, and Back, on the screen or the phone, returns to them.
- **My words** shows a person every word they've practised or picked, split into learning, known and new, and marks those from a group. Words answered only in games aren't there. A group's own words leave it when the person leaves the group.

## Language of the app

Bulgarian, unless someone picks English: with the button on the pages before signing in, or later in their profile. The profile's choice wins on every device. Teachers and students can use different ones. It changes the app's own texts only: dictionary explanations are in English, and a teacher's own words stay as they were written.

The Bulgarian says "вие", in short sentences and everyday words, and avoids past forms that need to know someone's gender.

## Profile

Name, language and level (which can be changed), email, groups, and how many words are known and being learned. Signing out is here too. It links to the guide for teachers, the privacy notice and the credits, which also open without an account. People can't delete their account themselves yet, so a note sends them to the contact details in the privacy notice; replace it when they can.

**The privacy notice** (`frontend/src/Legal.tsx`, in Bulgarian `LegalBg.tsx`) says what's stored, who sees it and which companies help. Update it in the same change as anything that alters one of those.

**The guide for teachers** (`frontend/src/Guide.tsx`, in Bulgarian `GuideBg.tsx`) is one page, also when printed. It names buttons on the teacher's screens, so change them together.

## Asking for people's opinion

One form for students and one for teachers, about 2 minutes, where only "how easy is it" needs an answer. It's always on the profile. Home invites a student after a week and a teacher after two, once they've earned a point or have a group, until they answer or tap "Not now". People can open their answers again and change them.

**Nobody else in the app sees the answers**, also not the teacher, and the form says so. The owner reads them, and emails only those who allowed it.

## Learning and game rules

These start out **identical to the experiment**. For what's built, `supabase/functions/practice/` now holds the exact rules. For the rest, copy the numbers from the experiment.

| Rule | In short | Defined in |
| --- | --- | --- |
| When a word comes back | Right: after 1 day, 3 days, then about 2.3 times longer. Wrong: after 10 minutes. Answering early changes nothing | `supabase/functions/practice/schedule.ts` |
| Questions | Meaning, word from definition, synonym, opposite, fill the gap, spelling. A teacher's translations are asked as meaning and word. Wrong options never relate to the right answer | `supabase/functions/practice/questions.ts`. Translating dictionary words *(not built)*: `experiment/server/questions.ts` |
| Lessons | 5 new words, two questions each. A miss comes back once at the end | `supabase/functions/practice/practice.ts`, `frontend/src/Play.tsx` |
| Placement and level | Tap known words out of 48. The level is the first one with less than 70% known, and decides the new words offered. Words tapped as known are saved as known. Optional, and can be done again | `placementLevel` in `supabase/functions/practice/rules.ts` |
| Games | Synonym Sprint, Match, Spelling | `supabase/functions/practice/rules.ts` and `practice.ts` |
| XP, ranks, quests, stamps | 10 XP per right answer, 15 for spelling, 30 per quest and 60 more for all three; 11 ranks; 3 quests a day; 14 stamps, most in four materials | `frontend/src/lib/rewards.ts` |
| Streak | Days in a row with practice or a game, in the person's own timezone | `frontend/src/lib/rewards.ts` |

Games pick words around the person's level. Without one, they use the average level of the words in their practice, or A2. Playing never adds a word to someone's practice.

**What differs on purpose:** answers are recorded one by one, assigned words join the queue, and teachers see part of the progress. In rewards: the daily goal is 100 XP for everyone, the quest "Learn 5 new words" is left out because new words depend on the teacher, and in Match only the first try at a pair counts. Teachers see their groups first on Home. Someone who only teaches, and hasn't played, doesn't see practice or rewards there.

## Name, look and tone

**Staywords**, at [staywords.app](https://staywords.app). The promise: the words from your lesson stay with you. In Bulgarian: „Думите от уроците ви остават с вас.“ Written as one word with a capital S. In the logo "Stay" is marked in yellow; the icon is a serif "s" on a marker stroke, on blue.

Same as the experiment: a printed dictionary worked over with stationery. The yellow marker highlights words, blue is for actions, red is for mistakes. Plain, friendly sentences.
Vocabulary is set in the serif font and everything the app says in the sans. Buttons and places in the app carry an icon next to the word, so people who read little English can find their way.
`experiment/mock/teachers.html` is a clickable demo of the teacher's side. Use it for ideas; this guide wins where they differ.

## Not planned

- **Rankings inside a group.** With A2 and C1 together, the same people would always be last.
- **Lives, or limits on practice.** They stop people from learning.
- **Accounts for under-16s.** A version for kids is an idea for much later.

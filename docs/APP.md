# App guide

What the app does and the rules behind it. For setup, see the [README](../experiment/README.md). For what comes next, see the [roadmap](ROADMAP.md).

## Screens

| Screen | Address | What happens |
| --- | --- | --- |
| Placement | `#/placement` | Tap the words you know out of 48. Sets your level and adds those words as known. |
| Practice (home) | `#/` | Next step, rank, daily goal, quests, games, closest stamps |
| Learn | `#/learn` | Meet 5 new words, then answer two questions on each |
| Review | `#/review` | Up to 15 words that are due |
| Synonym Sprint | `#/sprint` | 60 seconds. 10 points each, multiplier up to ×4, one step per 5 right in a row |
| Match | `#/match` | Pair 6 words. 300 points, minus 3 per second and 15 per miss, never below 10 |
| Spelling | `#/spelling` | 8 definitions, type the word. 10 points each |
| My dictionary | `#/dictionary` | Search, filter, add, mark as known, remove |
| Stamps | `#/badges` | The full collection |
| Settings | `#/settings` | Languages, level, daily goal, account |

In lessons, reviews and Spelling, a missed question comes back once at the end.

## Rules

### When a word comes back (`server/srs.ts`)

- Right when due: again after 1 day, then 3, then about 2.3 times longer each time, up to a year.
- Wrong: again after 10 minutes, and later gaps grow more slowly.
- Right before it's due: no change. Extra practice doesn't prove long-term memory.
- A gap of 21 days or more makes the word **known**. The highlighter shows how close it is.
- "I know this word" skips all that and checks once, 60 days later.

### Question types (`server/questions.ts`)

Meaning, word from definition, synonym, opposite, fill the gap (English only), translation, spelling.
A type is skipped when the data can't support it. Wrong options never include a word related to the right one
in any of its meanings.

### Level

The level decides which new words you're offered. Placement picks the first level where you know less than 70% of the words shown.
It does not rise by itself; change it in Settings.

### XP and rewards (`server/rewards.ts`)

- 10 XP per right answer, 15 for spelling.
- **Quests:** 3 a day, the same all day. 30 XP each, plus 60 for all three.
- **Ranks:** 11, from Reader (0 XP) to Lexicographer (25,000 XP).
- **Stamps:** 14. Twelve come in pencil, ink, marker and foil; two are secret.
- **Streak:** days in a row with any XP or answers. Days follow the player's own timezone.
- XP, streak, quests and stamps are shared by all languages. Dictionary, level and best scores are kept per language.

## Data

`data/lexicon.db` holds the words and can be rebuilt at any time with `npm run import`.

| Table | Holds |
| --- | --- |
| `synsets` | One row per meaning: definition and examples |
| `words` | One row per word and part of speech, with rank, level and whether to teach it. Ids look like `en:beautiful:a` |
| `senses` | Which words carry which meanings, main one first |
| `relations` | "Similar" and "opposite" links between meanings |

`data/app.db` holds people's data. **It's the only file you can't recreate, so back it up.**

| Table | Holds |
| --- | --- |
| `users`, `sessions` | Accounts. Passwords and session tokens are stored only as hashes |
| `user_levels` | Level per language |
| `cards` | Each person's words and when they're due |
| `activity` | XP, answers and right answers per day |
| `counters` | Per-day tallies behind quests and stamps |
| `scores` | Best score and number of plays per game and language |
| `achievements` | Stamps earned, as `stamp:tier` |

Individual answers are **not** stored, only daily totals. See step 1 of the roadmap.

## API

JSON over `/api`, with a session cookie. Requests that change something must send `Content-Type: application/json`.
The `X-Timezone` header sets the player's day.

| Request | Purpose |
| --- | --- |
| `GET languages` | Languages available (no account needed) |
| `POST register`, `login`, `logout`, `delete-account` | Accounts |
| `GET me`, `PATCH me` | Profile and stats; change settings |
| `GET placement`, `POST placement` | Level check |
| `GET dictionary`, `search`, `word` | Own words, all words, one word in full |
| `PUT card`, `DELETE card` | Add or update a word; remove it |
| `GET learn`, `POST quiz`, `GET review` | New words, questions on them, due questions |
| `GET games/sprint`, `games/match`, `games/spelling` | A round of a game |
| `POST answer`, `finish`, `score` | Report an answer, a finished round, a game score |
| `GET badges`, `POST settle` | The stamp collection; pay out anything already earned |

Actions that can earn something reply with `{ xp, unlocked, rankUp, quests }`, which the client uses to celebrate.

## Known limits

- The browser reports whether an answer was right, so scores can be faked. Fine alone, not for leaderboards.
- No password reset, because there is no email.
- Some WordNet definitions are dated or put an unusual meaning first.
- Untested: the sound of the pronunciation button, which depends on the voices installed on the device.

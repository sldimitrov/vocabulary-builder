# Roadmap

English comes first. For every idea, ask: **does it help someone remember a word next month?**

Sizes are relative: S is one small change, M touches a few files, L is a feature with several parts.

## Now: make the English version solid

| # | What | Why | Size |
| --- | --- | --- | --- |
| 1 | Record every answer: word, question type, right or wrong, time | Statistics need it, and past answers can't be recovered later | S |
| 2 | Put the code in git and back up `data/app.db` | Nothing protects the code or your progress today | S |
| 3 | "Something's wrong with this question" button | Turns odd definitions and unfair options into a list to fix | S |
| 4 | Tune levels, targets and review timing after two weeks of real use | The current numbers are guesses | S |

**Done when:** you've used it for two weeks, and the reported questions are fixed.

## Next: show what's being learned

| # | What | Why | Size |
| --- | --- | --- | --- |
| 5 | Statistics page: words that keep slipping, how much is remembered after a week and a month, hardest question types | Shows whether it works, and what to practise. Needs 1 | M |
| 6 | "Trouble words" round built from your most missed words | Acts on what the statistics find. Needs 1 | S |
| 7 | Suggest moving up or down a level | The level never changes by itself today | S |
| 8 | Topic packs: food, travel, work | People learn better with a purpose. WordNet already groups words by meaning, but the importer must keep those links | M |
| 9 | Paste a text and collect the words you don't know | Learns from what you actually read | M |

**Done when:** you can say which words you've kept for a month, and which you haven't.

## Later: several languages, other people

| # | What | Why | Size |
| --- | --- | --- | --- |
| 10 | Language switcher with reviews due, and a role for each: growing or maintaining | Keeps languages from getting in each other's way | M |
| 11 | Look-alike warnings, such as *burro*: donkey in Spanish, butter in Italian | Tackles mix-ups directly | M |
| 12 | Installable app that works offline, with reminders | Daily habit on a phone | L |
| 13 | Put it online: HTTPS, email for password reset, backups | Needed before anyone else relies on it. Check the word data licences first | L |
| 14 | Friends, duels and leaderboards | Needs 13, and answers checked by the server | L |

## Not planned

- **Leaderboards before the server checks answers.** Scores could be faked.
- **Lives, or limits on how much you can practise.** They stop people from learning.

## Open questions

- Should XP and streaks stay shared across languages once there are several?
- Is this for you alone, or for others too? That decides how early 13 matters.

# Vocabulary builder: plan

## Goal

Help people grow their vocabulary in a language they choose, by playing short games
with real dictionary data, while a personal dictionary records every word they know.

## Data

Everything is keyed on **synsets** (one synset = one meaning, shared by all languages).
That single idea gives us most features without extra data:

| Feature | How it falls out of the data |
| --- | --- |
| Synonyms | words sharing a synset |
| Near-synonyms (beautiful → gorgeous) | WordNet "similar to" links |
| Opposites | WordNet antonym links |
| Translations | words of another language in the same synset |
| Difficulty (A1–C2, estimated) | position in a film-subtitle frequency list |

Sources: Princeton WordNet 3.0, Open Multilingual Wordnet, FrequencyWords. See the README for licences.

## Architecture

```
scripts/import.ts ──► data/lexicon.db   (read-only, can be rebuilt at any time)
                          │ word ids are stable text: "en:beautiful:a"
server/ (Hono, node:sqlite) ──► data/app.db   (accounts, dictionary, progress)
                          │ JSON API, session cookie
web/ (React, Vite)
```

- Two databases, so refreshing the word data never touches user data.
- The server builds the questions; the client gives instant feedback and reports each answer,
  so closing the tab mid-game loses nothing.
- `server/srs.ts` (when to show a word again) and `server/questions.ts` (what to ask) are the
  two modules new game modes build on.

## Built now

1. Accounts, with learning language, own language and daily goal
2. Quick placement: tap the words you know, which sets a level and fills the dictionary
3. Learn: new words introduced, then quizzed
4. Review: spaced repetition over due words
5. Synonym Sprint: 60 seconds with a combo multiplier
6. Match: pair up words with the same meaning
7. Spelling: type the word from its definition
8. My dictionary: search, filter, add any word, mark as known, remove
9. XP, streaks and a daily goal
10. Ranks, three daily quests, and a stamp collection: 14 stamps, 12 of them in four materials, 2 secret

## Later ideas

See the [roadmap](ROADMAP.md).

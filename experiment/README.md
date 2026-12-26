# Vocabulary Builder: the experiment

The first version, for one person learning alone. It still runs, and it's the reference for the new app's learning and game rules.

Learn words in English, Spanish, French, Italian, Portuguese or Bulgarian through short games.
Every word you meet goes into your own dictionary, and a highlighter covers more of it as it sticks.

## Run it

Needs Node 24 or newer. Nothing else to install: the database is SQLite, built into Node.

```
npm install
npm run import
npm run build
npm start
```

Then open http://localhost:8787. `npm run import` downloads the word data (about 30 MB) once and builds
`data/lexicon.db` in a few seconds.

While developing, use `npm run dev` and open http://localhost:5173.

| Command | What it does |
| --- | --- |
| `npm test` | Runs all tests, including quality checks on the imported words |
| `npm run typecheck` | Checks types |
| `node scripts/sample-questions.ts` | Prints sample questions, to judge the word data by eye |

## How it fits together

| Path | Role |
| --- | --- |
| `scripts/import.ts` | Turns the open datasets into `data/lexicon.db`; decides which words are worth teaching |
| `server/lexicon.ts` | Looks up words, synonyms, opposites and translations |
| `server/questions.ts` | Builds questions and makes sure wrong options are really wrong |
| `server/srs.ts` | Decides when a word comes back |
| `server/rewards.ts` | The rules for ranks, stamps (badges) and daily quests |
| `server/progress.ts` | Saves answers and scores, and pays out rewards |
| `server/app.ts` | The HTTP API |
| `web/src/` | The React app |

Accounts and progress live in `data/app.db`. Re-importing words never touches it. Back that file up.

**Add a language:** add a row to `server/languages.ts` pointing at an
[Open Multilingual Wordnet](https://github.com/omwn/omw-data/tree/main/wns) file, then run `npm run import`.

**Tune the rewards:** ranks, stamps and quests are plain lists in `server/rewards.ts`. A new stamp also needs an icon in
`web/src/rewards.tsx` and a value in `#badgeValues` in `server/progress.ts`. Anyone who already qualifies gets it when they next open the app.

**Add a game:** add a route in `server/app.ts` using `QuestionBuilder`, then a screen in `web/src/games.tsx`.

More documentation:

- [App guide](docs/APP.md): screens, rules, data and API
- [Original plan](docs/PLAN.md): the design the first version was built from

## Before putting it on the internet

- Serve it over HTTPS and set `SECURE_COOKIES=1`.
- Behind a proxy, the sign-in limiter sees every visitor as one address. Pass the real one in through `clientIp` in `server/index.ts`.
- There is no email, so a forgotten password can't be reset.
- Other settings: `PORT`, `HOST` (default `127.0.0.1`), `DATA_DIR`.

## Limits of the data

- Levels A1 to C2 are estimates from how common a word is in film subtitles, not official CEFR lists.
- Definitions and example sentences are in English for every language.
- The French, Italian, Portuguese, Spanish and Bulgarian wordnets have more mistakes than the English one.

## Word data and licences

| Source | Used for | Licence |
| --- | --- | --- |
| [WordNet 3.0](https://wordnet.princeton.edu/), Princeton University | Definitions, synonyms, opposites | WordNet licence |
| [Multilingual Central Repository](https://adimen.si.ehu.es/web/MCR/) | Spanish | CC BY 3.0 |
| WOLF | French | CeCILL-C |
| MultiWordNet | Italian | CC BY 3.0 |
| [OpenWordnet-PT](https://github.com/own-pt/openWordnet-PT) | Portuguese | CC BY-SA |
| BulTreeBank WordNet | Bulgarian | CC BY 3.0 |
| [FrequencyWords](https://github.com/hermitdave/FrequencyWords), from OpenSubtitles | How common a word is | CC BY-SA 4.0 |

Check these terms before selling anything built on them; the share-alike ones carry conditions.

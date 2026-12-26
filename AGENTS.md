# Vocabulary Builder

Teachers give their group words, students practise them between lessons. React in `frontend/`, Supabase as the backend, SQL in `supabase/`.
`experiment/` is the finished first version, for solo learners: a **reference to read and copy from**. New work goes outside it.

## Read before you work

| When you | Read |
| --- | --- |
| Pick the next task, or judge whether something belongs in the MVP | [docs/ROADMAP.md](docs/ROADMAP.md) |
| Touch users, groups, roles, lists, or who can see what | [docs/APP.md](docs/APP.md), "Users, groups and access" |
| Build practice, questions, review timing, games or rewards | [docs/APP.md](docs/APP.md), "Learning and game rules", then the experiment file it names |
| Change the database, or anything about access | [docs/PLAN.md](docs/PLAN.md), "Changing the database" |
| Fetch data, add a screen, or add a dependency | [docs/PLAN.md](docs/PLAN.md), "Frontend conventions" and both decision lists |
| Work with word data | [docs/PLAN.md](docs/PLAN.md), "Word data", then `supabase/dictionary/build.mts` |

## Who decides

**You decide, and carry on without asking:** how code inside the agreed architecture is written, named, split and tested; wording and layout in the existing style; bug fixes; drafting migrations and running them on the in-memory test database.

**The owner decides architecture.** Stop and ask before:

- adding a dependency, a service, or a new pattern for routing, state or data fetching
- adding or changing tables, columns or access rules
- changing a product rule in `docs/APP.md`, or how learning and games work
- applying anything to the live Supabase project
- settling one of the open decisions in `docs/PLAN.md`

Ask with two or three options, your recommendation, and what each costs later. Prepare everything that doesn't depend on the answer first, so one reply unblocks the whole step. Once decided, record it under "Decisions taken".

Commit and push when the owner asks.

## Done means

From `frontend/`, `npm run build`, `npm run lint` and `npm test` pass; a changed screen has been tried in a browser at phone width; and the docs above match what you built, in the same change.

In your report, say what was tested with simulated data and what was tried for real.

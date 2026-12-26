import { Flame, NextBadges, Quests, RankBar } from './rewards.tsx';
import { LEVELS, Marked, useApp } from './shared.tsx';

const weekday = (day: string) => new Date(`${day}T12:00:00`).toLocaleDateString(undefined, { weekday: 'short' });

export function Home() {
  const { me, languages } = useApp();
  const { stats } = me;
  const language = languages.find((l) => l.code === me.learning)?.name;
  const goal = Math.min(1, stats.xpToday / me.dailyGoal);
  const tallest = Math.max(me.dailyGoal, ...stats.week.map((d) => d.xp));
  const due = stats.due > 0;

  const games = [
    { path: 'sprint', name: 'Synonym Sprint', about: 'Pick words with the same meaning. 60 seconds.', best: stats.best.sprint },
    { path: 'match', name: 'Match', about: 'Pair up six words with their synonyms.', best: stats.best.match },
    { path: 'spelling', name: 'Spelling', about: 'Read the definition, type the word.', best: stats.best.spelling },
  ];

  return (
    <main className="home">
      <section className="next">
        <p className="context">{language}, level {LEVELS[(me.level ?? 1) - 1]}</p>
        {due ? (
          <>
            <h1><Marked>{stats.due.toLocaleString()} {stats.due === 1 ? 'word' : 'words'}</Marked> to review</h1>
            <p className="lede">Reviewing right before you’d forget is what makes a word stick.</p>
          </>
        ) : (
          <>
            <h1>Learn <Marked>5 new words</Marked></h1>
            <p className="lede">Nothing to review right now, so it’s a good time to add some.</p>
          </>
        )}
        <div className="actions">
          <a className="button primary" href={due ? '#/review' : '#/learn'}>{due ? 'Start review' : 'Start lesson'}</a>
          {due && <a className="button" href="#/learn">Learn 5 new words</a>}
        </div>
      </section>

      <section className="today" aria-label="Progress">
        <RankBar />
        <div className="goal">
          <p><strong>{stats.xpToday}</strong> of {me.dailyGoal} XP today</p>
          <div className="meter fill" role="progressbar" aria-label="Daily goal" aria-valuenow={Math.round(goal * 100)} aria-valuemin={0} aria-valuemax={100}>
            <span style={{ width: `${goal * 100}%` }} />
          </div>
        </div>
        <ol className="week" aria-label="XP over the last 7 days">
          {stats.week.map((d) => (
            <li key={d.day} title={`${d.xp} XP`}>
              <span className="bar"><i style={{ height: `${(d.xp / tallest) * 100}%` }} /></span>
              <span aria-hidden="true">{weekday(d.day)}</span>
              <span className="sr">{weekday(d.day)}: {d.xp} XP</span>
            </li>
          ))}
        </ol>
        <dl className="figures">
          <div><dt>Day streak</dt><dd><Flame lit={stats.xpToday > 0} />{stats.streak}</dd></div>
          <div><dt>Known</dt><dd>{stats.known.toLocaleString()}</dd></div>
          <div><dt>Learning</dt><dd>{stats.learning.toLocaleString()}</dd></div>
        </dl>
      </section>

      <div className="main-column">
      <Quests />
      <section className="games">
        <h2>Games</h2>
        <ul>
          {games.map((g) => (
            <li key={g.path}>
              <a href={`#/${g.path}`}>
                <strong>{g.name}</strong>
                <span>{g.about}</span>
                <span className="best">{g.best === undefined ? 'Not played yet' : `Best ${g.best}`}</span>
              </a>
            </li>
          ))}
        </ul>
      </section>

      </div>
      <NextBadges />
    </main>
  );
}

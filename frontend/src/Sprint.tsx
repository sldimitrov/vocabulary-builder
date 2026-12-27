import { useEffect, useState } from 'react'
import { multiplier, SPRINT_SECONDS, type Round } from '../../supabase/functions/practice/rules.ts'
import { t } from './lib/i18n.ts'
import { useFinish, useOptionKeys } from './lib/play.ts'
import { playAnswer } from './lib/sound.ts'
import { useRound, useSaveRound } from './lib/practice.ts'
import { Finished, Marked, Meter, Options, Score, Screen, Waiting, type Missed } from './Play.tsx'
import { Icon } from './Icon.tsx'

const TITLE = 'Synonym Sprint'

export function Sprint() {
  const [started, setStarted] = useState(false)
  // The round is only fetched now, because the server's clock starts with it.
  if (started) return <Game again={() => setStarted(false)} />
  return (
    <Screen title={t(TITLE)}>
      <div className="finish">
        <span className="badge sprint"><Icon name="bolt" size={36} /></span>
        <h2>{t('{n} seconds', { n: SPRINT_SECONDS })}</h2>
        <p>{t('Pick the word that means the same. Every five right in a row raises your multiplier, up to ×4. A miss resets it.')}</p>
        <div className="buttons"><button type="button" className="primary" autoFocus onClick={() => setStarted(true)}><Icon name="play" />{t('Start')}</button></div>
      </div>
    </Screen>
  )
}

function Game({ again }: { again: () => void }) {
  const { round } = useRound('sprint')
  if (!round.data) return <Waiting title={t(TITLE)} failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) return <Screen title={t(TITLE)}><p>{t('There aren’t enough synonyms for a sprint yet.')}</p></Screen>
  return <SprintRound round={round.data} again={again} />
}

function SprintRound({ round, again }: { round: Round; again: () => void }) {
  const save = useSaveRound(round.id)
  const finish = useFinish(save.finish)
  const [endsAt] = useState(() => Date.now() + SPRINT_SECONDS * 1000)
  const [now, setNow] = useState(Date.now)
  const [at, setAt] = useState(0)
  const [given, setGiven] = useState<string | null>(null)
  const [score, setScore] = useState(0)
  const [run, setRun] = useState(0)
  const [missed, setMissed] = useState<Missed[]>([])

  const question = round.questions[at]
  const left = Math.max(0, endsAt - now)
  const over = left === 0 || !question

  useEffect(() => {
    if (over) return
    const timer = setInterval(() => setNow(Date.now()), 100)
    return () => clearInterval(timer)
  }, [over])
  useEffect(() => {
    if (given === null || !question) return
    const timer = setTimeout(() => {
      setGiven(null)
      setAt((n) => n + 1)
    }, given === question.answer ? 300 : 1100)
    return () => clearTimeout(timer)
  }, [given, question])
  useEffect(() => {
    if (over) finish.start() // only the first call counts
  })

  const choose = (option: string) => {
    if (over || given !== null) return
    setGiven(option)
    playAnswer(option === question.answer)
    save.answer(at, option)
    if (option === question.answer) {
      setScore(score + 10 * multiplier(run))
      setRun(run + 1)
    } else {
      setRun(0)
      setMissed([...missed, { wordId: question.word.wordId, term: question.prompt, answer: question.answer }])
    }
  }
  useOptionKeys(question?.options ?? [], choose)

  if (over) {
    return (
      <Finished title={t(TITLE)} finish={finish} save={save} missed={missed} host="/games/sprint" again={{ label: t('Play again'), run: again }}>
        {(result) => <Score result={result} detail={t('{right} right, {missed} missed.', { right: result.correct, missed: result.total - result.correct })} />}
      </Finished>
    )
  }
  const times = multiplier(run)
  const right = given === question.answer
  return (
    <Screen title={t(TITLE)} failed={save.failed} aside={<span className={left <= 10_000 ? 'hurry' : ''}>{t('{n}s', { n: Math.ceil(left / 1000) })}</span>}>
      <Meter part={left / (SPRINT_SECONDS * 1000)} className={`heat-${times}`} />
      <article className="question">
        <p className="ask">
          {t('{score} points', { score })}
          {times > 1 && <> <span key={times} className="pop"><Marked>×{times}</Marked></span></>}
          {right && <span className="gain">+{10 * multiplier(run - 1)}</span>}
        </p>
        <h2 className="headword">{question.prompt}</h2>
        <Options key={at} options={question.options} answer={question.answer} given={given} onChoose={choose} />
        <p className="sr" aria-live="polite">{given !== null && (right ? t('Correct') : t('The answer is “{answer}”', { answer: question.answer }))}</p>
      </article>
    </Screen>
  )
}

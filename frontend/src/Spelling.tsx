import { useState } from 'react'
import type { Round } from '../../supabase/functions/practice/rules.ts'
import { t } from './lib/i18n.ts'
import { useFinish } from './lib/play.ts'
import { useRound, useSaveRound } from './lib/practice.ts'
import { Finished, Quiz, Score, Screen, Waiting } from './Play.tsx'

export function Spelling() {
  const { round, turn, restart } = useRound('spelling')
  if (!round.data) return <Waiting title={t('Spelling')} failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) return <Screen title={t('Spelling')}><p>{t('There are no words to spell yet.')}</p></Screen>
  return <SpellingRound key={turn} round={round.data} again={restart} />
}

function SpellingRound({ round, again }: { round: Round; again: () => void }) {
  const save = useSaveRound(round.id)
  const finish = useFinish(save.finish)
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <Finished title={t('Spelling')} finish={finish} save={save} again={{ label: t('Play again'), run: again }}>
        {(result) => <Score result={result} detail={t('{right} of {total} right first time.', { right: result.correct, total: result.total })} />}
      </Finished>
    )
  }
  return (
    <Quiz
      title={t('Spelling')}
      asked={round.questions.map((question, position) => ({ question, position }))}
      failed={save.failed}
      onAnswer={save.answer}
      onDone={() => {
        setDone(true)
        finish.start()
      }}
    />
  )
}

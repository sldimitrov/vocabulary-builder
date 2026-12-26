import { useState } from 'react'
import type { Round } from '../../supabase/functions/practice/rules.ts'
import { useFinish } from './lib/play.ts'
import { useRound, useSaveRound } from './lib/practice.ts'
import { Finished, Quiz, Score, Screen, Waiting } from './Play.tsx'

export function Spelling() {
  const { round, turn, restart } = useRound('spelling')
  if (!round.data) return <Waiting title="Spelling" failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) return <Screen title="Spelling"><p>There are no words to spell yet.</p></Screen>
  return <SpellingRound key={turn} round={round.data} again={restart} />
}

function SpellingRound({ round, again }: { round: Round; again: () => void }) {
  const save = useSaveRound(round.id)
  const finish = useFinish(save.finish)
  const [done, setDone] = useState(false)

  if (done) {
    return (
      <Finished title="Spelling" finish={finish} failed={save.failed} again={{ label: 'Play again', run: again }}>
        {(result) => <Score result={result} detail={`${result.correct} of ${result.total} right first time.`} />}
      </Finished>
    )
  }
  return (
    <Quiz
      title="Spelling"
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

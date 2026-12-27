import { useEffect, useState } from 'react'
import type { Round } from '../../supabase/functions/practice/rules.ts'
import { t } from './lib/i18n.ts'
import { useFinish } from './lib/play.ts'
import { playAnswer } from './lib/sound.ts'
import { useRound, useSaveRound } from './lib/practice.ts'
import { Finished, Marked, Score, Screen, Waiting } from './Play.tsx'

export function Match() {
  const { round, turn, restart } = useRound('match')
  if (!round.data) return <Waiting title={t('Match')} failed={round.isError} retry={() => round.refetch()} />
  if (round.data.questions.length === 0) return <Screen title={t('Match')}><p>{t('There aren’t enough synonyms for a match yet.')}</p></Screen>
  return <MatchRound key={turn} round={round.data} again={restart} />
}

type Tile = { key: string; position: number; side: 'left' | 'right'; text: string }

function mix<T>(items: T[]): T[] {
  return items.map((item) => ({ item, order: Math.random() })).sort((a, b) => a.order - b.order).map(({ item }) => item)
}

function MatchRound({ round, again }: { round: Round; again: () => void }) {
  const pairs = round.questions
  const save = useSaveRound(round.id)
  const finish = useFinish(save.finish)
  const [columns] = useState(() =>
    (['left', 'right'] as const).map((side) =>
      mix(pairs.map((pair, position): Tile => ({ key: `${side}:${position}`, position, side, text: side === 'left' ? pair.prompt : pair.answer })))))
  const [startedAt] = useState(Date.now)
  const [seconds, setSeconds] = useState(0)
  const [picked, setPicked] = useState<Tile | null>(null)
  const [clash, setClash] = useState<string[]>([])
  const [done, setDone] = useState<ReadonlySet<number>>(new Set())
  const [missed, setMissed] = useState<ReadonlySet<number>>(new Set())
  const [misses, setMisses] = useState(0)
  const [said, setSaid] = useState('')
  const over = done.size === pairs.length

  useEffect(() => {
    if (over) return
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - startedAt) / 1000)), 250)
    return () => clearInterval(timer)
  }, [over, startedAt])
  useEffect(() => {
    if (!clash.length) return
    const timer = setTimeout(() => setClash([]), 500)
    return () => clearTimeout(timer)
  }, [clash])

  const pick = (tile: Tile) => {
    if (done.has(tile.position)) return
    if (!picked || picked.side === tile.side) return setPicked(picked?.key === tile.key ? null : tile)
    setPicked(null)
    const [left, right] = tile.side === 'left' ? [tile, picked] : [picked, tile]
    playAnswer(left.position === right.position)
    if (left.position === right.position) {
      setDone(new Set(done).add(left.position))
      setSaid(t('{a} and {b} match', { a: left.text, b: right.text }))
      save.answer(left.position, right.text)
      if (done.size + 1 === pairs.length) finish.start()
    } else {
      setClash([left.key, right.key])
      setMisses(misses + 1)
      setMissed(new Set([...missed, left.position, right.position]))
      setSaid(t('{a} and {b} don’t match', { a: left.text, b: right.text }))
      // Both words were mixed up, so both count as missed.
      save.answer(left.position, right.text)
      save.answer(right.position, left.text)
    }
  }

  if (over) {
    const words = pairs.filter((_, i) => missed.has(i)).map((p) => ({ wordId: p.word.wordId, term: p.prompt, answer: p.answer }))
    return (
      <Finished title={t('Match')} finish={finish} save={save} missed={words} host="/games/match" again={{ label: t('Play again'), run: again }}>
        {(result) => <Score result={result} detail={t(misses === 1 ? 'All matched in {seconds} seconds with 1 miss.' : 'All matched in {seconds} seconds with {misses} misses.', { seconds: result.seconds ?? 0, misses })} />}
      </Finished>
    )
  }
  return (
    <Screen title={t('Match')} aside={t('{n}s', { n: seconds })} failed={save.failed}>
      <p className="ask center">{t('Tap a word, then its synonym')}</p>
      <div className="tiles">
        {columns.map((tiles, i) => (
          <div key={i}>
            {tiles.map((tile) => {
              const matched = done.has(tile.position)
              return (
                <button key={tile.key} type="button" disabled={matched} aria-pressed={picked?.key === tile.key}
                  className={matched ? 'matched' : clash.includes(tile.key) ? 'clash' : ''} onClick={() => pick(tile)}>
                  {matched ? <Marked>{tile.text}</Marked> : tile.text}
                </button>
              )
            })}
          </div>
        ))}
      </div>
      <p className="sr" aria-live="polite">{said}</p>
    </Screen>
  )
}

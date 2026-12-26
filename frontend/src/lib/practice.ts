// Playing rounds. The practice function on the server picks the words, checks the answers and keeps the score.
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { rootRouteId, useRouteContext } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import type { Mode, Request, Result, Round, WordRef } from '../../../supabase/functions/practice/rules.ts'
import { today } from './dates.ts'
import { activityQuery } from './queries.ts'
import { earnedBetween, rewardsFrom, type Activity, type Earned, type Rewards } from './rewards.ts'
import { supabase } from './supabase.ts'

export type PracticeSummary = {
  /** Words that are due again. */
  due: number
  /** Listed words not practised yet. */
  fresh: number
  best: Partial<Record<Mode, number>>
}

async function ask<T>(body: Request): Promise<T> {
  const { data, error } = await supabase.functions.invoke<T>('practice', { body })
  if (error) throw error
  return data as T
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** Sending the same answer twice is safe: the server keeps the first. */
async function persist(body: Request) {
  for (const wait of [500, 2000, 0]) {
    try {
      return await ask(body)
    } catch (error) {
      if (!wait) throw error
      await pause(wait)
    }
  }
}

export function usePracticeSummary(userId: string) {
  return useQuery({
    queryKey: ['practice-summary', userId],
    queryFn: async () => {
      const { data } = await supabase.rpc('practice_summary').throwOnError()
      return data as PracticeSummary
    },
  })
}

/** Starts a round when the screen opens. `restart` gets a new one. */
export function useRound(mode: Mode) {
  const [turn, setTurn] = useState(() => crypto.randomUUID())
  const round = useQuery({
    queryKey: ['round', mode, turn],
    queryFn: () => ask<Round>({ action: 'start', mode }),
    staleTime: Infinity, // a round must not change while it's being played
    gcTime: 0,
  })
  return { round, turn, restart: () => setTurn(crypto.randomUUID()) }
}

/**
 * Saves a round in the background, so play never waits. Answers go one at a time, in the order given.
 * `failed` turns true when something couldn't be saved. `earned` is filled in a moment after the round is finished.
 */
export function useSaveRound(round: string) {
  const client = useQueryClient()
  const userId = useRouteContext({ from: rootRouteId, select: (context) => context.userId })
  const [failed, setFailed] = useState(false)
  const [earned, setEarned] = useState<{ earned: Earned; rewards: Rewards } | null>(null)
  // What they had when the round began, to see afterwards what it added.
  const activity = useQuery(activityQuery(userId)).data
  const [before, setBefore] = useState<Activity | undefined>(activity)
  if (!before && activity) setBefore(activity)

  const showEarned = async () => {
    const after = await client.fetchQuery({ ...activityQuery(userId), staleTime: 0 })
    if (!before) return
    const [then, now] = [before, after].map((a) => rewardsFrom(a, userId, today()))
    setEarned({ earned: earnedBetween(then, now), rewards: now })
  }
  const line = useRef<Promise<unknown>>(Promise.resolve())
  const attempts = useRef(new Map<number, number>())

  const send = (body: Request) => {
    line.current = line.current.then(() => persist(body)).catch(() => setFailed(true))
  }
  return {
    failed,
    earned,
    answer: (position: number, given: string) => {
      const attempt = attempts.current.get(position) ?? 0
      attempts.current.set(position, attempt + 1)
      send({ action: 'answer', round, position, attempt, given })
    },
    known: (word: WordRef) => send({ action: 'known', round, word }),
    finish: async () => {
      await line.current
      const result = (await persist({ action: 'finish', round })) as Result
      for (const key of ['practice-summary', 'my-words']) void client.invalidateQueries({ queryKey: [key] })
      showEarned().catch(() => {}) // the round itself is saved, and Home shows the total
      return result
    },
  }
}

// Playing rounds. The practice function on the server picks the words, checks the answers and keeps the score.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { rootRouteId, useRouteContext } from '@tanstack/react-router'
import { useRef, useState } from 'react'
import type { Mode, PlacementWord, Request, Result, Round, WordRef, Words } from '../../../supabase/functions/practice/rules.ts'
import { today } from './dates.ts'
import { activityQuery, timezone } from './queries.ts'
import { earnedBetween, rewardsFrom, type Activity, type Earned, type Rewards } from './rewards.ts'
import { supabase } from './supabase.ts'
import { levelName } from './words.ts'
import { t } from './i18n.ts'

export type PracticeSummary = {
  /** Words that are due again. */
  due: number
  /** Words not practised yet. */
  fresh: number
  /** The part of those that no teacher gave them. */
  own: { due: number; fresh: number }
  /** 1 to 6 for A1 to C2. Null until they do the placement or pick one. */
  level: number | null
  best: Partial<Record<Mode, number>>
}

/** What an own practice would hold, in a few words. Null when there's nothing in it. */
export function ownText({ own, level }: PracticeSummary): string | null {
  const parts = [own.due > 0 && t('{n} to repeat', { n: own.due }), own.fresh > 0 && t('{n} new', { n: own.fresh })].filter(Boolean)
  return parts.length ? parts.join(', ') : level ? t('New words at about {level}', { level: levelName(level) }) : null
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

/** A teacher's list, with the student's own progress. `started` includes `ready`, which means the same as it does to the teacher. */
export type MyList = { id: string; title: string; total: number; started: number; ready: number }
export const isFinished = (list: MyList) => list.ready === list.total

/** In the order practice brings new words. Empty for someone who isn't a student in any group. */
export function useMyLists(enabled = true) {
  const userId = useRouteContext({ from: rootRouteId, select: (context) => context.userId })
  return useQuery({
    queryKey: ['my-lists', userId],
    enabled,
    retry: 1, // Home waits for it, and works without
    queryFn: async () => {
      const { data } = await supabase.rpc('my_lists', { timezone: timezone() }).throwOnError()
      return data as MyList[]
    },
  })
}

/** The lists that got new words since this screen opened, to show after a round. */
export function useListsMoved(): { list: MyList; added: number }[] {
  const { data } = useMyLists()
  const [before, setBefore] = useState(data)
  if (!before && data) setBefore(data)
  return (data ?? []).flatMap((list) => {
    const added = list.started - (before?.find((b) => b.id === list.id)?.started ?? list.started)
    return added > 0 ? [{ list, added }] : []
  })
}

/** Eight words from each level, easy to hard. They stay the same while the screen is open. */
export function usePlacementWords() {
  return useQuery({
    queryKey: ['placement'],
    staleTime: Infinity,
    gcTime: 0,
    queryFn: async () => {
      const { data } = await supabase.rpc('placement_words').throwOnError()
      return data as (PlacementWord & { lemma: string })[]
    },
  })
}

/** Works out the level and keeps it, with the words they know. */
export function usePlace() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ shown, known }: { shown: PlacementWord[]; known: string[] }) =>
      ask<{ level: number }>({ action: 'place', shown: shown.map(({ wordId, level }) => ({ wordId, level })), known }),
    onSuccess: () => Promise.all(['practice-summary', 'my-words', 'rewards'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

/** Starts a round when the screen opens. `restart` gets a new one. */
export function useRound(mode: Mode, words?: Words, list?: string) {
  const [turn, setTurn] = useState(() => crypto.randomUUID())
  const round = useQuery({
    queryKey: ['round', mode, words, list, turn],
    queryFn: () => ask<Round>({ action: 'start', mode, words, list }),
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
      for (const key of ['practice-summary', 'my-words', 'my-lists']) void client.invalidateQueries({ queryKey: [key] })
      showEarned().catch(() => {}) // the round itself is saved, and Home shows the total
      return result
    },
  }
}

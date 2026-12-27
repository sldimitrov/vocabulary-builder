// Everything the app reads from or changes in Supabase. Access rules live in the database, not here.
import { keepPreviousData, queryOptions, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { byUrgency, today } from './dates.ts'
import type { Answers, Feedback, Form } from './feedback.ts'
import type { Language } from './i18n.ts'
import type { Topic } from './paste.ts'
import { wordKey, type GroupProgress } from './progress.ts'
import { rewardsFrom, type Activity } from './rewards.ts'
import { supabase } from './supabase.ts'

export type Group = {
  id: string
  name: string
  joinCode: string
  teaching: boolean
  teachers: string[]
  /** Only filled in for the teacher: students can't see each other. */
  students: { id: string; name: string }[]
}

export type WordHit = { id: string; lemma: string; pos: string; level: number | null; gloss: string }
export type WordLink = { id: string; lemma: string }
/** What the word_details function in the database returns. */
export type WordDetails = {
  id: string
  lemma: string
  pos: string
  level: number | null
  /** How many rarer meanings were left out. */
  moreSenses: number
  senses: { id: string; gloss: string; examples: string[]; synonyms: WordLink[]; similar: WordLink[]; antonyms: WordLink[] }[]
}

/** One word on a list: from the dictionary (wordId and synsetId) or the teacher's own (customWordId). */
export type ListItem = {
  id: number
  wordId: string | null
  synsetId: string | null
  customWordId: string | null
  term: string
  pos: string | null
  meaning: string
  examples: string[]
}
export type WordList = { id: string; groupId: string; title: string; dueOn: string | null; items: ListItem[] }
export type OwnWord = { term: string; explanation: string; example: string | null }

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      const [{ data }, { data: { session } }] = await Promise.all([
        supabase.from('profiles').select('name, is_teacher, language, created_at').eq('id', userId).single().throwOnError(),
        supabase.auth.getSession(),
      ])
      return { name: data.name, isTeacher: data.is_teacher, language: data.language as Language, since: data.created_at, email: session?.user.email ?? '' }
    },
  })
}

export function useRename(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => supabase.from('profiles').update({ name }).eq('id', userId).throwOnError(),
    onSuccess: () => Promise.all(['profile', 'groups'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

export function useSetTeacher(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (isTeacher: boolean) => supabase.from('profiles').update({ is_teacher: isTeacher }).eq('id', userId).throwOnError(),
    onSuccess: () => client.invalidateQueries({ queryKey: ['profile'] }),
  })
}

/** App follows the profile, so the screen changes language as soon as this is saved. */
export function useSetLanguage(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (language: Language) => supabase.from('profiles').update({ language }).eq('id', userId).throwOnError(),
    onSuccess: (_, language) => {
      client.setQueryData(['profile', userId], (profile: object | undefined) => profile && { ...profile, language })
    },
  })
}

/** What they told us about the app. Null until they do. */
export function useFeedback(userId: string, form: Form, enabled: boolean) {
  return useQuery({
    queryKey: ['feedback', userId, form],
    enabled,
    queryFn: async (): Promise<Feedback | null> => {
      const { data } = await supabase.from('feedback').select('ease, answers, may_contact').eq('user_id', userId).eq('form', form).maybeSingle().throwOnError()
      return data && { ease: data.ease, answers: data.answers as Answers, mayContact: data.may_contact }
    },
  })
}

export function useSendFeedback(userId: string, form: Form) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ ease, answers, mayContact }: Feedback) =>
      supabase.from('feedback').upsert({ user_id: userId, form, ease, answers, may_contact: mayContact, sent_at: new Date().toISOString() }).throwOnError(),
    onSuccess: (_, sent) => client.setQueryData(['feedback', userId, form], sent),
  })
}

export function useSetLevel(userId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (level: number) => supabase.from('profiles').update({ level }).eq('id', userId).throwOnError(),
    onSuccess: () => client.invalidateQueries({ queryKey: ['practice-summary'] }),
  })
}

/** A word they have practised or picked. What the my_words function in the database returns, from A to Z. */
export type MyWord = {
  /** Null until it's practised. */
  id: number | null
  /** Null for a teacher's own word, like synsetId. */
  wordId: string | null
  synsetId: string | null
  /** False when it comes from one of their groups. */
  own: boolean
  started: boolean
  term: string
  pos: string | null
  level: number | null
  meaning: string
  known: boolean
  /** How long it now stays away between reviews. */
  days: number
  dueAt: string | null
  addedAt: string
}

export function useMyWords(userId: string) {
  return useQuery({
    queryKey: ['my-words', userId],
    queryFn: async () => {
      const { data } = await supabase.rpc('my_words').throwOnError()
      return data as MyWord[]
    },
  })
}

/** For a dictionary word in one meaning. */
function useOwnWordChange(change: (word: { wordId: string; synsetId: string }) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['my-words', 'practice-summary', 'rewards'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}
export const usePickWord = () =>
  useOwnWordChange(async ({ wordId, synsetId }) => supabase.from('own_words').insert({ word_id: wordId, synset_id: synsetId }).throwOnError())
export const useUnpickWord = () =>
  useOwnWordChange(async ({ wordId, synsetId }) => supabase.rpc('remove_own_word', { word_id: wordId, synset_id: synsetId }).throwOnError())

/** Decides where a day begins. Some browsers don't know where they are. */
export const timezone = () => Intl.DateTimeFormat().resolvedOptions().timeZone ?? 'UTC'

/** What was practised each day. `rewardsFrom` turns it into XP, quests and stamps. */
export const activityQuery = (userId: string) => queryOptions({
  queryKey: ['rewards', userId],
  retry: 1, // Home waits for it, and works without
  queryFn: async () => {
    const { data } = await supabase.rpc('my_rewards', { timezone: timezone() }).throwOnError()
    return data as Activity
  },
})

export function useRewards(userId: string) {
  const { data, isPending, isError, refetch } = useQuery(activityQuery(userId))
  return { rewards: data && rewardsFrom(data, userId, today()), isPending, isError: isError && !data, refetch }
}

export function useGroups(userId: string) {
  return useQuery({
    queryKey: ['groups', userId],
    queryFn: async (): Promise<Group[]> => {
      const { data } = await supabase
        .from('groups')
        .select('id, name, join_code, memberships (user_id, role, profiles (name))')
        .order('created_at')
        .order('joined_at', { referencedTable: 'memberships' })
        .throwOnError()
      return data.map((group) => {
        const people = (role: string) =>
          group.memberships.filter((m) => m.role === role).map((m) => ({ id: m.user_id, name: m.profiles.name }))
        const teachers = people('teacher')
        const teaching = teachers.some((t) => t.id === userId)
        return {
          id: group.id,
          name: group.name,
          joinCode: group.join_code,
          teaching,
          teachers: teachers.map((t) => t.name),
          students: teaching ? people('student') : [],
        }
      })
    },
  })
}

/** How the students are doing with the group's words. Null for anyone but its teacher. */
export function useGroupProgress(groupId: string) {
  return useQuery({
    queryKey: ['progress', groupId],
    queryFn: async () => {
      const { data } = await supabase.rpc('group_progress', { group_id: groupId, timezone: timezone() }).throwOnError()
      return (data ?? { words: [], students: [] }) as GroupProgress
    },
  })
}

export function useCreateGroup() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => {
      const { data } = await supabase.rpc('create_group', { name }).throwOnError()
      return data
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['groups'] }),
  })
}

export function useJoinGroup() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (code: string) => {
      const { data } = await supabase.rpc('join_group', { code }).throwOnError()
      return data
    },
    onSuccess: () => Promise.all(['groups', 'my-lists', 'practice-summary'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

export function useRenameGroup(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (name: string) => supabase.from('groups').update({ name }).eq('id', id).throwOnError(),
    onSuccess: () => client.invalidateQueries({ queryKey: ['groups'] }),
  })
}

/** A teacher takes a student out, or a student leaves. */
export function useRemoveStudent(groupId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (userId: string) => supabase.from('memberships').delete().eq('group_id', groupId).eq('user_id', userId).throwOnError(),
    // Practice, word counts and progress all change. Not waited for: the screen it was done on is about to close.
    onSuccess: () => { void client.invalidateQueries() },
  })
}

// Lists -----------------------------------------------------------------------------------------

export function useLists(groupId: string) {
  return useQuery({
    queryKey: ['lists', groupId],
    queryFn: async () => {
      const { data } = await supabase
        .from('lists')
        .select('id, title, due_on, created_at, list_items (id, word_id, synset_id, custom_word_id)')
        .eq('group_id', groupId)
        .order('created_at', { ascending: false })
        .throwOnError()
      // Lists that were pasted together have the same time, and stay in the order they were pasted.
      const first = (list: { list_items: { id: number }[] }) => Math.min(...list.list_items.map((item) => item.id))
      return data
        .sort((a, b) => (a.created_at === b.created_at ? first(a) - first(b) : 0))
        .map((list) => ({
          id: list.id,
          title: list.title,
          dueOn: list.due_on,
          first: first(list),
          keys: list.list_items.map((item) => wordKey({ wordId: item.word_id, synsetId: item.synset_id, customWordId: item.custom_word_id })),
        }))
        .sort((a, b) => byUrgency(a, b))
    },
  })
}

/** Null when the list doesn't exist, or isn't for you. */
export function useList(id: string) {
  return useQuery({
    queryKey: ['list', id],
    queryFn: async (): Promise<WordList | null> => {
      const { data } = await supabase
        .from('lists')
        .select(`id, group_id, title, due_on, list_items (
          id, word_id, synset_id, custom_word_id,
          words (lemma, pos), synsets (gloss, examples), custom_words (term, explanation, example)
        )`)
        .eq('id', id)
        .order('id', { referencedTable: 'list_items' })
        .maybeSingle()
        .throwOnError()
      return data && {
        id: data.id,
        groupId: data.group_id,
        title: data.title,
        dueOn: data.due_on,
        items: data.list_items.map((item) => ({
          id: item.id,
          wordId: item.word_id,
          synsetId: item.synset_id,
          customWordId: item.custom_word_id,
          term: item.words?.lemma ?? item.custom_words?.term ?? '',
          pos: item.words?.pos ?? null,
          meaning: item.synsets?.gloss ?? item.custom_words?.explanation ?? '',
          examples: (item.synsets?.examples as string[] | undefined) ?? (item.custom_words?.example ? [item.custom_words.example] : []),
        })),
      }
    },
  })
}

export function useCustomWords(groupId: string) {
  return useQuery({
    queryKey: ['custom-words', groupId],
    queryFn: async () => {
      const { data } = await supabase.from('custom_words').select('id, term, explanation').eq('group_id', groupId).order('term').throwOnError()
      return data
    },
  })
}

export function useCreateList(groupId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async ({ title, dueOn }: { title: string; dueOn: string | null }) => {
      const { data } = await supabase.from('lists').insert({ group_id: groupId, title, due_on: dueOn }).select('id').single().throwOnError()
      return data
    },
    onSuccess: () => client.invalidateQueries({ queryKey: ['lists', groupId] }),
  })
}

/** Makes one list per topic, or none at all when something goes wrong. */
export function useImportLists(groupId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async (topics: Topic[]) => supabase.rpc('import_lists', { group_id: groupId, topics }).throwOnError(),
    onSuccess: () => Promise.all(['lists', 'custom-words', 'progress'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

/** For changes to one list: refreshes it, and the overviews that count its words. */
function useListChange<T>(change: (input: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: () => Promise.all(['list', 'lists', 'custom-words', 'progress'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

export const useUpdateList = (id: string) =>
  useListChange(async ({ title, dueOn }: { title: string; dueOn: string | null }) =>
    supabase.from('lists').update({ title, due_on: dueOn }).eq('id', id).throwOnError())

export function useDeleteList(id: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: async () => supabase.from('lists').delete().eq('id', id).throwOnError(),
    onSuccess: () => Promise.all(['lists', 'progress'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

/** Adds a dictionary word in one meaning, one of the group's own words, or a new own word. */
export const useAddItem = (list: WordList) =>
  useListChange(async (word: { wordId: string; synsetId: string } | { customWordId: string } | OwnWord) => {
    const place = { list_id: list.id, group_id: list.groupId }
    if ('wordId' in word) {
      return supabase.from('list_items').insert({ ...place, word_id: word.wordId, synset_id: word.synsetId }).throwOnError()
    }
    let id = 'customWordId' in word ? word.customWordId : ''
    if ('term' in word) {
      const { data } = await supabase.from('custom_words').insert({ group_id: list.groupId, ...word }).select('id').single().throwOnError()
      id = data.id
    }
    return supabase.from('list_items').insert({ ...place, custom_word_id: id }).throwOnError()
  })

export const useRemoveItem = (listId: string) =>
  useListChange(async (id: number) => supabase.from('list_items').delete().eq('id', id).eq('list_id', listId).throwOnError())

export const useEditCustomWord = () =>
  useListChange(async ({ id, ...word }: { id: string } & OwnWord) => supabase.from('custom_words').update(word).eq('id', id).throwOnError())

// Dictionary ------------------------------------------------------------------------------------
// It only changes when it's loaded again, so what was fetched stays good.

export function useWordSearch(query: string) {
  return useQuery({
    queryKey: ['word-search', query],
    enabled: query !== '',
    staleTime: Infinity,
    placeholderData: keepPreviousData, // no flicker between letters
    queryFn: async ({ signal }): Promise<WordHit[]> => {
      const { data } = await supabase.rpc('search_words', { query }).abortSignal(signal).throwOnError()
      return data
    },
  })
}

export function useWord(id: string) {
  return useQuery({
    queryKey: ['word', id],
    staleTime: Infinity,
    queryFn: async () => {
      const { data } = await supabase.rpc('word_details', { word_id: id }).throwOnError()
      return data as WordDetails | null
    },
  })
}

// Everything the app reads from or changes in Supabase. Access rules live in the database, not here.
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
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

export function useProfile(userId: string) {
  return useQuery({
    queryKey: ['profile', userId],
    queryFn: async () => {
      const { data } = await supabase.from('profiles').select('name').eq('id', userId).single().throwOnError()
      return data
    },
  })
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
    onSuccess: () => client.invalidateQueries({ queryKey: ['groups'] }),
  })
}

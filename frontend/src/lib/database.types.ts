// Describes the Supabase tables. Generated from the live project (helper types left out): regenerate after every migration.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.2"
  }
  public: {
    Tables: {
      answers: {
        Row: {
          attempt: number
          correct: boolean
          created_at: string
          custom_word_id: string | null
          given: string
          id: number
          kind: string
          position: number
          round_id: string
          synset_id: string | null
          user_id: string
          word_id: string | null
        }
        ComputedFields: never
        Insert: {
          attempt: number
          correct: boolean
          created_at?: string
          custom_word_id?: string | null
          given: string
          id?: never
          kind: string
          position: number
          round_id: string
          synset_id?: string | null
          user_id: string
          word_id?: string | null
        }
        Update: {
          attempt?: number
          correct?: boolean
          created_at?: string
          custom_word_id?: string | null
          given?: string
          id?: never
          kind?: string
          position?: number
          round_id?: string
          synset_id?: string | null
          user_id?: string
          word_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "answers_custom_word_id_fkey"
            columns: ["custom_word_id"]
            isOneToOne: false
            referencedRelation: "custom_words"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_round_id_fkey"
            columns: ["round_id"]
            isOneToOne: false
            referencedRelation: "rounds"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "answers_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      cards: {
        Row: {
          created_at: string
          custom_word_id: string | null
          due_at: string
          ease: number
          id: number
          interval_days: number
          lapses: number
          status: string
          synset_id: string | null
          user_id: string
          word_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          custom_word_id?: string | null
          due_at: string
          ease: number
          id?: never
          interval_days: number
          lapses: number
          status: string
          synset_id?: string | null
          user_id: string
          word_id?: string | null
        }
        Update: {
          created_at?: string
          custom_word_id?: string | null
          due_at?: string
          ease?: number
          id?: never
          interval_days?: number
          lapses?: number
          status?: string
          synset_id?: string | null
          user_id?: string
          word_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "cards_custom_word_id_fkey"
            columns: ["custom_word_id"]
            isOneToOne: false
            referencedRelation: "custom_words"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "cards_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      custom_words: {
        Row: {
          created_at: string
          example: string | null
          explanation: string
          group_id: string
          id: string
          term: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          example?: string | null
          explanation: string
          group_id: string
          id?: string
          term: string
        }
        Update: {
          created_at?: string
          example?: string | null
          explanation?: string
          group_id?: string
          id?: string
          term?: string
        }
        Relationships: [
          {
            foreignKeyName: "custom_words_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      feedback: {
        Row: {
          answers: Json
          ease: number
          form: string
          may_contact: boolean
          sent_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          answers?: Json
          ease: number
          form: string
          may_contact?: boolean
          sent_at?: string
          user_id?: string
        }
        Update: {
          answers?: Json
          ease?: number
          form?: string
          may_contact?: boolean
          sent_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "feedback_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      groups: {
        Row: {
          created_at: string
          id: string
          join_code: string
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          join_code: string
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          join_code?: string
          name?: string
        }
        Relationships: []
      }
      list_items: {
        Row: {
          custom_word_id: string | null
          group_id: string
          id: number
          list_id: string
          synset_id: string | null
          word_id: string | null
        }
        ComputedFields: never
        Insert: {
          custom_word_id?: string | null
          group_id: string
          id?: never
          list_id: string
          synset_id?: string | null
          word_id?: string | null
        }
        Update: {
          custom_word_id?: string | null
          group_id?: string
          id?: never
          list_id?: string
          synset_id?: string | null
          word_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "list_items_custom_word_id_group_id_fkey"
            columns: ["custom_word_id", "group_id"]
            isOneToOne: false
            referencedRelation: "custom_words"
            referencedColumns: ["id", "group_id"]
          },
          {
            foreignKeyName: "list_items_list_id_group_id_fkey"
            columns: ["list_id", "group_id"]
            isOneToOne: false
            referencedRelation: "lists"
            referencedColumns: ["id", "group_id"]
          },
          {
            foreignKeyName: "list_items_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "list_items_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      lists: {
        Row: {
          created_at: string
          due_on: string | null
          group_id: string
          id: string
          title: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          due_on?: string | null
          group_id: string
          id?: string
          title: string
        }
        Update: {
          created_at?: string
          due_on?: string | null
          group_id?: string
          id?: string
          title?: string
        }
        Relationships: [
          {
            foreignKeyName: "lists_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
        ]
      }
      memberships: {
        Row: {
          group_id: string
          joined_at: string
          role: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          group_id: string
          joined_at?: string
          role: string
          user_id: string
        }
        Update: {
          group_id?: string
          joined_at?: string
          role?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "memberships_group_id_fkey"
            columns: ["group_id"]
            isOneToOne: false
            referencedRelation: "groups"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "memberships_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      own_words: {
        Row: {
          added_at: string
          synset_id: string
          user_id: string
          word_id: string
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          synset_id: string
          user_id?: string
          word_id: string
        }
        Update: {
          added_at?: string
          synset_id?: string
          user_id?: string
          word_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "own_words_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "own_words_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "own_words_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          id: string
          is_teacher: boolean
          language: string
          level: number | null
          name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id: string
          is_teacher?: boolean
          language?: string
          level?: number | null
          name: string
        }
        Update: {
          created_at?: string
          id?: string
          is_teacher?: boolean
          language?: string
          level?: number | null
          name?: string
        }
        Relationships: []
      }
      relations: {
        Row: {
          from_id: string
          from_lemma: string | null
          id: number
          to_id: string
          to_lemma: string | null
          type: string
        }
        ComputedFields: never
        Insert: {
          from_id: string
          from_lemma?: string | null
          id?: never
          to_id: string
          to_lemma?: string | null
          type: string
        }
        Update: {
          from_id?: string
          from_lemma?: string | null
          id?: never
          to_id?: string
          to_lemma?: string | null
          type?: string
        }
        Relationships: [
          {
            foreignKeyName: "relations_from_id_fkey"
            columns: ["from_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "relations_to_id_fkey"
            columns: ["to_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
        ]
      }
      rounds: {
        Row: {
          created_at: string
          finished_at: string | null
          id: string
          mode: string
          questions: Json | null
          score: number | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          finished_at?: string | null
          id?: string
          mode: string
          questions?: Json | null
          score?: number | null
          user_id: string
        }
        Update: {
          created_at?: string
          finished_at?: string | null
          id?: string
          mode?: string
          questions?: Json | null
          score?: number | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "rounds_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      senses: {
        Row: {
          ord: number
          synset_id: string
          word_id: string
        }
        ComputedFields: never
        Insert: {
          ord: number
          synset_id: string
          word_id: string
        }
        Update: {
          ord?: number
          synset_id?: string
          word_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "senses_synset_id_fkey"
            columns: ["synset_id"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "senses_word_id_fkey"
            columns: ["word_id"]
            isOneToOne: false
            referencedRelation: "words"
            referencedColumns: ["id"]
          },
        ]
      }
      synsets: {
        Row: {
          examples: NonNullable<Json>
          gloss: string
          id: string
          pos: string
          sensitive: boolean
        }
        ComputedFields: never
        Insert: {
          examples?: NonNullable<Json>
          gloss: string
          id: string
          pos: string
          sensitive?: boolean
        }
        Update: {
          examples?: NonNullable<Json>
          gloss?: string
          id?: string
          pos?: string
          sensitive?: boolean
        }
        Relationships: []
      }
      words: {
        Row: {
          folded: string
          id: string
          lang: string
          lemma: string
          level: number | null
          main_synset: string
          pos: string
          rank: number | null
          teachable: boolean
        }
        ComputedFields: never
        Insert: {
          folded: string
          id: string
          lang: string
          lemma: string
          level?: number | null
          main_synset: string
          pos: string
          rank?: number | null
          teachable: boolean
        }
        Update: {
          folded?: string
          id?: string
          lang?: string
          lemma?: string
          level?: number | null
          main_synset?: string
          pos?: string
          rank?: number | null
          teachable?: boolean
        }
        Relationships: [
          {
            foreignKeyName: "words_main_synset_fkey"
            columns: ["main_synset"]
            isOneToOne: false
            referencedRelation: "synsets"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      close_round: {
        Args: { person: string; round: string; score: number }
        Returns: undefined
      }
      create_group: {
        Args: { name: string }
        Returns: {
          created_at: string
          id: string
          join_code: string
          name: string
        }
        SetofOptions: {
          from: "*"
          to: "groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      create_round: {
        Args: { mode: string; person: string; questions: Json }
        Returns: string
      }
      custom_word_facts: { Args: { ids: string[] }; Returns: Json }
      find_card: { Args: { person: string; word: Json }; Returns: Json }
      import_lists: { Args: { group_id: string; topics: Json }; Returns: number }
      group_progress: { Args: { group_id: string; timezone: string }; Returns: Json }
      join_group: {
        Args: { code: string }
        Returns: {
          created_at: string
          id: string
          join_code: string
          name: string
        }
        SetofOptions: {
          from: "*"
          to: "groups"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      my_lists: { Args: { timezone: string }; Returns: Json }
      my_rewards: { Args: { timezone: string }; Returns: Json }
      my_words: { Args: Record<PropertyKey, never>; Returns: Json }
      open_round: { Args: { person: string; round: string }; Returns: Json }
      placement_words: { Args: Record<PropertyKey, never>; Returns: Json }
      practice_level: { Args: { person: string }; Returns: number }
      practice_list: { Args: { list: string; person: string }; Returns: Json }
      practice_queue: { Args: { person: string }; Returns: Json }
      practice_summary: { Args: Record<PropertyKey, never>; Returns: Json }
      random_words: { Args: { wishes: Json }; Returns: Json }
      related_words: { Args: { lemmas: string[] }; Returns: Json }
      remove_own_word: { Args: { synset_id: string; word_id: string }; Returns: undefined }
      round_answers: { Args: { person: string; round: string }; Returns: Json }
      save_answer: {
        Args: {
          at: number
          attempt: number
          card: Json
          correct: boolean
          given: string
          kind: string
          person: string
          round: string
          word: Json
        }
        Returns: undefined
      }
      save_card: {
        Args: { card: Json; person: string; word: Json }
        Returns: undefined
      }
      save_placement: {
        Args: { card: Json; known: string[]; level: number; person: string }
        Returns: undefined
      }
      search_words: {
        Args: { query: string }
        Returns: {
          gloss: string
          id: string
          lemma: string
          level: number
          pos: string
        }[]
      }
      suggest_words: { Args: { amount: number; from_level: number; person: string }; Returns: Json }
      word_details: { Args: { word_id: string }; Returns: Json }
      word_facts: { Args: { refs: Json }; Returns: Json }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
  public: {
    Tables: {
      problems: {
        Row: {
          base_commit: string
          created_at: string
          description: string
          difficulty: Database["public"]["Enums"]["problem_difficulty"]
          hints: string[]
          id: string
          leaderboard_agent_sample: number
          leaderboard_pass_rate: number
          leaderboard_resolve_count: number
          repo_name: string
          source: string
          source_notes: string | null
          swebench_instance_id: string | null
          tags: string[]
          test_patch: string
          test_patch_diff: string | null
          title: string
          verified: boolean
        }
        Insert: {
          base_commit: string
          created_at?: string
          description: string
          difficulty: Database["public"]["Enums"]["problem_difficulty"]
          hints?: string[]
          id?: string
          leaderboard_agent_sample?: number
          leaderboard_pass_rate?: number
          leaderboard_resolve_count?: number
          repo_name: string
          source?: string
          source_notes?: string | null
          swebench_instance_id?: string | null
          tags?: string[]
          test_patch: string
          test_patch_diff?: string | null
          title: string
          verified?: boolean
        }
        Update: {
          base_commit?: string
          created_at?: string
          description?: string
          difficulty?: Database["public"]["Enums"]["problem_difficulty"]
          hints?: string[]
          id?: string
          leaderboard_agent_sample?: number
          leaderboard_pass_rate?: number
          leaderboard_resolve_count?: number
          repo_name?: string
          source?: string
          source_notes?: string | null
          swebench_instance_id?: string | null
          tags?: string[]
          test_patch?: string
          test_patch_diff?: string | null
          title?: string
          verified?: boolean
        }
        Relationships: []
      }
      sessions: {
        Row: {
          e2b_sandbox_id: string
          id: string
          problem_id: string
          ssh_connection: string
          started_at: string
          status: Database["public"]["Enums"]["session_status"]
          submitted_at: string | null
          user_id: string
        }
        Insert: {
          e2b_sandbox_id: string
          id?: string
          problem_id: string
          ssh_connection: string
          started_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          submitted_at?: string | null
          user_id: string
        }
        Update: {
          e2b_sandbox_id?: string
          id?: string
          problem_id?: string
          ssh_connection?: string
          started_at?: string
          status?: Database["public"]["Enums"]["session_status"]
          submitted_at?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sessions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
        ]
      }
      submissions: {
        Row: {
          created_at: string
          grader_output: string
          id: string
          passed: boolean
          problem_id: string
          session_id: string
          tests_passed: number
          tests_total: number
          time_taken_secs: number
          user_id: string
        }
        Insert: {
          created_at?: string
          grader_output: string
          id?: string
          passed: boolean
          problem_id: string
          session_id: string
          tests_passed?: number
          tests_total?: number
          time_taken_secs: number
          user_id: string
        }
        Update: {
          created_at?: string
          grader_output?: string
          id?: string
          passed?: boolean
          problem_id?: string
          session_id?: string
          tests_passed?: number
          tests_total?: number
          time_taken_secs?: number
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "submissions_problem_id_fkey"
            columns: ["problem_id"]
            isOneToOne: false
            referencedRelation: "problems"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "submissions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "sessions"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      get_problem_stats: {
        Args: never
        Returns: {
          attempt_count: number
          problem_id: string
          solve_count: number
        }[]
      }
    }
    Enums: {
      problem_difficulty: "easy" | "medium" | "hard"
      session_status: "active" | "submitted" | "expired"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      problem_difficulty: ["easy", "medium", "hard"],
      session_status: ["active", "submitted", "expired"],
    },
  },
} as const

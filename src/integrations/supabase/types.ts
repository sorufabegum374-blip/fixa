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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      api_slots: {
        Row: {
          api_key: string
          created_at: string
          id: string
          label: string | null
          slot_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          api_key: string
          created_at?: string
          id?: string
          label?: string | null
          slot_key: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          api_key?: string
          created_at?: string
          id?: string
          label?: string | null
          slot_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      minecraft_ai_state: {
        Row: {
          blocked_at: string
          integration: string
          reason: string
          status: number
        }
        ComputedFields: never
        Insert: {
          blocked_at?: string
          integration: string
          reason: string
          status: number
        }
        Update: {
          blocked_at?: string
          integration?: string
          reason?: string
          status?: number
        }
        Relationships: []
      }
      minecraft_chunks: {
        Row: {
          chunk_index: number
          content: string
          embedding: string
          embedding_model: string
          entry_id: string
          id: string
        }
        ComputedFields: never
        Insert: {
          chunk_index?: number
          content: string
          embedding: string
          embedding_model?: string
          entry_id: string
          id?: string
        }
        Update: {
          chunk_index?: number
          content?: string
          embedding?: string
          embedding_model?: string
          entry_id?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "minecraft_chunks_entry_id_fkey"
            columns: ["entry_id"]
            isOneToOne: false
            referencedRelation: "minecraft_entries"
            referencedColumns: ["id"]
          },
        ]
      }
      minecraft_entries: {
        Row: {
          api_module: string | null
          api_version: string | null
          category: string
          channel: string
          compatibility_status: string
          experiments: string[]
          id: string
          max_version: string | null
          min_version: string | null
          published: boolean
          search_text: unknown
          source_id: string
          summary: string
          topic: string
          verified_at: string
        }
        ComputedFields: never
        Insert: {
          api_module?: string | null
          api_version?: string | null
          category: string
          channel?: string
          compatibility_status?: string
          experiments?: string[]
          id?: string
          max_version?: string | null
          min_version?: string | null
          published?: boolean
          search_text?: never
          source_id: string
          summary: string
          topic: string
          verified_at?: string
        }
        Update: {
          api_module?: string | null
          api_version?: string | null
          category?: string
          channel?: string
          compatibility_status?: string
          experiments?: string[]
          id?: string
          max_version?: string | null
          min_version?: string | null
          published?: boolean
          search_text?: never
          source_id?: string
          summary?: string
          topic?: string
          verified_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "minecraft_entries_source_id_fkey"
            columns: ["source_id"]
            isOneToOne: false
            referencedRelation: "minecraft_sources"
            referencedColumns: ["id"]
          },
        ]
      }
      minecraft_sources: {
        Row: {
          attribution: string
          id: string
          license: string
          license_url: string | null
          published_at: string | null
          retrieved_at: string
          source_type: string
          title: string
          url: string
        }
        ComputedFields: never
        Insert: {
          attribution: string
          id?: string
          license?: string
          license_url?: string | null
          published_at?: string | null
          retrieved_at?: string
          source_type: string
          title: string
          url: string
        }
        Update: {
          attribution?: string
          id?: string
          license?: string
          license_url?: string | null
          published_at?: string | null
          retrieved_at?: string
          source_type?: string
          title?: string
          url?: string
        }
        Relationships: []
      }
      nova_memories: {
        Row: {
          category: string
          content: string
          created_at: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          content: string
          created_at?: string | null
          id?: string
          user_id?: string
        }
        Update: {
          category?: string
          content?: string
          created_at?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      pack_generations: {
        Row: {
          created_at: string
          id: string
          kind: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          kind?: string
          user_id?: string
        }
        Relationships: []
      }
      saved_project_versions: {
        Row: {
          created_at: string
          file_count: number
          id: string
          min_engine: string
          note: string
          project_id: string
          storage_path: string
          user_id: string
          version: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_count?: number
          id?: string
          min_engine?: string
          note?: string
          project_id: string
          storage_path: string
          user_id?: string
          version: number
        }
        Update: {
          created_at?: string
          file_count?: number
          id?: string
          min_engine?: string
          note?: string
          project_id?: string
          storage_path?: string
          user_id?: string
          version?: number
        }
        Relationships: [
          {
            foreignKeyName: "saved_project_versions_project_id_fkey"
            columns: ["project_id"]
            isOneToOne: false
            referencedRelation: "saved_projects"
            referencedColumns: ["id"]
          },
        ]
      }
      saved_projects: {
        Row: {
          created_at: string
          description: string
          id: string
          kind: string
          latest_version: number
          name: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string
          id?: string
          kind: string
          latest_version?: number
          name: string
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          description?: string
          id?: string
          kind?: string
          latest_version?: number
          name?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      minecraft_version_parts: { Args: { v: string }; Returns: number[] }
      search_minecraft: {
        Args: {
          filter_category?: string
          filter_source?: string
          query_embedding?: string
          query_text?: string
          target_channel?: string
          target_version?: string
        }
        Returns: {
          api_module: string
          api_version: string
          category: string
          channel: string
          compatibility_status: string
          id: string
          max_version: string
          min_version: string
          score: number
          source_id: string
          summary: string
          topic: string
          verified_at: string
        }[]
      }
    }
    Enums: {
      [_ in never]: never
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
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
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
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
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const

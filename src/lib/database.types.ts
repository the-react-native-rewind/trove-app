export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      api_tokens: {
        Row: {
          created_at: string
          id: string
          last_used_at: string | null
          name: string
          revoked_at: string | null
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name: string
          revoked_at?: string | null
          token_hash: string
          token_prefix: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_used_at?: string | null
          name?: string
          revoked_at?: string | null
          token_hash?: string
          token_prefix?: string
          user_id?: string
        }
        Relationships: []
      }
      invites: {
        Row: {
          created_at: string
          email: string
          expires_at: string
          id: string
          invited_by: string | null
          is_agent: boolean
          role: string
          space_id: string
          status: string
          token: string
        }
        Insert: {
          created_at?: string
          email: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          is_agent?: boolean
          role?: string
          space_id: string
          status?: string
          token?: string
        }
        Update: {
          created_at?: string
          email?: string
          expires_at?: string
          id?: string
          invited_by?: string | null
          is_agent?: boolean
          role?: string
          space_id?: string
          status?: string
          token?: string
        }
        Relationships: []
      }
      labels: {
        Row: { color: string; id: string; name: string; space_id: string }
        Insert: { color?: string; id?: string; name: string; space_id: string }
        Update: { color?: string; id?: string; name?: string; space_id?: string }
        Relationships: []
      }
      notes: {
        Row: {
          body: string
          created_at: string
          created_by: string | null
          id: string
          pinned: boolean
          space_id: string
          title: string
          updated_at: string
        }
        Insert: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          pinned?: boolean
          space_id: string
          title?: string
          updated_at?: string
        }
        Update: {
          body?: string
          created_at?: string
          created_by?: string | null
          id?: string
          pinned?: boolean
          space_id?: string
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          display_name: string | null
          evening_starts_at: string
          focus_minutes: number
          id: string
          is_pro: boolean
          goals_enabled: boolean
          my_week_enabled: boolean
          onboarded_at: string | null
        }
        Insert: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          evening_starts_at?: string
          focus_minutes?: number
          id: string
          is_pro?: boolean
          goals_enabled?: boolean
          my_week_enabled?: boolean
          onboarded_at?: string | null
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          display_name?: string | null
          evening_starts_at?: string
          focus_minutes?: number
          id?: string
          is_pro?: boolean
          goals_enabled?: boolean
          my_week_enabled?: boolean
          onboarded_at?: string | null
        }
        Relationships: []
      }
      space_members: {
        Row: {
          created_at: string
          id: string
          is_agent: boolean
          role: string
          space_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          is_agent?: boolean
          role: string
          space_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_agent?: boolean
          role?: string
          space_id?: string
          user_id?: string
        }
        Relationships: []
      }
      spaces: {
        Row: {
          color: string
          created_at: string
          id: string
          is_default: boolean
          name: string
          owner_id: string
        }
        Insert: {
          color?: string
          created_at?: string
          id?: string
          is_default?: boolean
          name: string
          owner_id: string
        }
        Update: {
          color?: string
          created_at?: string
          id?: string
          is_default?: boolean
          name?: string
          owner_id?: string
        }
        Relationships: []
      }
      task_attachments: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          media_type: string
          path: string
          space_id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          media_type: string
          path: string
          space_id: string
          task_id: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          media_type?: string
          path?: string
          space_id?: string
          task_id?: string
        }
        Relationships: []
      }
      task_substeps: {
        Row: {
          created_at: string
          created_by: string | null
          done: boolean
          done_at: string | null
          done_by: string | null
          id: string
          instruction: string | null
          position: number
          space_id: string
          task_id: string
          title: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          done?: boolean
          done_at?: string | null
          done_by?: string | null
          id?: string
          instruction?: string | null
          position?: number
          space_id: string
          task_id: string
          title: string
          updated_at?: string
        }
        Update: {
          done?: boolean
          instruction?: string | null
          position?: number
          title?: string
        }
        Relationships: []
      }
      task_substep_media: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          media_type: string
          path: string
          space_id: string
          substep_id: string
          task_id: string
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          media_type: string
          path: string
          space_id: string
          substep_id: string
          task_id: string
        }
        Update: Record<string, never>
        Relationships: []
      }
      agent_log_entries: {
        Row: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          task_id: string
        }
        Insert: {
          author_id?: string | null
          body: string
          created_at?: string
          id?: string
          task_id: string
        }
        Update: {
          author_id?: string | null
          body?: string
          created_at?: string
          id?: string
          task_id?: string
        }
        Relationships: []
      }
      task_assignees: {
        Row: {
          created_at: string
          position: number
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          position?: number
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          position?: number
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      task_handoffs: {
        Row: {
          created_at: string
          from_user_id: string | null
          id: string
          note: string | null
          note_edited_at: string | null
          status: string
          task_id: string
          to_user_id: string | null
        }
        Insert: {
          created_at?: string
          from_user_id?: string | null
          id?: string
          note?: string | null
          note_edited_at?: string | null
          status: string
          task_id: string
          to_user_id?: string | null
        }
        Update: {
          created_at?: string
          from_user_id?: string | null
          id?: string
          note?: string | null
          note_edited_at?: string | null
          status?: string
          task_id?: string
          to_user_id?: string | null
        }
        Relationships: []
      }
      task_labels: {
        Row: { label_id: string; task_id: string }
        Insert: { label_id: string; task_id: string }
        Update: { label_id?: string; task_id?: string }
        Relationships: []
      }
      tasks: {
        Row: {
          created_at: string
          created_by: string | null
          description: string | null
          due_date: string | null
          external_id: string | null
          id: string
          next_occurrence_at: string | null
          position: number
          priority: string | null
          progress_at: string | null
          rank: string
          recurrence_series_id: string | null
          recurrence_source_id: string | null
          repeat_interval: number
          repeat_unit: string | null
          repeat_weekday: number | null
          space_id: string
          status: string
          substep_count: number
          substep_done_count: number
          title: string
          updated_at: string
          project_id: string | null
        }
        Insert: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          external_id?: string | null
          id?: string
          next_occurrence_at?: string | null
          position?: number
          priority?: string | null
          progress_at?: string | null
          rank?: string
          recurrence_series_id?: string | null
          recurrence_source_id?: string | null
          repeat_interval?: number
          repeat_unit?: string | null
          repeat_weekday?: number | null
          space_id: string
          status?: string
          substep_count?: number
          substep_done_count?: number
          title: string
          updated_at?: string
          project_id?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          description?: string | null
          due_date?: string | null
          external_id?: string | null
          id?: string
          next_occurrence_at?: string | null
          position?: number
          priority?: string | null
          progress_at?: string | null
          rank?: string
          recurrence_series_id?: string | null
          recurrence_source_id?: string | null
          repeat_interval?: number
          repeat_unit?: string | null
          repeat_weekday?: number | null
          space_id?: string
          status?: string
          substep_count?: number
          substep_done_count?: number
          title?: string
          updated_at?: string
          project_id?: string | null
        }
        Relationships: []
      }
      projects: {
        Row: {
          archived_at: string | null
          color: string
          created_at: string
          created_by: string | null
          description: string | null
          id: string
          name: string
          rank: string
          space_id: string
          updated_at: string
        }
        Insert: {
          archived_at?: string | null
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name: string
          rank?: string
          space_id: string
          updated_at?: string
        }
        Update: {
          archived_at?: string | null
          color?: string
          created_at?: string
          created_by?: string | null
          description?: string | null
          id?: string
          name?: string
          rank?: string
          space_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      project_members: {
        Row: {
          created_at: string
          project_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          project_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          project_id?: string
          user_id?: string
        }
        Relationships: []
      }
      invite_projects: {
        Row: {
          invite_id: string
          project_id: string
        }
        Insert: {
          invite_id: string
          project_id: string
        }
        Update: {
          invite_id?: string
          project_id?: string
        }
        Relationships: []
      }
      focus_sessions: {
        Row: {
          created_at: string
          day: string
          ended_at: string | null
          ends_at: string
          id: string
          planned_minutes: number
          started_at: string
          status: string
          task_id: string
          today_item_id: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          day: string
          ended_at?: string | null
          ends_at: string
          id?: string
          planned_minutes?: number
          started_at?: string
          status?: string
          task_id: string
          today_item_id?: string | null
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          ended_at?: string | null
          ends_at?: string
          id?: string
          planned_minutes?: number
          started_at?: string
          status?: string
          task_id?: string
          today_item_id?: string | null
          user_id?: string
        }
        Relationships: []
      }
      today_day_state: {
        Row: { created_at: string; day: string; picked_at: string | null; user_id: string }
        Insert: { created_at?: string; day: string; picked_at?: string | null; user_id?: string }
        Update: { created_at?: string; day?: string; picked_at?: string | null; user_id?: string }
        Relationships: []
      }
      today_days: {
        Row: { created_at: string; day: string; user_id: string }
        Insert: { created_at?: string; day: string; user_id: string }
        Update: { created_at?: string; day?: string; user_id?: string }
        Relationships: []
      }
      today_suggestions: {
        Row: {
          created_at: string
          day: string
          dismissed_at: string | null
          position: number
          task_id: string
          user_id: string
        }
        Insert: {
          created_at?: string
          day: string
          dismissed_at?: string | null
          position: number
          task_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          day?: string
          dismissed_at?: string | null
          position?: number
          task_id?: string
          user_id?: string
        }
        Relationships: []
      }
      goal_projects: {
        Row: {
          created_at: string
          goal_id: string
          project_id: string
        }
        Insert: {
          created_at?: string
          goal_id: string
          project_id: string
        }
        Update: {
          created_at?: string
          goal_id?: string
          project_id?: string
        }
        Relationships: []
      }
      goals: {
        Row: {
          achieved_at: string | null
          created_at: string
          current_value: number
          description: string | null
          id: string
          number_format: string
          outcome: string | null
          rank: string
          result_kind: string
          space_id: string | null
          target_value: number | null
          title: string
          unit: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          achieved_at?: string | null
          created_at?: string
          current_value?: number
          description?: string | null
          id?: string
          number_format?: string
          outcome?: string | null
          rank?: string
          result_kind?: string
          space_id?: string | null
          target_value?: number | null
          title: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Update: {
          achieved_at?: string | null
          created_at?: string
          current_value?: number
          description?: string | null
          id?: string
          number_format?: string
          outcome?: string | null
          rank?: string
          result_kind?: string
          space_id?: string | null
          target_value?: number | null
          title?: string
          unit?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      inbox_items: {
        Row: {
          accepted_at: string | null
          created_at: string
          dismissed_at: string | null
          id: string
          source: string | null
          task_id: string | null
          text: string
          user_id: string
        }
        Insert: {
          accepted_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          source?: string | null
          task_id?: string | null
          text: string
          user_id?: string
        }
        Update: {
          accepted_at?: string | null
          created_at?: string
          dismissed_at?: string | null
          id?: string
          source?: string | null
          task_id?: string | null
          text?: string
          user_id?: string
        }
        Relationships: []
      }
      today_items: {
        Row: {
          checked_at: string | null
          created_at: string
          day: string
          dismissed_at: string | null
          focused_at: string | null
          id: string
          rank: string
          routine_id: string | null
          task_id: string | null
          text: string | null
          user_id: string
        }
        Insert: {
          checked_at?: string | null
          created_at?: string
          day: string
          dismissed_at?: string | null
          focused_at?: string | null
          id?: string
          rank: string
          routine_id?: string | null
          task_id?: string | null
          text?: string | null
          user_id: string
        }
        Update: {
          checked_at?: string | null
          created_at?: string
          day?: string
          dismissed_at?: string | null
          focused_at?: string | null
          id?: string
          rank?: string
          routine_id?: string | null
          task_id?: string | null
          text?: string | null
          user_id?: string
        }
        Relationships: []
      }
      today_routines: {
        Row: {
          active: boolean
          created_at: string
          days: number
          id: string
          rank: string
          section: string
          task_id: string | null
          text: string | null
          user_id: string
        }
        Insert: {
          active?: boolean
          created_at?: string
          days?: number
          id?: string
          rank: string
          section?: string
          task_id?: string | null
          text?: string | null
          user_id: string
        }
        Update: {
          active?: boolean
          created_at?: string
          days?: number
          id?: string
          rank?: string
          section?: string
          task_id?: string | null
          text?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_task_week_plans: {
        Row: {
          created_at: string
          id: string
          position: number
          task_id: string
          user_id: string
          week_start: string
        }
        Insert: {
          created_at?: string
          id?: string
          position?: number
          task_id: string
          user_id: string
          week_start: string
        }
        Update: {
          created_at?: string
          id?: string
          position?: number
          task_id?: string
          user_id?: string
          week_start?: string
        }
        Relationships: []
      }
    }
    Views: {
      task_latest_handoff: {
        Row: {
          created_at: string
          from_user_id: string | null
          id: string
          note: string | null
          note_edited_at: string | null
          status: string
          task_id: string
          to_user_id: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      accept_invite: { Args: { p_token: string }; Returns: string }
      add_agent_log_entry: {
        Args: { p_task_id: string; p_body: string }
        Returns: {
          author_id: string | null
          body: string
          created_at: string
          id: string
          task_id: string
        }
      }
      edit_handoff_note: { Args: { p_handoff_id: string; p_note: string }; Returns: undefined }
      handoff_task: {
        Args: {
          p_task_id: string
          p_to_user_id: string
          p_status?: string | null
          p_note?: string | null
        }
        Returns: Json
      }
      is_space_agent: { Args: { p_space_id: string }; Returns: boolean }
      attachment_path_in_use: {
        Args: { p_except_id: string; p_path: string }
        Returns: boolean
      }
      current_space_role: { Args: { p_space_id: string }; Returns: string }
      substep_media_path_in_use: {
        Args: { p_except_id: string; p_path: string }
        Returns: boolean
      }
      delete_account_data: { Args: { p_user_id: string }; Returns: undefined }
      is_space_member: { Args: { p_space_id: string }; Returns: boolean }
      bulk_update_tasks: {
        Args: {
          p_task_ids: string[]
          p_status?: string | null
          p_assignee_ids?: string[] | null
          p_set_assignee?: boolean
          p_project_id?: string | null
          p_set_project?: boolean
        }
        Returns: number
      }
      set_member_projects: {
        Args: { p_space_id: string; p_user_id: string; p_project_ids: string[] }
        Returns: undefined
      }
      can_see_project: { Args: { p_project_id: string }; Returns: boolean }
      can_see_task: { Args: { p_space_id: string; p_project_id: string }; Returns: boolean }
      sees_full_circle: { Args: { p_space_id: string }; Returns: boolean }
      set_task_assignees: {
        Args: { p_task_id: string; p_user_ids: string[] }
        Returns: undefined
      }
      move_task: {
        Args: { p_task_id: string; p_target_space_id: string }
        Returns: Json
      }
      open_task_counts: {
        Args: Record<PropertyKey, never>
        Returns: { space_id: string; open_count: number }[]
      }
      ensure_today: { Args: { p_day: string }; Returns: undefined }
      add_today_item: {
        Args: { p_day: string; p_text?: string | null; p_task_id?: string | null; p_as_of?: string | null }
        Returns: string
      }
      move_today_item_to_day: {
        Args: { p_item_id: string; p_day: string; p_as_of: string }
        Returns: undefined
      }
      place_today_routine: { Args: { p_routine_id: string; p_as_of: string }; Returns: string }
      move_today_item: { Args: { p_item_id: string; p_rank: string }; Returns: undefined }
      rename_today_item: { Args: { p_item_id: string; p_text: string }; Returns: undefined }
      set_today_repeat: {
        Args: { p_item_id: string; p_days: number; p_section?: string | null }
        Returns: string | null
      }
      delete_today_item: { Args: { p_item_id: string }; Returns: undefined }
      skip_today_routine: { Args: { p_routine_id: string; p_day: string }; Returns: string }
      dismiss_today_item: { Args: { p_item_id: string }; Returns: undefined }
      restore_today_item: { Args: { p_item_id: string }; Returns: undefined }
      list_today_suggestions: {
        Args: { p_day: string; p_as_of?: string | null }
        Returns: {
          task_id: string
          title: string
          status: string
          due_date: string | null
          rank: string
          space_id: string
          space_name: string
          space_color: string
          slot: number
        }[]
      }
      dismiss_today_suggestion: {
        Args: { p_day: string; p_task_id: string }
        Returns: undefined
      }
      convert_today_item_to_task: {
        Args: { p_item_id: string; p_space_id: string }
        Returns: string
      }
      today_rank_at_bottom: { Args: { p_day: string }; Returns: string }
      add_today_routine: {
        Args: {
          p_text: string
          p_section: string
          p_days?: number
          p_day?: string | null
          p_as_of?: string | null
        }
        Returns: string
      }
      set_today_routine_section: {
        Args: { p_routine_id: string; p_section: string }
        Returns: undefined
      }
      set_focus_picks: { Args: { p_day: string; p_item_ids: string[]; p_ranks?: string[] | null }; Returns: undefined }
      start_focus_session: {
        Args: { p_task_id: string; p_day: string; p_today_item_id?: string | null; p_minutes?: number | null }
        Returns: Database['public']['Tables']['focus_sessions']['Row']
      }
      complete_focus_session: {
        Args: { p_id: string }
        Returns: Database['public']['Tables']['focus_sessions']['Row']
      }
      stop_focus_session: { Args: { p_id: string }; Returns: undefined }
      list_focus_state: {
        Args: { p_day: string; p_task_ids?: string[] }
        Returns: {
          task_id: string
          today_count: number
          total_count: number
          running_id: string | null
          running_started_at: string | null
          running_ends_at: string | null
          last_completed_at: string | null
        }[]
      }
      planner_finish_stats: {
        Args: { p_day: string }
        Returns: {
          sample_days: number
          p25_done: number | null
          median_done: number | null
          p75_done: number | null
        }[]
      }
    }
    Enums: { [_ in never]: never }
    CompositeTypes: { [_ in never]: never }
  }
}

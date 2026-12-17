// This file was auto-generated. Do not edit.

export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  public: {
    Tables: {
      allocation_logs: {
        Row: {
          action: string
          actor_id: string | null
          created_at: string
          event_id: string
          id: number
          offer_id: string | null
          registration_id: string
        }
        Insert: {
          action: string
          actor_id?: string | null
          created_at?: string
          event_id: string
          id?: never
          offer_id?: string | null
          registration_id: string
        }
        Update: {
          action?: string
          actor_id?: string | null
          created_at?: string
          event_id?: string
          id?: never
          offer_id?: string | null
          registration_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "allocation_logs_event_id_registration_id_fkey"
            columns: ["event_id", "registration_id"]
            isOneToOne: false
            referencedRelation: "event_registrations"
            referencedColumns: ["event_id", "id"]
          },
        ]
      }
      check_ins: {
        Row: {
          checked_in_at: string
          checked_in_by: string
          event_id: string
          id: string
          ticket_id: string
        }
        Insert: {
          checked_in_at?: string
          checked_in_by: string
          event_id: string
          id?: string
          ticket_id: string
        }
        Update: {
          checked_in_at?: string
          checked_in_by?: string
          event_id?: string
          id?: string
          ticket_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "check_ins_event_id_ticket_id_fkey"
            columns: ["event_id", "ticket_id"]
            isOneToOne: false
            referencedRelation: "tickets"
            referencedColumns: ["event_id", "id"]
          },
        ]
      }
      event_notices: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_read: boolean
          kind: string
          recipient_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_read?: boolean
          kind: string
          recipient_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_read?: boolean
          kind?: string
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_notices_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "event_notices_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      event_registrations: {
        Row: {
          attendee_id: string
          created_at: string
          event_id: string
          id: string
          status: string
          updated_at: string
        }
        Insert: {
          attendee_id: string
          created_at?: string
          event_id: string
          id?: string
          status: string
          updated_at?: string
        }
        Update: {
          attendee_id?: string
          created_at?: string
          event_id?: string
          id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "event_registrations_attendee_id_fkey"
            columns: ["attendee_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
          {
            foreignKeyName: "event_registrations_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "events"
            referencedColumns: ["id"]
          },
        ]
      }
      events: {
        Row: {
          canceled_at: string | null
          capacity: number
          category: string
          city: string
          confirmation_deadline: string
          cover_jpeg: string
          created_at: string
          description: string
          id: string
          offer_window_minutes: number
          organization_id: string
          published_at: string | null
          registration_closes_at: string
          registration_paused: boolean
          revision: number
          starts_at: string
          status: string
          timezone: string
          title: string
          updated_at: string
          venue: string
          visibility: string
        }
        Insert: {
          canceled_at?: string | null
          capacity: number
          category: string
          city: string
          confirmation_deadline: string
          cover_jpeg?: string
          created_at?: string
          description: string
          id?: string
          offer_window_minutes?: number
          organization_id: string
          published_at?: string | null
          registration_closes_at: string
          registration_paused?: boolean
          revision?: number
          starts_at: string
          status?: string
          timezone: string
          title: string
          updated_at?: string
          venue: string
          visibility?: string
        }
        Update: {
          canceled_at?: string | null
          capacity?: number
          category?: string
          city?: string
          confirmation_deadline?: string
          cover_jpeg?: string
          created_at?: string
          description?: string
          id?: string
          offer_window_minutes?: number
          organization_id?: string
          published_at?: string | null
          registration_closes_at?: string
          registration_paused?: boolean
          revision?: number
          starts_at?: string
          status?: string
          timezone?: string
          title?: string
          updated_at?: string
          venue?: string
          visibility?: string
        }
        Relationships: [
          {
            foreignKeyName: "events_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          event_id: string
          id: string
          is_read: boolean
          offer_id: string
          recipient_id: string
        }
        Insert: {
          created_at?: string
          event_id: string
          id?: string
          is_read?: boolean
          offer_id: string
          recipient_id: string
        }
        Update: {
          created_at?: string
          event_id?: string
          id?: string
          is_read?: boolean
          offer_id?: string
          recipient_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "notifications_event_id_offer_id_fkey"
            columns: ["event_id", "offer_id"]
            isOneToOne: false
            referencedRelation: "seat_offers"
            referencedColumns: ["event_id", "id"]
          },
          {
            foreignKeyName: "notifications_recipient_id_fkey"
            columns: ["recipient_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      organization_members: {
        Row: {
          created_at: string
          organization_id: string
          role: string
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          organization_id: string
          role?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          organization_id?: string
          role?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "organization_members_organization_id_fkey"
            columns: ["organization_id"]
            isOneToOne: false
            referencedRelation: "organizations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "organization_members_user_id_fkey"
            columns: ["user_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      organizations: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          slug: string
          updated_at: string
        }
        Insert: {
          created_at?: string
          id?: string
          name: string
          owner_id?: string
          slug: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          slug?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "organizations_owner_id_fkey"
            columns: ["owner_id"]
            isOneToOne: false
            referencedRelation: "profiles"
            referencedColumns: ["user_id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string
          event_updates: boolean
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          display_name: string
          event_updates?: boolean
          updated_at?: string
          user_id?: string
        }
        Update: {
          created_at?: string
          display_name?: string
          event_updates?: boolean
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      seat_offers: {
        Row: {
          created_at: string
          event_id: string
          expires_at: string
          id: string
          resolved_at: string | null
          status: string
          waitlist_entry_id: number
        }
        Insert: {
          created_at: string
          event_id: string
          expires_at: string
          id?: string
          resolved_at?: string | null
          status?: string
          waitlist_entry_id: number
        }
        Update: {
          created_at?: string
          event_id?: string
          expires_at?: string
          id?: string
          resolved_at?: string | null
          status?: string
          waitlist_entry_id?: number
        }
        Relationships: [
          {
            foreignKeyName: "seat_offers_event_id_waitlist_entry_id_fkey"
            columns: ["event_id", "waitlist_entry_id"]
            isOneToOne: false
            referencedRelation: "waitlist_entries"
            referencedColumns: ["event_id", "id"]
          },
        ]
      }
      tickets: {
        Row: {
          event_id: string
          id: string
          issued_at: string
          registration_id: string
          revoked_at: string | null
          token_digest: string
        }
        Insert: {
          event_id: string
          id?: string
          issued_at?: string
          registration_id: string
          revoked_at?: string | null
          token_digest: string
        }
        Update: {
          event_id?: string
          id?: string
          issued_at?: string
          registration_id?: string
          revoked_at?: string | null
          token_digest?: string
        }
        Relationships: [
          {
            foreignKeyName: "tickets_event_id_registration_id_fkey"
            columns: ["event_id", "registration_id"]
            isOneToOne: false
            referencedRelation: "event_registrations"
            referencedColumns: ["event_id", "id"]
          },
        ]
      }
      waitlist_entries: {
        Row: {
          event_id: string
          id: number
          joined_at: string
          registration_id: string
          status: string
        }
        Insert: {
          event_id: string
          id?: never
          joined_at?: string
          registration_id: string
          status?: string
        }
        Update: {
          event_id?: string
          id?: never
          joined_at?: string
          registration_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "waitlist_entries_event_id_registration_id_fkey"
            columns: ["event_id", "registration_id"]
            isOneToOne: false
            referencedRelation: "event_registrations"
            referencedColumns: ["event_id", "id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      can_manage_event: { Args: { p_event_id: string }; Returns: boolean }
      claim_transactional_message: { Args: never; Returns: Json }
      event_allocation_snapshot: { Args: { p_event_id: string }; Returns: Json }
      finish_transactional_message: {
        Args: { p_id: string; p_lease: string; p_sent: boolean }
        Returns: boolean
      }
      invite_teammate: {
        Args: { p_email: string; p_org: string; p_role: string }
        Returns: string
      }
      my_seats: {
        Args: { p_event_id?: string }
        Returns: {
          event_id: string
          event_status: string
          event_title: string
          offer_deadline: string
          offer_id: string
          queue_position: number
          registration_id: string
          registration_status: string
          starts_at: string
          timezone: string
        }[]
      }
      my_ticket_code: { Args: { p_ticket_id: string }; Returns: string }
      my_tickets: {
        Args: never
        Returns: {
          checked_in_at: string
          event_id: string
          event_title: string
          starts_at: string
          ticket_id: string
          ticket_status: string
          timezone: string
        }[]
      }
      organizer_analytics: {
        Args: { p_organization_id: string }
        Returns: Json
      }
      published_cover: { Args: { p_id: string }; Returns: string }
      published_event: {
        Args: { p_id: string }
        Returns: {
          capacity: number
          category: string
          city: string
          confirmation_deadline: string
          description: string
          id: string
          offer_window_minutes: number
          registration_closes_at: string
          registration_paused: boolean
          starts_at: string
          timezone: string
          title: string
          venue: string
        }[]
      }
      record_check_in: {
        Args: { p_code: string; p_event_id: string }
        Returns: Json
      }
      resolve_invitation: {
        Args: { p_accept: boolean; p_invite: string }
        Returns: boolean
      }
      run_seat_maintenance: { Args: never; Returns: Json }
      seat_action: {
        Args: { p_action: string; p_event_id: string; p_offer_id?: string }
        Returns: string
      }
      team_invitations: {
        Args: never
        Returns: {
          address: string
          deadline: string
          invite_id: string
          organization_id: string
          owned: boolean
          team_name: string
          team_role: string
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

type DatabaseWithoutInternals = Omit<Database, "__InternalAmplify">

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
  public: {
    Enums: {},
  },
} as const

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
    PostgrestVersion: "14.17"
  }
  public: {
    Tables: {
      business_email_audit: {
        Row: {
          action: string
          actor_id: string
          business_id: string
          connection_id: string | null
          created_at: string
          id: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          business_id: string
          connection_id?: string | null
          created_at?: string
          id?: string
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          business_id?: string
          connection_id?: string | null
          created_at?: string
          id?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_email_audit_connection_id_fkey"
            columns: ["connection_id"]
            isOneToOne: false
            referencedRelation: "business_email_connections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "business_email_audit_workspace_id_business_id_fkey"
            columns: ["workspace_id", "business_id"]
            isOneToOne: false
            referencedRelation: "email_businesses"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_email_audit_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_email_connections: {
        Row: {
          business_id: string
          created_at: string
          created_by: string
          email: string
          id: string
          imap_host: string
          imap_port: number
          imap_tls: boolean
          provider: string
          smtp_host: string
          smtp_port: number
          smtp_tls: boolean
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          business_id: string
          created_at?: string
          created_by?: string
          email: string
          id?: string
          imap_host: string
          imap_port?: number
          imap_tls?: boolean
          provider: string
          smtp_host: string
          smtp_port?: number
          smtp_tls?: boolean
          status?: string
          updated_at?: string
          workspace_id: string
        }
        Update: {
          business_id?: string
          created_at?: string
          created_by?: string
          email?: string
          id?: string
          imap_host?: string
          imap_port?: number
          imap_tls?: boolean
          provider?: string
          smtp_host?: string
          smtp_port?: number
          smtp_tls?: boolean
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_email_connections_workspace_id_business_id_fkey"
            columns: ["workspace_id", "business_id"]
            isOneToOne: false
            referencedRelation: "email_businesses"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "business_email_connections_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      business_projects: {
        Row: {
          color: string | null
          created_at: string
          current_mrr_cents: number
          current_one_time_revenue_cents: number
          description: string | null
          human_owner: string | null
          id: string
          name: string
          primary_ai_agent: string | null
          priority: number
          project_type: string
          revenue_goal_cents: number | null
          revenue_model: string | null
          slug: string
          sort_order: number
          status: string
          updated_at: string
          website_url: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          color?: string | null
          created_at?: string
          current_mrr_cents?: number
          current_one_time_revenue_cents?: number
          description?: string | null
          human_owner?: string | null
          id?: string
          name: string
          primary_ai_agent?: string | null
          priority?: number
          project_type?: string
          revenue_goal_cents?: number | null
          revenue_model?: string | null
          slug: string
          sort_order?: number
          status?: string
          updated_at?: string
          website_url?: string | null
          workspace_id?: string
        }
        Update: {
          color?: string | null
          created_at?: string
          current_mrr_cents?: number
          current_one_time_revenue_cents?: number
          description?: string | null
          human_owner?: string | null
          id?: string
          name?: string
          primary_ai_agent?: string | null
          priority?: number
          project_type?: string
          revenue_goal_cents?: number | null
          revenue_model?: string | null
          slug?: string
          sort_order?: number
          status?: string
          updated_at?: string
          website_url?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "business_projects_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      command_items: {
        Row: {
          ai_agent: string | null
          approval_required: boolean
          approval_status: string
          blocked_reason: string | null
          blocker_category: string | null
          created_at: string
          delivery_mode: string
          due_date: string | null
          external_ref: string | null
          human_owner: string | null
          id: string
          item_type: string
          next_action: string | null
          one_time_revenue_cents: number
          priority: number
          probability_pct: number
          project_id: string | null
          recurring_revenue_cents: number
          reference_url: string | null
          revenue_potential_cents: number
          revenue_type: string
          source_system: string | null
          status: string
          summary: string | null
          title: string
          updated_at: string
          verification_note: string | null
          verified_at: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          ai_agent?: string | null
          approval_required?: boolean
          approval_status?: string
          blocked_reason?: string | null
          blocker_category?: string | null
          created_at?: string
          delivery_mode?: string
          due_date?: string | null
          external_ref?: string | null
          human_owner?: string | null
          id?: string
          item_type: string
          next_action?: string | null
          one_time_revenue_cents?: number
          priority?: number
          probability_pct?: number
          project_id?: string | null
          recurring_revenue_cents?: number
          reference_url?: string | null
          revenue_potential_cents?: number
          revenue_type?: string
          source_system?: string | null
          status?: string
          summary?: string | null
          title: string
          updated_at?: string
          verification_note?: string | null
          verified_at?: string | null
          workspace_id?: string
        }
        Update: {
          ai_agent?: string | null
          approval_required?: boolean
          approval_status?: string
          blocked_reason?: string | null
          blocker_category?: string | null
          created_at?: string
          delivery_mode?: string
          due_date?: string | null
          external_ref?: string | null
          human_owner?: string | null
          id?: string
          item_type?: string
          next_action?: string | null
          one_time_revenue_cents?: number
          priority?: number
          probability_pct?: number
          project_id?: string | null
          recurring_revenue_cents?: number
          reference_url?: string | null
          revenue_potential_cents?: number
          revenue_type?: string
          source_system?: string | null
          status?: string
          summary?: string | null
          title?: string
          updated_at?: string
          verification_note?: string | null
          verified_at?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "command_items_project_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "command_items_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      command_templates: {
        Row: {
          checklist: NonNullable<Json>
          created_at: string
          default_fields: NonNullable<Json>
          description: string | null
          id: string
          name: string
          template_type: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          checklist?: NonNullable<Json>
          created_at?: string
          default_fields?: NonNullable<Json>
          description?: string | null
          id?: string
          name: string
          template_type: string
          updated_at?: string
          workspace_id?: string
        }
        Update: {
          checklist?: NonNullable<Json>
          created_at?: string
          default_fields?: NonNullable<Json>
          description?: string | null
          id?: string
          name?: string
          template_type?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "command_templates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      dreaming_reports: {
        Row: {
          generated_at: string
          id: string
          model_breakdown: NonNullable<Json>
          recommendations: NonNullable<Json>
          token_cost_usd: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          generated_at?: string
          id?: string
          model_breakdown?: NonNullable<Json>
          recommendations?: NonNullable<Json>
          token_cost_usd?: number
          workspace_id: string
        }
        Update: {
          generated_at?: string
          id?: string
          model_breakdown?: NonNullable<Json>
          recommendations?: NonNullable<Json>
          token_cost_usd?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "dreaming_reports_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      email_businesses: {
        Row: {
          created_at: string
          id: string
          name: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "email_businesses_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      leads: {
        Row: {
          created_at: string
          id: string
          last_touch_at: string | null
          name: string
          score: number
          stage: string
          vertical: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          last_touch_at?: string | null
          name: string
          score?: number
          stage?: string
          vertical?: string | null
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          last_touch_at?: string | null
          name?: string
          score?: number
          stage?: string
          vertical?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "leads_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_allocations: {
        Row: {
          created_at: string
          id: string
          label: string
          pct: number
          sort_order: number
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          label: string
          pct: number
          sort_order?: number
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          label?: string
          pct?: number
          sort_order?: number
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "legacy_allocations_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      legacy_fund: {
        Row: {
          balance_cents: number
          id: string
          target_cents: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          balance_cents?: number
          id?: string
          target_cents?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          balance_cents?: number
          id?: string
          target_cents?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "legacy_fund_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: true
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      media_pr_audit: {
        Row: {
          action: string
          actor_id: string
          id: number
          occurred_at: string
          record_id: string | null
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          action: string
          actor_id: string
          id?: never
          occurred_at?: string
          record_id?: string | null
          workspace_id: string
        }
        Update: {
          action?: string
          actor_id?: string
          id?: never
          occurred_at?: string
          record_id?: string | null
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_pr_audit_record_id_fkey"
            columns: ["record_id"]
            isOneToOne: false
            referencedRelation: "media_pr_records"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "media_pr_audit_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      media_pr_records: {
        Row: {
          campaign: string
          company: string
          created_at: string
          id: string
          kind: string
          occurred_on: string
          quantity: number | null
          source_ref: string | null
          stage: string
          title: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          campaign: string
          company: string
          created_at?: string
          id?: string
          kind: string
          occurred_on?: string
          quantity?: number | null
          source_ref?: string | null
          stage?: string
          title: string
          workspace_id?: string
        }
        Update: {
          campaign?: string
          company?: string
          created_at?: string
          id?: string
          kind?: string
          occurred_on?: string
          quantity?: number | null
          source_ref?: string | null
          stage?: string
          title?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_pr_records_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      media_pr_reviews: {
        Row: {
          approved_by: string | null
          completed_at: string | null
          id: string
          report: string | null
          requested_at: string
          requested_by: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          completed_at?: string | null
          id: string
          report?: string | null
          requested_at?: string
          requested_by: string
          workspace_id: string
        }
        Update: {
          approved_by?: string | null
          completed_at?: string | null
          id?: string
          report?: string | null
          requested_at?: string
          requested_by?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "media_pr_reviews_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      offer_tiers: {
        Row: {
          active_count: number
          conv_rate_pct: number | null
          id: string
          name: string
          price_cents: number | null
          price_label: string
          sort_order: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          active_count?: number
          conv_rate_pct?: number | null
          id?: string
          name: string
          price_cents?: number | null
          price_label?: string
          sort_order?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          active_count?: number
          conv_rate_pct?: number | null
          id?: string
          name?: string
          price_cents?: number | null
          price_label?: string
          sort_order?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "offer_tiers_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      partners: {
        Row: {
          created_at: string
          id: string
          joined_at: string
          market: string
          mrr_cents: number
          name: string
          status: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          joined_at?: string
          market: string
          mrr_cents?: number
          name: string
          status?: string
          workspace_id: string
        }
        Update: {
          created_at?: string
          id?: string
          joined_at?: string
          market?: string
          mrr_cents?: number
          name?: string
          status?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "partners_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          avatar_url: string | null
          created_at: string
          full_name: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          avatar_url?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      release_gates: {
        Row: {
          ai_agent: string | null
          ai_assessment: string | null
          approved_at: string | null
          authority_name: string | null
          category: string
          command_item_id: string | null
          created_at: string
          decision_summary: string | null
          evidence_note: string | null
          evidence_url: string | null
          expires_at: string | null
          human_owner: string | null
          id: string
          issue_summary: string
          jurisdiction: string | null
          project_id: string | null
          recommended_next_step: string | null
          required_authority_type: string | null
          review_due_at: string | null
          risk_level: string
          status: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          ai_agent?: string | null
          ai_assessment?: string | null
          approved_at?: string | null
          authority_name?: string | null
          category: string
          command_item_id?: string | null
          created_at?: string
          decision_summary?: string | null
          evidence_note?: string | null
          evidence_url?: string | null
          expires_at?: string | null
          human_owner?: string | null
          id?: string
          issue_summary: string
          jurisdiction?: string | null
          project_id?: string | null
          recommended_next_step?: string | null
          required_authority_type?: string | null
          review_due_at?: string | null
          risk_level?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Update: {
          ai_agent?: string | null
          ai_assessment?: string | null
          approved_at?: string | null
          authority_name?: string | null
          category?: string
          command_item_id?: string | null
          created_at?: string
          decision_summary?: string | null
          evidence_note?: string | null
          evidence_url?: string | null
          expires_at?: string | null
          human_owner?: string | null
          id?: string
          issue_summary?: string
          jurisdiction?: string | null
          project_id?: string | null
          recommended_next_step?: string | null
          required_authority_type?: string | null
          review_due_at?: string | null
          risk_level?: string
          status?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "release_gates_command_item_fkey"
            columns: ["workspace_id", "command_item_id"]
            isOneToOne: false
            referencedRelation: "command_items"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "release_gates_project_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "release_gates_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_events: {
        Row: {
          amount_cents: number
          created_at: string
          customer_name: string
          description: string | null
          event_type: string
          id: string
          occurred_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          amount_cents?: number
          created_at?: string
          customer_name: string
          description?: string | null
          event_type?: string
          id?: string
          occurred_at?: string
          workspace_id: string
        }
        Update: {
          amount_cents?: number
          created_at?: string
          customer_name?: string
          description?: string | null
          event_type?: string
          id?: string
          occurred_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_events_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_lanes: {
        Row: {
          delta_pct: number
          id: string
          mrr_cents: number
          name: string
          share_pct: number
          sort_order: number
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          delta_pct?: number
          id?: string
          mrr_cents?: number
          name: string
          share_pct?: number
          sort_order?: number
          updated_at?: string
          workspace_id: string
        }
        Update: {
          delta_pct?: number
          id?: string
          mrr_cents?: number
          name?: string
          share_pct?: number
          sort_order?: number
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_lanes_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      revenue_snapshots: {
        Row: {
          aov_delta_pct: number
          avg_order_value_cents: number
          created_at: string
          id: string
          net_mrr_cents: number
          net_mrr_delta_pct: number
          new_cash_cents: number
          new_cash_delta_pct: number
          refund_delta_pct: number
          refund_rate_pct: number
          snapshot_date: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          aov_delta_pct?: number
          avg_order_value_cents?: number
          created_at?: string
          id?: string
          net_mrr_cents?: number
          net_mrr_delta_pct?: number
          new_cash_cents?: number
          new_cash_delta_pct?: number
          refund_delta_pct?: number
          refund_rate_pct?: number
          snapshot_date?: string
          workspace_id: string
        }
        Update: {
          aov_delta_pct?: number
          avg_order_value_cents?: number
          created_at?: string
          id?: string
          net_mrr_cents?: number
          net_mrr_delta_pct?: number
          new_cash_cents?: number
          new_cash_delta_pct?: number
          refund_delta_pct?: number
          refund_rate_pct?: number
          snapshot_date?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "revenue_snapshots_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      roadblocks: {
        Row: {
          ai_agent: string | null
          authority_required: string | null
          category: string
          created_at: string
          details: string | null
          evidence_note: string | null
          evidence_url: string | null
          human_owner: string | null
          id: string
          impact: string | null
          next_action: string | null
          permanent_fix: string | null
          project_id: string | null
          recurrence_prevention: string | null
          resolved_at: string | null
          severity: string
          status: string
          target_date: string | null
          title: string
          updated_at: string
          workspace_id: string
        }
        ComputedFields: never
        Insert: {
          ai_agent?: string | null
          authority_required?: string | null
          category: string
          created_at?: string
          details?: string | null
          evidence_note?: string | null
          evidence_url?: string | null
          human_owner?: string | null
          id?: string
          impact?: string | null
          next_action?: string | null
          permanent_fix?: string | null
          project_id?: string | null
          recurrence_prevention?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          target_date?: string | null
          title: string
          updated_at?: string
          workspace_id?: string
        }
        Update: {
          ai_agent?: string | null
          authority_required?: string | null
          category?: string
          created_at?: string
          details?: string | null
          evidence_note?: string | null
          evidence_url?: string | null
          human_owner?: string | null
          id?: string
          impact?: string | null
          next_action?: string | null
          permanent_fix?: string | null
          project_id?: string | null
          recurrence_prevention?: string | null
          resolved_at?: string | null
          severity?: string
          status?: string
          target_date?: string | null
          title?: string
          updated_at?: string
          workspace_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "roadblocks_project_fkey"
            columns: ["workspace_id", "project_id"]
            isOneToOne: false
            referencedRelation: "business_projects"
            referencedColumns: ["workspace_id", "id"]
          },
          {
            foreignKeyName: "roadblocks_workspace_id_fkey"
            columns: ["workspace_id"]
            isOneToOne: false
            referencedRelation: "workspaces"
            referencedColumns: ["id"]
          },
        ]
      }
      workspaces: {
        Row: {
          created_at: string
          id: string
          name: string
          owner_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          name?: string
          owner_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          name?: string
          owner_id?: string
          updated_at?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      my_workspace_id: { Args: Record<PropertyKey, never>; Returns: string }
      provision_user_workspace: {
        Args: { user_id: string; workspace_name: string }
        Returns: string
      }
      signup_allowed: { Args: Record<PropertyKey, never>; Returns: boolean }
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

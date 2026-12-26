
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "agent_claims": {
                  Row: {
                    "agent_id": string,"cancel_reason": string | null,"closed_at": string | null,"created_at": string,"created_by": string | null,"expires_at": string,"id": string,"lead_id": string,"note": string | null,"reminded_at": string | null,"status": Database["public"]['Enums']["agent_claim_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"cancel_reason"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at": string,"id"?: string,"lead_id": string,"note"?: string | null,"reminded_at"?: string | null,"status"?: Database["public"]['Enums']["agent_claim_status"],"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"cancel_reason"?: string | null,"closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"expires_at"?: string,"id"?: string,"lead_id"?: string,"note"?: string | null,"reminded_at"?: string | null,"status"?: Database["public"]['Enums']["agent_claim_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_claims_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_claims_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_claims_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_commission_payouts": {
                  Row: {
                    "approved_at": string | null,"approved_by": string | null,"cancel_reason": string | null,"commission_id": string,"created_at": string,"gross": number,"id": string,"net": number,"paid_at": string | null,"paid_by": string | null,"paid_on": string | null,"pph": number,"pph_rate": number,"proof_path": string | null,"ready_at": string | null,"share": number,"stage": Database["public"]['Enums']["commission_stage"],"status": Database["public"]['Enums']["payout_status"],"transfer_ref": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"cancel_reason"?: string | null,"commission_id": string,"created_at"?: string,"gross": number,"id"?: string,"net": number,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"pph": number,"pph_rate": number,"proof_path"?: string | null,"ready_at"?: string | null,"share": number,"stage": Database["public"]['Enums']["commission_stage"],"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "approved_at"?: string | null,"approved_by"?: string | null,"cancel_reason"?: string | null,"commission_id"?: string,"created_at"?: string,"gross"?: number,"id"?: string,"net"?: number,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"pph"?: number,"pph_rate"?: number,"proof_path"?: string | null,"ready_at"?: string | null,"share"?: number,"stage"?: Database["public"]['Enums']["commission_stage"],"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_commission_payouts_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commission_payouts_commission_id_fkey"
      columns: ["commission_id"]
isOneToOne: false
      referencedRelation: "agent_commissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commission_payouts_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_commission_schemes": {
                  Row: {
                    "amount": number | null,"basis": Database["public"]['Enums']["commission_basis"],"booking_share": number,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"note": string | null,"project_id": string | null,"rate": number | null,"unit_type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"basis": Database["public"]['Enums']["commission_basis"],"booking_share"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"project_id"?: string | null,"rate"?: number | null,"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"basis"?: Database["public"]['Enums']["commission_basis"],"booking_share"?: number,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"note"?: string | null,"project_id"?: string | null,"rate"?: number | null,"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_commission_schemes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commission_schemes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commission_schemes_unit_type_id_fkey"
      columns: ["unit_type_id"]
isOneToOne: false
      referencedRelation: "unit_types"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_commissions": {
                  Row: {
                    "agent_id": string,"claim_id": string,"created_at": string,"gross": number | null,"id": string,"lead_id": string,"priced_at": string | null,"priced_by": string | null,"sale_price": number | null,"scheme_id": string | null,"status": Database["public"]['Enums']["commission_status"],"unit_code": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id": string,"claim_id": string,"created_at"?: string,"gross"?: number | null,"id"?: string,"lead_id": string,"priced_at"?: string | null,"priced_by"?: string | null,"sale_price"?: number | null,"scheme_id"?: string | null,"status"?: Database["public"]['Enums']["commission_status"],"unit_code"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string,"claim_id"?: string,"created_at"?: string,"gross"?: number | null,"id"?: string,"lead_id"?: string,"priced_at"?: string | null,"priced_by"?: string | null,"sale_price"?: number | null,"scheme_id"?: string | null,"status"?: Database["public"]['Enums']["commission_status"],"unit_code"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_commissions_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commissions_claim_id_fkey"
      columns: ["claim_id"]
isOneToOne: true
      referencedRelation: "agent_claims"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commissions_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commissions_priced_by_fkey"
      columns: ["priced_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_commissions_scheme_id_fkey"
      columns: ["scheme_id"]
isOneToOne: false
      referencedRelation: "agent_commission_schemes"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_finance": {
                  Row: {
                    "account_name": string | null,"account_number": string | null,"agent_id": string,"bank_name": string | null,"nik": string | null,"npwp": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "account_name"?: string | null,"account_number"?: string | null,"agent_id": string,"bank_name"?: string | null,"nik"?: string | null,"npwp"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "account_name"?: string | null,"account_number"?: string | null,"agent_id"?: string,"bank_name"?: string | null,"nik"?: string | null,"npwp"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_finance_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: true
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agent_finance_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"agent_settings": {
                  Row: {
                    "claim_days": number,"enabled": boolean,"id": boolean,"pph_company_no_npwp_rate": number,"pph_company_rate": number,"pph_individual_no_npwp_rate": number,"pph_individual_rate": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "claim_days"?: number,"enabled"?: boolean,"id"?: boolean,"pph_company_no_npwp_rate"?: number,"pph_company_rate"?: number,"pph_individual_no_npwp_rate"?: number,"pph_individual_rate"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "claim_days"?: number,"enabled"?: boolean,"id"?: boolean,"pph_company_no_npwp_rate"?: number,"pph_company_rate"?: number,"pph_individual_no_npwp_rate"?: number,"pph_individual_rate"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agent_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"agents": {
                  Row: {
                    "address": string | null,"agreement_end": string | null,"agreement_number": string | null,"agreement_path": string | null,"agreement_start": string | null,"code": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"email": string,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["agent_kind"],"name": string,"note": string | null,"office_name": string | null,"phone": string,"updated_at": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"agreement_end"?: string | null,"agreement_number"?: string | null,"agreement_path"?: string | null,"agreement_start"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email": string,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["agent_kind"],"name": string,"note"?: string | null,"office_name"?: string | null,"phone": string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"agreement_end"?: string | null,"agreement_number"?: string | null,"agreement_path"?: string | null,"agreement_start"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email"?: string,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["agent_kind"],"name"?: string,"note"?: string | null,"office_name"?: string | null,"phone"?: string,"updated_at"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "agents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "agents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_files": {
                  Row: {
                    "announcement_id": string,"created_at": string,"id": string,"mime": string,"name": string,"path": string,"size": number,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"created_at"?: string,"id"?: string,"mime": string,"name": string,"path": string,"size": number,"sort_order"?: number
                  }
                  Update: {
                    "announcement_id"?: string,"created_at"?: string,"id"?: string,"mime"?: string,"name"?: string,"path"?: string,"size"?: number,"sort_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_files_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    }
                  ]
                },"announcement_reads": {
                  Row: {
                    "announcement_id": string,"read_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "announcement_id": string,"read_at"?: string,"user_id": string
                  }
                  Update: {
                    "announcement_id"?: string,"read_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcement_reads_announcement_id_fkey"
      columns: ["announcement_id"]
isOneToOne: false
      referencedRelation: "announcements"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcement_reads_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"announcements": {
                  Row: {
                    "audience": Database["public"]['Enums']["announcement_audience"],"body": string,"created_at": string,"created_by": string,"department_ids": (string)[],"id": string,"location_ids": (string)[],"must_read": boolean,"notified_at": string | null,"publish_at": string,"roles": (Database["public"]['Enums']["app_role"])[],"title": string,"updated_at": string,"updated_by": string | null,"withdrawn_at": string | null,"withdrawn_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "audience"?: Database["public"]['Enums']["announcement_audience"],"body": string,"created_at"?: string,"created_by": string,"department_ids"?: (string)[],"id"?: string,"location_ids"?: (string)[],"must_read"?: boolean,"notified_at"?: string | null,"publish_at"?: string,"roles"?: (Database["public"]['Enums']["app_role"])[],"title": string,"updated_at"?: string,"updated_by"?: string | null,"withdrawn_at"?: string | null,"withdrawn_by"?: string | null
                  }
                  Update: {
                    "audience"?: Database["public"]['Enums']["announcement_audience"],"body"?: string,"created_at"?: string,"created_by"?: string,"department_ids"?: (string)[],"id"?: string,"location_ids"?: (string)[],"must_read"?: boolean,"notified_at"?: string | null,"publish_at"?: string,"roles"?: (Database["public"]['Enums']["app_role"])[],"title"?: string,"updated_at"?: string,"updated_by"?: string | null,"withdrawn_at"?: string | null,"withdrawn_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "announcements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "announcements_withdrawn_by_fkey"
      columns: ["withdrawn_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_delegations": {
                  Row: {
                    "created_at": string,"delegate_id": string | null,"ends_on": string,"id": string,"starts_on": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"delegate_id"?: string | null,"ends_on": string,"id"?: string,"starts_on": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"delegate_id"?: string | null,"ends_on"?: string,"id"?: string,"starts_on"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_delegations_delegate_id_fkey"
      columns: ["delegate_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_delegations_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_flow_steps": {
                  Row: {
                    "created_at": string,"created_by": string | null,"doc_type": Database["public"]['Enums']["approval_doc_type"],"id": string,"kind": Database["public"]['Enums']["approval_step_kind"],"label": string,"min_amount": number | null,"position_id": string | null,"step_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"doc_type": Database["public"]['Enums']["approval_doc_type"],"id"?: string,"kind": Database["public"]['Enums']["approval_step_kind"],"label": string,"min_amount"?: number | null,"position_id"?: string | null,"step_order": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"doc_type"?: Database["public"]['Enums']["approval_doc_type"],"id"?: string,"kind"?: Database["public"]['Enums']["approval_step_kind"],"label"?: string,"min_amount"?: number | null,"position_id"?: string | null,"step_order"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_flow_steps_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_flow_steps_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_settings": {
                  Row: {
                    "doc_type": Database["public"]['Enums']["approval_doc_type"],"escalate_hours": number,"reminder_hours": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "doc_type": Database["public"]['Enums']["approval_doc_type"],"escalate_hours"?: number,"reminder_hours"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "doc_type"?: Database["public"]['Enums']["approval_doc_type"],"escalate_hours"?: number,"reminder_hours"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_stamps": {
                  Row: {
                    "content_hash": string,"created_at": string,"credential_id": string | null,"decision": Database["public"]['Enums']["approval_decision"],"doc_id": string,"doc_type": Database["public"]['Enums']["approval_doc_type"],"id": string,"lat": number | null,"lng": number | null,"method": Database["public"]['Enums']["signature_method"],"note": string | null,"signed_at": string,"signer_id": string,"signer_name": string,"signer_role": Database["public"]['Enums']["app_role"],"subject_user_id": string | null,"user_agent": string | null,"verify_code": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content_hash": string,"created_at"?: string,"credential_id"?: string | null,"decision": Database["public"]['Enums']["approval_decision"],"doc_id": string,"doc_type": Database["public"]['Enums']["approval_doc_type"],"id"?: string,"lat"?: number | null,"lng"?: number | null,"method"?: Database["public"]['Enums']["signature_method"],"note"?: string | null,"signed_at"?: string,"signer_id": string,"signer_name": string,"signer_role": Database["public"]['Enums']["app_role"],"subject_user_id"?: string | null,"user_agent"?: string | null,"verify_code": string
                  }
                  Update: {
                    "content_hash"?: string,"created_at"?: string,"credential_id"?: string | null,"decision"?: Database["public"]['Enums']["approval_decision"],"doc_id"?: string,"doc_type"?: Database["public"]['Enums']["approval_doc_type"],"id"?: string,"lat"?: number | null,"lng"?: number | null,"method"?: Database["public"]['Enums']["signature_method"],"note"?: string | null,"signed_at"?: string,"signer_id"?: string,"signer_name"?: string,"signer_role"?: Database["public"]['Enums']["app_role"],"subject_user_id"?: string | null,"user_agent"?: string | null,"verify_code"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_stamps_signer_id_fkey"
      columns: ["signer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_stamps_subject_user_id_fkey"
      columns: ["subject_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"approval_tasks": {
                  Row: {
                    "acted_at": string | null,"acted_by": string | null,"assignee_ids": (string)[],"created_at": string,"doc_id": string,"doc_type": Database["public"]['Enums']["approval_doc_type"],"due_at": string | null,"id": string,"label": string,"note": string | null,"position_id": string | null,"reminded_at": string | null,"requester_id": string,"stamp_id": string | null,"status": Database["public"]['Enums']["approval_task_status"],"step_order": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"assignee_ids"?: (string)[],"created_at"?: string,"doc_id": string,"doc_type": Database["public"]['Enums']["approval_doc_type"],"due_at"?: string | null,"id"?: string,"label": string,"note"?: string | null,"position_id"?: string | null,"reminded_at"?: string | null,"requester_id": string,"stamp_id"?: string | null,"status"?: Database["public"]['Enums']["approval_task_status"],"step_order"?: number | null
                  }
                  Update: {
                    "acted_at"?: string | null,"acted_by"?: string | null,"assignee_ids"?: (string)[],"created_at"?: string,"doc_id"?: string,"doc_type"?: Database["public"]['Enums']["approval_doc_type"],"due_at"?: string | null,"id"?: string,"label"?: string,"note"?: string | null,"position_id"?: string | null,"reminded_at"?: string | null,"requester_id"?: string,"stamp_id"?: string | null,"status"?: Database["public"]['Enums']["approval_task_status"],"step_order"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "approval_tasks_acted_by_fkey"
      columns: ["acted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_tasks_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_tasks_requester_id_fkey"
      columns: ["requester_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "approval_tasks_stamp_id_fkey"
      columns: ["stamp_id"]
isOneToOne: false
      referencedRelation: "approval_stamps"
      referencedColumns: ["id"]
    }
                  ]
                },"asset_assignments": {
                  Row: {
                    "acknowledged_at": string | null,"asset_id": string,"condition_in": Database["public"]['Enums']["asset_condition"] | null,"condition_out": Database["public"]['Enums']["asset_condition"],"created_at": string,"handed_at": string,"handed_by": string | null,"id": string,"note_in": string | null,"note_out": string | null,"number": string,"received_by": string | null,"returned_at": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"asset_id": string,"condition_in"?: Database["public"]['Enums']["asset_condition"] | null,"condition_out": Database["public"]['Enums']["asset_condition"],"created_at"?: string,"handed_at"?: string,"handed_by"?: string | null,"id"?: string,"note_in"?: string | null,"note_out"?: string | null,"number": string,"received_by"?: string | null,"returned_at"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"asset_id"?: string,"condition_in"?: Database["public"]['Enums']["asset_condition"] | null,"condition_out"?: Database["public"]['Enums']["asset_condition"],"created_at"?: string,"handed_at"?: string,"handed_by"?: string | null,"id"?: string,"note_in"?: string | null,"note_out"?: string | null,"number"?: string,"received_by"?: string | null,"returned_at"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "asset_assignments_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "asset_register"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_asset_id_fkey"
      columns: ["asset_id"]
isOneToOne: false
      referencedRelation: "assets"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_handed_by_fkey"
      columns: ["handed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_received_by_fkey"
      columns: ["received_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "asset_assignments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"assets": {
                  Row: {
                    "brand": string | null,"category": Database["public"]['Enums']["asset_category"],"code": string,"condition": Database["public"]['Enums']["asset_condition"],"created_at": string,"created_by": string | null,"deleted_at": string | null,"disposal_kind": Database["public"]['Enums']["asset_disposal"] | null,"disposal_note": string | null,"disposal_value": number | null,"disposed_on": string | null,"id": string,"location": string | null,"model": string | null,"name": string,"notes": string | null,"photo_path": string | null,"plate_number": string | null,"purchase_date": string,"purchase_price": number,"residual_value": number,"serial_number": string | null,"status": Database["public"]['Enums']["asset_status"],"updated_at": string,"updated_by": string | null,"useful_life_months": number
                  }
                  ComputedFields: never
                  Insert: {
                    "brand"?: string | null,"category": Database["public"]['Enums']["asset_category"],"code": string,"condition"?: Database["public"]['Enums']["asset_condition"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"disposal_kind"?: Database["public"]['Enums']["asset_disposal"] | null,"disposal_note"?: string | null,"disposal_value"?: number | null,"disposed_on"?: string | null,"id"?: string,"location"?: string | null,"model"?: string | null,"name": string,"notes"?: string | null,"photo_path"?: string | null,"plate_number"?: string | null,"purchase_date": string,"purchase_price": number,"residual_value"?: number,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"updated_at"?: string,"updated_by"?: string | null,"useful_life_months": number
                  }
                  Update: {
                    "brand"?: string | null,"category"?: Database["public"]['Enums']["asset_category"],"code"?: string,"condition"?: Database["public"]['Enums']["asset_condition"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"disposal_kind"?: Database["public"]['Enums']["asset_disposal"] | null,"disposal_note"?: string | null,"disposal_value"?: number | null,"disposed_on"?: string | null,"id"?: string,"location"?: string | null,"model"?: string | null,"name"?: string,"notes"?: string | null,"photo_path"?: string | null,"plate_number"?: string | null,"purchase_date"?: string,"purchase_price"?: number,"residual_value"?: number,"serial_number"?: string | null,"status"?: Database["public"]['Enums']["asset_status"],"updated_at"?: string,"updated_by"?: string | null,"useful_life_months"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "assets_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_corrections": {
                  Row: {
                    "clock_out_at": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"reason": string,"record_id": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clock_out_at": string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"reason": string,"record_id": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string,"user_id": string,"work_date": string
                  }
                  Update: {
                    "clock_out_at"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"reason"?: string,"record_id"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_corrections_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_corrections_record_id_fkey"
      columns: ["record_id"]
isOneToOne: false
      referencedRelation: "attendance_records"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_corrections_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_exceptions": {
                  Row: {
                    "accuracy_m": number | null,"cause": string,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"kind": Database["public"]['Enums']["attendance_kind"],"lat": number,"lng": number,"nearest_distance_m": number | null,"nearest_location_id": string | null,"photo_path": string,"reason": string,"requested_at": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accuracy_m"?: number | null,"cause"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["attendance_kind"],"lat": number,"lng": number,"nearest_distance_m"?: number | null,"nearest_location_id"?: string | null,"photo_path": string,"reason": string,"requested_at"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string,"user_id": string,"work_date": string
                  }
                  Update: {
                    "accuracy_m"?: number | null,"cause"?: string,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["attendance_kind"],"lat"?: number,"lng"?: number,"nearest_distance_m"?: number | null,"nearest_location_id"?: string | null,"photo_path"?: string,"reason"?: string,"requested_at"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_exceptions_nearest_location_id_fkey"
      columns: ["nearest_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_exceptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_records": {
                  Row: {
                    "clock_in_accuracy_m": number | null,"clock_in_area": string | null,"clock_in_at": string,"clock_in_client_id": string | null,"clock_in_delayed": boolean,"clock_in_distance_m": number | null,"clock_in_exception_id": string | null,"clock_in_face_score": number | null,"clock_in_flexible": boolean,"clock_in_lat": number,"clock_in_liveness": Database["public"]['Enums']["attendance_liveness"] | null,"clock_in_lng": number,"clock_in_location_id": string | null,"clock_in_photo_path": string,"clock_out_accuracy_m": number | null,"clock_out_area": string | null,"clock_out_at": string | null,"clock_out_client_id": string | null,"clock_out_correction_id": string | null,"clock_out_delayed": boolean,"clock_out_distance_m": number | null,"clock_out_exception_id": string | null,"clock_out_face_score": number | null,"clock_out_flexible": boolean,"clock_out_lat": number | null,"clock_out_liveness": Database["public"]['Enums']["attendance_liveness"] | null,"clock_out_lng": number | null,"clock_out_location_id": string | null,"clock_out_photo_path": string | null,"clock_out_reminded_at": string | null,"created_at": string,"early_minutes": number,"forgot_clock_out": boolean,"id": string,"late_minutes": number,"updated_at": string,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "clock_in_accuracy_m"?: number | null,"clock_in_area"?: string | null,"clock_in_at": string,"clock_in_client_id"?: string | null,"clock_in_delayed"?: boolean,"clock_in_distance_m"?: number | null,"clock_in_exception_id"?: string | null,"clock_in_face_score"?: number | null,"clock_in_flexible"?: boolean,"clock_in_lat": number,"clock_in_liveness"?: Database["public"]['Enums']["attendance_liveness"] | null,"clock_in_lng": number,"clock_in_location_id"?: string | null,"clock_in_photo_path": string,"clock_out_accuracy_m"?: number | null,"clock_out_area"?: string | null,"clock_out_at"?: string | null,"clock_out_client_id"?: string | null,"clock_out_correction_id"?: string | null,"clock_out_delayed"?: boolean,"clock_out_distance_m"?: number | null,"clock_out_exception_id"?: string | null,"clock_out_face_score"?: number | null,"clock_out_flexible"?: boolean,"clock_out_lat"?: number | null,"clock_out_liveness"?: Database["public"]['Enums']["attendance_liveness"] | null,"clock_out_lng"?: number | null,"clock_out_location_id"?: string | null,"clock_out_photo_path"?: string | null,"clock_out_reminded_at"?: string | null,"created_at"?: string,"early_minutes"?: number,"forgot_clock_out"?: boolean,"id"?: string,"late_minutes"?: number,"updated_at"?: string,"user_id": string,"work_date": string
                  }
                  Update: {
                    "clock_in_accuracy_m"?: number | null,"clock_in_area"?: string | null,"clock_in_at"?: string,"clock_in_client_id"?: string | null,"clock_in_delayed"?: boolean,"clock_in_distance_m"?: number | null,"clock_in_exception_id"?: string | null,"clock_in_face_score"?: number | null,"clock_in_flexible"?: boolean,"clock_in_lat"?: number,"clock_in_liveness"?: Database["public"]['Enums']["attendance_liveness"] | null,"clock_in_lng"?: number,"clock_in_location_id"?: string | null,"clock_in_photo_path"?: string,"clock_out_accuracy_m"?: number | null,"clock_out_area"?: string | null,"clock_out_at"?: string | null,"clock_out_client_id"?: string | null,"clock_out_correction_id"?: string | null,"clock_out_delayed"?: boolean,"clock_out_distance_m"?: number | null,"clock_out_exception_id"?: string | null,"clock_out_face_score"?: number | null,"clock_out_flexible"?: boolean,"clock_out_lat"?: number | null,"clock_out_liveness"?: Database["public"]['Enums']["attendance_liveness"] | null,"clock_out_lng"?: number | null,"clock_out_location_id"?: string | null,"clock_out_photo_path"?: string | null,"clock_out_reminded_at"?: string | null,"created_at"?: string,"early_minutes"?: number,"forgot_clock_out"?: boolean,"id"?: string,"late_minutes"?: number,"updated_at"?: string,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_records_clock_in_location_id_fkey"
      columns: ["clock_in_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_records_clock_out_location_id_fkey"
      columns: ["clock_out_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_records_correction_fk"
      columns: ["clock_out_correction_id"]
isOneToOne: false
      referencedRelation: "attendance_corrections"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_records_in_exception"
      columns: ["clock_in_exception_id"]
isOneToOne: false
      referencedRelation: "attendance_exceptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_records_out_exception"
      columns: ["clock_out_exception_id"]
isOneToOne: false
      referencedRelation: "attendance_exceptions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_records_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"attendance_user_settings": {
                  Row: {
                    "flexible_location": boolean,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "flexible_location"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "flexible_location"?: boolean,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "attendance_user_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "attendance_user_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id": string | null,"at": string,"id": number,"new_data": Json | null,"old_data": Json | null,"row_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: Database["public"]['Enums']["audit_action"],"actor_id"?: string | null,"at"?: string,"id"?: never,"new_data"?: Json | null,"old_data"?: Json | null,"row_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"banners": {
                  Row: {
                    "alt": string,"content_status": Database["public"]['Enums']["content_status"],"created_at": string,"created_by": string | null,"cta_href": string | null,"cta_label": string | null,"deleted_at": string | null,"ends_at": string | null,"id": string,"image_path": string,"mobile_image_path": string | null,"sort_order": number,"starts_at": string | null,"subtitle": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"cta_href"?: string | null,"cta_label"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"image_path": string,"mobile_image_path"?: string | null,"sort_order"?: number,"starts_at"?: string | null,"subtitle"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "alt"?: string,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"cta_href"?: string | null,"cta_label"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"image_path"?: string,"mobile_image_path"?: string | null,"sort_order"?: number,"starts_at"?: string | null,"subtitle"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"bpjs_rates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"effective_from": string,"employee_percent": number,"employer_percent": number,"id": string,"note": string | null,"program": Database["public"]['Enums']["bpjs_program"],"wage_cap": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from": string,"employee_percent": number,"employer_percent": number,"id"?: string,"note"?: string | null,"program": Database["public"]['Enums']["bpjs_program"],"wage_cap"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"employee_percent"?: number,"employer_percent"?: number,"id"?: string,"note"?: string | null,"program"?: Database["public"]['Enums']["bpjs_program"],"wage_cap"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "bpjs_rates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"buyer_transfer_requests": {
                  Row: {
                    "address": string,"birth_date": string | null,"birth_place": string | null,"created_at": string,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"email": string | null,"fee_amount": number,"fee_proof_path": string | null,"full_name": string,"id": string,"nik": string,"occupation": string | null,"old_buyer": NonNullable<Json>,"old_documents": Json | null,"phone": string,"reason": string,"requested_by": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"birth_date"?: string | null,"birth_place"?: string | null,"created_at"?: string,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"email"?: string | null,"fee_amount"?: number,"fee_proof_path"?: string | null,"full_name": string,"id"?: string,"nik": string,"occupation"?: string | null,"old_buyer": NonNullable<Json>,"old_documents"?: Json | null,"phone": string,"reason": string,"requested_by": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "address"?: string,"birth_date"?: string | null,"birth_place"?: string | null,"created_at"?: string,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"email"?: string | null,"fee_amount"?: number,"fee_proof_path"?: string | null,"full_name"?: string,"id"?: string,"nik"?: string,"occupation"?: string | null,"old_buyer"?: NonNullable<Json>,"old_documents"?: Json | null,"phone"?: string,"reason"?: string,"requested_by"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "buyer_transfer_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "buyer_transfer_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "buyer_transfer_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"cancellation_requests": {
                  Row: {
                    "created_at": string,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"forfeit": number,"id": string,"paid_total": number,"penalty": number,"reason": string,"refund_amount": number,"refund_paid_by": string | null,"refund_paid_on": string | null,"refund_proof_path": string | null,"requested_by": string,"stage": Database["public"]['Enums']["deal_status"],"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"forfeit": number,"id"?: string,"paid_total": number,"penalty": number,"reason": string,"refund_amount": number,"refund_paid_by"?: string | null,"refund_paid_on"?: string | null,"refund_proof_path"?: string | null,"requested_by": string,"stage": Database["public"]['Enums']["deal_status"],"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"forfeit"?: number,"id"?: string,"paid_total"?: number,"penalty"?: number,"reason"?: string,"refund_amount"?: number,"refund_paid_by"?: string | null,"refund_paid_on"?: string | null,"refund_proof_path"?: string | null,"requested_by"?: string,"stage"?: Database["public"]['Enums']["deal_status"],"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "cancellation_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cancellation_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cancellation_requests_refund_paid_by_fkey"
      columns: ["refund_paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "cancellation_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"careers": {
                  Row: {
                    "closes_on": string | null,"content_status": Database["public"]['Enums']["content_status"],"created_at": string,"created_by": string | null,"deleted_at": string | null,"department": string | null,"description": NonNullable<Json>,"employment_type": string | null,"id": string,"level": Database["public"]['Enums']["career_level"] | null,"location": string | null,"requirements": NonNullable<Json>,"slug": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closes_on"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"department"?: string | null,"description"?: NonNullable<Json>,"employment_type"?: string | null,"id"?: string,"level"?: Database["public"]['Enums']["career_level"] | null,"location"?: string | null,"requirements"?: NonNullable<Json>,"slug": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "closes_on"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"department"?: string | null,"description"?: NonNullable<Json>,"employment_type"?: string | null,"id"?: string,"level"?: Database["public"]['Enums']["career_level"] | null,"location"?: string | null,"requirements"?: NonNullable<Json>,"slug"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"certificate_types": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"id": string,"issuer": string | null,"name": string,"updated_at": string,"valid_months": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"issuer"?: string | null,"name": string,"updated_at"?: string,"valid_months"?: number | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"id"?: string,"issuer"?: string | null,"name"?: string,"updated_at"?: string,"valid_months"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "certificate_types_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_messages": {
                  Row: {
                    "client_id": string | null,"content": string,"created_at": string,"id": string,"input_tokens": number | null,"output_tokens": number | null,"role": string,"sender_id": string | null,"session_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "client_id"?: string | null,"content": string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"role": string,"sender_id"?: string | null,"session_id": string
                  }
                  Update: {
                    "client_id"?: string | null,"content"?: string,"created_at"?: string,"id"?: string,"input_tokens"?: number | null,"output_tokens"?: number | null,"role"?: string,"sender_id"?: string | null,"session_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_messages_sender_id_fkey"
      columns: ["sender_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_messages_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "chat_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_sessions": {
                  Row: {
                    "agent_id": string | null,"created_at": string,"handoff_summary": string | null,"id": string,"ip_hash": string,"last_message_at": string,"lead_id": string | null,"message_count": number,"page_path": string | null,"status": string,"taken_at": string | null,"updated_at": string,"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id"?: string | null,"created_at"?: string,"handoff_summary"?: string | null,"id": string,"ip_hash": string,"last_message_at"?: string,"lead_id"?: string | null,"message_count"?: number,"page_path"?: string | null,"status"?: string,"taken_at"?: string | null,"updated_at"?: string,"user_agent"?: string | null
                  }
                  Update: {
                    "agent_id"?: string | null,"created_at"?: string,"handoff_summary"?: string | null,"id"?: string,"ip_hash"?: string,"last_message_at"?: string,"lead_id"?: string | null,"message_count"?: number,"page_path"?: string | null,"status"?: string,"taken_at"?: string | null,"updated_at"?: string,"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "chat_sessions_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "chat_sessions_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"chat_usage_daily": {
                  Row: {
                    "input_tokens": number,"output_tokens": number,"requests": number,"updated_at": string,"usage_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "input_tokens"?: number,"output_tokens"?: number,"requests"?: number,"updated_at"?: string,"usage_date": string
                  }
                  Update: {
                    "input_tokens"?: number,"output_tokens"?: number,"requests"?: number,"updated_at"?: string,"usage_date"?: string
                  }
                  Relationships: [
                    
                  ]
                },"competency_templates": {
                  Row: {
                    "id": string,"items": NonNullable<Json>,"position_id": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"items": NonNullable<Json>,"position_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: string,"items"?: NonNullable<Json>,"position_id"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "competency_templates_position_id_fkey"
      columns: ["position_id"]
isOneToOne: true
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competency_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"construction_updates": {
                  Row: {
                    "body": string | null,"content_status": Database["public"]['Enums']["content_status"],"cover_alt": string | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"photo_ids": (string)[],"project_id": string,"published_at": string | null,"source_report_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"photo_ids"?: (string)[],"project_id": string,"published_at"?: string | null,"source_report_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"photo_ids"?: (string)[],"project_id"?: string,"published_at"?: string | null,"source_report_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "construction_updates_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"consumer_analyses": {
                  Row: {
                    "address": string | null,"birth_date": string | null,"conclusion": string,"created_at": string,"current_ratio": number,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"dependents": number,"dp_capacity": number,"employer": string | null,"employment_type": string,"existing_installments": number,"full_name": string,"id": string,"job_title": string | null,"kpr_installment": number,"kpr_rate_percent": number,"kpr_ratio": number,"kpr_tenor_years": number,"lead_id": string,"living_cost": number,"marital_status": string,"max_installment": number,"max_ratio": number,"monthly_income": number,"nik": string | null,"number": string,"other_income": number,"price": number,"reasons": (string)[],"recommendation": string,"requested_by": string,"spouse_income": number,"status": Database["public"]['Enums']["request_status"],"total_income": number,"unit_id": string | null,"updated_at": string,"work_years": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"birth_date"?: string | null,"conclusion": string,"created_at"?: string,"current_ratio": number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"dependents"?: number,"dp_capacity"?: number,"employer"?: string | null,"employment_type": string,"existing_installments"?: number,"full_name": string,"id"?: string,"job_title"?: string | null,"kpr_installment": number,"kpr_rate_percent": number,"kpr_ratio": number,"kpr_tenor_years": number,"lead_id": string,"living_cost"?: number,"marital_status": string,"max_installment": number,"max_ratio": number,"monthly_income": number,"nik"?: string | null,"number": string,"other_income"?: number,"price": number,"reasons"?: (string)[],"recommendation": string,"requested_by": string,"spouse_income"?: number,"status"?: Database["public"]['Enums']["request_status"],"total_income": number,"unit_id"?: string | null,"updated_at"?: string,"work_years"?: number | null
                  }
                  Update: {
                    "address"?: string | null,"birth_date"?: string | null,"conclusion"?: string,"created_at"?: string,"current_ratio"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"dependents"?: number,"dp_capacity"?: number,"employer"?: string | null,"employment_type"?: string,"existing_installments"?: number,"full_name"?: string,"id"?: string,"job_title"?: string | null,"kpr_installment"?: number,"kpr_rate_percent"?: number,"kpr_ratio"?: number,"kpr_tenor_years"?: number,"lead_id"?: string,"living_cost"?: number,"marital_status"?: string,"max_installment"?: number,"max_ratio"?: number,"monthly_income"?: number,"nik"?: string | null,"number"?: string,"other_income"?: number,"price"?: number,"reasons"?: (string)[],"recommendation"?: string,"requested_by"?: string,"spouse_income"?: number,"status"?: Database["public"]['Enums']["request_status"],"total_income"?: number,"unit_id"?: string | null,"updated_at"?: string,"work_years"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "consumer_analyses_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consumer_analyses_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consumer_analyses_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "consumer_analyses_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_marketing_settings": {
                  Row: {
                    "accepts_leads": boolean,"daily_quota": number | null,"updated_at": string,"updated_by": string | null,"user_id": string,"weight": number
                  }
                  ComputedFields: never
                  Insert: {
                    "accepts_leads"?: boolean,"daily_quota"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"weight"?: number
                  }
                  Update: {
                    "accepts_leads"?: boolean,"daily_quota"?: number | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"weight"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_marketing_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "crm_marketing_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"crm_settings": {
                  Row: {
                    "id": boolean,"sla_minutes": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"sla_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "id"?: boolean,"sla_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "crm_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_documents": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"kind": Database["public"]['Enums']["customer_document_kind"],"lead_id": string,"mime_type": string,"note": string | null,"path": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"size_bytes": number,"status": Database["public"]['Enums']["customer_document_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["customer_document_kind"],"lead_id": string,"mime_type": string,"note"?: string | null,"path": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"size_bytes": number,"status"?: Database["public"]['Enums']["customer_document_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["customer_document_kind"],"lead_id"?: string,"mime_type"?: string,"note"?: string | null,"path"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"size_bytes"?: number,"status"?: Database["public"]['Enums']["customer_document_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_documents_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_documents_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"customer_payments": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"deal_id": string,"id": string,"paid_on": string,"proof_path": string | null,"reject_reason": string | null,"schedule_id": string,"status": Database["public"]['Enums']["customer_payment_status"],"updated_at": string,"verified_at": string | null,"verified_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"deal_id": string,"id"?: string,"paid_on": string,"proof_path"?: string | null,"reject_reason"?: string | null,"schedule_id": string,"status"?: Database["public"]['Enums']["customer_payment_status"],"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"deal_id"?: string,"id"?: string,"paid_on"?: string,"proof_path"?: string | null,"reject_reason"?: string | null,"schedule_id"?: string,"status"?: Database["public"]['Enums']["customer_payment_status"],"updated_at"?: string,"verified_at"?: string | null,"verified_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "customer_payments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_payments_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_payments_schedule_id_fkey"
      columns: ["schedule_id"]
isOneToOne: false
      referencedRelation: "payment_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "customer_payments_verified_by_fkey"
      columns: ["verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"deal_buyers": {
                  Row: {
                    "address": string,"birth_date": string | null,"birth_place": string | null,"deal_id": string,"email": string | null,"full_name": string,"nik": string,"occupation": string | null,"phone": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address": string,"birth_date"?: string | null,"birth_place"?: string | null,"deal_id": string,"email"?: string | null,"full_name": string,"nik": string,"occupation"?: string | null,"phone": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "address"?: string,"birth_date"?: string | null,"birth_place"?: string | null,"deal_id"?: string,"email"?: string | null,"full_name"?: string,"nik"?: string,"occupation"?: string | null,"phone"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "deal_buyers_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: true
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deal_buyers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"deals": {
                  Row: {
                    "ajb_date": string | null,"ajb_number": string | null,"ajb_path": string | null,"akad_date": string | null,"akad_recorded_at": string | null,"akad_recorded_by": string | null,"bast_keys": number | null,"bast_meter_electric": string | null,"bast_meter_water": string | null,"bast_note": string | null,"bast_number": string | null,"bast_signed_path": string | null,"booking_due_at": string,"booking_fee": number,"booking_fee_status": Database["public"]['Enums']["booking_fee_status"],"booking_paid_on": string | null,"booking_proof_path": string | null,"booking_reject_reason": string | null,"booking_verified_at": string | null,"booking_verified_by": string | null,"cancel_reason": string | null,"cancelled_at": string | null,"code": string,"created_at": string,"created_by": string | null,"discount": number,"final_price": number,"handover_date": string | null,"handover_recorded_at": string | null,"handover_recorded_by": string | null,"id": string,"lead_id": string,"list_price": number,"marketing_id": string | null,"note": string | null,"payment_method": Database["public"]['Enums']["payment_method"],"ppat_name": string | null,"ppjb_approved_at": string | null,"ppjb_meterai_serial": string | null,"ppjb_number": string | null,"ppjb_signed_at": string | null,"ppjb_signed_by": string | null,"ppjb_signed_path": string | null,"ppjb_status": Database["public"]['Enums']["spr_status"],"project_id": string,"spr_approved_at": string | null,"spr_meterai_serial": string | null,"spr_number": string | null,"spr_signed_at": string | null,"spr_signed_by": string | null,"spr_signed_path": string | null,"spr_status": Database["public"]['Enums']["spr_status"],"status": Database["public"]['Enums']["deal_status"],"unit_id": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ajb_date"?: string | null,"ajb_number"?: string | null,"ajb_path"?: string | null,"akad_date"?: string | null,"akad_recorded_at"?: string | null,"akad_recorded_by"?: string | null,"bast_keys"?: number | null,"bast_meter_electric"?: string | null,"bast_meter_water"?: string | null,"bast_note"?: string | null,"bast_number"?: string | null,"bast_signed_path"?: string | null,"booking_due_at": string,"booking_fee": number,"booking_fee_status"?: Database["public"]['Enums']["booking_fee_status"],"booking_paid_on"?: string | null,"booking_proof_path"?: string | null,"booking_reject_reason"?: string | null,"booking_verified_at"?: string | null,"booking_verified_by"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"final_price": number,"handover_date"?: string | null,"handover_recorded_at"?: string | null,"handover_recorded_by"?: string | null,"id"?: string,"lead_id": string,"list_price": number,"marketing_id"?: string | null,"note"?: string | null,"payment_method": Database["public"]['Enums']["payment_method"],"ppat_name"?: string | null,"ppjb_approved_at"?: string | null,"ppjb_meterai_serial"?: string | null,"ppjb_number"?: string | null,"ppjb_signed_at"?: string | null,"ppjb_signed_by"?: string | null,"ppjb_signed_path"?: string | null,"ppjb_status"?: Database["public"]['Enums']["spr_status"],"project_id": string,"spr_approved_at"?: string | null,"spr_meterai_serial"?: string | null,"spr_number"?: string | null,"spr_signed_at"?: string | null,"spr_signed_by"?: string | null,"spr_signed_path"?: string | null,"spr_status"?: Database["public"]['Enums']["spr_status"],"status"?: Database["public"]['Enums']["deal_status"],"unit_id": string,"updated_at"?: string
                  }
                  Update: {
                    "ajb_date"?: string | null,"ajb_number"?: string | null,"ajb_path"?: string | null,"akad_date"?: string | null,"akad_recorded_at"?: string | null,"akad_recorded_by"?: string | null,"bast_keys"?: number | null,"bast_meter_electric"?: string | null,"bast_meter_water"?: string | null,"bast_note"?: string | null,"bast_number"?: string | null,"bast_signed_path"?: string | null,"booking_due_at"?: string,"booking_fee"?: number,"booking_fee_status"?: Database["public"]['Enums']["booking_fee_status"],"booking_paid_on"?: string | null,"booking_proof_path"?: string | null,"booking_reject_reason"?: string | null,"booking_verified_at"?: string | null,"booking_verified_by"?: string | null,"cancel_reason"?: string | null,"cancelled_at"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"final_price"?: number,"handover_date"?: string | null,"handover_recorded_at"?: string | null,"handover_recorded_by"?: string | null,"id"?: string,"lead_id"?: string,"list_price"?: number,"marketing_id"?: string | null,"note"?: string | null,"payment_method"?: Database["public"]['Enums']["payment_method"],"ppat_name"?: string | null,"ppjb_approved_at"?: string | null,"ppjb_meterai_serial"?: string | null,"ppjb_number"?: string | null,"ppjb_signed_at"?: string | null,"ppjb_signed_by"?: string | null,"ppjb_signed_path"?: string | null,"ppjb_status"?: Database["public"]['Enums']["spr_status"],"project_id"?: string,"spr_approved_at"?: string | null,"spr_meterai_serial"?: string | null,"spr_number"?: string | null,"spr_signed_at"?: string | null,"spr_signed_by"?: string | null,"spr_signed_path"?: string | null,"spr_status"?: Database["public"]['Enums']["spr_status"],"status"?: Database["public"]['Enums']["deal_status"],"unit_id"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "deals_akad_recorded_by_fkey"
      columns: ["akad_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_booking_verified_by_fkey"
      columns: ["booking_verified_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_handover_recorded_by_fkey"
      columns: ["handover_recorded_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_marketing_id_fkey"
      columns: ["marketing_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_ppjb_signed_by_fkey"
      columns: ["ppjb_signed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_spr_signed_by_fkey"
      columns: ["spr_signed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "deals_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"departments": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"name": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"name": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"name"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"discount_requests": {
                  Row: {
                    "amount": number,"auto_approved": boolean,"created_at": string,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"promo_id": string | null,"reason": string | null,"requested_by": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"auto_approved"?: boolean,"created_at"?: string,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"promo_id"?: string | null,"reason"?: string | null,"requested_by": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"auto_approved"?: boolean,"created_at"?: string,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"promo_id"?: string | null,"reason"?: string | null,"requested_by"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "discount_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_requests_promo_id_fkey"
      columns: ["promo_id"]
isOneToOne: false
      referencedRelation: "sales_promos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "discount_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_documents": {
                  Row: {
                    "certificate_type_id": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"document_number": string | null,"expires_on": string | null,"id": string,"issued_on": string | null,"kind": Database["public"]['Enums']["employee_document_kind"],"mime_type": string,"note": string | null,"path": string,"size_bytes": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_type_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"document_number"?: string | null,"expires_on"?: string | null,"id"?: string,"issued_on"?: string | null,"kind": Database["public"]['Enums']["employee_document_kind"],"mime_type": string,"note"?: string | null,"path": string,"size_bytes": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "certificate_type_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"document_number"?: string | null,"expires_on"?: string | null,"id"?: string,"issued_on"?: string | null,"kind"?: Database["public"]['Enums']["employee_document_kind"],"mime_type"?: string,"note"?: string | null,"path"?: string,"size_bytes"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_documents_certificate_type_id_fkey"
      columns: ["certificate_type_id"]
isOneToOne: false
      referencedRelation: "certificate_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_documents_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_family": {
                  Row: {
                    "birth_date": string | null,"created_at": string,"created_by": string | null,"full_name": string,"id": string,"is_dependent": boolean,"relation": Database["public"]['Enums']["family_relation"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "birth_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name": string,"id"?: string,"is_dependent"?: boolean,"relation": Database["public"]['Enums']["family_relation"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "birth_date"?: string | null,"created_at"?: string,"created_by"?: string | null,"full_name"?: string,"id"?: string,"is_dependent"?: boolean,"relation"?: Database["public"]['Enums']["family_relation"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_family_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_family_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_loans": {
                  Row: {
                    "amount": number,"close_note": string | null,"closed_at": string | null,"closed_by": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"installment": number,"number": string,"purpose": string,"requested_by": string,"start_month": string,"status": Database["public"]['Enums']["employee_loan_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"close_note"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"installment": number,"number": string,"purpose": string,"requested_by": string,"start_month": string,"status"?: Database["public"]['Enums']["employee_loan_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"close_note"?: string | null,"closed_at"?: string | null,"closed_by"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"installment"?: number,"number"?: string,"purpose"?: string,"requested_by"?: string,"start_month"?: string,"status"?: Database["public"]['Enums']["employee_loan_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_loans_closed_by_fkey"
      columns: ["closed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_loans_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_loans_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_loans_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_personal": {
                  Row: {
                    "address": string | null,"birth_date": string | null,"birth_place": string | null,"domicile_address": string | null,"education_institution": string | null,"education_level": Database["public"]['Enums']["education_level"] | null,"education_major": string | null,"emergency_name": string | null,"emergency_phone": string | null,"emergency_relation": string | null,"gender": Database["public"]['Enums']["gender_kind"] | null,"graduation_year": number | null,"marital_status": Database["public"]['Enums']["marital_status"] | null,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"birth_date"?: string | null,"birth_place"?: string | null,"domicile_address"?: string | null,"education_institution"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"education_major"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_relation"?: string | null,"gender"?: Database["public"]['Enums']["gender_kind"] | null,"graduation_year"?: number | null,"marital_status"?: Database["public"]['Enums']["marital_status"] | null,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "address"?: string | null,"birth_date"?: string | null,"birth_place"?: string | null,"domicile_address"?: string | null,"education_institution"?: string | null,"education_level"?: Database["public"]['Enums']["education_level"] | null,"education_major"?: string | null,"emergency_name"?: string | null,"emergency_phone"?: string | null,"emergency_relation"?: string | null,"gender"?: Database["public"]['Enums']["gender_kind"] | null,"graduation_year"?: number | null,"marital_status"?: Database["public"]['Enums']["marital_status"] | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_personal_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_personal_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_profiles": {
                  Row: {
                    "card_issued_at": string,"card_token": string,"created_at": string,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on": string | null,"joined_on": string,"manager_id": string | null,"nip": string,"rfid_uid": string | null,"updated_at": string,"updated_by": string | null,"user_id": string,"work_location_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "card_issued_at"?: string,"card_token"?: string,"created_at"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"joined_on"?: string,"manager_id"?: string | null,"nip"?: string,"rfid_uid"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id": string,"work_location_id"?: string | null
                  }
                  Update: {
                    "card_issued_at"?: string,"card_token"?: string,"created_at"?: string,"employment_status"?: Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"joined_on"?: string,"manager_id"?: string | null,"nip"?: string,"rfid_uid"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string,"work_location_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_profiles_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_profiles_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_profiles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_profiles_work_location_id_fkey"
      columns: ["work_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_sensitive": {
                  Row: {
                    "bank_account_name": string | null,"bank_account_number": string | null,"bank_name": string | null,"bpjs_kesehatan": string | null,"bpjs_ketenagakerjaan": string | null,"nik": string | null,"npwp": string | null,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"bpjs_kesehatan"?: string | null,"bpjs_ketenagakerjaan"?: string | null,"nik"?: string | null,"npwp"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"bpjs_kesehatan"?: string | null,"bpjs_ketenagakerjaan"?: string | null,"nik"?: string | null,"npwp"?: string | null,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employee_sensitive_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employee_sensitive_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employment_changes": {
                  Row: {
                    "applied_at": string | null,"cancel_note": string | null,"change_location": boolean,"change_manager": boolean,"change_position": boolean,"change_salary": boolean,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"effective_on": string,"from_allowance": number | null,"from_base_salary": number | null,"from_location_id": string | null,"from_manager_id": string | null,"from_position_id": string | null,"id": string,"kind": Database["public"]['Enums']["employment_change_kind"],"note": string | null,"number": string,"reason": string,"status": Database["public"]['Enums']["employment_change_status"],"submitted_at": string | null,"submitted_by": string | null,"to_allowance": number | null,"to_base_salary": number | null,"to_location_id": string | null,"to_manager_id": string | null,"to_position_id": string | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"cancel_note"?: string | null,"change_location"?: boolean,"change_manager"?: boolean,"change_position"?: boolean,"change_salary"?: boolean,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_on": string,"from_allowance"?: number | null,"from_base_salary"?: number | null,"from_location_id"?: string | null,"from_manager_id"?: string | null,"from_position_id"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["employment_change_kind"],"note"?: string | null,"number": string,"reason": string,"status"?: Database["public"]['Enums']["employment_change_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"to_allowance"?: number | null,"to_base_salary"?: number | null,"to_location_id"?: string | null,"to_manager_id"?: string | null,"to_position_id"?: string | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "applied_at"?: string | null,"cancel_note"?: string | null,"change_location"?: boolean,"change_manager"?: boolean,"change_position"?: boolean,"change_salary"?: boolean,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_on"?: string,"from_allowance"?: number | null,"from_base_salary"?: number | null,"from_location_id"?: string | null,"from_manager_id"?: string | null,"from_position_id"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["employment_change_kind"],"note"?: string | null,"number"?: string,"reason"?: string,"status"?: Database["public"]['Enums']["employment_change_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"to_allowance"?: number | null,"to_base_salary"?: number | null,"to_location_id"?: string | null,"to_manager_id"?: string | null,"to_position_id"?: string | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "employment_changes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_from_location_id_fkey"
      columns: ["from_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_from_manager_id_fkey"
      columns: ["from_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_from_position_id_fkey"
      columns: ["from_position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_to_location_id_fkey"
      columns: ["to_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_to_manager_id_fkey"
      columns: ["to_manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_to_position_id_fkey"
      columns: ["to_position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_changes_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employment_contract_templates": {
                  Row: {
                    "clauses": NonNullable<Json>,"employment_status": Database["public"]['Enums']["employment_status"],"title": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "clauses"?: NonNullable<Json>,"employment_status": Database["public"]['Enums']["employment_status"],"title": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "clauses"?: NonNullable<Json>,"employment_status"?: Database["public"]['Enums']["employment_status"],"title"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employment_contract_templates_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employment_contracts": {
                  Row: {
                    "base_salary": number,"cancel_note": string | null,"clauses": NonNullable<Json>,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"document_id": string | null,"employee_note": string | null,"employee_signed_at": string | null,"employee_stamp_id": string | null,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on": string | null,"extra_terms": string | null,"fixed_allowance": number,"id": string,"meterai_serial": string | null,"note": string | null,"number": string,"position_name": string,"sealed_at": string | null,"sealed_by": string | null,"started_at": string | null,"starts_on": string,"status": Database["public"]['Enums']["employment_contract_status"],"submitted_at": string | null,"submitted_by": string | null,"title": string,"updated_at": string,"user_id": string,"work_location_name": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "base_salary": number,"cancel_note"?: string | null,"clauses": NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"document_id"?: string | null,"employee_note"?: string | null,"employee_signed_at"?: string | null,"employee_stamp_id"?: string | null,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"extra_terms"?: string | null,"fixed_allowance"?: number,"id"?: string,"meterai_serial"?: string | null,"note"?: string | null,"number": string,"position_name": string,"sealed_at"?: string | null,"sealed_by"?: string | null,"started_at"?: string | null,"starts_on": string,"status"?: Database["public"]['Enums']["employment_contract_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"title": string,"updated_at"?: string,"user_id": string,"work_location_name"?: string | null
                  }
                  Update: {
                    "base_salary"?: number,"cancel_note"?: string | null,"clauses"?: NonNullable<Json>,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"document_id"?: string | null,"employee_note"?: string | null,"employee_signed_at"?: string | null,"employee_stamp_id"?: string | null,"employment_status"?: Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"extra_terms"?: string | null,"fixed_allowance"?: number,"id"?: string,"meterai_serial"?: string | null,"note"?: string | null,"number"?: string,"position_name"?: string,"sealed_at"?: string | null,"sealed_by"?: string | null,"started_at"?: string | null,"starts_on"?: string,"status"?: Database["public"]['Enums']["employment_contract_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string,"work_location_name"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "employment_contracts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_document_id_fkey"
      columns: ["document_id"]
isOneToOne: false
      referencedRelation: "employee_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_employee_stamp_id_fkey"
      columns: ["employee_stamp_id"]
isOneToOne: false
      referencedRelation: "approval_stamps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_sealed_by_fkey"
      columns: ["sealed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "employment_contracts_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"exit_interviews": {
                  Row: {
                    "checklist_id": string,"created_at": string,"filled_by": string | null,"improve": string | null,"liked": string | null,"notes": string | null,"rating": number,"reason": Database["public"]['Enums']["exit_reason"],"updated_at": string,"user_id": string,"would_return": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist_id": string,"created_at"?: string,"filled_by"?: string | null,"improve"?: string | null,"liked"?: string | null,"notes"?: string | null,"rating": number,"reason": Database["public"]['Enums']["exit_reason"],"updated_at"?: string,"user_id": string,"would_return": boolean
                  }
                  Update: {
                    "checklist_id"?: string,"created_at"?: string,"filled_by"?: string | null,"improve"?: string | null,"liked"?: string | null,"notes"?: string | null,"rating"?: number,"reason"?: Database["public"]['Enums']["exit_reason"],"updated_at"?: string,"user_id"?: string,"would_return"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "exit_interviews_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: true
      referencedRelation: "hr_checklist_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exit_interviews_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: true
      referencedRelation: "hr_checklists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exit_interviews_filled_by_fkey"
      columns: ["filled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "exit_interviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"face_checks": {
                  Row: {
                    "created_at": string,"id": string,"matched": boolean,"photo_path": string,"purpose": string,"reason": string | null,"score": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"matched": boolean,"photo_path": string,"purpose": string,"reason"?: string | null,"score"?: number | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"matched"?: boolean,"photo_path"?: string,"purpose"?: string,"reason"?: string | null,"score"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "face_checks_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"face_settings": {
                  Row: {
                    "id": boolean,"required": boolean,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"required"?: boolean,"updated_at"?: string
                  }
                  Update: {
                    "id"?: boolean,"required"?: boolean,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"face_templates": {
                  Row: {
                    "consent_at": string,"created_at": string,"model": string,"photo_path": string,"template": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "consent_at": string,"created_at"?: string,"model": string,"photo_path": string,"template": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "consent_at"?: string,"created_at"?: string,"model"?: string,"photo_path"?: string,"template"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "face_templates_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"facilities": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"icon": string | null,"id": string,"name": string,"project_id": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"icon"?: string | null,"id"?: string,"name": string,"project_id": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"icon"?: string | null,"id"?: string,"name"?: string,"project_id"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "facilities_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"faqs": {
                  Row: {
                    "answer": string,"category": string | null,"content_status": Database["public"]['Enums']["content_status"],"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"project_id": string | null,"question": string,"sort_order": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "answer": string,"category"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"project_id"?: string | null,"question": string,"sort_order"?: number,"updated_at"?: string
                  }
                  Update: {
                    "answer"?: string,"category"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"project_id"?: string | null,"question"?: string,"sort_order"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "faqs_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"form_submissions": {
                  Row: {
                    "created_at": string,"form_kind": Database["public"]['Enums']["form_kind"],"id": string,"ip_hash": string | null,"job_application_id": string | null,"landing_page_id": string | null,"lead_id": string | null,"page_path": string | null,"payload": NonNullable<Json>,"status": Database["public"]['Enums']["submission_status"],"user_agent": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"form_kind": Database["public"]['Enums']["form_kind"],"id"?: string,"ip_hash"?: string | null,"job_application_id"?: string | null,"landing_page_id"?: string | null,"lead_id"?: string | null,"page_path"?: string | null,"payload"?: NonNullable<Json>,"status": Database["public"]['Enums']["submission_status"],"user_agent"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"form_kind"?: Database["public"]['Enums']["form_kind"],"id"?: string,"ip_hash"?: string | null,"job_application_id"?: string | null,"landing_page_id"?: string | null,"lead_id"?: string | null,"page_path"?: string | null,"payload"?: NonNullable<Json>,"status"?: Database["public"]['Enums']["submission_status"],"user_agent"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "form_submissions_job_application_id_fkey"
      columns: ["job_application_id"]
isOneToOne: false
      referencedRelation: "job_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "form_submissions_landing_page_id_fkey"
      columns: ["landing_page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "form_submissions_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_checklist_tasks": {
                  Row: {
                    "checklist_id": string,"created_at": string,"description": string | null,"done_at": string | null,"done_by": string | null,"due_days": number,"id": string,"note": string | null,"party": Database["public"]['Enums']["hr_checklist_party"],"system_key": string | null,"template_id": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "checklist_id": string,"created_at"?: string,"description"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_days": number,"id"?: string,"note"?: string | null,"party": Database["public"]['Enums']["hr_checklist_party"],"system_key"?: string | null,"template_id"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "checklist_id"?: string,"created_at"?: string,"description"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_days"?: number,"id"?: string,"note"?: string | null,"party"?: Database["public"]['Enums']["hr_checklist_party"],"system_key"?: string | null,"template_id"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_checklist_tasks_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "hr_checklist_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklist_tasks_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "hr_checklists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklist_tasks_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklist_tasks_template_id_fkey"
      columns: ["template_id"]
isOneToOne: false
      referencedRelation: "hr_checklist_templates"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_checklist_templates": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"due_days": number,"id": string,"kind": Database["public"]['Enums']["hr_checklist_kind"],"party": Database["public"]['Enums']["hr_checklist_party"],"system_key": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"due_days"?: number,"id"?: string,"kind": Database["public"]['Enums']["hr_checklist_kind"],"party": Database["public"]['Enums']["hr_checklist_party"],"system_key"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"due_days"?: number,"id"?: string,"kind"?: Database["public"]['Enums']["hr_checklist_kind"],"party"?: Database["public"]['Enums']["hr_checklist_party"],"system_key"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_checklist_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_checklists": {
                  Row: {
                    "cancel_note": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"deactivated_at": string | null,"id": string,"kind": Database["public"]['Enums']["hr_checklist_kind"],"last_day": string | null,"note": string | null,"reason": Database["public"]['Enums']["offboarding_reason"] | null,"status": Database["public"]['Enums']["hr_checklist_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["hr_checklist_kind"],"last_day"?: string | null,"note"?: string | null,"reason"?: Database["public"]['Enums']["offboarding_reason"] | null,"status"?: Database["public"]['Enums']["hr_checklist_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deactivated_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["hr_checklist_kind"],"last_day"?: string | null,"note"?: string | null,"reason"?: Database["public"]['Enums']["offboarding_reason"] | null,"status"?: Database["public"]['Enums']["hr_checklist_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_checklists_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklists_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_letter_types": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"needs_assignment": boolean,"self_service": boolean,"sort_order": number,"subject": Database["public"]['Enums']["hr_letter_subject"],"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"needs_assignment"?: boolean,"self_service"?: boolean,"sort_order"?: number,"subject"?: Database["public"]['Enums']["hr_letter_subject"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"needs_assignment"?: boolean,"self_service"?: boolean,"sort_order"?: number,"subject"?: Database["public"]['Enums']["hr_letter_subject"],"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_letter_types_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_letter_types_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_letters": {
                  Row: {
                    "body": string | null,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"destination": string | null,"id": string,"issued_on": string | null,"number": string,"purpose": string,"requested_by": string,"review_note": string | null,"reviewed_at": string | null,"reviewed_by": string | null,"status": Database["public"]['Enums']["hr_letter_status"],"task_ends_on": string | null,"task_starts_on": string | null,"type_id": string,"type_name": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"destination"?: string | null,"id"?: string,"issued_on"?: string | null,"number": string,"purpose": string,"requested_by": string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["hr_letter_status"],"task_ends_on"?: string | null,"task_starts_on"?: string | null,"type_id": string,"type_name": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"destination"?: string | null,"id"?: string,"issued_on"?: string | null,"number"?: string,"purpose"?: string,"requested_by"?: string,"review_note"?: string | null,"reviewed_at"?: string | null,"reviewed_by"?: string | null,"status"?: Database["public"]['Enums']["hr_letter_status"],"task_ends_on"?: string | null,"task_starts_on"?: string | null,"type_id"?: string,"type_name"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_letters_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_letters_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_letters_reviewed_by_fkey"
      columns: ["reviewed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_letters_type_id_fkey"
      columns: ["type_id"]
isOneToOne: false
      referencedRelation: "hr_letter_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_letters_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_settings": {
                  Row: {
                    "contract_reminder_days": number,"id": boolean,"nip_prefix": string,"updated_at": string,"updated_by": string | null,"warning_valid_months": number
                  }
                  ComputedFields: never
                  Insert: {
                    "contract_reminder_days"?: number,"id"?: boolean,"nip_prefix"?: string,"updated_at"?: string,"updated_by"?: string | null,"warning_valid_months"?: number
                  }
                  Update: {
                    "contract_reminder_days"?: number,"id"?: boolean,"nip_prefix"?: string,"updated_at"?: string,"updated_by"?: string | null,"warning_valid_months"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "hr_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_application_events": {
                  Row: {
                    "application_id": string,"created_at": string,"created_by": string | null,"emailed": boolean,"from_status": Database["public"]['Enums']["application_status"] | null,"id": string,"note": string | null,"to_status": Database["public"]['Enums']["application_status"]
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"created_by"?: string | null,"emailed"?: boolean,"from_status"?: Database["public"]['Enums']["application_status"] | null,"id"?: string,"note"?: string | null,"to_status": Database["public"]['Enums']["application_status"]
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"created_by"?: string | null,"emailed"?: boolean,"from_status"?: Database["public"]['Enums']["application_status"] | null,"id"?: string,"note"?: string | null,"to_status"?: Database["public"]['Enums']["application_status"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_application_events_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "job_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_application_events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_applications": {
                  Row: {
                    "career_id": string,"consent_pdp_at": string,"consent_text_version": string,"cover_note": string | null,"created_at": string,"created_by": string | null,"cv_path": string,"deleted_at": string | null,"email": string,"full_name": string,"hired_user_id": string | null,"id": string,"phone": string,"stage_changed_at": string,"status": Database["public"]['Enums']["application_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "career_id": string,"consent_pdp_at": string,"consent_text_version": string,"cover_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"cv_path": string,"deleted_at"?: string | null,"email": string,"full_name": string,"hired_user_id"?: string | null,"id"?: string,"phone": string,"stage_changed_at"?: string,"status"?: Database["public"]['Enums']["application_status"],"updated_at"?: string
                  }
                  Update: {
                    "career_id"?: string,"consent_pdp_at"?: string,"consent_text_version"?: string,"cover_note"?: string | null,"created_at"?: string,"created_by"?: string | null,"cv_path"?: string,"deleted_at"?: string | null,"email"?: string,"full_name"?: string,"hired_user_id"?: string | null,"id"?: string,"phone"?: string,"stage_changed_at"?: string,"status"?: Database["public"]['Enums']["application_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_applications_career_id_fkey"
      columns: ["career_id"]
isOneToOne: false
      referencedRelation: "careers"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_applications_hired_user_id_fkey"
      columns: ["hired_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_interviews": {
                  Row: {
                    "application_id": string,"cancelled_at": string | null,"created_at": string,"created_by": string | null,"duration_minutes": number,"id": string,"interviewer_id": string,"location": string,"mode": Database["public"]['Enums']["interview_mode"],"notes": string | null,"result": Database["public"]['Enums']["interview_result"] | null,"round": number,"scheduled_at": string,"score": number | null,"scored_at": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number,"id"?: string,"interviewer_id": string,"location": string,"mode": Database["public"]['Enums']["interview_mode"],"notes"?: string | null,"result"?: Database["public"]['Enums']["interview_result"] | null,"round": number,"scheduled_at": string,"score"?: number | null,"scored_at"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "application_id"?: string,"cancelled_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"duration_minutes"?: number,"id"?: string,"interviewer_id"?: string,"location"?: string,"mode"?: Database["public"]['Enums']["interview_mode"],"notes"?: string | null,"result"?: Database["public"]['Enums']["interview_result"] | null,"round"?: number,"scheduled_at"?: string,"score"?: number | null,"scored_at"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_interviews_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "job_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_interviews_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_interviews_interviewer_id_fkey"
      columns: ["interviewer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_offers": {
                  Row: {
                    "application_id": string,"created_at": string,"created_by": string | null,"department": string | null,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on": string | null,"id": string,"monthly_salary": number,"notes": string | null,"number": string,"position_title": string,"sent_at": string | null,"start_on": string,"updated_at": string,"updated_by": string | null,"valid_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"created_by"?: string | null,"department"?: string | null,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"id"?: string,"monthly_salary": number,"notes"?: string | null,"number": string,"position_title": string,"sent_at"?: string | null,"start_on": string,"updated_at"?: string,"updated_by"?: string | null,"valid_until": string
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"created_by"?: string | null,"department"?: string | null,"employment_status"?: Database["public"]['Enums']["employment_status"],"ends_on"?: string | null,"id"?: string,"monthly_salary"?: number,"notes"?: string | null,"number"?: string,"position_title"?: string,"sent_at"?: string | null,"start_on"?: string,"updated_at"?: string,"updated_by"?: string | null,"valid_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "job_offers_application_id_fkey"
      columns: ["application_id"]
isOneToOne: true
      referencedRelation: "job_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_offers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "job_offers_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"kpr_applications": {
                  Row: {
                    "akad_date": string | null,"approved_amount": number | null,"bank_id": string,"created_at": string,"created_by": string | null,"deal_id": string,"id": string,"note": string | null,"officer_id": string | null,"reject_reason": string | null,"requested_amount": number,"sp3k_date": string | null,"sp3k_number": string | null,"sp3k_valid_until": string | null,"stage": Database["public"]['Enums']["kpr_stage"],"tenor_months": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "akad_date"?: string | null,"approved_amount"?: number | null,"bank_id": string,"created_at"?: string,"created_by"?: string | null,"deal_id": string,"id"?: string,"note"?: string | null,"officer_id"?: string | null,"reject_reason"?: string | null,"requested_amount": number,"sp3k_date"?: string | null,"sp3k_number"?: string | null,"sp3k_valid_until"?: string | null,"stage"?: Database["public"]['Enums']["kpr_stage"],"tenor_months": number,"updated_at"?: string
                  }
                  Update: {
                    "akad_date"?: string | null,"approved_amount"?: number | null,"bank_id"?: string,"created_at"?: string,"created_by"?: string | null,"deal_id"?: string,"id"?: string,"note"?: string | null,"officer_id"?: string | null,"reject_reason"?: string | null,"requested_amount"?: number,"sp3k_date"?: string | null,"sp3k_number"?: string | null,"sp3k_valid_until"?: string | null,"stage"?: Database["public"]['Enums']["kpr_stage"],"tenor_months"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpr_applications_bank_id_fkey"
      columns: ["bank_id"]
isOneToOne: false
      referencedRelation: "kpr_banks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_applications_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_applications_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_applications_officer_id_fkey"
      columns: ["officer_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"kpr_banks": {
                  Row: {
                    "branch": string | null,"contact_name": string | null,"contact_phone": string | null,"created_at": string,"created_by": string | null,"id": string,"is_active": boolean,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "branch"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "branch"?: string | null,"contact_name"?: string | null,"contact_phone"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"is_active"?: boolean,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpr_banks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"kpr_disbursements": {
                  Row: {
                    "amount": number,"application_id": string,"created_at": string,"created_by": string | null,"deal_id": string,"disbursed_on": string,"id": string,"kind": Database["public"]['Enums']["kpr_disbursement_kind"],"label": string,"payment_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"application_id": string,"created_at"?: string,"created_by"?: string | null,"deal_id": string,"disbursed_on": string,"id"?: string,"kind": Database["public"]['Enums']["kpr_disbursement_kind"],"label": string,"payment_id"?: string | null
                  }
                  Update: {
                    "amount"?: number,"application_id"?: string,"created_at"?: string,"created_by"?: string | null,"deal_id"?: string,"disbursed_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["kpr_disbursement_kind"],"label"?: string,"payment_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpr_disbursements_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "kpr_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_disbursements_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_disbursements_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_disbursements_payment_id_fkey"
      columns: ["payment_id"]
isOneToOne: false
      referencedRelation: "customer_payments"
      referencedColumns: ["id"]
    }
                  ]
                },"kpr_events": {
                  Row: {
                    "application_id": string,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"stage": Database["public"]['Enums']["kpr_stage"]
                  }
                  ComputedFields: never
                  Insert: {
                    "application_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"stage": Database["public"]['Enums']["kpr_stage"]
                  }
                  Update: {
                    "application_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"stage"?: Database["public"]['Enums']["kpr_stage"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "kpr_events_application_id_fkey"
      columns: ["application_id"]
isOneToOne: false
      referencedRelation: "kpr_applications"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kpr_events_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_page_blocks": {
                  Row: {
                    "content": NonNullable<Json>,"created_at": string,"id": string,"is_visible": boolean,"landing_page_id": string,"sort_order": number,"type": Database["public"]['Enums']["lp_block_type"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_visible"?: boolean,"landing_page_id": string,"sort_order"?: number,"type": Database["public"]['Enums']["lp_block_type"],"updated_at"?: string
                  }
                  Update: {
                    "content"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"is_visible"?: boolean,"landing_page_id"?: string,"sort_order"?: number,"type"?: Database["public"]['Enums']["lp_block_type"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_page_blocks_landing_page_id_fkey"
      columns: ["landing_page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_page_visits": {
                  Row: {
                    "created_at": string,"landing_page_id": string,"visited_on": string,"visitor_key": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"landing_page_id": string,"visited_on"?: string,"visitor_key": string
                  }
                  Update: {
                    "created_at"?: string,"landing_page_id"?: string,"visited_on"?: string,"visitor_key"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_page_visits_landing_page_id_fkey"
      columns: ["landing_page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"landing_pages": {
                  Row: {
                    "chat_enabled": boolean,"content_status": Database["public"]['Enums']["content_status"],"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"meta_campaign_id": string | null,"project_id": string,"publish_at": string | null,"seo_description": string | null,"seo_title": string | null,"slug": string,"title": string,"traffic_weight": number,"updated_at": string,"variant_key": string | null,"variant_of": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "chat_enabled"?: boolean,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"meta_campaign_id"?: string | null,"project_id": string,"publish_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug": string,"title": string,"traffic_weight"?: number,"updated_at"?: string,"variant_key"?: string | null,"variant_of"?: string | null
                  }
                  Update: {
                    "chat_enabled"?: boolean,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"meta_campaign_id"?: string | null,"project_id"?: string,"publish_at"?: string | null,"seo_description"?: string | null,"seo_title"?: string | null,"slug"?: string,"title"?: string,"traffic_weight"?: number,"updated_at"?: string,"variant_key"?: string | null,"variant_of"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "landing_pages_meta_campaign_id_fkey"
      columns: ["meta_campaign_id"]
isOneToOne: false
      referencedRelation: "meta_campaigns"
      referencedColumns: ["campaign_id"]
    },{
      foreignKeyName: "landing_pages_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "landing_pages_variant_of_fkey"
      columns: ["variant_of"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_activities": {
                  Row: {
                    "actor_id": string | null,"body": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"id": string,"lead_id": string,"meta": NonNullable<Json>,"occurred_at": string,"type": Database["public"]['Enums']["lead_activity_type"]
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"body"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lead_id": string,"meta"?: NonNullable<Json>,"occurred_at"?: string,"type": Database["public"]['Enums']["lead_activity_type"]
                  }
                  Update: {
                    "actor_id"?: string | null,"body"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"lead_id"?: string,"meta"?: NonNullable<Json>,"occurred_at"?: string,"type"?: Database["public"]['Enums']["lead_activity_type"]
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_activities_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_activities_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_appointments": {
                  Row: {
                    "assigned_to": string | null,"client_id": string | null,"completed_at": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"kind": Database["public"]['Enums']["lead_appointment_kind"],"lead_id": string,"location": string | null,"note": string | null,"outcome": string | null,"reminded_at": string | null,"starts_at": string,"status": Database["public"]['Enums']["lead_appointment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["lead_appointment_kind"],"lead_id": string,"location"?: string | null,"note"?: string | null,"outcome"?: string | null,"reminded_at"?: string | null,"starts_at": string,"status"?: Database["public"]['Enums']["lead_appointment_status"],"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"client_id"?: string | null,"completed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["lead_appointment_kind"],"lead_id"?: string,"location"?: string | null,"note"?: string | null,"outcome"?: string | null,"reminded_at"?: string | null,"starts_at"?: string,"status"?: Database["public"]['Enums']["lead_appointment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_appointments_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_appointments_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_appointments_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_assignments": {
                  Row: {
                    "actor_id": string | null,"created_at": string,"from_user_id": string | null,"id": string,"lead_id": string,"reason": Database["public"]['Enums']["lead_assignment_reason"],"to_user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "actor_id"?: string | null,"created_at"?: string,"from_user_id"?: string | null,"id"?: string,"lead_id": string,"reason": Database["public"]['Enums']["lead_assignment_reason"],"to_user_id"?: string | null
                  }
                  Update: {
                    "actor_id"?: string | null,"created_at"?: string,"from_user_id"?: string | null,"id"?: string,"lead_id"?: string,"reason"?: Database["public"]['Enums']["lead_assignment_reason"],"to_user_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_assignments_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_assignments_from_user_id_fkey"
      columns: ["from_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_assignments_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_assignments_to_user_id_fkey"
      columns: ["to_user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_merges": {
                  Row: {
                    "created_at": string,"id": string,"merged_by": string | null,"merged_id": string,"primary_id": string,"snapshot": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"merged_by"?: string | null,"merged_id": string,"primary_id": string,"snapshot": NonNullable<Json>
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"merged_by"?: string | null,"merged_id"?: string,"primary_id"?: string,"snapshot"?: NonNullable<Json>
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_merges_merged_by_fkey"
      columns: ["merged_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_merges_merged_id_fkey"
      columns: ["merged_id"]
isOneToOne: true
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_merges_primary_id_fkey"
      columns: ["primary_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_rotation": {
                  Row: {
                    "last_assigned_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "last_assigned_at"?: string,"user_id": string
                  }
                  Update: {
                    "last_assigned_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_rotation_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lead_tasks": {
                  Row: {
                    "assigned_to": string | null,"client_id": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"done_at": string | null,"due_at": string,"id": string,"lead_id": string,"reminded_at": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_to"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"done_at"?: string | null,"due_at": string,"id"?: string,"lead_id": string,"reminded_at"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "assigned_to"?: string | null,"client_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"done_at"?: string | null,"due_at"?: string,"id"?: string,"lead_id"?: string,"reminded_at"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lead_tasks_assigned_to_fkey"
      columns: ["assigned_to"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_tasks_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lead_tasks_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"leads": {
                  Row: {
                    "agent_id": string | null,"assigned_at": string | null,"consent_pdp_at": string | null,"consent_text_version": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"email": string | null,"fbc": string | null,"fbp": string | null,"first_response_at": string | null,"full_name": string,"id": string,"last_activity_at": string,"lost_reason": string | null,"lost_reason_code": Database["public"]['Enums']["lead_lost_reason"] | null,"merged_into_id": string | null,"meta_lead_id": string | null,"note": string | null,"owner_id": string | null,"phone": string,"project_id": string | null,"referral_code_id": string | null,"sla_due_at": string | null,"source_detail": string | null,"source_kind": Database["public"]['Enums']["lead_source_kind"],"stage": Database["public"]['Enums']["lead_stage"],"tags": (string)[],"team_id": string | null,"temperature": Database["public"]['Enums']["lead_temperature"] | null,"unit_type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "agent_id"?: string | null,"assigned_at"?: string | null,"consent_pdp_at"?: string | null,"consent_text_version"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email"?: string | null,"fbc"?: string | null,"fbp"?: string | null,"first_response_at"?: string | null,"full_name": string,"id"?: string,"last_activity_at"?: string,"lost_reason"?: string | null,"lost_reason_code"?: Database["public"]['Enums']["lead_lost_reason"] | null,"merged_into_id"?: string | null,"meta_lead_id"?: string | null,"note"?: string | null,"owner_id"?: string | null,"phone": string,"project_id"?: string | null,"referral_code_id"?: string | null,"sla_due_at"?: string | null,"source_detail"?: string | null,"source_kind": Database["public"]['Enums']["lead_source_kind"],"stage"?: Database["public"]['Enums']["lead_stage"],"tags"?: (string)[],"team_id"?: string | null,"temperature"?: Database["public"]['Enums']["lead_temperature"] | null,"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "agent_id"?: string | null,"assigned_at"?: string | null,"consent_pdp_at"?: string | null,"consent_text_version"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email"?: string | null,"fbc"?: string | null,"fbp"?: string | null,"first_response_at"?: string | null,"full_name"?: string,"id"?: string,"last_activity_at"?: string,"lost_reason"?: string | null,"lost_reason_code"?: Database["public"]['Enums']["lead_lost_reason"] | null,"merged_into_id"?: string | null,"meta_lead_id"?: string | null,"note"?: string | null,"owner_id"?: string | null,"phone"?: string,"project_id"?: string | null,"referral_code_id"?: string | null,"sla_due_at"?: string | null,"source_detail"?: string | null,"source_kind"?: Database["public"]['Enums']["lead_source_kind"],"stage"?: Database["public"]['Enums']["lead_stage"],"tags"?: (string)[],"team_id"?: string | null,"temperature"?: Database["public"]['Enums']["lead_temperature"] | null,"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "leads_agent_id_fkey"
      columns: ["agent_id"]
isOneToOne: false
      referencedRelation: "agents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_merged_into_id_fkey"
      columns: ["merged_into_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_referral_code_id_fkey"
      columns: ["referral_code_id"]
isOneToOne: false
      referencedRelation: "referral_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leads_unit_type_id_fkey"
      columns: ["unit_type_id"]
isOneToOne: false
      referencedRelation: "unit_types"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_grants": {
                  Row: {
                    "created_at": string,"created_by": string | null,"days": number,"expires_on": string,"id": string,"kind": Database["public"]['Enums']["leave_grant_kind"],"note": string | null,"source_id": string | null,"starts_on": string,"user_id": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"days": number,"expires_on": string,"id"?: string,"kind": Database["public"]['Enums']["leave_grant_kind"],"note"?: string | null,"source_id"?: string | null,"starts_on": string,"user_id": string,"year": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"days"?: number,"expires_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["leave_grant_kind"],"note"?: string | null,"source_id"?: string | null,"starts_on"?: string,"user_id"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_grants_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_grants_source_id_fkey"
      columns: ["source_id"]
isOneToOne: false
      referencedRelation: "leave_grants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_grants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_requests": {
                  Row: {
                    "attachment_path": string | null,"attachment_type": string | null,"cancel_note": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"days": number,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"ends_on": string,"half": Database["public"]['Enums']["leave_half"] | null,"handover": string | null,"id": string,"number": string,"paid": boolean,"reason": string,"requested_by": string,"starts_on": string,"status": Database["public"]['Enums']["leave_status"],"type_id": string,"type_name": string,"updated_at": string,"user_id": string,"uses_balance": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "attachment_path"?: string | null,"attachment_type"?: string | null,"cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"days": number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on": string,"half"?: Database["public"]['Enums']["leave_half"] | null,"handover"?: string | null,"id"?: string,"number": string,"paid": boolean,"reason": string,"requested_by": string,"starts_on": string,"status"?: Database["public"]['Enums']["leave_status"],"type_id": string,"type_name": string,"updated_at"?: string,"user_id": string,"uses_balance": boolean
                  }
                  Update: {
                    "attachment_path"?: string | null,"attachment_type"?: string | null,"cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"days"?: number,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on"?: string,"half"?: Database["public"]['Enums']["leave_half"] | null,"handover"?: string | null,"id"?: string,"number"?: string,"paid"?: boolean,"reason"?: string,"requested_by"?: string,"starts_on"?: string,"status"?: Database["public"]['Enums']["leave_status"],"type_id"?: string,"type_name"?: string,"updated_at"?: string,"user_id"?: string,"uses_balance"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_requests_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_type_id_fkey"
      columns: ["type_id"]
isOneToOne: false
      referencedRelation: "leave_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_settings": {
                  Row: {
                    "annual_days": number,"carry_over_expires_month": number,"carry_over_max": number,"eligible_after_months": number,"id": boolean,"prorate_first_year": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_days"?: number,"carry_over_expires_month"?: number,"carry_over_max"?: number,"eligible_after_months"?: number,"id"?: boolean,"prorate_first_year"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "annual_days"?: number,"carry_over_expires_month"?: number,"carry_over_max"?: number,"eligible_after_months"?: number,"id"?: boolean,"prorate_first_year"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_types": {
                  Row: {
                    "allow_half_day": boolean,"attachment_rule": Database["public"]['Enums']["leave_attachment_rule"],"created_at": string,"created_by": string | null,"day_basis": Database["public"]['Enums']["leave_day_basis"],"description": string | null,"gender": Database["public"]['Enums']["gender_kind"] | null,"id": string,"is_active": boolean,"max_days": number | null,"min_notice_days": number,"name": string,"paid": boolean,"sort_order": number,"updated_at": string,"updated_by": string | null,"uses_balance": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "allow_half_day"?: boolean,"attachment_rule"?: Database["public"]['Enums']["leave_attachment_rule"],"created_at"?: string,"created_by"?: string | null,"day_basis"?: Database["public"]['Enums']["leave_day_basis"],"description"?: string | null,"gender"?: Database["public"]['Enums']["gender_kind"] | null,"id"?: string,"is_active"?: boolean,"max_days"?: number | null,"min_notice_days"?: number,"name": string,"paid"?: boolean,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"uses_balance"?: boolean
                  }
                  Update: {
                    "allow_half_day"?: boolean,"attachment_rule"?: Database["public"]['Enums']["leave_attachment_rule"],"created_at"?: string,"created_by"?: string | null,"day_basis"?: Database["public"]['Enums']["leave_day_basis"],"description"?: string | null,"gender"?: Database["public"]['Enums']["gender_kind"] | null,"id"?: string,"is_active"?: boolean,"max_days"?: number | null,"min_notice_days"?: number,"name"?: string,"paid"?: boolean,"sort_order"?: number,"updated_at"?: string,"updated_by"?: string | null,"uses_balance"?: boolean
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_types_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_types_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"leave_usages": {
                  Row: {
                    "created_at": string,"created_by": string | null,"days": number,"grant_id": string,"id": string,"note": string | null,"request_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"days": number,"grant_id": string,"id"?: string,"note"?: string | null,"request_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"days"?: number,"grant_id"?: string,"id"?: string,"note"?: string | null,"request_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "leave_usages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_usages_grant_id_fkey"
      columns: ["grant_id"]
isOneToOne: false
      referencedRelation: "leave_grants"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "leave_usages_request_id_fkey"
      columns: ["request_id"]
isOneToOne: false
      referencedRelation: "leave_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"marketing_spends": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"is_auto": boolean,"month": string,"note": string | null,"project_id": string | null,"source": Database["public"]['Enums']["lead_source_kind"] | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_auto"?: boolean,"month": string,"note"?: string | null,"project_id"?: string | null,"source"?: Database["public"]['Enums']["lead_source_kind"] | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_auto"?: boolean,"month"?: string,"note"?: string | null,"project_id"?: string | null,"source"?: Database["public"]['Enums']["lead_source_kind"] | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "marketing_spends_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "marketing_spends_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"meta_campaign_spends": {
                  Row: {
                    "campaign_id": string,"clicks": number,"impressions": number,"meta_leads": number,"month": string,"spend": number,"synced_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"clicks"?: number,"impressions"?: number,"meta_leads"?: number,"month": string,"spend"?: number,"synced_at"?: string
                  }
                  Update: {
                    "campaign_id"?: string,"clicks"?: number,"impressions"?: number,"meta_leads"?: number,"month"?: string,"spend"?: number,"synced_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meta_campaign_spends_campaign_id_fkey"
      columns: ["campaign_id"]
isOneToOne: false
      referencedRelation: "meta_campaigns"
      referencedColumns: ["campaign_id"]
    }
                  ]
                },"meta_campaigns": {
                  Row: {
                    "campaign_id": string,"created_at": string,"name": string,"project_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "campaign_id": string,"created_at"?: string,"name": string,"project_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "campaign_id"?: string,"created_at"?: string,"name"?: string,"project_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meta_campaigns_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"meta_event_outbox": {
                  Row: {
                    "action_source": string,"attempts": number,"created_at": string,"event_id": string,"event_name": string,"event_time": string,"id": string,"last_error": string | null,"lead_id": string | null,"next_attempt_at": string,"payload": NonNullable<Json>,"response": Json | null,"sent_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action_source": string,"attempts"?: number,"created_at"?: string,"event_id": string,"event_name": string,"event_time": string,"id"?: string,"last_error"?: string | null,"lead_id"?: string | null,"next_attempt_at"?: string,"payload": NonNullable<Json>,"response"?: Json | null,"sent_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "action_source"?: string,"attempts"?: number,"created_at"?: string,"event_id"?: string,"event_name"?: string,"event_time"?: string,"id"?: string,"last_error"?: string | null,"lead_id"?: string | null,"next_attempt_at"?: string,"payload"?: NonNullable<Json>,"response"?: Json | null,"sent_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meta_event_outbox_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"meta_lead_forms": {
                  Row: {
                    "created_at": string,"form_id": string,"name": string | null,"page_id": string | null,"project_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"form_id": string,"name"?: string | null,"page_id"?: string | null,"project_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"form_id"?: string,"name"?: string | null,"page_id"?: string | null,"project_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meta_lead_forms_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"meta_leadgen_events": {
                  Row: {
                    "ad_id": string | null,"attempts": number,"created_at": string,"form_id": string | null,"id": string,"last_error": string | null,"lead_id": string | null,"leadgen_id": string,"meta_created_at": string | null,"next_attempt_at": string,"page_id": string | null,"processed_at": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "ad_id"?: string | null,"attempts"?: number,"created_at"?: string,"form_id"?: string | null,"id"?: string,"last_error"?: string | null,"lead_id"?: string | null,"leadgen_id": string,"meta_created_at"?: string | null,"next_attempt_at"?: string,"page_id"?: string | null,"processed_at"?: string | null,"status"?: string
                  }
                  Update: {
                    "ad_id"?: string | null,"attempts"?: number,"created_at"?: string,"form_id"?: string | null,"id"?: string,"last_error"?: string | null,"lead_id"?: string | null,"leadgen_id"?: string,"meta_created_at"?: string | null,"next_attempt_at"?: string,"page_id"?: string | null,"processed_at"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "meta_leadgen_events_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"nearby_places": {
                  Row: {
                    "category": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"distance_km": number | null,"id": string,"name": string,"project_id": string,"sort_order": number,"travel_minutes": number | null,"travel_mode": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"distance_km"?: number | null,"id"?: string,"name": string,"project_id": string,"sort_order"?: number,"travel_minutes"?: number | null,"travel_mode"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "category"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"distance_km"?: number | null,"id"?: string,"name"?: string,"project_id"?: string,"sort_order"?: number,"travel_minutes"?: number | null,"travel_mode"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "nearby_places_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string,"href": string,"id": string,"kind": Database["public"]['Enums']["notification_kind"],"read_at": string | null,"title": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"dedupe_key": string,"href"?: string,"id"?: string,"kind": Database["public"]['Enums']["notification_kind"],"read_at"?: string | null,"title": string,"user_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string,"href"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["notification_kind"],"read_at"?: string | null,"title"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"overtime_requests": {
                  Row: {
                    "cancel_note": string | null,"cancelled_at": string | null,"cancelled_by": string | null,"created_at": string,"day_kind": Database["public"]['Enums']["overtime_day_kind"],"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"ends_at": string,"id": string,"minutes": number,"number": string,"reason": string,"requested_by": string,"six_day_week": boolean,"starts_at": string,"status": Database["public"]['Enums']["overtime_status"],"updated_at": string,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"day_kind": Database["public"]['Enums']["overtime_day_kind"],"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_at": string,"id"?: string,"minutes": number,"number": string,"reason": string,"requested_by": string,"six_day_week": boolean,"starts_at": string,"status"?: Database["public"]['Enums']["overtime_status"],"updated_at"?: string,"user_id": string,"work_date": string
                  }
                  Update: {
                    "cancel_note"?: string | null,"cancelled_at"?: string | null,"cancelled_by"?: string | null,"created_at"?: string,"day_kind"?: Database["public"]['Enums']["overtime_day_kind"],"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_at"?: string,"id"?: string,"minutes"?: number,"number"?: string,"reason"?: string,"requested_by"?: string,"six_day_week"?: boolean,"starts_at"?: string,"status"?: Database["public"]['Enums']["overtime_status"],"updated_at"?: string,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "overtime_requests_cancelled_by_fkey"
      columns: ["cancelled_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "overtime_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"overtime_settings": {
                  Row: {
                    "id": boolean,"request_before": boolean,"rest_day_max_minutes": number,"round_minutes": number,"updated_at": string,"updated_by": string | null,"weekly_max_minutes": number,"workday_max_minutes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"request_before"?: boolean,"rest_day_max_minutes"?: number,"round_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null,"weekly_max_minutes"?: number,"workday_max_minutes"?: number
                  }
                  Update: {
                    "id"?: boolean,"request_before"?: boolean,"rest_day_max_minutes"?: number,"round_minutes"?: number,"updated_at"?: string,"updated_by"?: string | null,"weekly_max_minutes"?: number,"workday_max_minutes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "overtime_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payment_schedules": {
                  Row: {
                    "amount": number,"created_at": string,"created_by": string | null,"deal_id": string,"due_date": string | null,"id": string,"kind": Database["public"]['Enums']["schedule_kind"],"label": string,"paid_amount": number,"seq": number,"status": Database["public"]['Enums']["installment_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"created_by"?: string | null,"deal_id": string,"due_date"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["schedule_kind"],"label": string,"paid_amount"?: number,"seq": number,"status"?: Database["public"]['Enums']["installment_status"],"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"created_by"?: string | null,"deal_id"?: string,"due_date"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["schedule_kind"],"label"?: string,"paid_amount"?: number,"seq"?: number,"status"?: Database["public"]['Enums']["installment_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payment_schedules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payment_schedules_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_components": {
                  Row: {
                    "bpjs_base": boolean,"calc": Database["public"]['Enums']["payroll_calc"],"created_at": string,"created_by": string | null,"default_amount": number,"default_percent": number | null,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["payroll_component_kind"],"name": string,"overtime_base": boolean,"sort_order": number,"system_key": string | null,"taxable": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bpjs_base"?: boolean,"calc": Database["public"]['Enums']["payroll_calc"],"created_at"?: string,"created_by"?: string | null,"default_amount"?: number,"default_percent"?: number | null,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["payroll_component_kind"],"name": string,"overtime_base"?: boolean,"sort_order"?: number,"system_key"?: string | null,"taxable"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "bpjs_base"?: boolean,"calc"?: Database["public"]['Enums']["payroll_calc"],"created_at"?: string,"created_by"?: string | null,"default_amount"?: number,"default_percent"?: number | null,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["payroll_component_kind"],"name"?: string,"overtime_base"?: boolean,"sort_order"?: number,"system_key"?: string | null,"taxable"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_components_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_components_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_employee_components": {
                  Row: {
                    "amount": number | null,"component_id": string,"created_at": string,"created_by": string | null,"effective_from": string,"effective_to": string | null,"id": string,"note": string | null,"percent": number | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"component_id": string,"created_at"?: string,"created_by"?: string | null,"effective_from": string,"effective_to"?: string | null,"id"?: string,"note"?: string | null,"percent"?: number | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number | null,"component_id"?: string,"created_at"?: string,"created_by"?: string | null,"effective_from"?: string,"effective_to"?: string | null,"id"?: string,"note"?: string | null,"percent"?: number | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_employee_components_component_id_fkey"
      columns: ["component_id"]
isOneToOne: false
      referencedRelation: "payroll_components"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_employee_components_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_employee_components_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_employee_settings": {
                  Row: {
                    "bpjs_jht": boolean,"bpjs_jkk_jkm": boolean,"bpjs_jp": boolean,"bpjs_kesehatan": boolean,"pph21": boolean,"ptkp_status": string,"updated_at": string,"updated_by": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bpjs_jht"?: boolean,"bpjs_jkk_jkm"?: boolean,"bpjs_jp"?: boolean,"bpjs_kesehatan"?: boolean,"pph21"?: boolean,"ptkp_status"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id": string
                  }
                  Update: {
                    "bpjs_jht"?: boolean,"bpjs_jkk_jkm"?: boolean,"bpjs_jp"?: boolean,"bpjs_kesehatan"?: boolean,"pph21"?: boolean,"ptkp_status"?: string,"updated_at"?: string,"updated_by"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_employee_settings_ptkp_status_fkey"
      columns: ["ptkp_status"]
isOneToOne: false
      referencedRelation: "pph21_ptkp"
      referencedColumns: ["status"]
    },{
      foreignKeyName: "payroll_employee_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_employee_settings_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_lines": {
                  Row: {
                    "amount": number,"attendance": boolean,"auto_amount": number | null,"code": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["payroll_line_kind"],"label": string,"note": string | null,"slip_id": string,"sort_order": number,"source": string | null,"taxable": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"attendance"?: boolean,"auto_amount"?: number | null,"code": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["payroll_line_kind"],"label": string,"note"?: string | null,"slip_id": string,"sort_order"?: number,"source"?: string | null,"taxable": boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "amount"?: number,"attendance"?: boolean,"auto_amount"?: number | null,"code"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["payroll_line_kind"],"label"?: string,"note"?: string | null,"slip_id"?: string,"sort_order"?: number,"source"?: string | null,"taxable"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_lines_slip_id_fkey"
      columns: ["slip_id"]
isOneToOne: false
      referencedRelation: "payroll_slips"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_lines_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_periods": {
                  Row: {
                    "calculated_at": string,"calculated_by": string | null,"created_at": string,"created_by": string | null,"ends_on": string,"id": string,"month": number,"pay_on": string,"rules": NonNullable<Json>,"starts_on": string,"status": Database["public"]['Enums']["payroll_period_status"],"updated_at": string,"year": number
                  }
                  ComputedFields: never
                  Insert: {
                    "calculated_at"?: string,"calculated_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on": string,"id"?: string,"month": number,"pay_on": string,"rules"?: NonNullable<Json>,"starts_on": string,"status"?: Database["public"]['Enums']["payroll_period_status"],"updated_at"?: string,"year": number
                  }
                  Update: {
                    "calculated_at"?: string,"calculated_by"?: string | null,"created_at"?: string,"created_by"?: string | null,"ends_on"?: string,"id"?: string,"month"?: number,"pay_on"?: string,"rules"?: NonNullable<Json>,"starts_on"?: string,"status"?: Database["public"]['Enums']["payroll_period_status"],"updated_at"?: string,"year"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_periods_calculated_by_fkey"
      columns: ["calculated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_periods_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_settings": {
                  Row: {
                    "bpjs_enabled": boolean,"daily_free_max": number,"daily_max": number,"daily_rate": number,"deduct_absent": boolean,"deduct_early_leave": boolean,"deduct_late": boolean,"forgot_clock_out_present": boolean,"half_day_minutes": number,"id": boolean,"job_cost_annual_max": number,"job_cost_percent": number,"late_amount": number,"late_mode": Database["public"]['Enums']["payroll_late_mode"],"late_reminder_count": number,"max_deduction_percent": number,"pay_day": number,"pay_next_month": boolean,"period_start_day": number,"pph21_enabled": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "bpjs_enabled"?: boolean,"daily_free_max"?: number,"daily_max"?: number,"daily_rate"?: number,"deduct_absent"?: boolean,"deduct_early_leave"?: boolean,"deduct_late"?: boolean,"forgot_clock_out_present"?: boolean,"half_day_minutes"?: number,"id"?: boolean,"job_cost_annual_max"?: number,"job_cost_percent"?: number,"late_amount"?: number,"late_mode"?: Database["public"]['Enums']["payroll_late_mode"],"late_reminder_count"?: number,"max_deduction_percent"?: number,"pay_day"?: number,"pay_next_month"?: boolean,"period_start_day"?: number,"pph21_enabled"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "bpjs_enabled"?: boolean,"daily_free_max"?: number,"daily_max"?: number,"daily_rate"?: number,"deduct_absent"?: boolean,"deduct_early_leave"?: boolean,"deduct_late"?: boolean,"forgot_clock_out_present"?: boolean,"half_day_minutes"?: number,"id"?: boolean,"job_cost_annual_max"?: number,"job_cost_percent"?: number,"late_amount"?: number,"late_mode"?: Database["public"]['Enums']["payroll_late_mode"],"late_reminder_count"?: number,"max_deduction_percent"?: number,"pay_day"?: number,"pay_next_month"?: boolean,"period_start_day"?: number,"pph21_enabled"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"payroll_slips": {
                  Row: {
                    "bank_account_name": string | null,"bank_account_number": string | null,"bank_name": string | null,"created_at": string,"deductions": number,"employer_contributions": number,"facts": NonNullable<Json>,"full_name": string,"gross": number,"id": string,"inputs": NonNullable<Json>,"net": number,"nip": string,"period_id": string,"position_name": string | null,"pph21": number,"ptkp_status": string,"tax_gross": number,"tax_pension": number,"ter_category": Database["public"]['Enums']["ter_category"],"updated_at": string,"user_id": string,"warnings": (string)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"created_at"?: string,"deductions": number,"employer_contributions": number,"facts"?: NonNullable<Json>,"full_name": string,"gross": number,"id"?: string,"inputs": NonNullable<Json>,"net": number,"nip": string,"period_id": string,"position_name"?: string | null,"pph21": number,"ptkp_status": string,"tax_gross": number,"tax_pension": number,"ter_category": Database["public"]['Enums']["ter_category"],"updated_at"?: string,"user_id": string,"warnings"?: (string)[]
                  }
                  Update: {
                    "bank_account_name"?: string | null,"bank_account_number"?: string | null,"bank_name"?: string | null,"created_at"?: string,"deductions"?: number,"employer_contributions"?: number,"facts"?: NonNullable<Json>,"full_name"?: string,"gross"?: number,"id"?: string,"inputs"?: NonNullable<Json>,"net"?: number,"nip"?: string,"period_id"?: string,"position_name"?: string | null,"pph21"?: number,"ptkp_status"?: string,"tax_gross"?: number,"tax_pension"?: number,"ter_category"?: Database["public"]['Enums']["ter_category"],"updated_at"?: string,"user_id"?: string,"warnings"?: (string)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "payroll_slips_period_id_fkey"
      columns: ["period_id"]
isOneToOne: false
      referencedRelation: "payroll_periods"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "payroll_slips_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"performance_cycles": {
                  Row: {
                    "closed_at": string | null,"created_at": string,"created_by": string | null,"goal_weight": number,"id": string,"manager_due": string,"name": string,"period_end": string,"period_start": string,"self_due": string,"status": Database["public"]['Enums']["performance_cycle_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"goal_weight": number,"id"?: string,"manager_due": string,"name": string,"period_end": string,"period_start": string,"self_due": string,"status"?: Database["public"]['Enums']["performance_cycle_status"],"updated_at"?: string
                  }
                  Update: {
                    "closed_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"goal_weight"?: number,"id"?: string,"manager_due"?: string,"name"?: string,"period_end"?: string,"period_start"?: string,"self_due"?: string,"status"?: Database["public"]['Enums']["performance_cycle_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "performance_cycles_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"performance_items": {
                  Row: {
                    "description": string | null,"id": string,"kind": Database["public"]['Enums']["performance_item_kind"],"manager_note": string | null,"manager_score": number | null,"review_id": string,"self_note": string | null,"self_score": number | null,"sort": number,"title": string,"weight": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["performance_item_kind"],"manager_note"?: string | null,"manager_score"?: number | null,"review_id": string,"self_note"?: string | null,"self_score"?: number | null,"sort"?: number,"title": string,"weight"?: number | null
                  }
                  Update: {
                    "description"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["performance_item_kind"],"manager_note"?: string | null,"manager_score"?: number | null,"review_id"?: string,"self_note"?: string | null,"self_score"?: number | null,"sort"?: number,"title"?: string,"weight"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "performance_items_review_id_fkey"
      columns: ["review_id"]
isOneToOne: false
      referencedRelation: "performance_reviews"
      referencedColumns: ["id"]
    }
                  ]
                },"performance_reviews": {
                  Row: {
                    "acknowledged_at": string | null,"appraiser_id": string | null,"competency_score": number | null,"created_at": string,"cycle_id": string,"employee_comment": string | null,"final_score": number | null,"finalized_at": string | null,"finalized_by": string | null,"goal_score": number | null,"goals_set_at": string | null,"grade": string | null,"hr_note": string | null,"id": string,"manager_comment": string | null,"manager_submitted_at": string | null,"position_title": string | null,"self_comment": string | null,"self_submitted_at": string | null,"status": Database["public"]['Enums']["performance_review_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"appraiser_id"?: string | null,"competency_score"?: number | null,"created_at"?: string,"cycle_id": string,"employee_comment"?: string | null,"final_score"?: number | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"goal_score"?: number | null,"goals_set_at"?: string | null,"grade"?: string | null,"hr_note"?: string | null,"id"?: string,"manager_comment"?: string | null,"manager_submitted_at"?: string | null,"position_title"?: string | null,"self_comment"?: string | null,"self_submitted_at"?: string | null,"status"?: Database["public"]['Enums']["performance_review_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"appraiser_id"?: string | null,"competency_score"?: number | null,"created_at"?: string,"cycle_id"?: string,"employee_comment"?: string | null,"final_score"?: number | null,"finalized_at"?: string | null,"finalized_by"?: string | null,"goal_score"?: number | null,"goals_set_at"?: string | null,"grade"?: string | null,"hr_note"?: string | null,"id"?: string,"manager_comment"?: string | null,"manager_submitted_at"?: string | null,"position_title"?: string | null,"self_comment"?: string | null,"self_submitted_at"?: string | null,"status"?: Database["public"]['Enums']["performance_review_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "performance_reviews_appraiser_id_fkey"
      columns: ["appraiser_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "performance_reviews_cycle_id_fkey"
      columns: ["cycle_id"]
isOneToOne: false
      referencedRelation: "performance_cycles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "performance_reviews_finalized_by_fkey"
      columns: ["finalized_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "performance_reviews_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"performance_settings": {
                  Row: {
                    "goal_weight": number,"id": boolean,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "goal_weight"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "goal_weight"?: number,"id"?: boolean,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "performance_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"position_certificates": {
                  Row: {
                    "certificate_type_id": string,"created_at": string,"created_by": string | null,"position_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_type_id": string,"created_at"?: string,"created_by"?: string | null,"position_id": string
                  }
                  Update: {
                    "certificate_type_id"?: string,"created_at"?: string,"created_by"?: string | null,"position_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "position_certificates_certificate_type_id_fkey"
      columns: ["certificate_type_id"]
isOneToOne: false
      referencedRelation: "certificate_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "position_certificates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "position_certificates_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    }
                  ]
                },"position_holders": {
                  Row: {
                    "created_at": string,"created_by": string | null,"ended_at": string | null,"id": string,"position_id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"id"?: string,"position_id": string,"started_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"ended_at"?: string | null,"id"?: string,"position_id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "position_holders_position_id_fkey"
      columns: ["position_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "position_holders_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"positions": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"default_role": Database["public"]['Enums']["app_role"],"delegate_to_id": string | null,"deleted_at": string | null,"department_id": string,"id": string,"is_active": boolean,"level": number,"parent_id": string | null,"sort_order": number,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"default_role": Database["public"]['Enums']["app_role"],"delegate_to_id"?: string | null,"deleted_at"?: string | null,"department_id": string,"id"?: string,"is_active"?: boolean,"level": number,"parent_id"?: string | null,"sort_order"?: number,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"default_role"?: Database["public"]['Enums']["app_role"],"delegate_to_id"?: string | null,"deleted_at"?: string | null,"department_id"?: string,"id"?: string,"is_active"?: boolean,"level"?: number,"parent_id"?: string | null,"sort_order"?: number,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "positions_delegate_to_id_fkey"
      columns: ["delegate_to_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "positions_department_id_fkey"
      columns: ["department_id"]
isOneToOne: false
      referencedRelation: "departments"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "positions_parent_id_fkey"
      columns: ["parent_id"]
isOneToOne: false
      referencedRelation: "positions"
      referencedColumns: ["id"]
    }
                  ]
                },"posts": {
                  Row: {
                    "author_id": string | null,"body": NonNullable<Json>,"content_status": Database["public"]['Enums']["content_status"],"cover_alt": string | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"excerpt": string | null,"id": string,"published_at": string | null,"scheduled_at": string | null,"slug": string,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "author_id"?: string | null,"body"?: NonNullable<Json>,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"excerpt"?: string | null,"id"?: string,"published_at"?: string | null,"scheduled_at"?: string | null,"slug": string,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "author_id"?: string | null,"body"?: NonNullable<Json>,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"excerpt"?: string | null,"id"?: string,"published_at"?: string | null,"scheduled_at"?: string | null,"slug"?: string,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "posts_author_id_fkey"
      columns: ["author_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pph21_brackets": {
                  Row: {
                    "id": string,"lower_bound": number,"rate": number,"scheme": Database["public"]['Enums']["pph21_scheme"],"updated_at": string,"updated_by": string | null,"upper_bound": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"lower_bound": number,"rate": number,"scheme": Database["public"]['Enums']["pph21_scheme"],"updated_at"?: string,"updated_by"?: string | null,"upper_bound"?: number | null
                  }
                  Update: {
                    "id"?: string,"lower_bound"?: number,"rate"?: number,"scheme"?: Database["public"]['Enums']["pph21_scheme"],"updated_at"?: string,"updated_by"?: string | null,"upper_bound"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pph21_brackets_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"pph21_ptkp": {
                  Row: {
                    "annual_amount": number,"category": Database["public"]['Enums']["ter_category"],"status": string,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "annual_amount": number,"category": Database["public"]['Enums']["ter_category"],"status": string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "annual_amount"?: number,"category"?: Database["public"]['Enums']["ter_category"],"status"?: string,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "pph21_ptkp_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"ppjb_requests": {
                  Row: {
                    "created_at": string,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"requested_by": string,"status": Database["public"]['Enums']["request_status"],"superseded_at": string | null,"superseded_content": string | null,"superseded_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"requested_by": string,"status"?: Database["public"]['Enums']["request_status"],"superseded_at"?: string | null,"superseded_content"?: string | null,"superseded_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"requested_by"?: string,"status"?: Database["public"]['Enums']["request_status"],"superseded_at"?: string | null,"superseded_content"?: string | null,"superseded_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "ppjb_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ppjb_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "ppjb_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"price_list_items": {
                  Row: {
                    "base_price": number,"price_list_id": string,"unit_type_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price": number,"price_list_id": string,"unit_type_id": string
                  }
                  Update: {
                    "base_price"?: number,"price_list_id"?: string,"unit_type_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_list_items_price_list_id_fkey"
      columns: ["price_list_id"]
isOneToOne: false
      referencedRelation: "price_lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_list_items_unit_type_id_fkey"
      columns: ["unit_type_id"]
isOneToOne: false
      referencedRelation: "unit_types"
      referencedColumns: ["id"]
    }
                  ]
                },"price_list_overrides": {
                  Row: {
                    "price": number,"price_list_id": string,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "price": number,"price_list_id": string,"unit_id": string
                  }
                  Update: {
                    "price"?: number,"price_list_id"?: string,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_list_overrides_price_list_id_fkey"
      columns: ["price_list_id"]
isOneToOne: false
      referencedRelation: "price_lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_list_overrides_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"price_lists": {
                  Row: {
                    "applied_at": string | null,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"effective_at": string,"excess_land_price": number,"garden_surcharge": number,"hook_surcharge": number,"id": string,"name": string,"note": string | null,"project_id": string,"status": Database["public"]['Enums']["price_list_status"],"submitted_at": string | null,"submitted_by": string | null,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "applied_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_at": string,"excess_land_price"?: number,"garden_surcharge"?: number,"hook_surcharge"?: number,"id"?: string,"name": string,"note"?: string | null,"project_id": string,"status"?: Database["public"]['Enums']["price_list_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"version": number
                  }
                  Update: {
                    "applied_at"?: string | null,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"effective_at"?: string,"excess_land_price"?: number,"garden_surcharge"?: number,"hook_surcharge"?: number,"id"?: string,"name"?: string,"note"?: string | null,"project_id"?: string,"status"?: Database["public"]['Enums']["price_list_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "price_lists_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_lists_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_lists_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "price_lists_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "activated_at": string | null,"avatar_path": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"email": string,"full_name": string,"id": string,"invited_at": string | null,"invited_by": string | null,"is_active": boolean,"last_seen_at": string | null,"needs_password": boolean,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "activated_at"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email"?: string,"full_name"?: string,"id": string,"invited_at"?: string | null,"invited_by"?: string | null,"is_active"?: boolean,"last_seen_at"?: string | null,"needs_password"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "activated_at"?: string | null,"avatar_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"email"?: string,"full_name"?: string,"id"?: string,"invited_at"?: string | null,"invited_by"?: string | null,"is_active"?: boolean,"last_seen_at"?: string | null,"needs_password"?: boolean,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"project_assignments": {
                  Row: {
                    "created_at": string,"created_by": string | null,"project_id": string,"role_on_project": Database["public"]['Enums']["project_role"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"project_id": string,"role_on_project": Database["public"]['Enums']["project_role"],"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"project_id"?: string,"role_on_project"?: Database["public"]['Enums']["project_role"],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_assignments_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "project_assignments_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"project_media": {
                  Row: {
                    "alt": string,"caption": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"height": number | null,"id": string,"kind": Database["public"]['Enums']["media_kind"],"path": string,"project_id": string,"sort_order": number,"updated_at": string,"width": number | null
                  }
                  ComputedFields: never
                  Insert: {
                    "alt": string,"caption"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["media_kind"],"path": string,"project_id": string,"sort_order"?: number,"updated_at"?: string,"width"?: number | null
                  }
                  Update: {
                    "alt"?: string,"caption"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"height"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["media_kind"],"path"?: string,"project_id"?: string,"sort_order"?: number,"updated_at"?: string,"width"?: number | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "project_media_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"projects": {
                  Row: {
                    "address": string | null,"city": string | null,"content_status": Database["public"]['Enums']["content_status"],"created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"district": string | null,"id": string,"is_featured": boolean,"lat": number | null,"launched_on": string | null,"legal_summary": NonNullable<Json>,"lng": number | null,"name": string,"postal_code": string | null,"province": string | null,"siteplan_height": number | null,"siteplan_path": string | null,"siteplan_svg_path": string | null,"siteplan_width": number | null,"slug": string,"sold_out_on": string | null,"sort_order": number,"status": Database["public"]['Enums']["project_status"],"tagline": string | null,"updated_at": string,"village": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address"?: string | null,"city"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"district"?: string | null,"id"?: string,"is_featured"?: boolean,"lat"?: number | null,"launched_on"?: string | null,"legal_summary"?: NonNullable<Json>,"lng"?: number | null,"name": string,"postal_code"?: string | null,"province"?: string | null,"siteplan_height"?: number | null,"siteplan_path"?: string | null,"siteplan_svg_path"?: string | null,"siteplan_width"?: number | null,"slug": string,"sold_out_on"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["project_status"],"tagline"?: string | null,"updated_at"?: string,"village"?: string | null
                  }
                  Update: {
                    "address"?: string | null,"city"?: string | null,"content_status"?: Database["public"]['Enums']["content_status"],"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"district"?: string | null,"id"?: string,"is_featured"?: boolean,"lat"?: number | null,"launched_on"?: string | null,"legal_summary"?: NonNullable<Json>,"lng"?: number | null,"name"?: string,"postal_code"?: string | null,"province"?: string | null,"siteplan_height"?: number | null,"siteplan_path"?: string | null,"siteplan_svg_path"?: string | null,"siteplan_width"?: number | null,"slug"?: string,"sold_out_on"?: string | null,"sort_order"?: number,"status"?: Database["public"]['Enums']["project_status"],"tagline"?: string | null,"updated_at"?: string,"village"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"promos": {
                  Row: {
                    "body": NonNullable<Json>,"content_status": Database["public"]['Enums']["content_status"],"cover_alt": string | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"deleted_at": string | null,"ends_at": string | null,"id": string,"project_id": string | null,"slug": string,"starts_at": string | null,"summary": string | null,"terms": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: NonNullable<Json>,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"project_id"?: string | null,"slug": string,"starts_at"?: string | null,"summary"?: string | null,"terms"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: NonNullable<Json>,"content_status"?: Database["public"]['Enums']["content_status"],"cover_alt"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"ends_at"?: string | null,"id"?: string,"project_id"?: string | null,"slug"?: string,"starts_at"?: string | null,"summary"?: string | null,"terms"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "promos_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"public_holidays": {
                  Row: {
                    "created_at": string,"created_by": string | null,"holiday_on": string,"kind": Database["public"]['Enums']["holiday_kind"],"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"holiday_on": string,"kind"?: Database["public"]['Enums']["holiday_kind"],"name": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"holiday_on"?: string,"kind"?: Database["public"]['Enums']["holiday_kind"],"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "public_holidays_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"endpoint": string,"id": string,"last_success_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"endpoint": string,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"endpoint"?: string,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "push_subscriptions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_limits": {
                  Row: {
                    "count": number,"key": string,"window_start": string
                  }
                  ComputedFields: never
                  Insert: {
                    "count"?: number,"key": string,"window_start": string
                  }
                  Update: {
                    "count"?: number,"key"?: string,"window_start"?: string
                  }
                  Relationships: [
                    
                  ]
                },"referral_codes": {
                  Row: {
                    "code": string,"created_at": string,"created_by": string | null,"holder_name": string,"holder_phone": string,"id": string,"is_active": boolean,"lead_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"created_at"?: string,"created_by"?: string | null,"holder_name": string,"holder_phone": string,"id"?: string,"is_active"?: boolean,"lead_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "code"?: string,"created_at"?: string,"created_by"?: string | null,"holder_name"?: string,"holder_phone"?: string,"id"?: string,"is_active"?: boolean,"lead_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_codes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_codes_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_rewards": {
                  Row: {
                    "amount": number,"approved_at": string | null,"approved_by": string | null,"code_id": string,"created_at": string,"id": string,"lead_id": string,"paid_at": string | null,"paid_by": string | null,"paid_on": string | null,"proof_path": string | null,"ready_at": string | null,"status": Database["public"]['Enums']["payout_status"],"transfer_ref": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"approved_at"?: string | null,"approved_by"?: string | null,"code_id": string,"created_at"?: string,"id"?: string,"lead_id": string,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"proof_path"?: string | null,"ready_at"?: string | null,"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"code_id"?: string,"created_at"?: string,"id"?: string,"lead_id"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"proof_path"?: string | null,"ready_at"?: string | null,"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_rewards_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_rewards_code_id_fkey"
      columns: ["code_id"]
isOneToOne: false
      referencedRelation: "referral_codes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_rewards_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: true
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "referral_rewards_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"referral_settings": {
                  Row: {
                    "enabled": boolean,"id": boolean,"reward_amount": number,"terms": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "enabled"?: boolean,"id"?: boolean,"reward_amount"?: number,"terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "enabled"?: boolean,"id"?: boolean,"reward_amount"?: number,"terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "referral_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_commission_payouts": {
                  Row: {
                    "amount": number,"approved_at": string | null,"approved_by": string | null,"cancel_reason": string | null,"commission_id": string,"created_at": string,"id": string,"paid_at": string | null,"paid_by": string | null,"paid_on": string | null,"proof_path": string | null,"ready_at": string | null,"share": number,"stage": Database["public"]['Enums']["sales_commission_stage"],"status": Database["public"]['Enums']["payout_status"],"transfer_ref": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"approved_at"?: string | null,"approved_by"?: string | null,"cancel_reason"?: string | null,"commission_id": string,"created_at"?: string,"id"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"proof_path"?: string | null,"ready_at"?: string | null,"share": number,"stage": Database["public"]['Enums']["sales_commission_stage"],"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number,"approved_at"?: string | null,"approved_by"?: string | null,"cancel_reason"?: string | null,"commission_id"?: string,"created_at"?: string,"id"?: string,"paid_at"?: string | null,"paid_by"?: string | null,"paid_on"?: string | null,"proof_path"?: string | null,"ready_at"?: string | null,"share"?: number,"stage"?: Database["public"]['Enums']["sales_commission_stage"],"status"?: Database["public"]['Enums']["payout_status"],"transfer_ref"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_commission_payouts_approved_by_fkey"
      columns: ["approved_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commission_payouts_commission_id_fkey"
      columns: ["commission_id"]
isOneToOne: false
      referencedRelation: "sales_commissions"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commission_payouts_paid_by_fkey"
      columns: ["paid_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_commission_schemes": {
                  Row: {
                    "amount": number | null,"basis": Database["public"]['Enums']["commission_basis"],"created_at": string,"created_by": string | null,"first_share": number,"first_trigger_percent": number,"id": string,"is_active": boolean,"note": string | null,"project_id": string | null,"rate": number | null,"role": Database["public"]['Enums']["sales_commission_role"],"unit_type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"basis": Database["public"]['Enums']["commission_basis"],"created_at"?: string,"created_by"?: string | null,"first_share"?: number,"first_trigger_percent"?: number,"id"?: string,"is_active"?: boolean,"note"?: string | null,"project_id"?: string | null,"rate"?: number | null,"role": Database["public"]['Enums']["sales_commission_role"],"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"basis"?: Database["public"]['Enums']["commission_basis"],"created_at"?: string,"created_by"?: string | null,"first_share"?: number,"first_trigger_percent"?: number,"id"?: string,"is_active"?: boolean,"note"?: string | null,"project_id"?: string | null,"rate"?: number | null,"role"?: Database["public"]['Enums']["sales_commission_role"],"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_commission_schemes_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commission_schemes_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commission_schemes_unit_type_id_fkey"
      columns: ["unit_type_id"]
isOneToOne: false
      referencedRelation: "unit_types"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_commissions": {
                  Row: {
                    "base_price": number | null,"created_at": string,"deal_id": string,"first_trigger_percent": number | null,"gross": number | null,"id": string,"role": Database["public"]['Enums']["sales_commission_role"],"scheme_id": string | null,"scheme_label": string | null,"status": Database["public"]['Enums']["commission_status"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "base_price"?: number | null,"created_at"?: string,"deal_id": string,"first_trigger_percent"?: number | null,"gross"?: number | null,"id"?: string,"role": Database["public"]['Enums']["sales_commission_role"],"scheme_id"?: string | null,"scheme_label"?: string | null,"status"?: Database["public"]['Enums']["commission_status"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "base_price"?: number | null,"created_at"?: string,"deal_id"?: string,"first_trigger_percent"?: number | null,"gross"?: number | null,"id"?: string,"role"?: Database["public"]['Enums']["sales_commission_role"],"scheme_id"?: string | null,"scheme_label"?: string | null,"status"?: Database["public"]['Enums']["commission_status"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_commissions_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commissions_scheme_id_fkey"
      columns: ["scheme_id"]
isOneToOne: false
      referencedRelation: "sales_commission_schemes"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_commissions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_offers": {
                  Row: {
                    "booking_fee": number,"created_at": string,"created_by": string | null,"discount": number,"down_payment": number,"final_price": number,"id": string,"kpr_rate_percent": number | null,"kpr_tenor_years": number | null,"lead_id": string,"list_price": number,"monthly_estimate": number | null,"months": number | null,"note": string | null,"number": string,"payment_method": Database["public"]['Enums']["payment_method"],"project_id": string,"promo_id": string | null,"promo_name": string | null,"schedule": NonNullable<Json>,"unit_id": string,"valid_until": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_fee": number,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"down_payment"?: number,"final_price": number,"id"?: string,"kpr_rate_percent"?: number | null,"kpr_tenor_years"?: number | null,"lead_id": string,"list_price": number,"monthly_estimate"?: number | null,"months"?: number | null,"note"?: string | null,"number": string,"payment_method": Database["public"]['Enums']["payment_method"],"project_id": string,"promo_id"?: string | null,"promo_name"?: string | null,"schedule": NonNullable<Json>,"unit_id": string,"valid_until": string
                  }
                  Update: {
                    "booking_fee"?: number,"created_at"?: string,"created_by"?: string | null,"discount"?: number,"down_payment"?: number,"final_price"?: number,"id"?: string,"kpr_rate_percent"?: number | null,"kpr_tenor_years"?: number | null,"lead_id"?: string,"list_price"?: number,"monthly_estimate"?: number | null,"months"?: number | null,"note"?: string | null,"number"?: string,"payment_method"?: Database["public"]['Enums']["payment_method"],"project_id"?: string,"promo_id"?: string | null,"promo_name"?: string | null,"schedule"?: NonNullable<Json>,"unit_id"?: string,"valid_until"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_offers_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_offers_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_offers_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_offers_promo_id_fkey"
      columns: ["promo_id"]
isOneToOne: false
      referencedRelation: "sales_promos"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_offers_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_promos": {
                  Row: {
                    "amount": number | null,"created_at": string,"created_by": string | null,"ends_on": string,"id": string,"is_active": boolean,"kind": string,"name": string,"percent": number | null,"project_id": string | null,"starts_on": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount"?: number | null,"created_at"?: string,"created_by"?: string | null,"ends_on": string,"id"?: string,"is_active"?: boolean,"kind": string,"name": string,"percent"?: number | null,"project_id"?: string | null,"starts_on": string,"updated_at"?: string
                  }
                  Update: {
                    "amount"?: number | null,"created_at"?: string,"created_by"?: string | null,"ends_on"?: string,"id"?: string,"is_active"?: boolean,"kind"?: string,"name"?: string,"percent"?: number | null,"project_id"?: string | null,"starts_on"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_promos_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sales_promos_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"sales_settings": {
                  Row: {
                    "analysis_max_ratio": number,"cancel_fee_forfeit": boolean | null,"cancel_penalty_booking": number | null,"cancel_penalty_ppjb": number | null,"cancel_penalty_spr": number | null,"cash_keras_days": number,"discount_max_manager": number | null,"discount_max_marketing": number | null,"dp_min_percent": number,"id": boolean,"max_cash_bertahap_months": number,"max_inhouse_months": number,"name_transfer_fee": number | null,"ppjb_signer_name": string | null,"ppjb_signer_title": string | null,"ppjb_terms": string | null,"spr_terms": string | null,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "analysis_max_ratio"?: number,"cancel_fee_forfeit"?: boolean | null,"cancel_penalty_booking"?: number | null,"cancel_penalty_ppjb"?: number | null,"cancel_penalty_spr"?: number | null,"cash_keras_days"?: number,"discount_max_manager"?: number | null,"discount_max_marketing"?: number | null,"dp_min_percent"?: number,"id"?: boolean,"max_cash_bertahap_months"?: number,"max_inhouse_months"?: number,"name_transfer_fee"?: number | null,"ppjb_signer_name"?: string | null,"ppjb_signer_title"?: string | null,"ppjb_terms"?: string | null,"spr_terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "analysis_max_ratio"?: number,"cancel_fee_forfeit"?: boolean | null,"cancel_penalty_booking"?: number | null,"cancel_penalty_ppjb"?: number | null,"cancel_penalty_spr"?: number | null,"cash_keras_days"?: number,"discount_max_manager"?: number | null,"discount_max_marketing"?: number | null,"dp_min_percent"?: number,"id"?: boolean,"max_cash_bertahap_months"?: number,"max_inhouse_months"?: number,"name_transfer_fee"?: number | null,"ppjb_signer_name"?: string | null,"ppjb_signer_title"?: string | null,"ppjb_terms"?: string | null,"spr_terms"?: string | null,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "sales_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"site_settings": {
                  Row: {
                    "is_public": boolean,"key": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "is_public"?: boolean,"key": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "is_public"?: boolean,"key"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"spr_requests": {
                  Row: {
                    "created_at": string,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"id": string,"requested_by": string,"status": Database["public"]['Enums']["request_status"],"superseded_at": string | null,"superseded_content": string | null,"superseded_number": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"requested_by": string,"status"?: Database["public"]['Enums']["request_status"],"superseded_at"?: string | null,"superseded_content"?: string | null,"superseded_number"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"id"?: string,"requested_by"?: string,"status"?: Database["public"]['Enums']["request_status"],"superseded_at"?: string | null,"superseded_content"?: string | null,"superseded_number"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "spr_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "spr_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "spr_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"team_members": {
                  Row: {
                    "created_at": string,"created_by": string | null,"receives_leads": boolean,"team_id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"receives_leads"?: boolean,"team_id": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"receives_leads"?: boolean,"team_id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "team_members_team_id_fkey"
      columns: ["team_id"]
isOneToOne: false
      referencedRelation: "teams"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "team_members_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"teams": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"kind": Database["public"]['Enums']["team_kind"],"leader_id": string | null,"name": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind": Database["public"]['Enums']["team_kind"],"leader_id"?: string | null,"name": string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"kind"?: Database["public"]['Enums']["team_kind"],"leader_id"?: string | null,"name"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "teams_leader_id_fkey"
      columns: ["leader_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_participants": {
                  Row: {
                    "attendance": Database["public"]['Enums']["training_attendance"],"certificate_document_id": string | null,"created_at": string,"created_by": string | null,"id": string,"note": string | null,"program_id": string,"result": Database["public"]['Enums']["training_result"] | null,"score": number | null,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attendance"?: Database["public"]['Enums']["training_attendance"],"certificate_document_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"program_id": string,"result"?: Database["public"]['Enums']["training_result"] | null,"score"?: number | null,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "attendance"?: Database["public"]['Enums']["training_attendance"],"certificate_document_id"?: string | null,"created_at"?: string,"created_by"?: string | null,"id"?: string,"note"?: string | null,"program_id"?: string,"result"?: Database["public"]['Enums']["training_result"] | null,"score"?: number | null,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_participants_certificate_document_id_fkey"
      columns: ["certificate_document_id"]
isOneToOne: false
      referencedRelation: "employee_documents"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_participants_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_participants_program_id_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "training_programs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_participants_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"training_programs": {
                  Row: {
                    "certificate_type_id": string | null,"cost_per_person": number,"created_at": string,"created_by": string | null,"deleted_at": string | null,"description": string | null,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["training_kind"],"location": string | null,"organizer": string,"request_id": string | null,"starts_on": string,"status": Database["public"]['Enums']["training_status"],"status_note": string | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "certificate_type_id"?: string | null,"cost_per_person"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"ends_on": string,"id"?: string,"kind": Database["public"]['Enums']["training_kind"],"location"?: string | null,"organizer": string,"request_id"?: string | null,"starts_on": string,"status"?: Database["public"]['Enums']["training_status"],"status_note"?: string | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "certificate_type_id"?: string | null,"cost_per_person"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"description"?: string | null,"ends_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["training_kind"],"location"?: string | null,"organizer"?: string,"request_id"?: string | null,"starts_on"?: string,"status"?: Database["public"]['Enums']["training_status"],"status_note"?: string | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_programs_certificate_type_id_fkey"
      columns: ["certificate_type_id"]
isOneToOne: false
      referencedRelation: "certificate_types"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_programs_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_programs_request_id_fkey"
      columns: ["request_id"]
isOneToOne: true
      referencedRelation: "training_requests"
      referencedColumns: ["id"]
    }
                  ]
                },"training_requests": {
                  Row: {
                    "cost": number,"created_at": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"ends_on": string,"id": string,"kind": Database["public"]['Enums']["training_kind"],"location": string | null,"number": string,"organizer": string,"program_id": string | null,"reason": string,"starts_on": string,"status": Database["public"]['Enums']["training_request_status"],"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "cost"?: number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on": string,"id"?: string,"kind": Database["public"]['Enums']["training_kind"],"location"?: string | null,"number": string,"organizer": string,"program_id"?: string | null,"reason": string,"starts_on": string,"status"?: Database["public"]['Enums']["training_request_status"],"title": string,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "cost"?: number,"created_at"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"ends_on"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["training_kind"],"location"?: string | null,"number"?: string,"organizer"?: string,"program_id"?: string | null,"reason"?: string,"starts_on"?: string,"status"?: Database["public"]['Enums']["training_request_status"],"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "training_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_requests_program_fkey"
      columns: ["program_id"]
isOneToOne: false
      referencedRelation: "training_programs"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "training_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"transfer_requests": {
                  Row: {
                    "created_at": string,"credit_amount": number,"deal_id": string,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"discount": number,"id": string,"new_deal_id": string | null,"new_list_price": number,"new_unit_id": string,"old_unit_id": string,"reason": string,"requested_by": string,"status": Database["public"]['Enums']["request_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credit_amount": number,"deal_id": string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"discount": number,"id"?: string,"new_deal_id"?: string | null,"new_list_price": number,"new_unit_id": string,"old_unit_id": string,"reason": string,"requested_by": string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"credit_amount"?: number,"deal_id"?: string,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"discount"?: number,"id"?: string,"new_deal_id"?: string | null,"new_list_price"?: number,"new_unit_id"?: string,"old_unit_id"?: string,"reason"?: string,"requested_by"?: string,"status"?: Database["public"]['Enums']["request_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "transfer_requests_deal_id_fkey"
      columns: ["deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfer_requests_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfer_requests_new_deal_id_fkey"
      columns: ["new_deal_id"]
isOneToOne: false
      referencedRelation: "deals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfer_requests_new_unit_id_fkey"
      columns: ["new_unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfer_requests_old_unit_id_fkey"
      columns: ["old_unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "transfer_requests_requested_by_fkey"
      columns: ["requested_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_price_history": {
                  Row: {
                    "changed_at": string,"changed_by": string | null,"id": string,"new_price": number | null,"old_price": number | null,"price_list_id": string | null,"unit_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_price"?: number | null,"old_price"?: number | null,"price_list_id"?: string | null,"unit_id": string
                  }
                  Update: {
                    "changed_at"?: string,"changed_by"?: string | null,"id"?: string,"new_price"?: number | null,"old_price"?: number | null,"price_list_id"?: string | null,"unit_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_price_history_changed_by_fkey"
      columns: ["changed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unit_price_history_price_list_id_fkey"
      columns: ["price_list_id"]
isOneToOne: false
      referencedRelation: "price_lists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "unit_price_history_unit_id_fkey"
      columns: ["unit_id"]
isOneToOne: false
      referencedRelation: "units"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_settings": {
                  Row: {
                    "booking_fee": number,"booking_proof_hours": number,"hold_hours": number,"id": boolean,"max_holds_per_person": number,"updated_at": string,"updated_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_fee"?: number,"booking_proof_hours"?: number,"hold_hours"?: number,"id"?: boolean,"max_holds_per_person"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Update: {
                    "booking_fee"?: number,"booking_proof_hours"?: number,"hold_hours"?: number,"id"?: boolean,"max_holds_per_person"?: number,"updated_at"?: string,"updated_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_settings_updated_by_fkey"
      columns: ["updated_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"unit_types": {
                  Row: {
                    "bathrooms": number,"bedrooms": number,"building_area": number,"created_at": string,"created_by": string | null,"deleted_at": string | null,"floor_plan_height": number | null,"floor_plan_path": string | null,"floor_plan_width": number | null,"floors": number,"id": string,"land_area": number,"name": string,"price_from": number | null,"project_id": string,"show_price": boolean,"slug": string,"sort_order": number,"specs": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "bathrooms": number,"bedrooms": number,"building_area": number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"floor_plan_height"?: number | null,"floor_plan_path"?: string | null,"floor_plan_width"?: number | null,"floors"?: number,"id"?: string,"land_area": number,"name": string,"price_from"?: number | null,"project_id": string,"show_price"?: boolean,"slug": string,"sort_order"?: number,"specs"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "bathrooms"?: number,"bedrooms"?: number,"building_area"?: number,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"floor_plan_height"?: number | null,"floor_plan_path"?: string | null,"floor_plan_width"?: number | null,"floors"?: number,"id"?: string,"land_area"?: number,"name"?: string,"price_from"?: number | null,"project_id"?: string,"show_price"?: boolean,"slug"?: string,"sort_order"?: number,"specs"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "unit_types_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"units": {
                  Row: {
                    "block": string,"building_area": number | null,"cluster": string | null,"code": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"excess_land_area": number,"facing": string | null,"held_by": string | null,"hold_expires_at": string | null,"hold_lead_id": string | null,"hold_note": string | null,"id": string,"is_corner": boolean,"land_area": number | null,"number": string,"position": Database["public"]['Enums']["unit_position"],"price": number | null,"project_id": string,"siteplan_points": Json | null,"siteplan_shape_id": string | null,"status": Database["public"]['Enums']["unit_status"],"unit_type_id": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "block": string,"building_area"?: number | null,"cluster"?: string | null,"code": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"excess_land_area"?: number,"facing"?: string | null,"held_by"?: string | null,"hold_expires_at"?: string | null,"hold_lead_id"?: string | null,"hold_note"?: string | null,"id"?: string,"is_corner"?: boolean,"land_area"?: number | null,"number": string,"position"?: Database["public"]['Enums']["unit_position"],"price"?: number | null,"project_id": string,"siteplan_points"?: Json | null,"siteplan_shape_id"?: string | null,"status"?: Database["public"]['Enums']["unit_status"],"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "block"?: string,"building_area"?: number | null,"cluster"?: string | null,"code"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"excess_land_area"?: number,"facing"?: string | null,"held_by"?: string | null,"hold_expires_at"?: string | null,"hold_lead_id"?: string | null,"hold_note"?: string | null,"id"?: string,"is_corner"?: boolean,"land_area"?: number | null,"number"?: string,"position"?: Database["public"]['Enums']["unit_position"],"price"?: number | null,"project_id"?: string,"siteplan_points"?: Json | null,"siteplan_shape_id"?: string | null,"status"?: Database["public"]['Enums']["unit_status"],"unit_type_id"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "units_held_by_fkey"
      columns: ["held_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "units_hold_lead_id_fkey"
      columns: ["hold_lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "units_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "units_unit_type_id_fkey"
      columns: ["unit_type_id"]
isOneToOne: false
      referencedRelation: "unit_types"
      referencedColumns: ["id"]
    }
                  ]
                },"user_roles": {
                  Row: {
                    "created_at": string,"created_by": string | null,"is_primary": boolean,"role": Database["public"]['Enums']["app_role"],"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"is_primary"?: boolean,"role": Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"is_primary"?: boolean,"role"?: Database["public"]['Enums']["app_role"],"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_roles_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"utm_touchpoints": {
                  Row: {
                    "created_at": string,"fbc": string | null,"fbclid": string | null,"fbp": string | null,"id": string,"landing_page_id": string | null,"landing_path": string | null,"lead_id": string | null,"occurred_at": string,"referrer": string | null,"utm_campaign": string | null,"utm_content": string | null,"utm_medium": string | null,"utm_source": string | null,"utm_term": string | null,"visitor_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"fbc"?: string | null,"fbclid"?: string | null,"fbp"?: string | null,"id"?: string,"landing_page_id"?: string | null,"landing_path"?: string | null,"lead_id"?: string | null,"occurred_at"?: string,"referrer"?: string | null,"utm_campaign"?: string | null,"utm_content"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null,"utm_term"?: string | null,"visitor_id"?: string | null
                  }
                  Update: {
                    "created_at"?: string,"fbc"?: string | null,"fbclid"?: string | null,"fbp"?: string | null,"id"?: string,"landing_page_id"?: string | null,"landing_path"?: string | null,"lead_id"?: string | null,"occurred_at"?: string,"referrer"?: string | null,"utm_campaign"?: string | null,"utm_content"?: string | null,"utm_medium"?: string | null,"utm_source"?: string | null,"utm_term"?: string | null,"visitor_id"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "utm_touchpoints_landing_page_id_fkey"
      columns: ["landing_page_id"]
isOneToOne: false
      referencedRelation: "landing_pages"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "utm_touchpoints_lead_id_fkey"
      columns: ["lead_id"]
isOneToOne: false
      referencedRelation: "leads"
      referencedColumns: ["id"]
    }
                  ]
                },"wa_templates": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"sort_order": number,"stage": Database["public"]['Enums']["lead_stage"] | null,"title": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"sort_order"?: number,"stage"?: Database["public"]['Enums']["lead_stage"] | null,"title": string,"updated_at"?: string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"sort_order"?: number,"stage"?: Database["public"]['Enums']["lead_stage"] | null,"title"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "wa_templates_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"warning_letter_evidence": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"letter_id": string,"mime_type": string,"path": string,"size_bytes": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"letter_id": string,"mime_type": string,"path": string,"size_bytes": number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"letter_id"?: string,"mime_type"?: string,"path"?: string,"size_bytes"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "warning_letter_evidence_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letter_evidence_letter_id_fkey"
      columns: ["letter_id"]
isOneToOne: false
      referencedRelation: "warning_letters"
      referencedColumns: ["id"]
    }
                  ]
                },"warning_letters": {
                  Row: {
                    "acknowledged_at": string | null,"cancel_note": string | null,"chronology": string,"created_at": string,"created_by": string | null,"decided_at": string | null,"decided_by": string | null,"decision_note": string | null,"employee_response": string | null,"employee_stamp_id": string | null,"id": string,"incident_on": string,"issued_on": string | null,"level": Database["public"]['Enums']["warning_level"],"number": string,"refused_at": string | null,"refused_by": string | null,"refused_note": string | null,"revoke_note": string | null,"revoked_at": string | null,"revoked_by": string | null,"status": Database["public"]['Enums']["warning_letter_status"],"submitted_at": string | null,"submitted_by": string | null,"suggested_level": Database["public"]['Enums']["warning_level"],"updated_at": string,"user_id": string,"valid_months": number,"valid_until": string | null,"violation": string
                  }
                  ComputedFields: never
                  Insert: {
                    "acknowledged_at"?: string | null,"cancel_note"?: string | null,"chronology": string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"employee_response"?: string | null,"employee_stamp_id"?: string | null,"id"?: string,"incident_on": string,"issued_on"?: string | null,"level": Database["public"]['Enums']["warning_level"],"number": string,"refused_at"?: string | null,"refused_by"?: string | null,"refused_note"?: string | null,"revoke_note"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"status"?: Database["public"]['Enums']["warning_letter_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"suggested_level": Database["public"]['Enums']["warning_level"],"updated_at"?: string,"user_id": string,"valid_months": number,"valid_until"?: string | null,"violation": string
                  }
                  Update: {
                    "acknowledged_at"?: string | null,"cancel_note"?: string | null,"chronology"?: string,"created_at"?: string,"created_by"?: string | null,"decided_at"?: string | null,"decided_by"?: string | null,"decision_note"?: string | null,"employee_response"?: string | null,"employee_stamp_id"?: string | null,"id"?: string,"incident_on"?: string,"issued_on"?: string | null,"level"?: Database["public"]['Enums']["warning_level"],"number"?: string,"refused_at"?: string | null,"refused_by"?: string | null,"refused_note"?: string | null,"revoke_note"?: string | null,"revoked_at"?: string | null,"revoked_by"?: string | null,"status"?: Database["public"]['Enums']["warning_letter_status"],"submitted_at"?: string | null,"submitted_by"?: string | null,"suggested_level"?: Database["public"]['Enums']["warning_level"],"updated_at"?: string,"user_id"?: string,"valid_months"?: number,"valid_until"?: string | null,"violation"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "warning_letters_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_decided_by_fkey"
      columns: ["decided_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_employee_stamp_id_fkey"
      columns: ["employee_stamp_id"]
isOneToOne: false
      referencedRelation: "approval_stamps"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_refused_by_fkey"
      columns: ["refused_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_submitted_by_fkey"
      columns: ["submitted_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "warning_letters_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"webauthn_challenges": {
                  Row: {
                    "challenge": string,"created_at": string,"expires_at": string,"id": string,"payload": NonNullable<Json>,"purpose": string,"used_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge": string,"created_at"?: string,"expires_at": string,"id"?: string,"payload"?: NonNullable<Json>,"purpose": string,"used_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "challenge"?: string,"created_at"?: string,"expires_at"?: string,"id"?: string,"payload"?: NonNullable<Json>,"purpose"?: string,"used_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webauthn_challenges_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"webauthn_credentials": {
                  Row: {
                    "counter": number,"created_at": string,"credential_id": string,"device_label": string | null,"id": string,"last_used_at": string | null,"public_key": string,"revoked_at": string | null,"revoked_by": string | null,"transports": (string)[],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "counter"?: number,"created_at"?: string,"credential_id": string,"device_label"?: string | null,"id"?: string,"last_used_at"?: string | null,"public_key": string,"revoked_at"?: string | null,"revoked_by"?: string | null,"transports"?: (string)[],"user_id": string
                  }
                  Update: {
                    "counter"?: number,"created_at"?: string,"credential_id"?: string,"device_label"?: string | null,"id"?: string,"last_used_at"?: string | null,"public_key"?: string,"revoked_at"?: string | null,"revoked_by"?: string | null,"transports"?: (string)[],"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "webauthn_credentials_revoked_by_fkey"
      columns: ["revoked_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "webauthn_credentials_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_locations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"deleted_at": string | null,"id": string,"is_active": boolean,"kind": Database["public"]['Enums']["work_location_kind"],"lat": number,"lng": number,"name": string,"project_id": string | null,"radius_m": number,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_active"?: boolean,"kind": Database["public"]['Enums']["work_location_kind"],"lat": number,"lng": number,"name": string,"project_id"?: string | null,"radius_m"?: number,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"deleted_at"?: string | null,"id"?: string,"is_active"?: boolean,"kind"?: Database["public"]['Enums']["work_location_kind"],"lat"?: number,"lng"?: number,"name"?: string,"project_id"?: string | null,"radius_m"?: number,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_locations_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"work_reports": {
                  Row: {
                    "attachments": NonNullable<Json>,"content": string,"created_at": string,"id": string,"kind": Database["public"]['Enums']["work_report_kind"],"updated_at": string,"user_id": string,"work_date": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachments"?: NonNullable<Json>,"content": string,"created_at"?: string,"id"?: string,"kind": Database["public"]['Enums']["work_report_kind"],"updated_at"?: string,"user_id": string,"work_date": string
                  }
                  Update: {
                    "attachments"?: NonNullable<Json>,"content"?: string,"created_at"?: string,"id"?: string,"kind"?: Database["public"]['Enums']["work_report_kind"],"updated_at"?: string,"user_id"?: string,"work_date"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_reports_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"work_schedules": {
                  Row: {
                    "created_at": string,"created_by": string | null,"end_time": string,"id": string,"late_tolerance_min": number,"role": Database["public"]['Enums']["app_role"] | null,"scope": Database["public"]['Enums']["schedule_scope"],"start_time": string,"updated_at": string,"user_id": string | null,"work_location_id": string | null,"workdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"end_time": string,"id"?: string,"late_tolerance_min"?: number,"role"?: Database["public"]['Enums']["app_role"] | null,"scope": Database["public"]['Enums']["schedule_scope"],"start_time": string,"updated_at"?: string,"user_id"?: string | null,"work_location_id"?: string | null,"workdays"?: (number)[]
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"end_time"?: string,"id"?: string,"late_tolerance_min"?: number,"role"?: Database["public"]['Enums']["app_role"] | null,"scope"?: Database["public"]['Enums']["schedule_scope"],"start_time"?: string,"updated_at"?: string,"user_id"?: string | null,"work_location_id"?: string | null,"workdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "work_schedules_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "work_schedules_work_location_id_fkey"
      columns: ["work_location_id"]
isOneToOne: false
      referencedRelation: "work_locations"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "asset_register": {
                  Row: {
                    "acknowledged_at": string | null,"assignment_id": string | null,"assignment_number": string | null,"book_value": number | null,"brand": string | null,"category": Database["public"]['Enums']["asset_category"],"code": string,"condition": Database["public"]['Enums']["asset_condition"],"created_at": string,"disposal_kind": Database["public"]['Enums']["asset_disposal"] | null,"disposal_note": string | null,"disposal_value": number | null,"disposed_on": string | null,"handed_at": string | null,"holder_id": string | null,"id": string,"location": string | null,"model": string | null,"monthly_depreciation": number | null,"name": string,"notes": string | null,"photo_path": string | null,"plate_number": string | null,"purchase_date": string,"purchase_price": number,"residual_value": number,"serial_number": string | null,"status": Database["public"]['Enums']["asset_status"],"updated_at": string,"useful_life_months": number
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "asset_assignments_user_id_fkey"
      columns: ["holder_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"employee_compensation": {
                  Row: {
                    "base_salary": number | null,"fixed_allowance": number | null,"since": string | null,"source": string | null,"source_id": string | null,"user_id": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    
                  ]
                },"hr_checklist_overview": {
                  Row: {
                    "base_date": string | null,"cancel_note": string | null,"completed_at": string | null,"created_at": string,"deactivated_at": string | null,"id": string,"kind": Database["public"]['Enums']["hr_checklist_kind"],"last_day": string | null,"manager_id": string | null,"note": string | null,"reason": Database["public"]['Enums']["offboarding_reason"] | null,"status": Database["public"]['Enums']["hr_checklist_status"],"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                           "base_date"?: never,"cancel_note"?: string | null,"completed_at"?: string | null,"created_at"?: string | null,"deactivated_at"?: string | null,"id"?: string | null,"kind"?: Database["public"]['Enums']["hr_checklist_kind"] | null,"last_day"?: string | null,"manager_id"?: never,"note"?: string | null,"reason"?: Database["public"]['Enums']["offboarding_reason"] | null,"status"?: Database["public"]['Enums']["hr_checklist_status"] | null,"user_id"?: string | null
                         }
                        Update: {
                           "base_date"?: never,"cancel_note"?: string | null,"completed_at"?: string | null,"created_at"?: string | null,"deactivated_at"?: string | null,"id"?: string | null,"kind"?: Database["public"]['Enums']["hr_checklist_kind"] | null,"last_day"?: string | null,"manager_id"?: never,"note"?: string | null,"reason"?: Database["public"]['Enums']["offboarding_reason"] | null,"status"?: Database["public"]['Enums']["hr_checklist_status"] | null,"user_id"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "hr_checklists_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"hr_checklist_task_list": {
                  Row: {
                    "checklist_id": string,"description": string | null,"done_at": string | null,"done_by": string | null,"due_days": number,"due_on": string | null,"id": string,"note": string | null,"party": Database["public"]['Enums']["hr_checklist_party"],"system_key": string | null,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                           "checklist_id"?: string | null,"description"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_days"?: number | null,"due_on"?: never,"id"?: string | null,"note"?: string | null,"party"?: Database["public"]['Enums']["hr_checklist_party"] | null,"system_key"?: string | null,"title"?: string | null
                         }
                        Update: {
                           "checklist_id"?: string | null,"description"?: string | null,"done_at"?: string | null,"done_by"?: string | null,"due_days"?: number | null,"due_on"?: never,"id"?: string | null,"note"?: string | null,"party"?: Database["public"]['Enums']["hr_checklist_party"] | null,"system_key"?: string | null,"title"?: string | null
                         }
                        Relationships: [
                    {
      foreignKeyName: "hr_checklist_tasks_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "hr_checklist_overview"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklist_tasks_checklist_id_fkey"
      columns: ["checklist_id"]
isOneToOne: false
      referencedRelation: "hr_checklists"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "hr_checklist_tasks_done_by_fkey"
      columns: ["done_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "acknowledge_asset":
{ Args: { "p_assignment": string }; Returns: undefined
                           },
"acknowledge_performance_review":
{ Args: { "p_comment"?: string,"p_review": string }; Returns: undefined
                           },
"add_customer_document":
{ Args: { "p_kind": Database["public"]['Enums']["customer_document_kind"],"p_lead": string,"p_mime": string,"p_note"?: string,"p_path": string,"p_size": number }; Returns: string
                           },
"add_employee_certificate":
{ Args: { "p_expires_on"?: string,"p_issued_on"?: string,"p_mime": string,"p_note"?: string,"p_number"?: string,"p_path": string,"p_size": number,"p_type": string,"p_user": string }; Returns: string
                           },
"add_employee_document":
{ Args: { "p_expires_on"?: string,"p_issued_on"?: string,"p_kind": Database["public"]['Enums']["employee_document_kind"],"p_mime": string,"p_note"?: string,"p_number"?: string,"p_path": string,"p_size": number,"p_user": string }; Returns: string
                           },
"add_training_certificate":
{ Args: { "p_expires_on"?: string,"p_issued_on"?: string,"p_mime": string,"p_number"?: string,"p_participant": string,"p_path": string,"p_size": number }; Returns: string
                           },
"adjust_leave_balance":
{ Args: { "p_days": number,"p_note": string,"p_user": string }; Returns: undefined
                           },
"agent_available_units":
{ Args: { "p_project"?: string }; Returns: {
              "building_area": number,"cluster": string,"code": string,"facing": string,"id": string,"land_area": number,"position": Database["public"]['Enums']["unit_position"],"price": number,"project_id": string,"project_name": string,"project_slug": string,"type_name": string
            }[]
                           },
"agent_lead_names":
{ Args: { "p_leads": (string)[] }; Returns: {
              "full_name": string,"id": string,"marketing_name": string,"stage": Database["public"]['Enums']["lead_stage"]
            }[]
                           },
"agent_portal_enabled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"agent_register_claim":
{ Args: { "p_consent": boolean,"p_full_name": string,"p_note"?: string,"p_phone": string,"p_project"?: string }; Returns: string
                           },
"announcement_readers":
{ Args: { "p_id": string }; Returns: {
              "full_name": string,"nip": string,"read_at": string,"user_id": string
            }[]
                           },
"announcement_stats":
{ Args: { "p_ids": (string)[] }; Returns: {
              "announcement_id": string,"reads": number,"recipients": number
            }[]
                           },
"apply_due_employment_changes":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"apply_due_employment_contracts":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"apply_due_price_lists":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"approval_escalate":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"approve_commission_payout":
{ Args: { "p_payout": string }; Returns: undefined
                           },
"approve_referral_reward":
{ Args: { "p_reward": string }; Returns: undefined
                           },
"approve_sales_commission_payout":
{ Args: { "p_payout": string }; Returns: undefined
                           },
"asset_depreciation_schedule":
{ Args: { "p_asset": string }; Returns: {
              "accumulated": number,"book_value": number,"depreciation": number,"period": string
            }[]
                           },
"assign_asset":
{ Args: { "p_asset": string,"p_condition": Database["public"]['Enums']["asset_condition"],"p_note"?: string,"p_user": string }; Returns: Json
                           },
"assign_to_project":
{ Args: { "p_project": string,"p_role": Database["public"]['Enums']["project_role"],"p_user": string }; Returns: undefined
                           },
"attach_referral_code":
{ Args: { "p_code": string,"p_lead": string }; Returns: undefined
                           },
"attach_referral_from_form":
{ Args: { "p_code": string,"p_lead": string }; Returns: boolean
                           },
"attendance_clock":
{ Args: { "p_accuracy": number,"p_kind": Database["public"]['Enums']["attendance_kind"],"p_lat": number,"p_lng": number,"p_photo_path": string }; Returns: Json
                           },
"attendance_clock_out_sweep":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"book_unit":
{ Args: { "p_lead": string,"p_method": Database["public"]['Enums']["payment_method"],"p_note"?: string,"p_unit": string }; Returns: string
                           },
"buyer_transfer_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "buyer_name": string,"buyer_nik": string,"buyer_phone": string,"created_at": string,"deal_code": string,"deal_id": string,"fee_amount": number,"has_fee_proof": boolean,"id": string,"old_buyer_name": string,"project_name": string,"reason": string,"requested_by_name": string,"unit_code": string
            }[]
                           },
"cancel_agent_claim":
{ Args: { "p_claim": string,"p_reason": string }; Returns: undefined
                           },
"cancel_booking":
{ Args: { "p_deal": string,"p_reason": string }; Returns: undefined
                           },
"cancel_checklist":
{ Args: { "p_checklist": string,"p_note": string }; Returns: undefined
                           },
"cancel_employment_change":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"cancel_employment_contract":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"cancel_hr_letter":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_interview":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_leave_request":
{ Args: { "p_id": string,"p_note"?: string }; Returns: Database["public"]['Enums']["leave_status"]
                           },
"cancel_overtime_request":
{ Args: { "p_id": string,"p_note"?: string }; Returns: Database["public"]['Enums']["overtime_status"]
                           },
"cancel_price_list":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_training_request":
{ Args: { "p_id": string }; Returns: undefined
                           },
"cancel_warning_letter":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"cancellation_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "buyer_name": string,"created_at": string,"deal_code": string,"deal_id": string,"forfeit": number,"id": string,"paid_total": number,"penalty": number,"project_name": string,"reason": string,"refund_amount": number,"requested_by_name": string,"stage": Database["public"]['Enums']["deal_status"],"unit_code": string
            }[]
                           },
"certificate_compliance":
{ Args: { "p_user"?: string }; Returns: {
              "certificate_type_id": string,"document_id": string,"expires_on": string,"full_name": string,"nip": string,"status": string,"type_name": string,"user_id": string
            }[]
                           },
"certificate_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"change_candidates":
{ Args: Record<PropertyKey, never>; Returns: {
              "base_salary": number,"fixed_allowance": number,"full_name": string,"location_id": string,"location_name": string,"manager_id": string,"manager_name": string,"nip": string,"position_id": string,"position_level": number,"position_title": string,"user_id": string
            }[]
                           },
"chat_can_take":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"chat_on_duty_marketing":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"chat_record_usage":
{ Args: { "p_input_tokens": number,"p_output_tokens": number }; Returns: undefined
                           },
"checklist_recipients":
{ Args: { "p_checklist": string }; Returns: {
              "tasks": number,"user_id": string
            }[]
                           },
"claim_announcement_notice":
{ Args: { "p_id": string }; Returns: string[]
                           },
"clear_unit_type_floor_plan":
{ Args: { "p_type": string }; Returns: string
                           },
"clock_attendance":
{ Args: { "p_accuracy": number,"p_captured_at"?: string,"p_client_id": string,"p_kind": Database["public"]['Enums']["attendance_kind"],"p_lat": number,"p_liveness"?: Database["public"]['Enums']["attendance_liveness"],"p_lng": number,"p_photo_path": string }; Returns: Json
                           },
"close_employee_loan":
{ Args: { "p_id": string,"p_note": string,"p_status": Database["public"]['Enums']["employee_loan_status"] }; Returns: undefined
                           },
"close_performance_cycle":
{ Args: { "p_cycle": string }; Returns: undefined
                           },
"close_training_program":
{ Args: { "p_id": string,"p_note"?: string,"p_status": Database["public"]['Enums']["training_status"] }; Returns: undefined
                           },
"consumer_analysis_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "conclusion": string,"created_at": string,"dp_capacity": number,"full_name": string,"id": string,"kpr_installment": number,"kpr_ratio": number,"lead_id": string,"max_ratio": number,"number": string,"price": number,"project_name": string,"recommendation": string,"requested_by_name": string,"total_income": number,"unit_code": string
            }[]
                           },
"contract_candidates":
{ Args: Record<PropertyKey, never>; Returns: {
              "employment_status": Database["public"]['Enums']["employment_status"],"ends_on": string,"full_name": string,"joined_on": string,"location_name": string,"nip": string,"position_title": string,"user_id": string
            }[]
                           },
"create_landing_variant":
{ Args: { "p_parent": string,"p_source"?: string }; Returns: string
                           },
"create_payment_schedule":
{ Args: { "p_deal": string,"p_down_payment"?: number,"p_months"?: number,"p_start"?: string }; Returns: number
                           },
"create_referral_code":
{ Args: { "p_holder_name": string,"p_holder_phone": string,"p_lead"?: string }; Returns: string
                           },
"create_sales_offer":
{ Args: { "p_down_payment"?: number,"p_lead": string,"p_method": Database["public"]['Enums']["payment_method"],"p_monthly"?: number,"p_months"?: number,"p_note"?: string,"p_promo"?: string,"p_rate"?: number,"p_schedule": Json,"p_tenor"?: number,"p_unit": string,"p_valid_until": string }; Returns: string
                           },
"crm_agenda_sweep":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"crm_managers":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"crm_report":
{ Args: { "p_from": string,"p_project"?: string,"p_to": string }; Returns: Json
                           },
"crm_sales_report":
{ Args: { "p_from": string,"p_project"?: string,"p_to": string }; Returns: {
              "buyer_name": string,"closed_at": string,"code": string,"deal_id": string,"discount": number,"final_price": number,"list_price": number,"marketing_name": string,"paid": number,"payment_method": Database["public"]['Enums']["payment_method"],"project_name": string,"status": Database["public"]['Enums']["deal_status"],"unit_code": string
            }[]
                           },
"crm_sla_sweep":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"custom_access_token_hook":
{ Args: { "event": Json }; Returns: Json
                           },
"deal_list":
{ Args: { "p_lead"?: string }; Returns: {
              "booking_due_at": string,"booking_fee": number,"booking_fee_status": Database["public"]['Enums']["booking_fee_status"],"booking_paid_on": string,"booking_reject_reason": string,"cancel_reason": string,"code": string,"created_at": string,"final_price": number,"has_proof": boolean,"id": string,"lead_id": string,"lead_name": string,"lead_phone": string,"marketing_id": string,"marketing_name": string,"payment_method": Database["public"]['Enums']["payment_method"],"project_name": string,"status": Database["public"]['Enums']["deal_status"],"unit_code": string
            }[]
                           },
"decide_attendance_correction":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_attendance_exception":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_buyer_transfer":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_cancellation":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_consumer_analysis":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_discount":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_employee_loan":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_employment_change":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_employment_contract":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_hr_letter":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_leave_request":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_overtime_request":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_ppjb":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_price_list":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_spr":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_training_request":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_unit_transfer":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decide_warning_letter":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_decision": Database["public"]['Enums']["approval_decision"],"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_note"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"decline_employment_contract":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"delete_asset":
{ Args: { "p_asset": string }; Returns: undefined
                           },
"delete_checklist_template":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_competency_template":
{ Args: { "p_position": string }; Returns: undefined
                           },
"delete_marketing_spend":
{ Args: { "p_spend": string }; Returns: undefined
                           },
"delete_payroll_period":
{ Args: { "p_id": string }; Returns: undefined
                           },
"delete_team":
{ Args: { "p_team": string }; Returns: undefined
                           },
"discount_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "amount": number,"buyer_name": string,"created_at": string,"current_discount": number,"deal_code": string,"deal_id": string,"id": string,"list_price": number,"project_name": string,"reason": string,"requested_by_name": string,"unit_code": string
            }[]
                           },
"dispose_asset":
{ Args: { "p_asset": string,"p_kind": Database["public"]['Enums']["asset_disposal"],"p_note"?: string,"p_on": string,"p_value"?: number }; Returns: undefined
                           },
"document_hash":
{ Args: { "p_doc_id": string,"p_doc_type": Database["public"]['Enums']["approval_doc_type"] }; Returns: string
                           },
"employee_card_avatar":
{ Args: { "p_token": string }; Returns: string
                           },
"employee_document_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"employment_change_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "cancel_note": string,"change_location": boolean,"change_manager": boolean,"change_position": boolean,"change_salary": boolean,"company_stamp": Json,"decision_note": string,"effective_on": string,"from_allowance": number,"from_base_salary": number,"from_location": string,"from_manager": string,"from_position": string,"full_name": string,"id": string,"kind": Database["public"]['Enums']["employment_change_kind"],"nip": string,"note": string,"number": string,"reason": string,"status": Database["public"]['Enums']["employment_change_status"],"submitted_by_name": string,"to_allowance": number,"to_base_salary": number,"to_location": string,"to_location_id": string,"to_manager": string,"to_manager_id": string,"to_position": string,"to_position_id": string,"user_id": string
            }[]
                           },
"employment_contract_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "address": string,"base_salary": number,"birth_date": string,"birth_place": string,"clauses": Json,"company_stamp": Json,"document_id": string,"employee_stamp": Json,"employment_status": Database["public"]['Enums']["employment_status"],"ends_on": string,"extra_terms": string,"fixed_allowance": number,"full_name": string,"id": string,"meterai_serial": string,"nip": string,"number": string,"position_name": string,"starts_on": string,"status": Database["public"]['Enums']["employment_contract_status"],"submitted_by_name": string,"title": string,"user_id": string,"work_location_name": string
            }[]
                           },
"employment_end_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"end_employee_component":
{ Args: { "p_id": string,"p_to": string }; Returns: undefined
                           },
"expire_agent_claims":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"expire_unpaid_bookings":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"extend_agent_claim":
{ Args: { "p_claim": string,"p_days": number }; Returns: string
                           },
"face_enrolled_users":
{ Args: Record<PropertyKey, never>; Returns: string[]
                           },
"face_template_key":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"finalize_performance_review":
{ Args: { "p_note"?: string,"p_review": string }; Returns: undefined
                           },
"hire_applicant":
{ Args: { "p_application": string,"p_user": string }; Returns: undefined
                           },
"hold_unit":
{ Args: { "p_lead"?: string,"p_note"?: string,"p_unit": string }; Returns: string
                           },
"hr_letter_candidates":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"is_active": boolean,"nip": string,"user_id": string
            }[]
                           },
"ingest_meta_lead":
{ Args: { "p_email": string,"p_event": string,"p_form_id": string,"p_form_name": string,"p_full_name": string,"p_note": string,"p_phone": string }; Returns: {
              "already": boolean,"is_new": boolean,"lead_id": string
            }[]
                           },
"kpr_advance":
{ Args: { "p_akad_date"?: string,"p_application": string,"p_approved_amount"?: number,"p_note"?: string,"p_sp3k_date"?: string,"p_sp3k_number"?: string,"p_sp3k_valid_until"?: string,"p_stage": Database["public"]['Enums']["kpr_stage"] }; Returns: undefined
                           },
"kpr_create":
{ Args: { "p_amount": number,"p_bank": string,"p_deal": string,"p_note"?: string,"p_tenor": number }; Returns: string
                           },
"kpr_disburse":
{ Args: { "p_amount": number,"p_application": string,"p_date": string,"p_kind": Database["public"]['Enums']["kpr_disbursement_kind"],"p_label": string }; Returns: string
                           },
"landing_page_report":
{ Args: { "p_from": string,"p_project"?: string,"p_to": string }; Returns: {
              "closings": number,"content_status": Database["public"]['Enums']["content_status"],"is_deleted": boolean,"landing_page_id": string,"leads": number,"project_name": string,"slug": string,"title": string,"traffic_weight": number,"variant_id": string,"variant_key": string,"visitors": number,"visits": number
            }[]
                           },
"lead_duplicates":
{ Args: { "p_lead": string }; Returns: {
              "created_at": string,"email": string,"full_name": string,"id": string,"phone": string,"reason": string,"stage": Database["public"]['Enums']["lead_stage"]
            }[]
                           },
"leave_balance":
{ Args: { "p_user"?: string }; Returns: {
              "adjusted": number,"annual": number,"available": number,"carried": number,"carry_expires_on": string,"eligible_on": string,"next_grant_on": string,"pending": number,"used": number
            }[]
                           },
"leave_daily":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"leave_day_preview":
{ Args: { "p_ends_on": string,"p_half"?: Database["public"]['Enums']["leave_half"],"p_starts_on": string,"p_type": string,"p_user"?: string }; Returns: number
                           },
"leave_period_report":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "days": number,"ends_on": string,"half": Database["public"]['Enums']["leave_half"],"id": string,"number": string,"paid": boolean,"period_days": number,"starts_on": string,"type_name": string,"user_id": string,"uses_balance": boolean
            }[]
                           },
"log_export":
{ Args: { "p_detail": Json,"p_report": string }; Returns: undefined
                           },
"mark_announcement_read":
{ Args: { "p_id": string }; Returns: undefined
                           },
"mark_offer_sent":
{ Args: { "p_offer": string }; Returns: undefined
                           },
"merge_leads":
{ Args: { "p_duplicate": string,"p_primary": string }; Returns: undefined
                           },
"meta_campaign_report":
{ Args: { "p_from": string,"p_project"?: string,"p_to": string }; Returns: {
              "campaign_id": string,"clicks": number,"closings": number,"impressions": number,"leads": number,"meta_leads": number,"name": string,"project_name": string,"spend": number
            }[]
                           },
"meta_capi_disable":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"meta_leadgen_claim":
{ Args: { "p_limit": number,"p_worker_url"?: string }; Returns: {
              "ad_id": string | null,
"attempts": number,
"created_at": string,
"form_id": string | null,
"id": string,
"last_error": string | null,
"lead_id": string | null,
"leadgen_id": string,
"meta_created_at": string | null,
"next_attempt_at": string,
"page_id": string | null,
"processed_at": string | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "meta_leadgen_events"
        isOneToOne: false
        isSetofReturn: true
      } },
"meta_leadgen_fail":
{ Args: { "p_error": string,"p_event": string,"p_permanent"?: boolean }; Returns: undefined
                           },
"meta_leadgen_receive":
{ Args: { "p_items": Json }; Returns: number
                           },
"meta_outbox_claim":
{ Args: { "p_limit": number,"p_worker_url"?: string }; Returns: {
              "action_source": string,
"attempts": number,
"created_at": string,
"event_id": string,
"event_name": string,
"event_time": string,
"id": string,
"last_error": string | null,
"lead_id": string | null,
"next_attempt_at": string,
"payload": NonNullable<Json>,
"response": Json | null,
"sent_at": string | null,
"status": string
            }[]
                          SetofOptions: {
        from: "*"
        to: "meta_event_outbox"
        isOneToOne: false
        isSetofReturn: true
      } },
"meta_outbox_finish":
{ Args: { "p_error"?: string,"p_ids": (string)[],"p_ok": boolean,"p_response"?: Json }; Returns: undefined
                           },
"meta_spend_apply":
{ Args: { "p_month": string,"p_rows": Json }; Returns: number
                           },
"meta_spend_claim":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"meta_spend_disable":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"meta_spend_failed":
{ Args: { "p_error": string }; Returns: undefined
                           },
"meta_spend_status":
{ Args: Record<PropertyKey, never>; Returns: {
              "last_error": string,"synced_at": string
            }[]
                           },
"meta_worker_secret":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"move_application":
{ Args: { "p_emailed"?: boolean,"p_id": string,"p_note"?: string,"p_status": Database["public"]['Enums']["application_status"] }; Returns: undefined
                           },
"my_agent_claims":
{ Args: Record<PropertyKey, never>; Returns: {
              "cancel_reason": string,"closed_at": string,"created_at": string,"expires_at": string,"full_name": string,"id": string,"lead_id": string,"marketing_name": string,"phone": string,"project_name": string,"stage": Database["public"]['Enums']["lead_stage"],"status": Database["public"]['Enums']["agent_claim_status"]
            }[]
                           },
"my_announcements":
{ Args: { "p_limit"?: number }; Returns: {
              "body": string,"created_by": string,"id": string,"must_read": boolean,"publish_at": string,"read_at": string,"title": string
            }[]
                           },
"my_face_enrolled":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"my_inherited_duties":
{ Args: Record<PropertyKey, never>; Returns: {
              "position_title": string,"role": Database["public"]['Enums']["app_role"]
            }[]
                           },
"normalize_phone_id":
{ Args: { "input": string }; Returns: string
                           },
"notification_approvers":
{ Args: { "p_user": string }; Returns: string[]
                           },
"offboarding_sweep":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"open_approval_assignees":
{ Args: { "p_doc_id": string,"p_doc_type": Database["public"]['Enums']["approval_doc_type"] }; Returns: (string)[]
                           },
"open_performance_cycle":
{ Args: { "p_manager_due": string,"p_name": string,"p_period_end": string,"p_period_start": string,"p_self_due": string }; Returns: string
                           },
"overtime_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "actual_minutes": number,"amount": number,"hourly_wage": number,"id": string,"paid_minutes": number,"weighted_hours": number
            }[]
                           },
"pay_commission_payout":
{ Args: { "p_paid_on": string,"p_payout": string,"p_proof_path": string,"p_transfer_ref": string }; Returns: undefined
                           },
"pay_referral_reward":
{ Args: { "p_paid_on": string,"p_proof_path": string,"p_reward": string,"p_transfer_ref": string }; Returns: undefined
                           },
"pay_sales_commission_payout":
{ Args: { "p_paid_on": string,"p_payout": string,"p_proof_path": string,"p_transfer_ref": string }; Returns: undefined
                           },
"payment_due_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"payroll_period_inputs":
{ Args: { "p_from": string,"p_to": string,"p_year": number }; Returns: Json
                           },
"performance_reminders":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"performance_review_items":
{ Args: { "p_reviews": (string)[] }; Returns: {
              "description": string,"id": string,"kind": Database["public"]['Enums']["performance_item_kind"],"manager_note": string,"manager_score": number,"review_id": string,"self_note": string,"self_score": number,"sort": number,"title": string,"weight": number
            }[]
                           },
"performance_review_list":
{ Args: Record<PropertyKey, never>; Returns: {
              "acknowledged_at": string,"appraiser_id": string,"appraiser_name": string,"can_appraise": boolean,"competency_score": number,"cycle_id": string,"cycle_name": string,"cycle_status": Database["public"]['Enums']["performance_cycle_status"],"employee_comment": string,"final_score": number,"finalized_at": string,"full_name": string,"goal_score": number,"goal_weight": number,"goals_set_at": string,"grade": string,"hr_note": string,"id": string,"is_mine": boolean,"manager_comment": string,"manager_due": string,"manager_submitted_at": string,"nip": string,"period_end": string,"period_start": string,"position_title": string,"self_comment": string,"self_due": string,"self_submitted_at": string,"status": Database["public"]['Enums']["performance_review_status"],"user_id": string
            }[]
                           },
"ppjb_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "buyer_name": string,"created_at": string,"deal_code": string,"deal_id": string,"final_price": number,"id": string,"payment_method": Database["public"]['Enums']["payment_method"],"project_name": string,"requested_by_name": string,"spr_number": string,"unit_code": string
            }[]
                           },
"price_agent_commission":
{ Args: { "p_commission": string,"p_sale_price": number,"p_unit_code"?: string }; Returns: number
                           },
"price_list_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "affected_units": number,"effective_at": string,"excess_land_price": number,"garden_surcharge": number,"hook_surcharge": number,"id": string,"items": Json,"name": string,"note": string,"override_count": number,"project_name": string,"submitted_at": string,"submitted_by_name": string,"version": number
            }[]
                           },
"price_list_preview":
{ Args: { "p_id": string }; Returns: {
              "new_price": number,"old_price": number,"type_name": string,"unit_code": string,"unit_id": string,"unit_status": Database["public"]['Enums']["unit_status"]
            }[]
                           },
"promote_landing_variant":
{ Args: { "p_variant": string }; Returns: undefined
                           },
"publish_due_announcements":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"rate_limit_hit":
{ Args: { "p_key": string,"p_max": number,"p_window_seconds": number }; Returns: boolean
                           },
"reassign_lead":
{ Args: { "p_lead": string,"p_to"?: string }; Returns: undefined
                           },
"recompute_sales_commission":
{ Args: { "p_commission": string }; Returns: undefined
                           },
"record_akad":
{ Args: { "p_ajb_date": string,"p_ajb_number": string,"p_akad_date": string,"p_deal": string,"p_path"?: string,"p_ppat_name": string }; Returns: undefined
                           },
"record_bast_signed":
{ Args: { "p_deal": string,"p_path": string }; Returns: undefined
                           },
"record_handover":
{ Args: { "p_date": string,"p_deal": string,"p_keys": number,"p_meter_electric"?: string,"p_meter_water"?: string,"p_note"?: string }; Returns: string
                           },
"record_landing_visit":
{ Args: { "p_page": string,"p_visitor": string }; Returns: boolean
                           },
"record_ppjb_signed":
{ Args: { "p_deal": string,"p_meterai_serial": string,"p_path": string }; Returns: undefined
                           },
"record_refund":
{ Args: { "p_paid_on": string,"p_path": string,"p_request": string }; Returns: undefined
                           },
"record_spr_signed":
{ Args: { "p_deal": string,"p_meterai_serial": string,"p_path": string }; Returns: undefined
                           },
"record_training_result":
{ Args: { "p_attendance": Database["public"]['Enums']["training_attendance"],"p_note"?: string,"p_participant": string,"p_result"?: Database["public"]['Enums']["training_result"],"p_score"?: number }; Returns: undefined
                           },
"referral_lead_names":
{ Args: { "p_leads": (string)[] }; Returns: {
              "full_name": string,"id": string,"stage": Database["public"]['Enums']["lead_stage"]
            }[]
                           },
"refuse_warning_letter":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"reissue_employee_card":
{ Args: { "p_user": string }; Returns: string
                           },
"reject_hr_letter":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"release_chat":
{ Args: { "p_session": string }; Returns: undefined
                           },
"release_expired_holds":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"release_unit_hold":
{ Args: { "p_unit": string }; Returns: undefined
                           },
"remove_bpjs_rate":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_certificate_type":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_customer_document":
{ Args: { "p_document": string }; Returns: undefined
                           },
"remove_employee_document":
{ Args: { "p_document": string }; Returns: undefined
                           },
"remove_hr_letter_type":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_leave_type":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_payroll_component":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_pph21_bracket":
{ Args: { "p_id": string }; Returns: undefined
                           },
"remove_public_holiday":
{ Args: { "p_on": string }; Returns: undefined
                           },
"remove_team_member":
{ Args: { "p_team": string,"p_user": string }; Returns: undefined
                           },
"reorder_landing_blocks":
{ Args: { "p_ids": (string)[],"p_page": string }; Returns: undefined
                           },
"request_attendance_exception":
{ Args: { "p_accuracy": number,"p_kind": Database["public"]['Enums']["attendance_kind"],"p_lat": number,"p_lng": number,"p_photo_path": string,"p_reason": string }; Returns: string
                           },
"request_buyer_transfer":
{ Args: { "p_address": string,"p_birth_date"?: string,"p_birth_place"?: string,"p_deal": string,"p_email"?: string,"p_fee_path"?: string,"p_full_name": string,"p_nik": string,"p_occupation"?: string,"p_phone": string,"p_reason": string }; Returns: string
                           },
"request_cancellation":
{ Args: { "p_deal": string,"p_reason": string }; Returns: string
                           },
"request_clock_out_correction":
{ Args: { "p_clock_out_at": string,"p_reason": string,"p_record": string }; Returns: string
                           },
"request_consumer_analysis":
{ Args: { "p_address"?: string,"p_birth_date"?: string,"p_conclusion": string,"p_dependents"?: number,"p_dp_capacity"?: number,"p_employer"?: string,"p_employment_type": string,"p_existing_installments"?: number,"p_full_name": string,"p_job_title"?: string,"p_kpr_installment": number,"p_kpr_rate_percent": number,"p_kpr_tenor_years": number,"p_lead": string,"p_living_cost"?: number,"p_marital_status": string,"p_monthly_income": number,"p_nik"?: string,"p_other_income"?: number,"p_price": number,"p_reasons"?: (string)[],"p_recommendation": string,"p_spouse_income"?: number,"p_unit"?: string,"p_work_years"?: number }; Returns: string
                           },
"request_discount":
{ Args: { "p_amount"?: number,"p_deal": string,"p_promo"?: string,"p_reason"?: string }; Returns: Json
                           },
"request_employee_loan":
{ Args: { "p_amount": number,"p_id": string,"p_installment": number,"p_purpose": string,"p_start_month": string,"p_user": string }; Returns: string
                           },
"request_hr_letter":
{ Args: { "p_destination"?: string,"p_purpose": string,"p_task_ends_on"?: string,"p_task_starts_on"?: string,"p_type": string,"p_user"?: string }; Returns: string
                           },
"request_leave":
{ Args: { "p_attachment_path"?: string,"p_attachment_type"?: string,"p_ends_on": string,"p_half"?: Database["public"]['Enums']["leave_half"],"p_handover"?: string,"p_reason": string,"p_starts_on": string,"p_type": string,"p_user"?: string }; Returns: string
                           },
"request_overtime":
{ Args: { "p_ends_at": string,"p_reason": string,"p_starts_at": string,"p_user"?: string }; Returns: string
                           },
"request_ppjb":
{ Args: { "p_deal": string }; Returns: string
                           },
"request_spr":
{ Args: { "p_address": string,"p_birth_date"?: string,"p_birth_place"?: string,"p_deal": string,"p_email"?: string,"p_full_name": string,"p_nik": string,"p_occupation"?: string }; Returns: string
                           },
"request_unit_transfer":
{ Args: { "p_deal": string,"p_reason": string,"p_unit": string }; Returns: string
                           },
"retry_meta_event":
{ Args: { "p_event": string }; Returns: undefined
                           },
"retry_meta_leadgen":
{ Args: { "p_event": string }; Returns: undefined
                           },
"return_asset":
{ Args: { "p_assignment": string,"p_condition": Database["public"]['Enums']["asset_condition"],"p_note"?: string }; Returns: undefined
                           },
"return_performance_review":
{ Args: { "p_note": string,"p_review": string }; Returns: undefined
                           },
"review_customer_document":
{ Args: { "p_document": string,"p_note"?: string,"p_valid": boolean }; Returns: undefined
                           },
"revoke_warning_letter":
{ Args: { "p_id": string,"p_note": string }; Returns: undefined
                           },
"sales_commission_people":
{ Args: { "p_users": (string)[] }; Returns: {
              "full_name": string,"id": string
            }[]
                           },
"save_announcement":
{ Args: { "p_audience": Database["public"]['Enums']["announcement_audience"],"p_body": string,"p_department_ids": (string)[],"p_files"?: Json,"p_id"?: string,"p_location_ids": (string)[],"p_must_read": boolean,"p_publish_at"?: string,"p_roles": (Database["public"]['Enums']["app_role"])[],"p_title": string }; Returns: string
                           },
"save_approval_flow":
{ Args: { "p_doc_type": Database["public"]['Enums']["approval_doc_type"],"p_escalate_hours": number,"p_reminder_hours": number,"p_steps": Json }; Returns: undefined
                           },
"save_asset":
{ Args: { "p_brand"?: string,"p_category": Database["public"]['Enums']["asset_category"],"p_condition"?: Database["public"]['Enums']["asset_condition"],"p_id"?: string,"p_location"?: string,"p_model"?: string,"p_name": string,"p_notes"?: string,"p_photo_path"?: string,"p_plate_number"?: string,"p_purchase_date": string,"p_purchase_price": number,"p_residual_value"?: number,"p_serial_number"?: string,"p_useful_life_months": number }; Returns: Json
                           },
"save_bpjs_rate":
{ Args: { "p_effective_from": string,"p_employee_percent": number,"p_employer_percent": number,"p_note"?: string,"p_program": Database["public"]['Enums']["bpjs_program"],"p_wage_cap"?: number }; Returns: string
                           },
"save_certificate_type":
{ Args: { "p_description"?: string,"p_id"?: string,"p_issuer"?: string,"p_name": string,"p_valid_months"?: number }; Returns: string
                           },
"save_checklist_template":
{ Args: { "p_description"?: string,"p_due_days": number,"p_id"?: string,"p_kind": Database["public"]['Enums']["hr_checklist_kind"],"p_party": Database["public"]['Enums']["hr_checklist_party"],"p_title": string }; Returns: string
                           },
"save_competency_template":
{ Args: { "p_items": Json,"p_position"?: string }; Returns: string
                           },
"save_contract_template":
{ Args: { "p_clauses": Json,"p_status": Database["public"]['Enums']["employment_status"],"p_title": string }; Returns: undefined
                           },
"save_employee_payroll_settings":
{ Args: { "p_bpjs_jht": boolean,"p_bpjs_jkk_jkm": boolean,"p_bpjs_jp": boolean,"p_bpjs_kesehatan": boolean,"p_pph21": boolean,"p_ptkp_status": string,"p_user": string }; Returns: undefined
                           },
"save_employment_change":
{ Args: { "p_change_location"?: boolean,"p_change_manager"?: boolean,"p_change_position"?: boolean,"p_change_salary"?: boolean,"p_effective_on": string,"p_id"?: string,"p_kind": Database["public"]['Enums']["employment_change_kind"],"p_note"?: string,"p_reason": string,"p_to_allowance"?: number,"p_to_base_salary"?: number,"p_to_location"?: string,"p_to_manager"?: string,"p_to_position"?: string,"p_user": string }; Returns: string
                           },
"save_employment_contract":
{ Args: { "p_allowance"?: number,"p_base_salary": number,"p_ends_on"?: string,"p_extra_terms"?: string,"p_id"?: string,"p_location"?: string,"p_note"?: string,"p_position": string,"p_starts_on": string,"p_status": Database["public"]['Enums']["employment_status"],"p_user": string }; Returns: string
                           },
"save_exit_interview":
{ Args: { "p_checklist": string,"p_improve"?: string,"p_liked"?: string,"p_notes"?: string,"p_rating": number,"p_reason": Database["public"]['Enums']["exit_reason"],"p_would_return": boolean }; Returns: Database["public"]['Enums']["hr_checklist_status"]
                           },
"save_hr_letter_type":
{ Args: { "p_body": string,"p_id"?: string,"p_name": string,"p_needs_assignment": boolean,"p_self_service": boolean,"p_subject": Database["public"]['Enums']["hr_letter_subject"] }; Returns: string
                           },
"save_job_offer":
{ Args: { "p_application": string,"p_department"?: string,"p_employment_status": Database["public"]['Enums']["employment_status"],"p_ends_on"?: string,"p_notes"?: string,"p_position_title": string,"p_salary": number,"p_start_on": string,"p_valid_until": string }; Returns: Json
                           },
"save_leave_settings":
{ Args: { "p_annual_days": number,"p_carry_over_expires_month": number,"p_carry_over_max": number,"p_eligible_after_months": number,"p_prorate_first_year": boolean }; Returns: undefined
                           },
"save_leave_type":
{ Args: { "p_allow_half_day": boolean,"p_attachment_rule": Database["public"]['Enums']["leave_attachment_rule"],"p_day_basis": Database["public"]['Enums']["leave_day_basis"],"p_description"?: string,"p_gender"?: Database["public"]['Enums']["gender_kind"],"p_id"?: string,"p_max_days"?: number,"p_min_notice_days": number,"p_name": string,"p_paid": boolean,"p_uses_balance": boolean }; Returns: string
                           },
"save_overtime_settings":
{ Args: { "p_request_before": boolean,"p_rest_day_max_minutes": number,"p_round_minutes": number,"p_weekly_max_minutes": number,"p_workday_max_minutes": number }; Returns: undefined
                           },
"save_payroll_component":
{ Args: { "p_bpjs_base": boolean,"p_calc": Database["public"]['Enums']["payroll_calc"],"p_default_amount"?: number,"p_default_percent"?: number,"p_id"?: string,"p_kind": Database["public"]['Enums']["payroll_component_kind"],"p_name": string,"p_overtime_base": boolean,"p_taxable": boolean }; Returns: string
                           },
"save_payroll_period":
{ Args: { "p_actor": string,"p_ends_on": string,"p_month": number,"p_pay_on": string,"p_rules": Json,"p_slips": Json,"p_starts_on": string,"p_year": number }; Returns: string
                           },
"save_payroll_settings":
{ Args: { "p_bpjs_enabled": boolean,"p_deduct_absent": boolean,"p_deduct_early_leave": boolean,"p_deduct_late": boolean,"p_forgot_clock_out_present": boolean,"p_half_day_minutes": number,"p_late_amount": number,"p_late_mode": Database["public"]['Enums']["payroll_late_mode"],"p_late_reminder_count": number,"p_max_deduction_percent": number,"p_pay_day": number,"p_pay_next_month": boolean,"p_period_start_day": number,"p_pph21_enabled": boolean }; Returns: undefined
                           },
"save_payroll_slip":
{ Args: { "p_actor": string,"p_data": Json,"p_slip": string }; Returns: string
                           },
"save_performance_settings":
{ Args: { "p_goal_weight": number }; Returns: undefined
                           },
"save_pph21_bracket":
{ Args: { "p_id"?: string,"p_lower_bound": number,"p_rate": number,"p_scheme": Database["public"]['Enums']["pph21_scheme"],"p_upper_bound"?: number }; Returns: string
                           },
"save_pph21_settings":
{ Args: { "p_daily_free_max": number,"p_daily_max": number,"p_daily_rate": number,"p_job_cost_annual_max": number,"p_job_cost_percent": number }; Returns: undefined
                           },
"save_price_list":
{ Args: { "p_effective_at": string,"p_excess": number,"p_garden": number,"p_hook": number,"p_id"?: string,"p_items": Json,"p_name": string,"p_note"?: string,"p_overrides"?: Json,"p_project": string }; Returns: string
                           },
"save_ptkp":
{ Args: { "p_annual_amount": number,"p_category": Database["public"]['Enums']["ter_category"],"p_status": string }; Returns: undefined
                           },
"save_public_holiday":
{ Args: { "p_kind": Database["public"]['Enums']["holiday_kind"],"p_name": string,"p_on": string }; Returns: undefined
                           },
"save_review_goals":
{ Args: { "p_goals": Json,"p_review": string }; Returns: undefined
                           },
"save_team":
{ Args: { "p_id"?: string,"p_kind": Database["public"]['Enums']["team_kind"],"p_leader"?: string,"p_name": string }; Returns: string
                           },
"save_training_program":
{ Args: { "p_certificate_type"?: string,"p_cost"?: number,"p_description"?: string,"p_ends_on": string,"p_id"?: string,"p_kind": Database["public"]['Enums']["training_kind"],"p_location"?: string,"p_organizer": string,"p_starts_on": string,"p_title": string }; Returns: string
                           },
"save_warning_letter":
{ Args: { "p_chronology": string,"p_evidence"?: Json,"p_id"?: string,"p_incident_on": string,"p_keep"?: (string)[],"p_level": Database["public"]['Enums']["warning_level"],"p_user": string,"p_violation": string }; Returns: string
                           },
"schedule_interview":
{ Args: { "p_application": string,"p_duration"?: number,"p_interviewer": string,"p_location": string,"p_mode": Database["public"]['Enums']["interview_mode"],"p_scheduled_at": string }; Returns: string
                           },
"score_interview":
{ Args: { "p_id": string,"p_notes"?: string,"p_result": Database["public"]['Enums']["interview_result"],"p_score": number }; Returns: undefined
                           },
"seal_employment_contract":
{ Args: { "p_id": string,"p_meterai_serial": string,"p_mime": string,"p_path": string,"p_size": number }; Returns: string
                           },
"send_chat_reply":
{ Args: { "p_client_id": string,"p_content": string,"p_session": string }; Returns: {
              "message_id": string,"sent_at": string
            }[]
                           },
"set_asset_repair":
{ Args: { "p_asset": string,"p_in_repair": boolean,"p_note"?: string }; Returns: undefined
                           },
"set_checklist_task":
{ Args: { "p_done": boolean,"p_note"?: string,"p_task": string }; Returns: Database["public"]['Enums']["hr_checklist_status"]
                           },
"set_employee_component":
{ Args: { "p_amount"?: number,"p_component": string,"p_from": string,"p_note"?: string,"p_percent"?: number,"p_user": string }; Returns: string
                           },
"set_marketing_distribution":
{ Args: { "p_accepts": boolean,"p_quota"?: number,"p_user": string,"p_weight"?: number }; Returns: undefined
                           },
"set_meta_campaign_project":
{ Args: { "p_campaign": string,"p_project": string }; Returns: undefined
                           },
"set_meta_form_project":
{ Args: { "p_form_id": string,"p_project": string }; Returns: undefined
                           },
"set_position_certificates":
{ Args: { "p_position": string,"p_types": (string)[] }; Returns: undefined
                           },
"set_project_siteplan":
{ Args: { "p_height": number,"p_path": string,"p_project": string,"p_width": number }; Returns: string
                           },
"set_team_member":
{ Args: { "p_receives_leads": boolean,"p_team": string,"p_user": string }; Returns: undefined
                           },
"set_training_participants":
{ Args: { "p_program": string,"p_users": (string)[] }; Returns: number
                           },
"set_unit_siteplan":
{ Args: { "p_points": Json,"p_unit": string }; Returns: undefined
                           },
"set_unit_type_floor_plan":
{ Args: { "p_height": number,"p_path": string,"p_type": string,"p_width": number }; Returns: string
                           },
"set_user_active":
{ Args: { "p_active": boolean,"p_user": string }; Returns: undefined
                           },
"set_user_role":
{ Args: { "p_role": Database["public"]['Enums']["app_role"],"p_user": string }; Returns: undefined
                           },
"set_user_roles":
{ Args: { "p_primary": Database["public"]['Enums']["app_role"],"p_roles": (Database["public"]['Enums']["app_role"])[],"p_user": string }; Returns: undefined
                           },
"sign_employment_contract":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_user_agent"?: string }; Returns: Json
                           },
"sign_warning_letter":
{ Args: { "p_actor": string,"p_credential_id"?: string,"p_id": string,"p_lat"?: number,"p_lng"?: number,"p_method"?: Database["public"]['Enums']["signature_method"],"p_response"?: string,"p_user_agent"?: string }; Returns: Json
                           },
"spr_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "booking_fee": number,"buyer_name": string,"buyer_nik": string,"created_at": string,"deal_code": string,"deal_id": string,"final_price": number,"id": string,"payment_method": Database["public"]['Enums']["payment_method"],"project_name": string,"requested_by_name": string,"unit_code": string
            }[]
                           },
"start_offboarding":
{ Args: { "p_last_day": string,"p_note"?: string,"p_reason": Database["public"]['Enums']["offboarding_reason"],"p_user": string }; Returns: string
                           },
"submit_booking_proof":
{ Args: { "p_deal": string,"p_paid_on": string,"p_path": string }; Returns: undefined
                           },
"submit_customer_payment":
{ Args: { "p_amount": number,"p_paid_on": string,"p_path": string,"p_schedule": string }; Returns: string
                           },
"submit_employment_change":
{ Args: { "p_id": string }; Returns: string
                           },
"submit_employment_contract":
{ Args: { "p_id": string }; Returns: string
                           },
"submit_hr_letter":
{ Args: { "p_body": string,"p_id": string }; Returns: string
                           },
"submit_manager_review":
{ Args: { "p_comment"?: string,"p_review": string,"p_scores": Json }; Returns: undefined
                           },
"submit_price_list":
{ Args: { "p_id": string }; Returns: Json
                           },
"submit_review_goals":
{ Args: { "p_review": string }; Returns: undefined
                           },
"submit_self_review":
{ Args: { "p_comment"?: string,"p_review": string,"p_scores": Json }; Returns: undefined
                           },
"submit_training_request":
{ Args: { "p_cost"?: number,"p_ends_on": string,"p_kind": Database["public"]['Enums']["training_kind"],"p_location"?: string,"p_organizer": string,"p_reason": string,"p_starts_on": string,"p_title": string }; Returns: string
                           },
"submit_warning_letter":
{ Args: { "p_id": string }; Returns: string
                           },
"submit_work_report":
{ Args: { "p_attachments"?: Json,"p_content": string,"p_kind": Database["public"]['Enums']["work_report_kind"] }; Returns: string
                           },
"take_chat":
{ Args: { "p_session": string }; Returns: undefined
                           },
"training_candidates":
{ Args: Record<PropertyKey, never>; Returns: {
              "full_name": string,"nip": string,"position_title": string,"user_id": string
            }[]
                           },
"transfer_chat":
{ Args: { "p_agent": string,"p_session": string }; Returns: undefined
                           },
"transfer_request_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "buyer_name": string,"created_at": string,"credit_amount": number,"deal_code": string,"deal_id": string,"discount": number,"id": string,"new_list_price": number,"new_unit_code": string,"old_unit_code": string,"project_name": string,"reason": string,"requested_by_name": string
            }[]
                           },
"update_employee_certificate":
{ Args: { "p_document": string,"p_expires_on"?: string,"p_issued_on"?: string,"p_note"?: string,"p_number"?: string,"p_type": string }; Returns: undefined
                           },
"update_employee_document":
{ Args: { "p_document": string,"p_expires_on"?: string,"p_issued_on"?: string,"p_note"?: string,"p_number"?: string }; Returns: undefined
                           },
"update_leave_request":
{ Args: { "p_attachment_path"?: string,"p_attachment_type"?: string,"p_ends_on": string,"p_half"?: Database["public"]['Enums']["leave_half"],"p_handover"?: string,"p_id": string,"p_reason": string,"p_starts_on": string,"p_type": string }; Returns: undefined
                           },
"update_overtime_request":
{ Args: { "p_ends_at": string,"p_id": string,"p_reason": string,"p_starts_at": string }; Returns: undefined
                           },
"upsert_lead":
{ Args: { "p_consent_text_version": string,"p_email": string,"p_fbc"?: string,"p_fbp"?: string,"p_full_name": string,"p_note": string,"p_phone": string,"p_project_id": string,"p_source_detail": string,"p_source_kind": Database["public"]['Enums']["lead_source_kind"],"p_unit_type_id": string }; Returns: {
              "is_new": boolean,"lead_id": string
            }[]
                           },
"verify_approval":
{ Args: { "p_code": string }; Returns: Json
                           },
"verify_booking_fee":
{ Args: { "p_accept": boolean,"p_deal": string,"p_reason"?: string }; Returns: undefined
                           },
"verify_customer_payment":
{ Args: { "p_accept": boolean,"p_payment": string,"p_reason"?: string }; Returns: undefined
                           },
"verify_employee_card":
{ Args: { "p_token": string }; Returns: Json
                           },
"warning_candidates":
{ Args: Record<PropertyKey, never>; Returns: {
              "active_level": Database["public"]['Enums']["warning_level"],"active_until": string,"full_name": string,"has_open": boolean,"next_level": Database["public"]['Enums']["warning_level"],"nip": string,"position_title": string,"user_id": string
            }[]
                           },
"warning_evidence_path":
{ Args: { "p_id": string }; Returns: string
                           },
"warning_letter_details":
{ Args: { "p_ids": (string)[] }; Returns: {
              "acknowledged_at": string,"cancel_note": string,"chronology": string,"company_stamp": Json,"created_by": string,"created_by_name": string,"decision_note": string,"employee_response": string,"employee_stamp": Json,"evidence": Json,"full_name": string,"id": string,"incident_on": string,"issued_on": string,"level": Database["public"]['Enums']["warning_level"],"nip": string,"number": string,"position_title": string,"refused_at": string,"refused_note": string,"revoke_note": string,"revoked_at": string,"status": Database["public"]['Enums']["warning_letter_status"],"submitted_by_name": string,"suggested_level": Database["public"]['Enums']["warning_level"],"user_id": string,"valid_months": number,"valid_until": string,"violation": string
            }[]
                           },
"warning_letters_expired":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"withdraw_announcement":
{ Args: { "p_id": string }; Returns: undefined
                           }
          }
          Enums: {
            "agent_claim_status": "aktif"|"closing"|"kedaluwarsa"|"dibatalkan","agent_kind": "perorangan"|"kantor","announcement_audience": "semua"|"departemen"|"role"|"lokasi","app_role": "owner"|"admin"|"marketing_manager"|"marketing"|"site_manager"|"site_supervisor"|"finance"|"cms"|"direktur"|"general_manager"|"marketing_supervisor"|"marketing_admin"|"kpr_officer"|"finance_manager"|"cashier"|"collection_staff"|"tax_staff"|"purchasing_staff"|"warehouse_staff"|"project_manager"|"quantity_surveyor"|"drafter"|"qc_staff"|"legal_manager"|"legal_staff"|"hr_manager"|"hr_staff"|"ga_staff"|"customer_service"|"estate_manager"|"auditor"|"agen","application_status": "baru"|"diproses"|"wawancara"|"penawaran"|"diterima"|"ditolak","approval_decision": "disetujui"|"ditolak","approval_doc_type": "absen_luar_lokasi"|"koreksi_absen"|"spr"|"ppjb"|"pembatalan"|"pindah_unit"|"diskon"|"alih_nama"|"analisa_konsumen"|"daftar_harga"|"kontrak_kerja"|"mutasi_karyawan"|"surat_peringatan"|"pelatihan"|"surat_hr"|"cuti"|"lembur"|"kasbon","approval_step_kind": "atasan"|"jabatan","approval_task_status": "menunggu"|"disetujui"|"ditolak"|"dilewati"|"dieskalasi"|"dibatalkan","asset_category": "kendaraan"|"laptop"|"hp"|"peralatan"|"furnitur"|"lainnya","asset_condition": "baik"|"perlu_perbaikan"|"rusak","asset_disposal": "dijual"|"hilang"|"rusak_total"|"dihibahkan","asset_status": "tersedia"|"dipegang"|"perbaikan"|"dilepas","attendance_kind": "masuk"|"pulang","attendance_liveness": "warna"|"kedip","audit_action": "insert"|"update"|"delete"|"soft_delete"|"ekspor","booking_fee_status": "menunggu_bukti"|"menunggu_verifikasi"|"terverifikasi"|"ditolak","bpjs_program": "kesehatan"|"jht"|"jp"|"jkk"|"jkm","career_level": "berpengalaman"|"lulusan_baru"|"lapangan"|"magang","commission_basis": "persen"|"nominal","commission_stage": "booking"|"akad","commission_status": "perlu_harga"|"berjalan"|"selesai"|"batal","content_status": "draft"|"terjadwal"|"terbit"|"arsip","customer_document_kind": "ktp"|"ktp_pasangan"|"kk"|"surat_nikah"|"npwp"|"slip_gaji"|"sk_kerja"|"rekening_koran"|"izin_usaha"|"lainnya","customer_document_status": "menunggu_cek"|"valid"|"ditolak","customer_payment_status": "menunggu_verifikasi"|"diterima"|"ditolak","deal_status": "booking"|"spr"|"ppjb"|"akad"|"serah_terima"|"batal","education_level": "sd"|"smp"|"sma"|"d1"|"d2"|"d3"|"d4"|"s1"|"s2"|"s3","employee_document_kind": "ktp"|"kk"|"npwp"|"ijazah"|"transkrip"|"cv"|"kontrak_kerja"|"kartu_bpjs_kesehatan"|"kartu_bpjs_ketenagakerjaan"|"buku_rekening"|"sim"|"sertifikat"|"surat_sehat"|"lainnya","employee_loan_status": "menunggu"|"disetujui"|"ditolak"|"dibatalkan"|"lunas","employment_change_kind": "mutasi"|"promosi"|"demosi"|"penyesuaian_gaji","employment_change_status": "draf"|"menunggu"|"ditolak"|"terjadwal"|"berlaku"|"dibatalkan","employment_contract_status": "draf"|"menunggu"|"ditolak"|"disetujui"|"ditandatangani"|"terjadwal"|"berlaku"|"diganti"|"dibatalkan","employment_status": "tetap"|"kontrak"|"percobaan"|"harian"|"magang","exit_reason": "gaji"|"karier"|"atasan"|"beban_kerja"|"lingkungan"|"lokasi"|"keluarga"|"pendidikan"|"kesehatan"|"lainnya","family_relation": "pasangan"|"anak"|"ayah"|"ibu"|"saudara"|"lainnya","form_kind": "minat"|"kontak"|"brosur"|"landing_page"|"karir"|"chat"|"buku_tamu","gender_kind": "laki_laki"|"perempuan","holiday_kind": "libur_nasional"|"cuti_bersama"|"libur_perusahaan","hr_checklist_kind": "onboarding"|"offboarding","hr_checklist_party": "hr"|"keuangan"|"it"|"atasan"|"karyawan","hr_checklist_status": "berjalan"|"selesai"|"dibatalkan","hr_letter_status": "diajukan"|"menunggu"|"dikembalikan"|"terbit"|"ditolak"|"dibatalkan","hr_letter_subject": "aktif"|"keluar"|"semua","installment_status": "belum_bayar"|"sebagian"|"lunas","interview_mode": "langsung"|"online","interview_result": "lolos"|"tidak_lolos","kpr_disbursement_kind": "termin"|"retensi","kpr_stage": "berkas"|"slik"|"appraisal"|"sp3k"|"akad_kredit"|"pencairan"|"selesai"|"ditolak"|"batal","lead_activity_type": "telepon"|"whatsapp"|"email"|"survei"|"pertemuan"|"catatan"|"perubahan_tahap"|"dokumen"|"sistem","lead_appointment_kind": "survei"|"pertemuan","lead_appointment_status": "terjadwal"|"selesai"|"tidak_datang"|"batal","lead_assignment_reason": "giliran"|"manual"|"sla_lewat"|"tanpa_marketing"|"dibuat_sendiri","lead_lost_reason": "harga"|"lokasi"|"kpr_ditolak"|"dana_belum_siap"|"beli_di_tempat_lain"|"tidak_bisa_dihubungi"|"batal_rencana"|"lainnya","lead_source_kind": "website"|"landing_page"|"meta_lead_ads"|"chat"|"manual"|"walk_in"|"instagram"|"whatsapp"|"referral"|"agen","lead_stage": "baru"|"dihubungi"|"prospek"|"jadwal_survei"|"sudah_survei"|"negosiasi"|"booking_fee"|"proses_berkas"|"akad"|"batal","lead_temperature": "panas"|"hangat"|"dingin","leave_attachment_rule": "tidak"|"lebih_dari_sehari"|"wajib","leave_day_basis": "hari_kerja"|"kalender","leave_grant_kind": "tahunan"|"sisa_tahun_lalu"|"penyesuaian","leave_half": "pagi"|"siang","leave_status": "menunggu"|"disetujui"|"ditolak"|"dibatalkan","lp_block_type": "hero"|"keunggulan"|"tipe_unit"|"galeri"|"lokasi"|"simulasi_kpr"|"promo"|"testimoni"|"faq"|"form_lead"|"cta_wa","marital_status": "belum_kawin"|"kawin"|"cerai_hidup"|"cerai_mati","media_kind": "foto"|"video"|"siteplan"|"denah"|"brosur","notification_kind": "absen_luar_lokasi_diajukan"|"absen_luar_lokasi_diputuskan"|"sidik_jari_direset"|"lead_baru"|"lead_antrean"|"lead_sla_lewat"|"persetujuan_baru"|"persetujuan_pengingat"|"absen_belum_pulang"|"koreksi_absen_diajukan"|"koreksi_absen_diputuskan"|"janji_temu_pengingat"|"tugas_jatuh_tempo"|"hold_unit_berakhir"|"klaim_agen_berakhir"|"konsumen_agen_closing"|"komisi_agen_siap"|"komisi_agen_dibayar"|"referral_hadiah_siap"|"booking_perlu_verifikasi"|"booking_diverifikasi"|"booking_dibatalkan"|"spr_diputuskan"|"tagihan_jatuh_tempo"|"pembayaran_perlu_verifikasi"|"pembayaran_diverifikasi"|"berkas_konsumen_ditolak"|"kpr_tahap"|"ppjb_diputuskan"|"pembatalan_diputuskan"|"refund_dibayar"|"pindah_unit_diputuskan"|"diskon_diputuskan"|"alih_nama_diputuskan"|"analisa_konsumen_diputuskan"|"komisi_tim_siap"|"komisi_tim_disetujui"|"komisi_tim_dibayar"|"chat_menunggu"|"chat_pesan"|"daftar_harga_diputuskan"|"kontrak_karyawan_berakhir"|"dokumen_karyawan_berakhir"|"lamaran_baru"|"wawancara_dijadwalkan"|"aset_diserahkan"|"checklist_tugas"|"offboarding_tertunda"|"kontrak_kerja_tanda_tangan"|"kontrak_kerja_diputuskan"|"kontrak_kerja_ditandatangani"|"mutasi_diputuskan"|"mutasi_berlaku"|"penilaian_sasaran"|"penilaian_diri"|"penilaian_atasan"|"penilaian_hr"|"penilaian_selesai"|"sp_diputuskan"|"sp_terbit"|"sp_diterima"|"sp_berakhir"|"sertifikat_berakhir"|"pelatihan_peserta"|"pelatihan_diputuskan"|"surat_hr_diajukan"|"surat_hr_diputuskan"|"pengumuman"|"cuti_diajukan"|"cuti_diputuskan"|"lembur_diajukan"|"lembur_diputuskan"|"kasbon_diputuskan"|"terlambat_berulang","offboarding_reason": "resign"|"kontrak_selesai"|"phk"|"pensiun"|"meninggal"|"lainnya","overtime_day_kind": "hari_kerja"|"hari_libur","overtime_status": "menunggu"|"disetujui"|"ditolak"|"dibatalkan","payment_method": "cash_keras"|"cash_bertahap"|"kpr"|"inhouse","payout_status": "menunggu"|"siap"|"disetujui"|"dibayar"|"batal","payroll_calc": "tetap"|"per_hadir"|"persen_upah","payroll_component_kind": "tambahan"|"potongan","payroll_late_mode": "per_menit"|"per_kejadian","payroll_line_kind": "pendapatan"|"potongan"|"perusahaan","payroll_period_status": "draf"|"diajukan"|"disetujui"|"dibayar","performance_cycle_status": "berjalan"|"ditutup","performance_item_kind": "sasaran"|"kompetensi","performance_review_status": "sasaran"|"penilaian_diri"|"penilaian_atasan"|"peninjauan_hr"|"selesai","pph21_scheme": "A"|"B"|"C"|"pasal17","price_list_status": "draf"|"menunggu"|"disetujui"|"ditolak"|"berlaku"|"diganti"|"dibatalkan","project_role": "supervisor"|"manager"|"marketing","project_status": "segera"|"tersedia"|"sold_out","request_status": "menunggu"|"disetujui"|"ditolak","sales_commission_role": "marketing"|"manajer","sales_commission_stage": "uang_muka"|"akad","schedule_kind": "booking_fee"|"uang_muka"|"angsuran"|"pelunasan"|"pencairan_kpr","schedule_scope": "perusahaan"|"lokasi"|"karyawan"|"role","signature_method": "password"|"biometrik"|"cadangan"|"wajah","spr_status": "draf"|"menunggu_persetujuan"|"ditolak"|"disetujui"|"ditandatangani","submission_status": "diterima"|"ditolak_validasi"|"ditolak_honeypot"|"ditolak_rate_limit"|"ditolak_turnstile","team_kind": "marketing"|"lapangan","ter_category": "A"|"B"|"C","training_attendance": "terdaftar"|"hadir"|"tidak_hadir","training_kind": "internal"|"eksternal","training_request_status": "menunggu"|"disetujui"|"ditolak"|"dibatalkan","training_result": "lulus"|"tidak_lulus","training_status": "terjadwal"|"selesai"|"dibatalkan","unit_position": "standar"|"hook"|"depan_taman","unit_status": "tersedia"|"hold"|"booking"|"terjual","warning_letter_status": "draf"|"menunggu"|"ditolak"|"terbit"|"dicabut"|"dibatalkan","warning_level": "sp1"|"sp2"|"sp3","work_location_kind": "kantor"|"proyek","work_report_kind": "rencana"|"hasil"
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            "agent_claim_status": ["aktif", "closing", "kedaluwarsa", "dibatalkan"],"agent_kind": ["perorangan", "kantor"],"announcement_audience": ["semua", "departemen", "role", "lokasi"],"app_role": ["owner", "admin", "marketing_manager", "marketing", "site_manager", "site_supervisor", "finance", "cms", "direktur", "general_manager", "marketing_supervisor", "marketing_admin", "kpr_officer", "finance_manager", "cashier", "collection_staff", "tax_staff", "purchasing_staff", "warehouse_staff", "project_manager", "quantity_surveyor", "drafter", "qc_staff", "legal_manager", "legal_staff", "hr_manager", "hr_staff", "ga_staff", "customer_service", "estate_manager", "auditor", "agen"],"application_status": ["baru", "diproses", "wawancara", "penawaran", "diterima", "ditolak"],"approval_decision": ["disetujui", "ditolak"],"approval_doc_type": ["absen_luar_lokasi", "koreksi_absen", "spr", "ppjb", "pembatalan", "pindah_unit", "diskon", "alih_nama", "analisa_konsumen", "daftar_harga", "kontrak_kerja", "mutasi_karyawan", "surat_peringatan", "pelatihan", "surat_hr", "cuti", "lembur", "kasbon"],"approval_step_kind": ["atasan", "jabatan"],"approval_task_status": ["menunggu", "disetujui", "ditolak", "dilewati", "dieskalasi", "dibatalkan"],"asset_category": ["kendaraan", "laptop", "hp", "peralatan", "furnitur", "lainnya"],"asset_condition": ["baik", "perlu_perbaikan", "rusak"],"asset_disposal": ["dijual", "hilang", "rusak_total", "dihibahkan"],"asset_status": ["tersedia", "dipegang", "perbaikan", "dilepas"],"attendance_kind": ["masuk", "pulang"],"attendance_liveness": ["warna", "kedip"],"audit_action": ["insert", "update", "delete", "soft_delete", "ekspor"],"booking_fee_status": ["menunggu_bukti", "menunggu_verifikasi", "terverifikasi", "ditolak"],"bpjs_program": ["kesehatan", "jht", "jp", "jkk", "jkm"],"career_level": ["berpengalaman", "lulusan_baru", "lapangan", "magang"],"commission_basis": ["persen", "nominal"],"commission_stage": ["booking", "akad"],"commission_status": ["perlu_harga", "berjalan", "selesai", "batal"],"content_status": ["draft", "terjadwal", "terbit", "arsip"],"customer_document_kind": ["ktp", "ktp_pasangan", "kk", "surat_nikah", "npwp", "slip_gaji", "sk_kerja", "rekening_koran", "izin_usaha", "lainnya"],"customer_document_status": ["menunggu_cek", "valid", "ditolak"],"customer_payment_status": ["menunggu_verifikasi", "diterima", "ditolak"],"deal_status": ["booking", "spr", "ppjb", "akad", "serah_terima", "batal"],"education_level": ["sd", "smp", "sma", "d1", "d2", "d3", "d4", "s1", "s2", "s3"],"employee_document_kind": ["ktp", "kk", "npwp", "ijazah", "transkrip", "cv", "kontrak_kerja", "kartu_bpjs_kesehatan", "kartu_bpjs_ketenagakerjaan", "buku_rekening", "sim", "sertifikat", "surat_sehat", "lainnya"],"employee_loan_status": ["menunggu", "disetujui", "ditolak", "dibatalkan", "lunas"],"employment_change_kind": ["mutasi", "promosi", "demosi", "penyesuaian_gaji"],"employment_change_status": ["draf", "menunggu", "ditolak", "terjadwal", "berlaku", "dibatalkan"],"employment_contract_status": ["draf", "menunggu", "ditolak", "disetujui", "ditandatangani", "terjadwal", "berlaku", "diganti", "dibatalkan"],"employment_status": ["tetap", "kontrak", "percobaan", "harian", "magang"],"exit_reason": ["gaji", "karier", "atasan", "beban_kerja", "lingkungan", "lokasi", "keluarga", "pendidikan", "kesehatan", "lainnya"],"family_relation": ["pasangan", "anak", "ayah", "ibu", "saudara", "lainnya"],"form_kind": ["minat", "kontak", "brosur", "landing_page", "karir", "chat", "buku_tamu"],"gender_kind": ["laki_laki", "perempuan"],"holiday_kind": ["libur_nasional", "cuti_bersama", "libur_perusahaan"],"hr_checklist_kind": ["onboarding", "offboarding"],"hr_checklist_party": ["hr", "keuangan", "it", "atasan", "karyawan"],"hr_checklist_status": ["berjalan", "selesai", "dibatalkan"],"hr_letter_status": ["diajukan", "menunggu", "dikembalikan", "terbit", "ditolak", "dibatalkan"],"hr_letter_subject": ["aktif", "keluar", "semua"],"installment_status": ["belum_bayar", "sebagian", "lunas"],"interview_mode": ["langsung", "online"],"interview_result": ["lolos", "tidak_lolos"],"kpr_disbursement_kind": ["termin", "retensi"],"kpr_stage": ["berkas", "slik", "appraisal", "sp3k", "akad_kredit", "pencairan", "selesai", "ditolak", "batal"],"lead_activity_type": ["telepon", "whatsapp", "email", "survei", "pertemuan", "catatan", "perubahan_tahap", "dokumen", "sistem"],"lead_appointment_kind": ["survei", "pertemuan"],"lead_appointment_status": ["terjadwal", "selesai", "tidak_datang", "batal"],"lead_assignment_reason": ["giliran", "manual", "sla_lewat", "tanpa_marketing", "dibuat_sendiri"],"lead_lost_reason": ["harga", "lokasi", "kpr_ditolak", "dana_belum_siap", "beli_di_tempat_lain", "tidak_bisa_dihubungi", "batal_rencana", "lainnya"],"lead_source_kind": ["website", "landing_page", "meta_lead_ads", "chat", "manual", "walk_in", "instagram", "whatsapp", "referral", "agen"],"lead_stage": ["baru", "dihubungi", "prospek", "jadwal_survei", "sudah_survei", "negosiasi", "booking_fee", "proses_berkas", "akad", "batal"],"lead_temperature": ["panas", "hangat", "dingin"],"leave_attachment_rule": ["tidak", "lebih_dari_sehari", "wajib"],"leave_day_basis": ["hari_kerja", "kalender"],"leave_grant_kind": ["tahunan", "sisa_tahun_lalu", "penyesuaian"],"leave_half": ["pagi", "siang"],"leave_status": ["menunggu", "disetujui", "ditolak", "dibatalkan"],"lp_block_type": ["hero", "keunggulan", "tipe_unit", "galeri", "lokasi", "simulasi_kpr", "promo", "testimoni", "faq", "form_lead", "cta_wa"],"marital_status": ["belum_kawin", "kawin", "cerai_hidup", "cerai_mati"],"media_kind": ["foto", "video", "siteplan", "denah", "brosur"],"notification_kind": ["absen_luar_lokasi_diajukan", "absen_luar_lokasi_diputuskan", "sidik_jari_direset", "lead_baru", "lead_antrean", "lead_sla_lewat", "persetujuan_baru", "persetujuan_pengingat", "absen_belum_pulang", "koreksi_absen_diajukan", "koreksi_absen_diputuskan", "janji_temu_pengingat", "tugas_jatuh_tempo", "hold_unit_berakhir", "klaim_agen_berakhir", "konsumen_agen_closing", "komisi_agen_siap", "komisi_agen_dibayar", "referral_hadiah_siap", "booking_perlu_verifikasi", "booking_diverifikasi", "booking_dibatalkan", "spr_diputuskan", "tagihan_jatuh_tempo", "pembayaran_perlu_verifikasi", "pembayaran_diverifikasi", "berkas_konsumen_ditolak", "kpr_tahap", "ppjb_diputuskan", "pembatalan_diputuskan", "refund_dibayar", "pindah_unit_diputuskan", "diskon_diputuskan", "alih_nama_diputuskan", "analisa_konsumen_diputuskan", "komisi_tim_siap", "komisi_tim_disetujui", "komisi_tim_dibayar", "chat_menunggu", "chat_pesan", "daftar_harga_diputuskan", "kontrak_karyawan_berakhir", "dokumen_karyawan_berakhir", "lamaran_baru", "wawancara_dijadwalkan", "aset_diserahkan", "checklist_tugas", "offboarding_tertunda", "kontrak_kerja_tanda_tangan", "kontrak_kerja_diputuskan", "kontrak_kerja_ditandatangani", "mutasi_diputuskan", "mutasi_berlaku", "penilaian_sasaran", "penilaian_diri", "penilaian_atasan", "penilaian_hr", "penilaian_selesai", "sp_diputuskan", "sp_terbit", "sp_diterima", "sp_berakhir", "sertifikat_berakhir", "pelatihan_peserta", "pelatihan_diputuskan", "surat_hr_diajukan", "surat_hr_diputuskan", "pengumuman", "cuti_diajukan", "cuti_diputuskan", "lembur_diajukan", "lembur_diputuskan", "kasbon_diputuskan", "terlambat_berulang"],"offboarding_reason": ["resign", "kontrak_selesai", "phk", "pensiun", "meninggal", "lainnya"],"overtime_day_kind": ["hari_kerja", "hari_libur"],"overtime_status": ["menunggu", "disetujui", "ditolak", "dibatalkan"],"payment_method": ["cash_keras", "cash_bertahap", "kpr", "inhouse"],"payout_status": ["menunggu", "siap", "disetujui", "dibayar", "batal"],"payroll_calc": ["tetap", "per_hadir", "persen_upah"],"payroll_component_kind": ["tambahan", "potongan"],"payroll_late_mode": ["per_menit", "per_kejadian"],"payroll_line_kind": ["pendapatan", "potongan", "perusahaan"],"payroll_period_status": ["draf", "diajukan", "disetujui", "dibayar"],"performance_cycle_status": ["berjalan", "ditutup"],"performance_item_kind": ["sasaran", "kompetensi"],"performance_review_status": ["sasaran", "penilaian_diri", "penilaian_atasan", "peninjauan_hr", "selesai"],"pph21_scheme": ["A", "B", "C", "pasal17"],"price_list_status": ["draf", "menunggu", "disetujui", "ditolak", "berlaku", "diganti", "dibatalkan"],"project_role": ["supervisor", "manager", "marketing"],"project_status": ["segera", "tersedia", "sold_out"],"request_status": ["menunggu", "disetujui", "ditolak"],"sales_commission_role": ["marketing", "manajer"],"sales_commission_stage": ["uang_muka", "akad"],"schedule_kind": ["booking_fee", "uang_muka", "angsuran", "pelunasan", "pencairan_kpr"],"schedule_scope": ["perusahaan", "lokasi", "karyawan", "role"],"signature_method": ["password", "biometrik", "cadangan", "wajah"],"spr_status": ["draf", "menunggu_persetujuan", "ditolak", "disetujui", "ditandatangani"],"submission_status": ["diterima", "ditolak_validasi", "ditolak_honeypot", "ditolak_rate_limit", "ditolak_turnstile"],"team_kind": ["marketing", "lapangan"],"ter_category": ["A", "B", "C"],"training_attendance": ["terdaftar", "hadir", "tidak_hadir"],"training_kind": ["internal", "eksternal"],"training_request_status": ["menunggu", "disetujui", "ditolak", "dibatalkan"],"training_result": ["lulus", "tidak_lulus"],"training_status": ["terjadwal", "selesai", "dibatalkan"],"unit_position": ["standar", "hook", "depan_taman"],"unit_status": ["tersedia", "hold", "booking", "terjual"],"warning_letter_status": ["draf", "menunggu", "ditolak", "terbit", "dicabut", "dibatalkan"],"warning_level": ["sp1", "sp2", "sp3"],"work_location_kind": ["kantor", "proyek"],"work_report_kind": ["rencana", "hasil"]
          }
        }
} as const

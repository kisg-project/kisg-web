"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@supabase/ssr";

const TABLES = [
  "attendance_records",
  "attendance_exceptions",
  "attendance_corrections",
  "work_reports",
  "work_locations",
  "work_schedules",
  "profiles",
  "user_roles",
  "approval_stamps",
  "notifications",
  "leads",
  "lead_activities",
  "lead_assignments",
  "lead_appointments",
  "lead_tasks",
  "units",
  "projects",
  "teams",
  "team_members",
  "project_assignments",
  "job_applications",
  "job_application_events",
  "job_interviews",
  "job_offers",
  "assets",
  "asset_assignments",
  "hr_checklists",
  "employment_contracts",
  "employment_contract_templates",
  "employment_changes",
  "performance_cycles",
  "performance_reviews",
  "warning_letters",
  "certificate_types",
  "position_certificates",
  "training_programs",
  "training_participants",
  "training_requests",
  "hr_letters",
  "hr_letter_types",
  "leave_requests",
  "leave_types",
  "leave_grants",
  "leave_usages",
  "leave_settings",
  "public_holidays",
  "overtime_requests",
  "overtime_settings",
  "payroll_settings",
  "payroll_components",
  "payroll_employee_components",
  "payroll_employee_settings",
  "payroll_periods",
  "payroll_slips",
  "payroll_lines",
  "employee_loans",
  "pph21_ptkp",
  "bpjs_rates",
  "pph21_brackets",
  "announcements",
  "announcement_reads",
  "hr_checklist_tasks",
  "hr_checklist_templates",
  "exit_interviews",
  "unit_settings",
  "deals",
  "payment_schedules",
  "customer_payments",
  "customer_documents",
  "ppjb_requests",
  "cancellation_requests",
  "transfer_requests",
  "sales_promos",
  "discount_requests",
  "buyer_transfer_requests",
  "sales_offers",
  "consumer_analyses",
  "sales_commission_schemes",
  "sales_commissions",
  "sales_commission_payouts",
  "marketing_spends",
  "meta_event_outbox",
  "meta_leadgen_events",
  "meta_lead_forms",
  "meta_campaigns",
  "meta_campaign_spends",
  "kpr_banks",
  "kpr_applications",
  "kpr_events",
  "kpr_disbursements",
  "agents",
  "agent_settings",
  "agent_claims",
  "agent_commission_schemes",
  "agent_commissions",
  "agent_commission_payouts",
  "referral_settings",
  "referral_codes",
  "referral_rewards",
  "crm_settings",
  "departments",
  "positions",
  "position_holders",
  "approval_tasks",
  "approval_delegations",
  "approval_flow_steps",
  "crm_marketing_settings",
  "chat_sessions",
  "chat_messages",
  "landing_pages",
  "unit_types",
  "price_lists",
  "price_list_items",
  "price_list_overrides",
  "unit_price_history",
  "hr_settings",
  "employee_profiles",
  "employee_personal",
  "employee_family",
  "employee_sensitive",
  "employee_documents",
] as const;

const PAUSE_ATTRIBUTE = "data-tahan-langsung";

function paused(): boolean {
  return document.documentElement.hasAttribute(PAUSE_ATTRIBUTE);
}

export function PauseLiveRefresh() {
  useEffect(() => {
    document.documentElement.setAttribute(PAUSE_ATTRIBUTE, "");
    return () => {
      document.documentElement.removeAttribute(PAUSE_ATTRIBUTE);
    };
  }, []);
  return null;
}

export function LiveRefresh({ url, publishableKey }: { url: string; publishableKey: string }) {
  const router = useRouter();

  useEffect(() => {
    const supabase = createBrowserClient(url, publishableKey);
    let timer: number | undefined;
    const refresh = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        if (document.visibilityState === "visible" && !paused()) router.refresh();
      }, 400);
    };
    let fallback: number | undefined;
    const ready = () => {
      window.clearTimeout(fallback);
      document.documentElement.setAttribute("data-langsung", "siap");
    };
    const channel = supabase.channel("portal-langsung", {
      config: { broadcast: { replication_ready: true } },
    });
    for (const table of TABLES) {
      channel.on("postgres_changes", { event: "*", schema: "public", table }, refresh);
    }
    channel.on("system", {}, (payload: { extension?: string; status?: string }) => {
      if (payload.status !== "ok") return;
      if (payload.extension === "system") ready();
      else if (payload.extension === "postgres_changes" && fallback === undefined)
        fallback = window.setTimeout(ready, 5000);
    });
    channel.subscribe();
    const onVisible = () => {
      if (document.visibilityState === "visible" && !paused()) router.refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearTimeout(timer);
      window.clearTimeout(fallback);
      document.removeEventListener("visibilitychange", onVisible);
      document.documentElement.removeAttribute("data-langsung");
      void supabase.removeChannel(channel);
    };
  }, [url, publishableKey, router]);

  return null;
}

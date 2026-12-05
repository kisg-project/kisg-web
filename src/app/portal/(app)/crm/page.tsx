import type { Metadata } from "next";
import Link from "next/link";
import {
  Agreement01Icon,
  Coins01Icon,
  Notebook01Icon,
  GiftIcon,
  Home04Icon,
  MessageEdit01Icon,
  UserStar01Icon,
  UserSwitchIcon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { CRM_MANAGER_ROLES } from "@/config/crm";
import { PORTAL_AREAS, ROLE_HOME } from "@/config/portal";
import { AGENT_CLAIM_VIEW_ROLES } from "@/features/agents";
import { getAgentSettings } from "@/features/agents/server";
import { requirePortalUser } from "@/features/auth";
import { REFERRAL_VIEW_ROLES } from "@/features/referrals";
import { getReferralSettings } from "@/features/referrals/server";
import {
  AddLeadDialog,
  AgendaList,
  AvailabilitySwitch,
  LeadBoard,
  SlaDialog,
} from "@/features/crm";
import { getMyAvailability, getSlaMinutes, listLeads, listMyAgenda } from "@/features/crm/server";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { HomeIntro } from "../_components/module-placeholder";
import { ShortcutSection } from "../_components/shortcut-section";

export const metadata: Metadata = { title: "CRM" };

const ROLES = PORTAL_AREAS.find((area) => area.prefix === "/portal/crm")?.roles ?? [];
const LEAD_ROLES = ["owner", "admin", "marketing_manager", "marketing"] as const;

async function projectChoices() {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase
    .from("projects")
    .select("id, name")
    .is("deleted_at", null)
    .order("sort_order");
  return data ?? [];
}

export default async function CrmPage() {
  const user = await requirePortalUser(ROLES);
  const isHome = ROLE_HOME[user.role] === "/portal/crm";
  const worksLeads = user.roles.some((role) => (LEAD_ROLES as readonly string[]).includes(role));
  const manager = user.roles.some((role) =>
    (CRM_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const canSetSla = user.roles.includes("owner") || user.roles.includes("admin");
  const referral = await getReferralSettings();
  const seesReferral =
    user.roles.some((role) => (REFERRAL_VIEW_ROLES as readonly string[]).includes(role)) &&
    (referral.enabled || user.roles.includes("owner"));
  const seesAgentClaims =
    user.roles.some((role) => (AGENT_CLAIM_VIEW_ROLES as readonly string[]).includes(role)) &&
    (await getAgentSettings()).enabled;

  const receivesLeads = user.roles.includes("marketing");
  const [leads, projects, slaMinutes, available, agenda] = worksLeads
    ? await Promise.all([
        listLeads(),
        projectChoices(),
        getSlaMinutes(),
        receivesLeads ? getMyAvailability(user.id) : Promise.resolve(true),
        listMyAgenda(user.id),
      ])
    : [[], [], 0, true, []];
  const agendaList = worksLeads ? <AgendaList items={agenda} /> : null;

  const actions = worksLeads ? (
    <>
      {receivesLeads ? <AvailabilitySwitch acceptsLeads={available} /> : null}
      <Link
        href="/portal/crm/unit"
        className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
      >
        <Icon icon={Home04Icon} size={18} />
        Stok unit
      </Link>
      <Link
        href="/portal/crm/booking"
        className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
      >
        <Icon icon={Agreement01Icon} size={18} />
        Booking
      </Link>
      <Link
        href="/portal/crm/buku-tamu"
        className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
      >
        <Icon icon={Notebook01Icon} size={18} />
        Buku tamu
      </Link>
      {seesAgentClaims ? (
        <Link
          href="/portal/crm/klaim-agen"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={UserStar01Icon} size={18} />
          Klaim agen
        </Link>
      ) : null}
      {seesAgentClaims ? (
        <Link
          href="/portal/crm/komisi-agen"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={Coins01Icon} size={18} />
          Komisi agen
        </Link>
      ) : null}
      {seesReferral ? (
        <Link
          href="/portal/crm/referral"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={GiftIcon} size={18} />
          Referral
        </Link>
      ) : null}
      {manager ? (
        <Link
          href="/portal/crm/distribusi"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={UserSwitchIcon} size={18} />
          Pembagian lead
        </Link>
      ) : null}
      {manager ? (
        <Link
          href="/portal/crm/template-wa"
          className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={MessageEdit01Icon} size={18} />
          Template WhatsApp
        </Link>
      ) : null}
      {canSetSla ? <SlaDialog minutes={slaMinutes} /> : null}
      <AddLeadDialog projects={projects} />
    </>
  ) : null;

  const board = worksLeads ? <LeadBoard leads={leads} userId={user.id} manager={manager} /> : null;

  if (isHome) {
    return (
      <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-5">
        <HomeIntro roles={user.ownRoles} duties={user.duties} userId={user.id} label="CRM" />
        {agendaList}
        {board ? (
          <section aria-labelledby="crm-lead" className="grid gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="crm-lead" className="text-sm font-semibold">
                Lead
              </h2>
              <div className="flex flex-wrap items-center gap-2">{actions}</div>
            </div>
            {board}
          </section>
        ) : null}
        <ShortcutSection roles={user.roles} primary={user.role} label="Modul CRM" />
      </div>
    );
  }

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="CRM"
        description="Lead, tahap, dan aktivitas marketing."
        actions={actions}
      />
      {agendaList}
      {board}
    </div>
  );
}

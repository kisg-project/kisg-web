import type { Metadata } from "next";
import Link from "next/link";
import {
  Agreement01Icon,
  Analytics01Icon,
  Coins01Icon,
  CoinsDollarIcon,
  Notebook01Icon,
  GiftIcon,
  BankIcon,
  BubbleChatIcon,
  DiscountTag01Icon,
  Home04Icon,
  Link01Icon,
  MapsLocation01Icon,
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
import { CRM_REPORT_ROLES } from "@/features/reports";
import { SALES_COMMISSION_FINANCE_ROLES } from "@/features/sales";
import {
  AddLeadDialog,
  AgendaList,
  AvailabilitySwitch,
  LeadBoard,
  SlaDialog,
} from "@/features/crm";
import { getMyAvailability, getSlaMinutes, listLeads, listMyAgenda } from "@/features/crm/server";
import { metaSyncAvailable } from "@/features/meta/server";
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

  const financeRole = user.roles.some((role) =>
    (SALES_COMMISSION_FINANCE_ROLES as readonly string[]).includes(role),
  );
  const seesReport =
    financeRole ||
    user.roles.some((role) => (CRM_REPORT_ROLES as readonly string[]).includes(role));
  const chip =
    "inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold whitespace-nowrap transition-colors hover:bg-neutral-50 dark:hover:bg-neutral-800";
  const menu = [
    { href: "/portal/crm/inbox", label: "Inbox chat", icon: BubbleChatIcon, show: worksLeads },
    { href: "/portal/crm/unit", label: "Stok unit", icon: Home04Icon, show: true },
    { href: "/portal/crm/siteplan", label: "Siteplan", icon: MapsLocation01Icon, show: true },
    { href: "/portal/crm/booking", label: "Booking", icon: Agreement01Icon, show: true },
    { href: "/portal/crm/kpr", label: "KPR", icon: BankIcon, show: true },
    { href: "/portal/crm/promo", label: "Promo", icon: DiscountTag01Icon, show: true },
    { href: "/portal/crm/buku-tamu", label: "Buku tamu", icon: Notebook01Icon, show: worksLeads },
    { href: "/portal/crm/komisi", label: "Komisi tim", icon: CoinsDollarIcon, show: true },
    { href: "/portal/crm/laporan", label: "Laporan", icon: Analytics01Icon, show: seesReport },
    {
      href: "/portal/crm/klaim-agen",
      label: "Klaim agen",
      icon: UserStar01Icon,
      show: seesAgentClaims,
    },
    {
      href: "/portal/crm/komisi-agen",
      label: "Komisi agen",
      icon: Coins01Icon,
      show: seesAgentClaims,
    },
    { href: "/portal/crm/referral", label: "Referral", icon: GiftIcon, show: seesReferral },
    {
      href: "/portal/crm/distribusi",
      label: "Pembagian lead",
      icon: UserSwitchIcon,
      show: manager,
    },
    {
      href: "/portal/crm/meta",
      label: "Sinkron Meta",
      icon: Link01Icon,
      show: manager && metaSyncAvailable(),
    },
    {
      href: "/portal/crm/template-wa",
      label: "Template WhatsApp",
      icon: MessageEdit01Icon,
      show: manager,
    },
  ].filter((item) => item.show);

  const shortcuts =
    worksLeads || seesReport ? (
      <nav
        aria-label="Menu CRM"
        className="-mx-4 flex [scrollbar-width:none] gap-2 overflow-x-auto px-4 pb-1 lg:-mx-6 lg:px-6 [&::-webkit-scrollbar]:hidden"
      >
        {menu.map((item) => (
          <Link key={item.href} href={item.href} className={chip}>
            <Icon icon={item.icon} size={18} />
            {item.label}
          </Link>
        ))}
      </nav>
    ) : null;

  const actions = worksLeads ? (
    <>
      {receivesLeads ? <AvailabilitySwitch acceptsLeads={available} /> : null}
      {canSetSla ? <SlaDialog minutes={slaMinutes} /> : null}
      <AddLeadDialog projects={projects} />
    </>
  ) : null;

  const board = worksLeads ? <LeadBoard leads={leads} userId={user.id} manager={manager} /> : null;

  if (isHome) {
    return (
      <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-5">
        <HomeIntro roles={user.ownRoles} duties={user.duties} userId={user.id} label="CRM" />
        {shortcuts}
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
      {shortcuts}
      {agendaList}
      {board}
    </div>
  );
}

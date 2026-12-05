import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Call02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { CRM_MANAGER_ROLES, LEAD_SOURCE_LABEL } from "@/config/crm";
import { CLAIM_STATUS_META } from "@/features/agents";
import { claimForLead } from "@/features/agents/server";
import { BOOKING_FEE_STATUS_META, REQUIRED_CUSTOMER_DOCUMENTS } from "@/config/sales";
import { requirePortalUser } from "@/features/auth";
import { AnalysisSection, CustomerDocuments, OfferSection } from "@/features/sales";
import {
  getAnalysisRules,
  getOfferRules,
  listActivePromos,
  listAnalyses,
  listCustomerDocuments,
  listDeals,
  listOfferUnits,
  listOffers,
} from "@/features/sales/server";
import { AttachCodeDialog, REFERRAL_MANAGER_ROLES, REWARD_STATUS_META } from "@/features/referrals";
import { getReferralSettings, referralForLead } from "@/features/referrals/server";
import {
  ActivityDialog,
  LeadAgenda,
  LeadLabelsDialog,
  LeadTimeline,
  MergeLeadDialog,
  ReassignDialog,
  SlaChip,
  StageBadge,
  StageDialog,
  TagList,
  TemperatureBadge,
  WhatsAppDialog,
  lostReasonText,
} from "@/features/crm";
import {
  getLead,
  listAssignableMarketing,
  listDuplicates,
  listLeads,
  listMerges,
  listWaTemplates,
  mergedTarget,
} from "@/features/crm/server";
import { env } from "@/env";
import { formatDateTimeWIB, formatPhoneDisplay } from "@/lib/format";

export const metadata: Metadata = { title: "Detail lead" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function LeadPage({ params }: PageProps<"/portal/crm/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser(["owner", "admin", "marketing_manager", "marketing"]);
  const target = await mergedTarget(id);
  if (target) redirect(`/portal/crm/${target}`);
  const lead = await getLead(id);
  if (!lead) notFound();
  const manager = user.roles.some((role) =>
    (CRM_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const [
    marketing,
    templates,
    claim,
    referral,
    referralSettings,
    duplicates,
    merges,
    candidates,
    deals,
    documents,
    offers,
    offerUnits,
    promos,
    offerRules,
    analyses,
    analysisRules,
  ] = await Promise.all([
    manager ? listAssignableMarketing() : Promise.resolve([]),
    listWaTemplates(),
    lead.source === "agen" ? claimForLead(lead.id) : Promise.resolve(null),
    referralForLead(lead.id),
    getReferralSettings(),
    manager ? listDuplicates(lead.id) : Promise.resolve([]),
    manager ? listMerges(lead.id) : Promise.resolve([]),
    manager ? listLeads(300) : Promise.resolve([]),
    listDeals(lead.id),
    listCustomerDocuments(lead.id),
    listOffers(lead.id),
    listOfferUnits(lead.id, user.id),
    listActivePromos(),
    getOfferRules(),
    listAnalyses(lead.id),
    getAnalysisRules(),
  ]);
  const canSell = lead.stage !== "batal" && (manager || lead.ownerId === user.id);
  const openDeal = deals.find((deal) => deal.status !== "batal");
  const canAttachReferral =
    referralSettings.enabled &&
    !referral &&
    lead.source !== "agen" &&
    lead.stage !== "akad" &&
    lead.stage !== "batal" &&
    user.roles.some((role) => (REFERRAL_MANAGER_ROLES as readonly string[]).includes(role));
  const lostReason = lostReasonText(lead.lostReasonCode, lead.lostReason);
  const contact =
    "hit-44 flex h-9 items-center gap-1.5 rounded-full border border-(--line-strong) bg-card px-3 text-xs font-medium transition-colors hover:bg-(--band-soft) motion-safe:active:scale-95";

  const rows: [string, string][] = [
    ["Nomor HP", formatPhoneDisplay(lead.phone)],
    ["Email", lead.email ?? "Belum ada"],
    ["Proyek", lead.projectName ?? "Belum ditentukan"],
    [
      "Sumber",
      lead.sourceDetail
        ? `${LEAD_SOURCE_LABEL[lead.source]}, ${lead.sourceDetail}`
        : LEAD_SOURCE_LABEL[lead.source],
    ],
    ...(claim
      ? ([
          [
            "Klaim agen",
            `${claim.agentName} (${claim.agentCode}), ${CLAIM_STATUS_META[claim.status].label}${
              claim.status === "aktif" ? ` sampai ${formatDateTimeWIB(claim.expiresAt)}` : ""
            }`,
          ],
        ] satisfies [string, string][])
      : []),
    ...(referral
      ? ([
          [
            "Referral",
            `${referral.code} dari ${referral.holderName}, hadiah ${REWARD_STATUS_META[referral.status].label.toLowerCase()}`,
          ],
        ] satisfies [string, string][])
      : []),
    ...deals
      .filter((deal) => deal.status !== "batal")
      .map(
        (deal) =>
          [
            "Booking",
            `${deal.code}, unit ${deal.unitCode}, ${BOOKING_FEE_STATUS_META[deal.bookingFeeStatus].label.toLowerCase()}${deal.buyer && deal.buyer.fullName !== lead.fullName ? `, atas nama ${deal.buyer.fullName}` : ""}`,
          ] satisfies [string, string],
      ),
    ["Marketing", lead.ownerName ?? "Antrean manajer"],
    ["Masuk", formatDateTimeWIB(lead.createdAt)],
  ];

  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title={lead.fullName}
        description={lead.projectName ?? LEAD_SOURCE_LABEL[lead.source]}
        actions={
          <>
            <a href={`tel:${lead.phone}`} className={contact}>
              <Icon icon={Call02Icon} size={16} />
              Telepon
            </a>
            <WhatsAppDialog
              leadId={lead.id}
              phone={lead.phone}
              stage={lead.stage}
              templates={templates}
              values={{
                nama: lead.fullName,
                proyek: lead.projectName ?? "proyek KIS Group",
                marketing: user.fullName,
              }}
              className={contact}
            />
          </>
        }
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <section
          aria-labelledby="lead-data"
          className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 id="lead-data" className="text-sm font-semibold">
              Data lead
            </h2>
            <div className="flex flex-wrap items-center gap-1.5">
              <StageBadge stage={lead.stage} />
              <TemperatureBadge temperature={lead.temperature} />
              <SlaChip lead={lead} />
            </div>
          </div>
          <dl className="grid gap-2 text-xs">
            {rows.map(([label, value]) => (
              <div key={label} className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="break-words">{value}</dd>
              </div>
            ))}
            {lead.tags.length > 0 ? (
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">Tag</dt>
                <dd>
                  <TagList tags={lead.tags} label="Tag lead" />
                </dd>
              </div>
            ) : null}
            {lostReason ? (
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">Alasan batal</dt>
                <dd className="break-words">{lostReason}</dd>
              </div>
            ) : null}
            {lead.note ? (
              <div className="grid grid-cols-[7rem_minmax(0,1fr)] gap-2">
                <dt className="text-muted-foreground">Catatan</dt>
                <dd className="break-words whitespace-pre-line">{lead.note}</dd>
              </div>
            ) : null}
          </dl>
          <div className="flex flex-wrap gap-2 border-t border-(--line-strong) pt-3">
            <StageDialog leadId={lead.id} stage={lead.stage} />
            <LeadLabelsDialog leadId={lead.id} temperature={lead.temperature} tags={lead.tags} />
            {canAttachReferral ? <AttachCodeDialog leadId={lead.id} /> : null}
            {manager ? (
              <ReassignDialog
                leadId={lead.id}
                currentOwnerId={lead.ownerId}
                marketing={marketing}
              />
            ) : null}
            {manager ? (
              <MergeLeadDialog
                leadId={lead.id}
                leadName={lead.fullName}
                suggestions={duplicates.map((item) => ({
                  id: item.id,
                  fullName: item.fullName,
                  phone: item.phone,
                  stage: item.stage,
                  hint: item.reason === "email" ? "email sama" : "nama sama",
                }))}
                candidates={candidates.map((item) => ({
                  id: item.id,
                  fullName: item.fullName,
                  phone: item.phone,
                  stage: item.stage,
                }))}
              />
            ) : null}
          </div>
        </section>

        <div className="grid content-start gap-4">
          <LeadAgenda leadId={lead.id} appointments={lead.appointments} tasks={lead.tasks} />
          <AnalysisSection
            lead={{ id: lead.id, name: lead.fullName }}
            analyses={analyses}
            units={offerUnits}
            rules={analysisRules}
            canCreate={canSell}
            verifyBase={env.NEXT_PUBLIC_SITE_URL}
          />
          <OfferSection
            lead={{ id: lead.id, name: lead.fullName }}
            offers={offers}
            units={offerUnits}
            promos={promos}
            rules={offerRules}
            canCreate={canSell}
            today={new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
              new Date(),
            )}
          />
          <CustomerDocuments
            leadId={lead.id}
            documents={documents}
            required={REQUIRED_CUSTOMER_DOCUMENTS[openDeal?.paymentMethod ?? "umum"]}
            userId={user.id}
            canUpload={manager || lead.ownerId === user.id}
            canReview={manager}
            canManage={manager}
          />
          <section
            aria-labelledby="lead-riwayat"
            className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="lead-riwayat" className="text-sm font-semibold">
                Riwayat
              </h2>
              <ActivityDialog leadId={lead.id} />
            </div>
            <LeadTimeline items={lead.timeline} />
          </section>
          {merges.length > 0 ? (
            <section
              aria-labelledby="lead-gabungan"
              className="grid content-start gap-2 rounded-xl border border-(--line-strong) bg-card p-4"
            >
              <h2 id="lead-gabungan" className="text-sm font-semibold">
                Riwayat penggabungan
              </h2>
              <ul className="grid gap-1.5 text-xs">
                {merges.map((item) => (
                  <li key={item.id}>
                    {item.fullName} ({formatPhoneDisplay(item.phone)}) digabung{" "}
                    {formatDateTimeWIB(item.createdAt)}
                    {item.mergedByName ? ` oleh ${item.mergedByName}` : ""}.
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}

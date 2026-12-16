import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import {
  AlertCircleIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  META_EVENT_STATUS_LABEL,
  META_LEADGEN_STATUS_LABEL,
  META_SYNC_ROLES,
  type MetaEventStatus,
  type MetaLeadgenStatus,
} from "@/config/meta";
import { requirePortalUser } from "@/features/auth";
import {
  MetaCampaignProjectSelect,
  MetaFormProjectSelect,
  MetaRetryButton,
  metaEventLabel,
} from "@/features/meta";
import {
  getMetaCampaigns,
  getMetaSync,
  metaSyncAvailable,
  type MetaSyncEvent,
} from "@/features/meta/server";
import { spendMonths } from "@/lib/meta";
import { formatDateTimeWIB, formatRupiah } from "@/lib/format";

export const metadata: Metadata = { title: "Sinkron Meta" };

const STATUS_TONE: Record<MetaEventStatus | MetaLeadgenStatus, string> = {
  menunggu: "bg-amber-100 text-amber-900 dark:bg-amber-950 dark:text-amber-100",
  terkirim: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  selesai: "bg-emerald-100 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-100",
  gagal: "bg-red-100 text-red-900 dark:bg-red-950 dark:text-red-100",
};

function StatusBadge({
  status,
  label,
}: {
  status: MetaEventStatus | MetaLeadgenStatus;
  label: string;
}) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${STATUS_TONE[status]}`}
    >
      {label}
    </span>
  );
}

function leadLink(leadId: string | null, name: string | null) {
  if (!leadId) return "Tanpa lead";
  if (!name) return "Lead tim lain";
  return (
    <Link
      href={`/portal/crm/${leadId}`}
      className="font-semibold text-primary underline-offset-4 hover:underline"
    >
      {name}
    </Link>
  );
}

function EventCard({ event }: { event: MetaSyncEvent }) {
  const label = metaEventLabel(event.name);
  const statusLabel = META_EVENT_STATUS_LABEL[event.status];
  return (
    <DetailCard
      itemLabel={`Event ${label}`}
      title={label}
      meta={`${event.leadName ?? (event.source === "website" ? "Pengunjung website" : "Tanpa lead")}, ${formatDateTimeWIB(event.eventTime)}`}
      status={<StatusBadge status={event.status} label={statusLabel} />}
      dialogTitle={label}
      dialogDescription={statusLabel}
      actions={
        event.status === "gagal" ? <MetaRetryButton id={event.id} kind="event" /> : undefined
      }
    >
      <DetailSection title="Event">
        <DetailRows
          rows={[
            ["Status", statusLabel],
            ["Waktu", formatDateTimeWIB(event.eventTime)],
            ["Terkirim", event.sentAt ? formatDateTimeWIB(event.sentAt) : "Belum"],
            ["Percobaan", String(event.attempts)],
            ["Lead", leadLink(event.leadId, event.leadName)],
            [
              "ID event",
              <span key="id" className="font-mono text-xs break-all">
                {event.eventId}
              </span>,
            ],
            ...(event.error ? ([["Alasan", event.error]] as const) : []),
          ]}
        />
      </DetailSection>
    </DetailCard>
  );
}

export default async function MetaSyncPage() {
  await requirePortalUser(META_SYNC_ROLES);
  if (!metaSyncAvailable()) notFound();
  const [current, previous] = spendMonths(new Date());
  const [sync, campaigns] = await Promise.all([
    getMetaSync(),
    getMetaCampaigns(current?.month ?? "", previous?.month ?? ""),
  ]);

  return (
    <div className="tone-blue grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Sinkron Meta" description="Event iklan dan lead dari Meta." />
      <StatStrip>
        <StatCard
          icon={Clock01Icon}
          tone="amber"
          label="Menunggu"
          value={String(sync.counts.pending)}
        />
        <StatCard
          icon={CheckmarkCircle02Icon}
          tone="green"
          label="Terkirim 7 hari"
          value={String(sync.counts.sentWeek)}
        />
        <StatCard
          icon={AlertCircleIcon}
          tone="red"
          label="Event gagal"
          value={String(sync.counts.failed)}
        />
        {sync.leadAds ? (
          <StatCard
            icon={UserAdd01Icon}
            tone="blue"
            label="Lead iklan 30 hari"
            value={String(sync.counts.leadsMonth)}
          />
        ) : null}
      </StatStrip>

      {sync.failedEvents.length > 0 ? (
        <section aria-labelledby="event-gagal" className="grid gap-3">
          <h2 id="event-gagal" className="text-sm font-semibold">
            Event gagal
          </h2>
          <ul
            aria-label="Event gagal"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {sync.failedEvents.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </ul>
        </section>
      ) : null}

      <section aria-labelledby="event-terbaru" className="grid gap-3">
        <h2 id="event-terbaru" className="text-sm font-semibold">
          Event terbaru
        </h2>
        {sync.events.length === 0 ? (
          <EmptyState
            title="Belum ada event"
            description={
              sync.capi
                ? "Event muncul setelah pengunjung memberi persetujuan cookie atau tahap lead berubah."
                : "Conversions API belum diatur."
            }
          />
        ) : (
          <ul
            aria-label="Event terbaru"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {sync.events.map((event) => (
              <EventCard key={event.id} event={event} />
            ))}
          </ul>
        )}
      </section>

      {sync.leadAds ? (
        <>
          <section aria-labelledby="lead-iklan" className="grid gap-3">
            <h2 id="lead-iklan" className="text-sm font-semibold">
              Lead iklan
            </h2>
            {sync.leads.length === 0 ? (
              <EmptyState
                title="Belum ada lead iklan"
                description="Lead dari form iklan Meta muncul di sini."
              />
            ) : (
              <ul
                aria-label="Lead iklan"
                className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
              >
                {sync.leads.map((lead) => {
                  const statusLabel = META_LEADGEN_STATUS_LABEL[lead.status];
                  const title =
                    lead.leadName ??
                    (lead.status === "selesai" ? "Lead tim lain" : `Lead ${lead.leadgenId}`);
                  return (
                    <DetailCard
                      key={lead.id}
                      itemLabel={`Lead iklan ${title}`}
                      title={title}
                      meta={`${lead.formName ?? "Form iklan"}, ${formatDateTimeWIB(lead.createdAt)}`}
                      status={<StatusBadge status={lead.status} label={statusLabel} />}
                      dialogDescription={statusLabel}
                      actions={
                        lead.status === "gagal" ? (
                          <MetaRetryButton id={lead.id} kind="lead" />
                        ) : undefined
                      }
                    >
                      <DetailSection title="Lead iklan">
                        <DetailRows
                          rows={[
                            ["Status", statusLabel],
                            ["Masuk", formatDateTimeWIB(lead.createdAt)],
                            ["Form", lead.formName ?? "Belum diketahui"],
                            ["Percobaan", String(lead.attempts)],
                            ["Lead", leadLink(lead.leadId, lead.leadName)],
                            [
                              "ID Meta",
                              <span key="id" className="font-mono text-xs break-all">
                                {lead.leadgenId}
                              </span>,
                            ],
                            ...(lead.error ? ([["Alasan", lead.error]] as const) : []),
                          ]}
                        />
                      </DetailSection>
                    </DetailCard>
                  );
                })}
              </ul>
            )}
          </section>

          <section aria-labelledby="form-iklan" className="grid gap-3">
            <h2 id="form-iklan" className="text-sm font-semibold">
              Form iklan
            </h2>
            {sync.forms.length === 0 ? (
              <EmptyState
                title="Belum ada form iklan"
                description="Form tercatat saat lead pertamanya masuk."
              />
            ) : (
              <ul
                aria-label="Form iklan"
                className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
              >
                {sync.forms.map((form) => (
                  <li
                    key={form.formId}
                    className="rounded-xl border border-(--line-strong) bg-card p-3.5"
                  >
                    <MetaFormProjectSelect
                      formId={form.formId}
                      formName={form.name ?? `form ${form.formId}`}
                      projectId={form.projectId}
                      projects={sync.projects}
                    />
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      ) : null}

      {campaigns.enabled ? (
        <section aria-labelledby="kampanye-iklan" className="grid gap-3">
          <div className="grid gap-0.5">
            <h2 id="kampanye-iklan" className="text-sm font-semibold">
              Kampanye iklan
            </h2>
            <p className="text-xs text-muted-foreground">
              {campaigns.syncedAt
                ? `Biaya diperbarui ${formatDateTimeWIB(campaigns.syncedAt)}`
                : "Biaya belum pernah diambil dari Meta."}
            </p>
            {campaigns.error ? (
              <p role="alert" className="text-xs font-semibold text-destructive">
                {campaigns.error}
              </p>
            ) : null}
          </div>
          {campaigns.campaigns.length === 0 ? (
            <EmptyState
              title="Belum ada kampanye"
              description="Kampanye muncul setelah biaya iklan pertama diambil dari Meta."
            />
          ) : (
            <ul
              aria-label="Kampanye iklan"
              className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
            >
              {campaigns.campaigns.map((campaign) => (
                <li
                  key={campaign.campaignId}
                  aria-label={`Kampanye ${campaign.name}`}
                  className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5"
                >
                  <span className="grid gap-0.5">
                    <span className="text-[0.8125rem] font-semibold">{campaign.name}</span>
                    <span className="text-xs text-muted-foreground tabular-nums">
                      Bulan ini {formatRupiah(campaign.spendThisMonth)}, bulan lalu{" "}
                      {formatRupiah(campaign.spendLastMonth)}
                    </span>
                  </span>
                  <MetaCampaignProjectSelect
                    campaignId={campaign.campaignId}
                    campaignName={campaign.name}
                    projectId={campaign.projectId}
                    projects={sync.projects}
                  />
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

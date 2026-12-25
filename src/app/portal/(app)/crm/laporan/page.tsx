import type { Metadata } from "next";
import type { ReactNode } from "react";
import Link from "next/link";
import {
  Agreement01Icon,
  Analytics01Icon,
  BrowserIcon,
  Clock01Icon,
  Coins01Icon,
  DashboardSpeed01Icon,
  Invoice03Icon,
  Megaphone01Icon,
  MoneyReceive01Icon,
  PercentCircleIcon,
  Target02Icon,
  UserAdd01Icon,
  UserGroupIcon,
  Wallet01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows } from "@/components/shared/detail-card";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  LEAD_LOST_REASON_LABEL,
  LEAD_LOST_REASONS,
  LEAD_SOURCE_LABEL,
  LEAD_STAGE_LABEL,
  type LeadLostReason,
} from "@/config/crm";
import { DEAL_STATUS_LABEL, PAYMENT_METHOD_LABEL } from "@/config/sales";
import { requirePortalUser } from "@/features/auth";
import { variantLabel } from "@/features/landing-builder";
import {
  CRM_REPORT_ROLES,
  formatDecimal,
  formatMinutes,
  formatPercent,
  monthsOfStock,
  percent,
  perItem,
  recentMonths,
  ReportExport,
  ReportFilter,
  groupLandingReport,
  resolvePeriod,
  salesPace,
  SALES_REPORT_ROLES,
  type CrmReport,
  type ReportPeriod,
  type SalesReportRow,
} from "@/features/reports";
import {
  getCrmReport,
  listCampaignReport,
  listLandingReport,
  listReportProjects,
  listSalesReport,
  type CampaignReportRow,
  type LandingReportRow,
} from "@/features/reports/server";
import { metaSpendEnabled } from "@/lib/meta";
import { formatDateWIB, formatRupiah, toJakartaDateString } from "@/lib/format";

export const metadata: Metadata = { title: "Laporan CRM" };

const BASE = "/portal/crm/laporan";

function money(value: number | null): string {
  return value === null ? "-" : formatRupiah(value);
}

function Badge({ icon, tone }: { icon: AppIcon; tone: string }) {
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-full ${tone}`}>
      <Icon icon={icon} className="size-4" />
    </span>
  );
}

function Chip({ children }: { children: string }) {
  return (
    <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-center text-[0.6875rem] font-semibold whitespace-nowrap text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200">
      {children}
    </span>
  );
}

function Bars({
  label,
  items,
  ordered,
}: {
  label: string;
  items: readonly { key: string; name: string; count: number; share: number | null }[];
  ordered?: boolean;
}) {
  const List = ordered ? "ol" : "ul";
  return (
    <List
      aria-label={label}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      {items.map((item) => (
        <li
          key={item.key}
          aria-label={`${item.name}: ${String(item.count)}`}
          className="grid gap-1.5"
        >
          <div className="flex items-baseline justify-between gap-3 text-xs">
            <span className="font-medium">{item.name}</span>
            <span className="text-muted-foreground tabular-nums">
              {item.count} lead, {formatPercent(item.share)}
            </span>
          </div>
          <div aria-hidden="true" className="h-2 rounded-full bg-neutral-100 dark:bg-neutral-800">
            <div
              className="h-full rounded-full bg-primary-600 dark:bg-primary-400"
              style={{
                width: `${String(item.count > 0 ? Math.max(item.share ?? 0, 2) : 0)}%`,
              }}
            />
          </div>
        </li>
      ))}
    </List>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-3">
      <h2 id={id} className="text-sm font-semibold">
        {title}
      </h2>
      {children}
    </section>
  );
}

function CrmSections({ report, period }: { report: CrmReport; period: ReportPeriod }) {
  const { totals, response } = report;
  const top = report.funnel[0]?.count ?? 0;
  const lostTotal = report.lost.reduce((sum, item) => sum + item.count, 0);
  const lostLabel = (reason: string) =>
    (LEAD_LOST_REASONS as readonly string[]).includes(reason)
      ? LEAD_LOST_REASON_LABEL[reason as LeadLostReason]
      : "Lainnya";
  return (
    <>
      <section aria-labelledby="ringkasan-laporan" className="grid gap-3">
        <h2 id="ringkasan-laporan" className="sr-only">
          Ringkasan laporan
        </h2>
        <StatStrip>
          <StatCard
            icon={UserAdd01Icon}
            tone="blue"
            label="Lead masuk"
            value={String(totals.leads)}
          />
          <StatCard
            icon={Agreement01Icon}
            tone="green"
            label="Closing"
            value={String(totals.closings)}
          />
          <StatCard
            icon={PercentCircleIcon}
            tone="violet"
            label="Konversi"
            value={formatPercent(percent(totals.closings, totals.leads))}
          />
          <StatCard
            icon={Clock01Icon}
            tone="orange"
            label="Respons median"
            value={formatMinutes(response.medianMinutes)}
          />
          <StatCard
            icon={Megaphone01Icon}
            tone="amber"
            label="Biaya per lead"
            value={money(perItem(totals.spend, totals.leads))}
          />
          <StatCard
            icon={Wallet01Icon}
            tone="red"
            label="Biaya per pembeli"
            value={money(perItem(totals.spend + totals.commission, totals.closings))}
          />
        </StatStrip>
      </section>

      <Section id="funnel-tahap" title="Funnel per tahap">
        {top === 0 ? (
          <EmptyState
            title="Belum ada lead di periode ini"
            description="Funnel terisi saat lead baru masuk."
          />
        ) : (
          <Bars
            ordered
            label="Funnel tahap lead"
            items={report.funnel.map((item) => ({
              key: item.stage,
              name: LEAD_STAGE_LABEL[item.stage],
              count: item.count,
              share: percent(item.count, top),
            }))}
          />
        )}
      </Section>

      <Section id="sumber-lead" title="Sumber lead">
        {report.sources.length === 0 ? (
          <EmptyState
            title="Belum ada lead atau biaya"
            description="Sumber lead tampil di sini lengkap dengan biaya dan closing."
          />
        ) : (
          <ul
            aria-label="Laporan per sumber"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {report.sources.map((item) => {
              const name = LEAD_SOURCE_LABEL[item.source];
              return (
                <DetailCard
                  key={item.source}
                  itemLabel={`Sumber ${name}`}
                  title={name}
                  meta={`${String(item.leads)} lead, ${String(item.closings)} closing`}
                  leading={<Badge icon={Target02Icon} tone="bg-blue-100 text-blue-800" />}
                  status={<Chip>{formatPercent(percent(item.closings, item.leads))}</Chip>}
                  dialogTitle={`Sumber ${name}`}
                  dialogDescription={period.label}
                  dialogIcon={Target02Icon}
                >
                  <DetailRows
                    rows={[
                      ["Lead masuk", String(item.leads)],
                      [
                        "Sampai survei",
                        `${String(item.surveyed)} (${formatPercent(percent(item.surveyed, item.leads))})`,
                      ],
                      ["Closing", String(item.closings)],
                      ["Konversi", formatPercent(percent(item.closings, item.leads))],
                      ["Biaya pemasaran", money(item.spend)],
                      ["Biaya per lead", money(perItem(item.spend, item.leads))],
                      ["Komisi closing", money(item.commission)],
                      [
                        "Biaya per pembeli",
                        money(perItem(item.spend + item.commission, item.closings)),
                      ],
                    ]}
                  />
                </DetailCard>
              );
            })}
          </ul>
        )}
        {totals.generalSpend > 0 ? (
          <p className="text-xs text-muted-foreground">
            Biaya umum {formatRupiah(totals.generalSpend)} ikut dihitung di total, tidak di per
            sumber.
          </p>
        ) : null}
      </Section>

      <Section id="waktu-respons" title="Waktu respons">
        <div className="rounded-xl border border-(--line-strong) bg-card p-4">
          <DetailRows
            rows={[
              ["Sudah direspons", String(response.responded)],
              [
                `Dalam ${String(report.slaMinutes)} menit`,
                `${String(response.withinSla)} (${formatPercent(percent(response.withinSla, response.responded))})`,
              ],
              ["Median", formatMinutes(response.medianMinutes)],
              ["Rata-rata", formatMinutes(response.averageMinutes)],
              ["Belum direspons", String(response.waiting)],
              ["Di antrean", String(response.unassigned)],
            ]}
          />
        </div>
        {report.marketing.length > 0 ? (
          <ul
            aria-label="Laporan per marketing"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {report.marketing.map((item) => (
              <DetailCard
                key={item.userId}
                itemLabel={`Marketing ${item.name}`}
                title={item.name}
                meta={`${String(item.leads)} lead, respons ${formatMinutes(item.medianMinutes)}`}
                leading={<Badge icon={UserGroupIcon} tone="bg-violet-100 text-violet-800" />}
                status={<Chip>{`${String(item.closings)} closing`}</Chip>}
                dialogTitle={item.name}
                dialogDescription={period.label}
                dialogIcon={UserGroupIcon}
              >
                <DetailRows
                  rows={[
                    ["Lead diterima", String(item.leads)],
                    ["Sudah direspons", String(item.responded)],
                    ["Respons median", formatMinutes(item.medianMinutes)],
                    ["Closing", String(item.closings)],
                    ["Konversi", formatPercent(percent(item.closings, item.leads))],
                  ]}
                />
              </DetailCard>
            ))}
          </ul>
        ) : null}
      </Section>

      <Section id="kecepatan-terjual" title="Kecepatan terjual">
        {report.projects.length === 0 ? (
          <EmptyState
            title="Belum ada proyek"
            description="Proyek yang dipasarkan tampil di sini."
          />
        ) : (
          <ul
            aria-label="Kecepatan terjual per proyek"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {report.projects.map((item) => {
              const pace = salesPace(item.sold, period.from, period.to);
              const stock = monthsOfStock(item.available, pace);
              return (
                <DetailCard
                  key={item.projectId}
                  itemLabel={`Proyek ${item.name}`}
                  title={item.name}
                  meta={`${String(item.sold)} terjual, ${formatDecimal(pace)} unit per bulan`}
                  leading={
                    <Badge icon={DashboardSpeed01Icon} tone="bg-orange-100 text-orange-800" />
                  }
                  status={<Chip>{`${String(item.available)} tersedia`}</Chip>}
                  dialogTitle={item.name}
                  dialogDescription={period.label}
                  dialogIcon={DashboardSpeed01Icon}
                >
                  <DetailRows
                    rows={[
                      ["Terjual di periode", `${String(item.sold)} unit`],
                      ["Kecepatan", `${formatDecimal(pace)} unit per bulan`],
                      ["Unit tersedia", String(item.available)],
                      [
                        "Perkiraan stok habis",
                        stock === null
                          ? "-"
                          : stock === 0
                            ? "Stok habis"
                            : `${formatDecimal(stock)} bulan`,
                      ],
                      [
                        "Lead sampai closing",
                        item.averageDays === null ? "-" : `${formatDecimal(item.averageDays)} hari`,
                      ],
                    ]}
                  />
                </DetailCard>
              );
            })}
          </ul>
        )}
      </Section>

      {lostTotal > 0 ? (
        <Section id="alasan-batal" title="Alasan batal">
          <Bars
            label="Alasan lead batal"
            items={report.lost.map((item) => ({
              key: item.reason,
              name: lostLabel(item.reason),
              count: item.count,
              share: percent(item.count, lostTotal),
            }))}
          />
        </Section>
      ) : null}
    </>
  );
}

function SalesSection({ rows }: { rows: readonly SalesReportRow[] }) {
  const value = rows.reduce((sum, row) => sum + row.finalPrice, 0);
  const paid = rows.reduce((sum, row) => sum + row.paid, 0);
  return (
    <Section id="laporan-penjualan" title="Penjualan">
      <StatStrip>
        <StatCard
          icon={Invoice03Icon}
          tone="blue"
          label="Nilai penjualan"
          value={formatRupiah(value)}
        />
        <StatCard
          icon={MoneyReceive01Icon}
          tone="green"
          label="Sudah diterima"
          value={formatRupiah(paid)}
        />
        <StatCard
          icon={Coins01Icon}
          tone="amber"
          label="Sisa tagihan"
          value={formatRupiah(Math.max(value - paid, 0))}
        />
      </StatStrip>
      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada penjualan di periode ini"
          description="Penjualan dihitung sejak SPR disetujui."
        />
      ) : (
        <ul
          aria-label="Daftar penjualan"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {rows.map((row) => (
            <DetailCard
              key={row.dealId}
              itemLabel={`Penjualan ${row.code}`}
              title={`${row.code}, ${row.buyerName}`}
              meta={`${row.unitCode}, ${row.projectName}, ${formatRupiah(row.finalPrice)}`}
              leading={<Badge icon={Agreement01Icon} tone="bg-green-100 text-green-800" />}
              status={<Chip>{DEAL_STATUS_LABEL[row.status]}</Chip>}
              dialogTitle={`Penjualan ${row.code}`}
              dialogDescription={`${row.buyerName}, ${row.projectName}`}
              dialogIcon={Agreement01Icon}
            >
              <DetailRows
                rows={[
                  ["Tanggal SPR", formatDateWIB(row.closedAt)],
                  ["Unit", `${row.unitCode}, ${row.projectName}`],
                  ["Marketing", row.marketingName ?? "-"],
                  ["Cara bayar", PAYMENT_METHOD_LABEL[row.paymentMethod]],
                  ["Harga", formatRupiah(row.listPrice)],
                  ["Diskon", formatRupiah(row.discount)],
                  ["Harga akhir", formatRupiah(row.finalPrice)],
                  ["Sudah diterima", formatRupiah(row.paid)],
                  ["Sisa tagihan", formatRupiah(Math.max(row.finalPrice - row.paid, 0))],
                  [
                    "Booking",
                    <Link
                      key="booking"
                      href={`/portal/crm/booking/${row.dealId}`}
                      className="font-medium text-primary underline-offset-2 hover:underline"
                    >
                      Buka booking
                    </Link>,
                  ],
                ]}
              />
            </DetailCard>
          ))}
        </ul>
      )}
    </Section>
  );
}

function CampaignSection({ rows, period }: { rows: CampaignReportRow[]; period: ReportPeriod }) {
  return (
    <Section id="kampanye-meta" title="Kampanye Meta">
      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada kampanye di periode ini"
          description="Biaya dan lead per kampanye tampil setelah biaya iklan diambil dari Meta."
        />
      ) : (
        <ul
          aria-label="Laporan per kampanye"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {rows.map((item) => (
            <DetailCard
              key={item.campaignId}
              itemLabel={`Kampanye ${item.name}`}
              title={item.name}
              meta={`${formatRupiah(item.spend)}, ${String(item.leads)} lead, ${String(item.closings)} closing`}
              leading={<Badge icon={Megaphone01Icon} tone="bg-blue-100 text-blue-800" />}
              status={<Chip>{money(perItem(item.spend, item.leads))}</Chip>}
              dialogTitle={item.name}
              dialogDescription={period.label}
              dialogIcon={Megaphone01Icon}
            >
              <DetailRows
                rows={[
                  ["Proyek", item.projectName ?? "Belum dihubungkan"],
                  ["Biaya iklan", formatRupiah(item.spend)],
                  ["Tayangan", item.impressions.toLocaleString("id-ID")],
                  ["Klik", item.clicks.toLocaleString("id-ID")],
                  ["Lead menurut Meta", String(item.metaLeads)],
                  ["Lead masuk CRM", String(item.leads)],
                  ["Biaya per lead", money(perItem(item.spend, item.leads))],
                  ["Closing", String(item.closings)],
                  ["Konversi", formatPercent(percent(item.closings, item.leads))],
                  ["Biaya iklan per pembeli", money(perItem(item.spend, item.closings))],
                ]}
              />
            </DetailCard>
          ))}
        </ul>
      )}
    </Section>
  );
}

function LandingSection({ rows, period }: { rows: LandingReportRow[]; period: ReportPeriod }) {
  const groups = groupLandingReport(rows);
  return (
    <Section id="laporan-landing" title="Landing page">
      {groups.length === 0 ? (
        <EmptyState
          title="Belum ada landing page"
          description="Pengunjung, lead, dan closing per landing page tampil di sini."
        />
      ) : (
        <ul
          aria-label="Laporan per landing page"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {groups.map((group) => (
            <DetailCard
              key={group.landingPageId}
              itemLabel={`Landing page ${group.title}`}
              title={group.title}
              meta={`${String(group.visitors)} pengunjung, ${String(group.leads)} lead, ${String(group.closings)} closing`}
              leading={<Badge icon={BrowserIcon} tone="bg-violet-100 text-violet-800" />}
              status={<Chip>{formatPercent(percent(group.leads, group.visitors))}</Chip>}
              dialogTitle={group.title}
              dialogDescription={`${group.projectName}, ${period.label}`}
              dialogIcon={BrowserIcon}
            >
              <DetailRows
                rows={[
                  ["Alamat", `/lp/${group.slug}`],
                  ["Pengunjung", String(group.visitors)],
                  ["Kunjungan", String(group.visits)],
                  ["Lead", String(group.leads)],
                  ["Konversi", formatPercent(percent(group.leads, group.visitors))],
                  ["Closing", String(group.closings)],
                  ...(group.variants.length > 1
                    ? group.variants.map((row): [string, string] => [
                        `${variantLabel(row.variantKey)}${row.isDeleted ? " (dihapus)" : ""}`,
                        `${String(row.visitors)} pengunjung, ${String(row.leads)} lead, ${formatPercent(percent(row.leads, row.visitors))}`,
                      ])
                    : []),
                ]}
              />
            </DetailCard>
          ))}
        </ul>
      )}
      <p className="text-xs text-muted-foreground">
        Pengunjung dihitung sekali per hari per perangkat.
      </p>
    </Section>
  );
}

export default async function CrmReportPage({ searchParams }: PageProps<"/portal/crm/laporan">) {
  const user = await requirePortalUser(SALES_REPORT_ROLES);
  const params = await searchParams;
  const today = toJakartaDateString(new Date());
  const period = resolvePeriod(
    typeof params.periode === "string" ? params.periode : undefined,
    today,
  );
  const projects = await listReportProjects();
  const requested = typeof params.proyek === "string" ? params.proyek : null;
  const projectId = projects.some((item) => item.id === requested) ? requested : null;
  const full = user.roles.some((role) => (CRM_REPORT_ROLES as readonly string[]).includes(role));
  const campaignsOn = full && metaSpendEnabled();
  const [report, sales, campaigns, landing] = await Promise.all([
    full ? getCrmReport(period, projectId) : Promise.resolve(null),
    listSalesReport(period, projectId),
    campaignsOn ? listCampaignReport(period, projectId) : Promise.resolve([]),
    full ? listLandingReport(period, projectId) : Promise.resolve([]),
  ]);

  return (
    <div className="tone-blue grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader
        title="Laporan CRM"
        description={period.label}
        actions={
          full ? (
            <Link
              href="/portal/crm/biaya-pemasaran"
              className="inline-flex h-9 items-center gap-2 rounded-full border border-(--line-strong) bg-card px-3.5 text-sm font-semibold hover:bg-neutral-50 dark:hover:bg-neutral-800"
            >
              <Icon icon={Megaphone01Icon} size={16} />
              Biaya pemasaran
            </Link>
          ) : undefined
        }
      />
      <ReportFilter
        basePath={BASE}
        period={period.key}
        projectId={projectId}
        projects={projects}
        months={recentMonths(today, 12)}
      />
      <ReportExport period={period.key} projectId={projectId} />
      {report ? <CrmSections report={report} period={period} /> : null}
      {full ? <LandingSection rows={landing} period={period} /> : null}
      {campaignsOn ? <CampaignSection rows={campaigns} period={period} /> : null}
      <SalesSection rows={sales} />
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Icon icon={Analytics01Icon} className="size-3.5 shrink-0" />
        Lead dihitung dari tanggal masuk, closing dan penjualan dari tanggal SPR disetujui.
      </p>
    </div>
  );
}

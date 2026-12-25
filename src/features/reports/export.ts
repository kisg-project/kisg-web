import {
  LEAD_LOST_REASON_LABEL,
  LEAD_LOST_REASONS,
  LEAD_SOURCE_LABEL,
  LEAD_STAGE_LABEL,
  type LeadLostReason,
} from "@/config/crm";
import { DEAL_STATUS_LABEL, PAYMENT_METHOD_LABEL } from "@/config/sales";
import type { ExportReport, ExportSheet } from "@/lib/export/format";
import type { CampaignReportRow, LandingReportRow, SalesReportRow } from "./queries";
import type { CrmReport } from "./schemas";
import {
  groupLandingReport,
  monthsOfStock,
  percent,
  perItem,
  salesPace,
  type ReportPeriod,
} from "./utils";

function ratio(part: number, whole: number): number | null {
  const value = percent(part, whole);
  return value === null ? null : value / 100;
}

function round(value: number | null): number | null {
  return value === null ? null : Math.round(value);
}

function lostLabel(reason: string): string {
  return (LEAD_LOST_REASONS as readonly string[]).includes(reason)
    ? LEAD_LOST_REASON_LABEL[reason as LeadLostReason]
    : "Lainnya";
}

function crmSheets(report: CrmReport, period: ReportPeriod): ExportSheet[] {
  const { totals, response } = report;
  const top = report.funnel[0]?.count ?? 0;
  const lostTotal = report.lost.reduce((sum, item) => sum + item.count, 0);
  const sum = (pick: (item: CrmReport["sources"][number]) => number) =>
    report.sources.reduce((total, item) => total + pick(item), 0);
  return [
    {
      name: "Ringkasan",
      title: "Ringkasan",
      columns: [
        { header: "Lead masuk", kind: "number" },
        { header: "Closing", kind: "number" },
        { header: "Konversi", kind: "percent" },
        { header: "Respons median (menit)", kind: "number" },
        { header: "Biaya pemasaran", kind: "rupiah" },
        { header: "Biaya per lead", kind: "rupiah" },
        { header: "Komisi closing", kind: "rupiah" },
        { header: "Biaya per pembeli", kind: "rupiah" },
      ],
      rows: [
        [
          totals.leads,
          totals.closings,
          ratio(totals.closings, totals.leads),
          round(response.medianMinutes),
          totals.spend,
          perItem(totals.spend, totals.leads),
          totals.commission,
          perItem(totals.spend + totals.commission, totals.closings),
        ],
      ],
    },
    {
      name: "Funnel",
      title: "Funnel per tahap",
      columns: [
        { header: "Tahap", kind: "text" },
        { header: "Lead", kind: "number" },
        { header: "Dari lead masuk", kind: "percent" },
      ],
      rows: report.funnel.map((item) => [
        LEAD_STAGE_LABEL[item.stage],
        item.count,
        ratio(item.count, top),
      ]),
    },
    {
      name: "Sumber",
      title: "Sumber lead",
      columns: [
        { header: "Sumber", kind: "text" },
        { header: "Lead", kind: "number" },
        { header: "Survei", kind: "number" },
        { header: "Closing", kind: "number" },
        { header: "Konversi", kind: "percent" },
        { header: "Biaya pemasaran", kind: "rupiah" },
        { header: "Biaya per lead", kind: "rupiah" },
        { header: "Komisi closing", kind: "rupiah" },
        { header: "Biaya per pembeli", kind: "rupiah" },
      ],
      rows: report.sources.map((item) => [
        LEAD_SOURCE_LABEL[item.source],
        item.leads,
        item.surveyed,
        item.closings,
        ratio(item.closings, item.leads),
        item.spend,
        perItem(item.spend, item.leads),
        item.commission,
        perItem(item.spend + item.commission, item.closings),
      ]),
      totals: [
        "Total",
        sum((item) => item.leads),
        sum((item) => item.surveyed),
        sum((item) => item.closings),
        ratio(
          sum((item) => item.closings),
          sum((item) => item.leads),
        ),
        sum((item) => item.spend),
        perItem(
          sum((item) => item.spend),
          sum((item) => item.leads),
        ),
        sum((item) => item.commission),
        perItem(
          sum((item) => item.spend + item.commission),
          sum((item) => item.closings),
        ),
      ],
    },
    {
      name: "Waktu respons",
      title: "Waktu respons",
      columns: [
        { header: "Sudah direspons", kind: "number" },
        { header: `Dalam batas ${String(report.slaMinutes)} menit`, kind: "number" },
        { header: "Persen dalam batas", kind: "percent" },
        { header: "Median (menit)", kind: "number" },
        { header: "Rata-rata (menit)", kind: "number" },
        { header: "Belum direspons", kind: "number" },
        { header: "Di antrean", kind: "number" },
      ],
      rows: [
        [
          response.responded,
          response.withinSla,
          ratio(response.withinSla, response.responded),
          round(response.medianMinutes),
          round(response.averageMinutes),
          response.waiting,
          response.unassigned,
        ],
      ],
    },
    {
      name: "Marketing",
      title: "Per marketing",
      columns: [
        { header: "Marketing", kind: "text" },
        { header: "Lead diterima", kind: "number" },
        { header: "Sudah direspons", kind: "number" },
        { header: "Respons median (menit)", kind: "number" },
        { header: "Closing", kind: "number" },
        { header: "Konversi", kind: "percent" },
      ],
      rows: report.marketing.map((item) => [
        item.name,
        item.leads,
        item.responded,
        round(item.medianMinutes),
        item.closings,
        ratio(item.closings, item.leads),
      ]),
    },
    {
      name: "Kecepatan terjual",
      title: "Kecepatan terjual",
      columns: [
        { header: "Proyek", kind: "text" },
        { header: "Terjual di periode", kind: "number" },
        { header: "Unit per bulan", kind: "decimal" },
        { header: "Unit tersedia", kind: "number" },
        { header: "Stok habis dalam (bulan)", kind: "decimal" },
        { header: "Rata-rata terjual (hari)", kind: "decimal" },
      ],
      rows: report.projects.map((item) => {
        const pace = salesPace(item.sold, period.from, period.to);
        return [
          item.name,
          item.sold,
          pace,
          item.available,
          monthsOfStock(item.available, pace),
          item.averageDays,
        ];
      }),
    },
    {
      name: "Alasan batal",
      title: "Alasan batal",
      columns: [
        { header: "Alasan", kind: "text" },
        { header: "Lead", kind: "number" },
        { header: "Persen", kind: "percent" },
      ],
      rows: report.lost.map((item) => [
        lostLabel(item.reason),
        item.count,
        ratio(item.count, lostTotal),
      ]),
    },
  ];
}

function salesSheet(rows: readonly SalesReportRow[]): ExportSheet {
  const total = (pick: (row: SalesReportRow) => number) =>
    rows.reduce((value, row) => value + pick(row), 0);
  return {
    name: "Penjualan",
    title: "Penjualan",
    columns: [
      { header: "Nomor", kind: "text" },
      { header: "Tanggal SPR", kind: "date" },
      { header: "Pembeli", kind: "text" },
      { header: "Proyek", kind: "text" },
      { header: "Unit", kind: "center" },
      { header: "Marketing", kind: "text" },
      { header: "Cara bayar", kind: "center" },
      { header: "Status", kind: "center" },
      { header: "Harga", kind: "rupiah" },
      { header: "Diskon", kind: "rupiah" },
      { header: "Harga akhir", kind: "rupiah" },
      { header: "Sudah diterima", kind: "rupiah" },
      { header: "Sisa tagihan", kind: "rupiah" },
    ],
    rows: rows.map((row) => [
      row.code,
      row.closedAt,
      row.buyerName,
      row.projectName,
      row.unitCode,
      row.marketingName,
      PAYMENT_METHOD_LABEL[row.paymentMethod],
      DEAL_STATUS_LABEL[row.status],
      row.listPrice,
      row.discount,
      row.finalPrice,
      row.paid,
      Math.max(row.finalPrice - row.paid, 0),
    ]),
    totals: [
      "Total",
      null,
      null,
      null,
      null,
      null,
      null,
      null,
      total((row) => row.listPrice),
      total((row) => row.discount),
      total((row) => row.finalPrice),
      total((row) => row.paid),
      total((row) => Math.max(row.finalPrice - row.paid, 0)),
    ],
  };
}

function campaignSheet(rows: readonly CampaignReportRow[]): ExportSheet {
  const total = (pick: (row: CampaignReportRow) => number) =>
    rows.reduce((value, row) => value + pick(row), 0);
  return {
    name: "Kampanye",
    title: "Kampanye Meta",
    columns: [
      { header: "Kampanye", kind: "text" },
      { header: "Proyek", kind: "text" },
      { header: "Biaya iklan", kind: "rupiah" },
      { header: "Tayangan", kind: "number" },
      { header: "Klik", kind: "number" },
      { header: "Lead menurut Meta", kind: "number" },
      { header: "Lead masuk CRM", kind: "number" },
      { header: "Biaya per lead", kind: "rupiah" },
      { header: "Closing", kind: "number" },
      { header: "Konversi", kind: "percent" },
      { header: "Biaya iklan per pembeli", kind: "rupiah" },
    ],
    rows: rows.map((row) => [
      row.name,
      row.projectName ?? "Belum dihubungkan",
      row.spend,
      row.impressions,
      row.clicks,
      row.metaLeads,
      row.leads,
      perItem(row.spend, row.leads),
      row.closings,
      ratio(row.closings, row.leads),
      perItem(row.spend, row.closings),
    ]),
    totals: [
      "Total",
      null,
      total((row) => row.spend),
      total((row) => row.impressions),
      total((row) => row.clicks),
      total((row) => row.metaLeads),
      total((row) => row.leads),
      perItem(
        total((row) => row.spend),
        total((row) => row.leads),
      ),
      total((row) => row.closings),
      ratio(
        total((row) => row.closings),
        total((row) => row.leads),
      ),
      perItem(
        total((row) => row.spend),
        total((row) => row.closings),
      ),
    ],
  };
}

function landingSheet(rows: readonly LandingReportRow[]): ExportSheet {
  const groups = groupLandingReport(rows);
  const total = (pick: (row: LandingReportRow) => number) =>
    rows.reduce((value, row) => value + pick(row), 0);
  return {
    name: "Landing page",
    title: "Landing page",
    columns: [
      { header: "Landing page", kind: "text" },
      { header: "Versi", kind: "center" },
      { header: "Proyek", kind: "text" },
      { header: "Pengunjung", kind: "number" },
      { header: "Kunjungan", kind: "number" },
      { header: "Lead", kind: "number" },
      { header: "Konversi", kind: "percent" },
      { header: "Closing", kind: "number" },
    ],
    rows: groups.flatMap((group) =>
      group.variants.map((row) => [
        `${group.title} (/lp/${group.slug})`,
        row.variantKey === "a"
          ? "Utama"
          : `Varian ${row.variantKey.toUpperCase()}${row.isDeleted ? ", dihapus" : ""}`,
        group.projectName,
        row.visitors,
        row.visits,
        row.leads,
        ratio(row.leads, row.visitors),
        row.closings,
      ]),
    ),
    totals: [
      "Total",
      null,
      null,
      total((row) => row.visitors),
      total((row) => row.visits),
      total((row) => row.leads),
      ratio(
        total((row) => row.leads),
        total((row) => row.visitors),
      ),
      total((row) => row.closings),
    ],
  };
}

export function crmReportExport(input: {
  report: CrmReport | null;
  sales: readonly SalesReportRow[];
  campaigns?: readonly CampaignReportRow[] | null;
  landing?: readonly LandingReportRow[] | null;
  period: ReportPeriod;
  projectName: string | null;
  generatedAt: string;
}): ExportReport {
  const scope = input.projectName ?? "Semua proyek";
  return {
    fileName: `laporan crm ${input.period.key} ${input.projectName ?? "semua proyek"}`,
    title: "Laporan CRM",
    period: `${input.period.label}, ${scope}`,
    generatedAt: input.generatedAt,
    sheets: [
      ...(input.report ? crmSheets(input.report, input.period) : []),
      ...(input.campaigns ? [campaignSheet(input.campaigns)] : []),
      ...(input.landing ? [landingSheet(input.landing)] : []),
      salesSheet(input.sales),
    ],
  };
}

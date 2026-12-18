import { GRADE_LABEL, REVIEW_STATUS_LABEL } from "@/config/performance";
import type { ExportReport } from "@/lib/export/format";
import { formatDateWIB } from "@/lib/format";
import type { PerformanceCycle, PerformanceReview } from "./types";

function slug(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function periodOf(review: Pick<PerformanceCycle, "periodStart" | "periodEnd">): string {
  return `${formatDateWIB(review.periodStart)} sampai ${formatDateWIB(review.periodEnd)}`;
}

export function performanceExport(
  cycle: PerformanceCycle,
  reviews: readonly PerformanceReview[],
  generatedAt: string,
): ExportReport {
  const sorted = [...reviews].sort((a, b) => a.fullName.localeCompare(b.fullName, "id"));
  return {
    fileName: `penilaian-kinerja-${slug(cycle.name)}`,
    title: `Penilaian kinerja ${cycle.name}`,
    period: periodOf(cycle),
    generatedAt,
    sheets: [
      {
        name: "Rekap",
        title: `Bobot sasaran ${String(cycle.goalWeight)}%, kompetensi ${String(100 - cycle.goalWeight)}%`,
        columns: [
          { header: "Nama", kind: "text" },
          { header: "NIP", kind: "text" },
          { header: "Jabatan", kind: "text" },
          { header: "Penilai", kind: "text" },
          { header: "Status", kind: "center" },
          { header: "Nilai sasaran", kind: "score" },
          { header: "Nilai kompetensi", kind: "score" },
          { header: "Nilai akhir", kind: "score" },
          { header: "Predikat", kind: "center" },
          { header: "Disetujui karyawan", kind: "date" },
        ],
        rows: sorted.map((review) => [
          review.fullName,
          review.nip,
          review.positionTitle,
          review.appraiserName ?? "HR",
          REVIEW_STATUS_LABEL[review.status],
          review.goalScore,
          review.competencyScore,
          review.finalScore,
          review.grade ? `${review.grade} (${GRADE_LABEL[review.grade]})` : null,
          review.acknowledgedAt,
        ]),
      },
    ],
  };
}

export function reviewReport(review: PerformanceReview, generatedAt: string): ExportReport {
  const goals = review.items.filter((item) => item.kind === "sasaran");
  const competencies = review.items.filter((item) => item.kind === "kompetensi");
  const summary = [
    `Nilai akhir ${review.finalScore === null ? "-" : review.finalScore.toFixed(2)}`,
    review.grade ? `predikat ${review.grade} (${GRADE_LABEL[review.grade]})` : null,
    review.positionTitle,
    `penilai ${review.appraiserName ?? "HR"}`,
  ]
    .filter(Boolean)
    .join(", ");
  return {
    fileName: `penilaian-${slug(review.fullName)}-${slug(review.cycleName)}`,
    title: `Hasil penilaian kinerja ${review.fullName}`,
    period: `${review.cycleName}, ${periodOf(review)}`,
    generatedAt,
    sheets: [
      {
        name: "Sasaran",
        title: `${summary}. Sasaran kerja (bobot ${String(review.goalWeight)}%)`,
        columns: [
          { header: "Sasaran", kind: "text" },
          { header: "Target", kind: "text" },
          { header: "Bobot", kind: "number" },
          { header: "Nilai diri", kind: "number" },
          { header: "Nilai atasan", kind: "number" },
          { header: "Catatan atasan", kind: "text" },
        ],
        rows: goals.map((item) => [
          item.title,
          item.description,
          item.weight,
          item.selfScore,
          item.managerScore,
          item.managerNote,
        ]),
        totals: ["Nilai sasaran", null, 100, null, review.goalScore, null],
      },
      {
        name: "Kompetensi",
        title: `Kompetensi (bobot ${String(100 - review.goalWeight)}%)`,
        columns: [
          { header: "Kompetensi", kind: "text" },
          { header: "Nilai diri", kind: "number" },
          { header: "Nilai atasan", kind: "number" },
          { header: "Catatan atasan", kind: "text" },
        ],
        rows: competencies.map((item) => [
          item.title,
          item.selfScore,
          item.managerScore,
          item.managerNote,
        ]),
        totals: ["Nilai kompetensi", null, review.competencyScore, null],
      },
      {
        name: "Catatan",
        title: "Catatan penilaian",
        columns: [
          { header: "Dari", kind: "text" },
          { header: "Catatan", kind: "text" },
        ],
        rows: [
          ["Karyawan (penilaian diri)", review.selfComment],
          ["Atasan", review.managerComment],
          ["HR", review.hrNote],
          ["Tanggapan karyawan", review.employeeComment],
        ].filter((row): row is [string, string] => Boolean(row[1])),
      },
    ],
  };
}

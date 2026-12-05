import { UserSearch01Icon } from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { isAppRole, ROLE_LABELS } from "@/config/roles";
import {
  ANALYSIS_STATUS_META,
  EMPLOYMENT_LABEL,
  MARITAL_LABEL,
  RECOMMENDATION_LABEL,
} from "@/config/sales";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import type { AnalysisRulesData, ConsumerAnalysis, OfferUnit } from "../queries";
import { AnalysisPdfButton, ConsumerAnalysisDialog } from "./analysis-dialogs";

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

function profileRows(item: ConsumerAnalysis): [string, string][] {
  return [
    ["Nama sesuai KTP", item.fullName],
    ...(item.nik ? ([["NIK", item.nik]] satisfies [string, string][]) : []),
    ...(item.birthDate
      ? ([["Tanggal lahir", formatDateWIB(item.birthDate)]] satisfies [string, string][])
      : []),
    ["Status", `${MARITAL_LABEL[item.maritalStatus]}, ${String(item.dependents)} tanggungan`],
    [
      "Pekerjaan",
      [EMPLOYMENT_LABEL[item.employmentType], item.jobTitle, item.employer]
        .filter(Boolean)
        .join(", "),
    ],
    ...(item.workYears !== null
      ? ([["Lama bekerja", `${String(item.workYears)} tahun`]] satisfies [string, string][])
      : []),
  ];
}

function moneyRows(item: ConsumerAnalysis): [string, string][] {
  return [
    ["Total penghasilan", formatRupiah(item.totalIncome)],
    ["Cicilan berjalan", formatRupiah(item.existingInstallments)],
    ["Biaya hidup", formatRupiah(item.livingCost)],
    ["Rasio cicilan sekarang", percent(item.currentRatio)],
    ["Kemampuan cicilan maksimal", `${formatRupiah(item.maxInstallment)} per bulan`],
    ["Rumah", item.unitCode ? `${item.unitCode}, ${item.projectName ?? "-"}` : "Belum pilih unit"],
    ["Harga rumah", formatRupiah(item.price)],
    ["Kemampuan uang muka", formatRupiah(item.dpCapacity)],
    [
      `Angsuran KPR ${String(item.kprTenorYears)} tahun`,
      `${formatRupiah(item.kprInstallment)} per bulan`,
    ],
    [`Rasio dengan KPR (batas ${percent(item.maxRatio)})`, percent(item.kprRatio)],
    ["Rekomendasi", RECOMMENDATION_LABEL[item.recommendation]],
  ];
}

export function AnalysisSection({
  lead,
  analyses,
  units,
  rules,
  canCreate,
  verifyBase,
}: {
  lead: { id: string; name: string };
  analyses: readonly ConsumerAnalysis[];
  units: readonly OfferUnit[];
  rules: AnalysisRulesData;
  canCreate: boolean;
  verifyBase: string;
}) {
  const pending = analyses.some((item) => item.status === "menunggu");
  return (
    <section
      aria-labelledby="lead-analisa"
      className="grid content-start gap-3 rounded-xl border border-(--line-strong) bg-card p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="lead-analisa" className="text-sm font-semibold">
          Analisa konsumen
        </h2>
        {canCreate && !pending ? (
          <ConsumerAnalysisDialog lead={lead} units={units} rules={rules} />
        ) : null}
      </div>
      {analyses.length === 0 ? (
        <EmptyState
          title="Belum ada analisa"
          description={
            canCreate
              ? "Catat penghasilan dan kemampuan bayar sebelum menawarkan skema."
              : "Analisa dibuat oleh marketing pemilik lead."
          }
        />
      ) : (
        <ul aria-label="Daftar analisa konsumen" className="grid gap-2">
          {analyses.map((item) => {
            const status = ANALYSIS_STATUS_META[item.status];
            return (
              <DetailCard
                key={item.id}
                itemLabel={`Analisa ${item.number}`}
                title={item.number}
                meta={`${RECOMMENDATION_LABEL[item.recommendation]}, rasio KPR ${percent(item.kprRatio)}`}
                leading={
                  <span className="bg-sky-100 text-sky-700 flex size-9 items-center justify-center rounded-full">
                    <Icon icon={UserSearch01Icon} className="size-4" />
                  </span>
                }
                status={
                  <span
                    className={`rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${status.tone}`}
                  >
                    {status.label}
                  </span>
                }
                dialogTitle={`Analisa ${item.number}`}
                dialogDescription={`${item.fullName}, diajukan ${formatDateTimeWIB(item.createdAt)}`}
                dialogIcon={UserSearch01Icon}
                actions={<AnalysisPdfButton analysis={item} verifyBase={verifyBase} />}
              >
                <DetailRows rows={profileRows(item)} />
                <DetailSection title="Kemampuan bayar">
                  <DetailRows rows={moneyRows(item)} />
                </DetailSection>
                {item.reasons.length > 0 ? (
                  <DetailSection title="Catatan analisa">
                    <ul className="grid list-disc gap-1 pl-4 text-xs">
                      {item.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>
                  </DetailSection>
                ) : null}
                <DetailSection title="Kesimpulan marketing">
                  <p className="text-xs whitespace-pre-line">{item.conclusion}</p>
                </DetailSection>
                {item.stamps.length > 0 ? (
                  <DetailSection title="Persetujuan">
                    <ul aria-label={`Persetujuan ${item.number}`} className="grid gap-1.5 text-xs">
                      {item.stamps.map((stamp) => (
                        <li key={stamp.verifyCode} className="border-t border-(--line-strong) pt-1">
                          <span className="font-semibold">
                            {stamp.decision === "disetujui" ? "Disetujui" : "Ditolak"} oleh{" "}
                            {stamp.signerName}
                          </span>
                          <span className="block text-muted-foreground">
                            {isAppRole(stamp.signerRole)
                              ? ROLE_LABELS[stamp.signerRole]
                              : stamp.signerRole}
                            , {formatDateTimeWIB(stamp.signedAt)}
                          </span>
                          {stamp.note ? <span className="block">{stamp.note}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </DetailSection>
                ) : null}
              </DetailCard>
            );
          })}
        </ul>
      )}
    </section>
  );
}

import { BankIcon } from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { KPR_DISBURSEMENT_KIND_LABEL, KPR_STAGE_META } from "@/config/sales";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";
import type { KprApplication } from "../queries";
import { KprAdvanceDialog, KprDisburseDialog } from "./kpr-dialogs";

export function KprStageChip({ stage }: { stage: KprApplication["stage"] }) {
  return (
    <span
      className={cn(
        "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
        KPR_STAGE_META[stage].tone,
      )}
    >
      {KPR_STAGE_META[stage].label}
    </span>
  );
}

export function KprCard({
  application,
  title,
  canManage,
  finance,
}: {
  application: KprApplication;
  title?: string;
  canManage: boolean;
  finance: boolean;
}) {
  const open = !["pencairan", "selesai", "ditolak", "batal"].includes(application.stage);
  const disbursing = application.stage === "akad_kredit" || application.stage === "pencairan";
  const remaining = (application.approvedAmount ?? 0) - application.disbursed;
  const actions = [
    canManage && open ? (
      <KprAdvanceDialog
        key="tahap"
        applicationId={application.id}
        bankName={application.bankName}
        stage={application.stage}
      />
    ) : null,
    finance && disbursing && remaining > 0 ? (
      <KprDisburseDialog
        key="cair"
        applicationId={application.id}
        bankName={application.bankName}
        remaining={remaining}
      />
    ) : null,
  ].filter(Boolean);
  return (
    <DetailCard
      itemLabel={`KPR ${application.bankName}`}
      title={title ?? application.bankName}
      meta={`${formatRupiah(application.approvedAmount ?? application.requestedAmount)}, ${String(application.tenorMonths)} bulan`}
      leading={
        <span className="flex size-9 items-center justify-center rounded-full bg-info-100 text-info-700">
          <Icon icon={BankIcon} className="size-4" />
        </span>
      }
      status={<KprStageChip stage={application.stage} />}
      dialogTitle={`KPR ${application.bankName}`}
      dialogDescription={title}
      dialogIcon={BankIcon}
    >
      <DetailRows
        rows={[
          ["Tahap", KPR_STAGE_META[application.stage].label],
          ["Plafon diajukan", formatRupiah(application.requestedAmount)],
          ["Tenor", `${String(application.tenorMonths)} bulan`],
          [
            "Plafon disetujui",
            application.approvedAmount ? formatRupiah(application.approvedAmount) : "-",
          ],
          [
            "SP3K",
            application.sp3kNumber
              ? `${application.sp3kNumber}, ${application.sp3kDate ? formatDateWIB(application.sp3kDate) : "-"}${application.sp3kValidUntil ? `, berlaku sampai ${formatDateWIB(application.sp3kValidUntil)}` : ""}`
              : "-",
          ],
          ["Akad kredit", application.akadDate ? formatDateWIB(application.akadDate) : "-"],
          ["Sudah cair", formatRupiah(application.disbursed)],
          ...(application.approvedAmount
            ? ([["Ditahan bank", formatRupiah(Math.max(remaining, 0))]] as const)
            : []),
          ...(application.rejectReason ? ([["Alasan", application.rejectReason]] as const) : []),
        ]}
      />
      {application.disbursements.length > 0 ? (
        <DetailSection title="Pencairan">
          <ul aria-label={`Pencairan KPR ${application.bankName}`} className="grid gap-1.5 text-xs">
            {application.disbursements.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
              >
                <span className="min-w-0">
                  <span className="block truncate font-semibold">{item.label}</span>
                  <span className="text-muted-foreground">
                    {KPR_DISBURSEMENT_KIND_LABEL[item.kind]}, {formatDateWIB(item.disbursedOn)}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatRupiah(item.amount)}
                </span>
              </li>
            ))}
          </ul>
        </DetailSection>
      ) : null}
      <DetailSection title="Riwayat">
        <ol aria-label={`Riwayat KPR ${application.bankName}`} className="grid gap-1.5 text-xs">
          {application.events.map((event) => (
            <li key={event.id} className="grid gap-0.5 border-l-2 border-(--line-strong) pl-3">
              <span className="font-semibold">{KPR_STAGE_META[event.stage].label}</span>
              <span className="text-muted-foreground tabular-nums">
                {formatDateTimeWIB(event.createdAt)}
                {event.note ? `. ${event.note}` : ""}
              </span>
            </li>
          ))}
        </ol>
      </DetailSection>
      {actions.length > 0 ? (
        <DetailSection title="Aksi">
          <div className="flex flex-wrap gap-2">{actions}</div>
        </DetailSection>
      ) : null}
    </DetailCard>
  );
}

export function KprList({
  applications,
  canManage,
  finance,
}: {
  applications: readonly KprApplication[];
  canManage: boolean;
  finance: boolean;
}) {
  return applications.length === 0 ? (
    <EmptyState icon={BankIcon} title="Belum ada pengajuan KPR" className="py-2" />
  ) : (
    <ul aria-label="Pengajuan KPR" className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {applications.map((application) => (
        <KprCard
          key={application.id}
          application={application}
          canManage={canManage}
          finance={finance}
        />
      ))}
    </ul>
  );
}

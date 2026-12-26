import type { Metadata } from "next";
import {
  Clock01Icon,
  SecurityCheckIcon,
  Task01Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import {
  APPROVAL_DOC_LABEL,
  APPROVAL_TASK_STATUS_LABEL,
  type ApprovalTaskStatus,
} from "@/config/approvals";
import {
  CorrectionCard,
  ExceptionCard,
  getCorrectionsByIds,
  getExceptionsByIds,
  getFaceStatus,
} from "@/features/attendance";
import {
  activeCredential,
  getApprovalInbox,
  type ApprovalTaskView,
} from "@/features/approvals/server";
import { requirePortalUser } from "@/features/auth";
import {
  BuyerTransferCard,
  CancellationCard,
  ConsumerAnalysisCard,
  DiscountCard,
  PpjbCard,
  SprCard,
  TransferCard,
} from "@/features/sales";
import {
  getAnalysisRequestsByIds,
  getBuyerTransferRequestsByIds,
  getCancellationRequestsByIds,
  getDiscountRequestsByIds,
  getPpjbRequestsByIds,
  getSprRequestsByIds,
  getTransferRequestsByIds,
} from "@/features/sales/server";
import { ContractApprovalCard } from "@/features/contracts";
import { getContractsByIds } from "@/features/contracts/server";
import { ChangeApprovalCard } from "@/features/employment-changes";
import { getChangesByIds } from "@/features/employment-changes/server";
import { PriceListCard } from "@/features/units";
import { WarningApprovalCard } from "@/features/warnings";
import { getWarningsByIds } from "@/features/warnings/server";
import { TrainingApprovalCard } from "@/features/trainings";
import { getTrainingRequestsByIds } from "@/features/trainings/server";
import { LetterApprovalCard } from "@/features/letters";
import { getLettersByIds } from "@/features/letters/server";
import { LeaveApprovalCard } from "@/features/leave";
import { getLeaveRequestsByIds } from "@/features/leave/server";
import { OvertimeApprovalCard } from "@/features/overtime";
import { getOvertimeRequestsByIds } from "@/features/overtime/server";
import { LoanApprovalCard } from "@/features/payroll";
import { getLoansByIds } from "@/features/payroll/server";
import { getPriceListsByIds } from "@/features/units/server";
import { formatDateTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Persetujuan" };

const STATUS_TONE: Record<ApprovalTaskStatus, string> = {
  menunggu: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
  disetujui: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
  ditolak: "bg-danger-50 text-danger-700 dark:bg-danger-950 dark:text-danger-200",
  dilewati: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
  dieskalasi: "bg-info-50 text-info-800 dark:bg-info-950 dark:text-info-200",
  dibatalkan: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
};

function deadline(task: ApprovalTaskView): string {
  if (!task.dueAt) return task.label;
  return `${task.label}, ${task.overdue ? "lewat batas" : "batas"} ${formatDateTimeWIB(task.dueAt)}`;
}

function Heading({
  id,
  icon,
  title,
  count,
}: {
  id: string;
  icon: AppIcon;
  title: string;
  count?: number;
}) {
  return (
    <h2 id={id} className="flex items-center gap-2 text-sm font-semibold">
      <Icon icon={icon} className="size-5" />
      {title}
      {count ? (
        <span className="rounded-full bg-warning-100 px-2.5 py-0.5 text-xs font-semibold text-warning-800 tabular-nums">
          {count}
        </span>
      ) : null}
    </h2>
  );
}

function TaskRow({ task, detail }: { task: ApprovalTaskView; detail: string }) {
  return (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <span className="grid min-w-0 gap-0.5 text-xs">
        <span className="text-[0.8125rem] font-semibold">{APPROVAL_DOC_LABEL[task.docType]}</span>
        <span className="text-muted-foreground">{detail}</span>
      </span>
      <span
        className={cn(
          "rounded-full px-2.5 py-0.5 text-[0.6875rem] font-semibold",
          STATUS_TONE[task.status],
        )}
      >
        {APPROVAL_TASK_STATUS_LABEL[task.status]}
      </span>
    </li>
  );
}

export default async function ApprovalInboxPage() {
  const user = await requirePortalUser(undefined, { skipWorkReport: true });
  const isOwner = user.roles.includes("owner");
  const [inbox, credential, faceStatus] = await Promise.all([
    getApprovalInbox(user.id, isOwner),
    activeCredential(user.id),
    getFaceStatus(),
  ]);
  const open = [...inbox.waiting, ...inbox.others];
  const idsOf = (docType: ApprovalTaskView["docType"]) =>
    open.filter((task) => task.docType === docType).map((task) => task.docId);
  const [
    exceptions,
    corrections,
    sprs,
    ppjbs,
    cancellations,
    transfers,
    discounts,
    buyerTransfers,
    analyses,
    priceLists,
    contracts,
    changes,
    warnings,
    trainings,
    letters,
    leaves,
    overtimes,
    loans,
  ] = await Promise.all([
    getExceptionsByIds(idsOf("absen_luar_lokasi")),
    getCorrectionsByIds(idsOf("koreksi_absen")),
    getSprRequestsByIds(idsOf("spr")),
    getPpjbRequestsByIds(idsOf("ppjb")),
    getCancellationRequestsByIds(idsOf("pembatalan")),
    getTransferRequestsByIds(idsOf("pindah_unit")),
    getDiscountRequestsByIds(idsOf("diskon")),
    getBuyerTransferRequestsByIds(idsOf("alih_nama")),
    getAnalysisRequestsByIds(idsOf("analisa_konsumen")),
    getPriceListsByIds(idsOf("daftar_harga")),
    getContractsByIds(idsOf("kontrak_kerja")),
    getChangesByIds(idsOf("mutasi_karyawan")),
    getWarningsByIds(idsOf("surat_peringatan")),
    getTrainingRequestsByIds(idsOf("pelatihan")),
    getLettersByIds(idsOf("surat_hr")),
    getLeaveRequestsByIds(idsOf("cuti")),
    getOvertimeRequestsByIds(idsOf("lembur")),
    getLoansByIds(idsOf("kasbon")),
  ]);
  const loanOf = new Map(loans.map((item) => [item.id, item]));
  const warningOf = new Map(warnings.map((item) => [item.id, item]));
  const trainingOf = new Map(trainings.map((item) => [item.id, item]));
  const letterOf = new Map(letters.map((item) => [item.id, item]));
  const leaveOf = new Map(leaves.map((item) => [item.id, item]));
  const overtimeOf = new Map(overtimes.map((item) => [item.id, item]));
  const changeOf = new Map(changes.map((item) => [item.id, item]));
  const contractOf = new Map(contracts.map((item) => [item.id, item]));
  const priceListOf = new Map(priceLists.map((item) => [item.id, item]));
  const analysisOf = new Map(analyses.map((item) => [item.id, item]));
  const buyerTransferOf = new Map(buyerTransfers.map((item) => [item.id, item]));
  const discountOf = new Map(discounts.map((item) => [item.id, item]));
  const transferOf = new Map(transfers.map((item) => [item.id, item]));
  const cancellationOf = new Map(cancellations.map((item) => [item.id, item]));
  const ppjbOf = new Map(ppjbs.map((item) => [item.id, item]));
  const sprOf = new Map(sprs.map((item) => [item.id, item]));
  const exceptionOf = new Map(exceptions.map((item) => [item.id, item]));
  const correctionOf = new Map(corrections.map((item) => [item.id, item]));
  const fingerprint = Boolean(credential);
  const cards = (tasks: readonly ApprovalTaskView[], context: (task: ApprovalTaskView) => string) =>
    tasks.flatMap((task) => {
      if (task.docType === "spr") {
        const item = sprOf.get(task.docId);
        return item
          ? [
              <SprCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "alih_nama") {
        const item = buyerTransferOf.get(task.docId);
        return item
          ? [
              <BuyerTransferCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "kontrak_kerja") {
        const item = contractOf.get(task.docId);
        return item
          ? [
              <ContractApprovalCard
                key={task.id}
                contract={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "surat_peringatan") {
        const item = warningOf.get(task.docId);
        return item
          ? [
              <WarningApprovalCard
                key={task.id}
                letter={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "surat_hr") {
        const item = letterOf.get(task.docId);
        return item
          ? [
              <LetterApprovalCard
                key={task.id}
                letter={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "cuti") {
        const item = leaveOf.get(task.docId);
        return item
          ? [
              <LeaveApprovalCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "lembur") {
        const item = overtimeOf.get(task.docId);
        return item
          ? [
              <OvertimeApprovalCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "kasbon") {
        const item = loanOf.get(task.docId);
        return item
          ? [
              <LoanApprovalCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "pelatihan") {
        const item = trainingOf.get(task.docId);
        return item
          ? [
              <TrainingApprovalCard
                key={task.id}
                request={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "mutasi_karyawan") {
        const item = changeOf.get(task.docId);
        return item
          ? [
              <ChangeApprovalCard
                key={task.id}
                change={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "daftar_harga") {
        const item = priceListOf.get(task.docId);
        return item
          ? [
              <PriceListCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "analisa_konsumen") {
        const item = analysisOf.get(task.docId);
        return item
          ? [
              <ConsumerAnalysisCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "diskon") {
        const item = discountOf.get(task.docId);
        return item
          ? [
              <DiscountCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "pindah_unit") {
        const item = transferOf.get(task.docId);
        return item
          ? [
              <TransferCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "pembatalan") {
        const item = cancellationOf.get(task.docId);
        return item
          ? [
              <CancellationCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "ppjb") {
        const item = ppjbOf.get(task.docId);
        return item
          ? [
              <PpjbCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      if (task.docType === "koreksi_absen") {
        const item = correctionOf.get(task.docId);
        return item
          ? [
              <CorrectionCard
                key={task.id}
                item={item}
                fingerprint={fingerprint}
                face={faceStatus.enrolled}
                context={context(task)}
              />,
            ]
          : [];
      }
      const item = exceptionOf.get(task.docId);
      return item
        ? [
            <ExceptionCard
              key={task.id}
              item={item}
              fingerprint={fingerprint}
              face={faceStatus.enrolled}
              context={context(task)}
            />,
          ]
        : [];
    });

  return (
    <div className="tone-amber grid grid-cols-[minmax(0,1fr)] gap-5">
      <PageHeader title="Persetujuan" description="Pengajuan yang menunggu keputusan Anda" />

      <section aria-labelledby="menunggu-anda" className="grid gap-3">
        <Heading
          id="menunggu-anda"
          icon={Task01Icon}
          title="Menunggu Anda"
          count={inbox.waiting.length}
        />
        {inbox.waiting.length === 0 ? (
          <EmptyState
            title="Tidak ada yang menunggu persetujuan Anda"
            description="Pengajuan baru masuk ke sini dan ke lonceng notifikasi."
          />
        ) : (
          <ul aria-label="Menunggu persetujuan Anda" className="grid gap-3 lg:grid-cols-2">
            {cards(inbox.waiting, (task) => deadline(task))}
          </ul>
        )}
      </section>

      {inbox.others.length > 0 ? (
        <section aria-labelledby="penyetuju-lain" className="grid gap-3">
          <Heading
            id="penyetuju-lain"
            icon={UserMultiple02Icon}
            title="Di penyetuju lain"
            count={inbox.others.length}
          />
          <ul aria-label="Menunggu penyetuju lain" className="grid gap-3 lg:grid-cols-2">
            {cards(
              inbox.others,
              (task) => `Menunggu ${task.assigneeNames.join(", ")} (${deadline(task)})`,
            )}
          </ul>
        </section>
      ) : null}

      {inbox.requested.length > 0 ? (
        <section aria-labelledby="pengajuan-saya" className="grid gap-3">
          <Heading id="pengajuan-saya" icon={Clock01Icon} title="Pengajuan saya" />
          <ul
            aria-label="Pengajuan saya"
            className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
          >
            {inbox.requested.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                detail={
                  task.status === "menunggu"
                    ? `Di ${task.assigneeNames.join(", ")} (${task.label})`
                    : `${task.label}, ${formatDateTimeWIB(task.actedAt ?? task.createdAt)}`
                }
              />
            ))}
          </ul>
        </section>
      ) : null}

      {inbox.history.length > 0 ? (
        <section aria-labelledby="riwayat-keputusan" className="grid gap-3">
          <Heading id="riwayat-keputusan" icon={SecurityCheckIcon} title="Keputusan saya" />
          <ul
            aria-label="Keputusan saya"
            className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
          >
            {inbox.history.map((task) => (
              <TaskRow
                key={task.id}
                task={task}
                detail={`${task.requesterName}, ${formatDateTimeWIB(task.actedAt ?? task.createdAt)}`}
              />
            ))}
          </ul>
        </section>
      ) : null}
    </div>
  );
}

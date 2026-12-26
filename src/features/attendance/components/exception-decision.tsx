"use client";

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { toast } from "@/components/shared/toast";
import type { ApprovalDecision } from "@/config/approvals";
import { ApprovalDialog } from "@/features/approvals";
import { decideExceptionAction } from "../actions/attendance";

export function ExceptionDecision({
  id,
  summary,
  fingerprint,
  face = false,
  docType = "absen_luar_lokasi",
}: {
  id: string;
  summary: ReactNode;
  fingerprint: boolean;
  face?: boolean;
  docType?:
    | "absen_luar_lokasi"
    | "koreksi_absen"
    | "spr"
    | "ppjb"
    | "pembatalan"
    | "pindah_unit"
    | "diskon"
    | "alih_nama"
    | "analisa_konsumen"
    | "daftar_harga"
    | "kontrak_kerja"
    | "mutasi_karyawan"
    | "surat_peringatan"
    | "pelatihan"
    | "surat_hr"
    | "cuti"
    | "lembur"
    | "kasbon";
}) {
  const router = useRouter();
  const [open, setOpen] = useState<ApprovalDecision | null>(null);
  const { execute, result, isPending, reset } = useAction(decideExceptionAction, {
    onSuccess: ({ input, data }) => {
      setOpen(null);
      toast.success(
        input.decision === "ditolak"
          ? "Pengajuan ditolak."
          : !data.final
            ? "Disetujui, diteruskan ke penyetuju berikutnya."
            : "Pengajuan disetujui.",
      );
      router.refresh();
    },
  });
  const fieldErrors = {
    password: result.validationErrors?.password?._errors?.[0],
    note: result.validationErrors?.note?._errors?.[0],
  };

  return (
    <div className="flex flex-wrap gap-2">
      {(["disetujui", "ditolak"] as const).map((decision) => (
        <ApprovalDialog
          key={decision}
          decision={decision}
          docType={docType}
          docId={id}
          fingerprint={fingerprint}
          face={face}
          summary={summary}
          pending={isPending}
          open={open === decision}
          onOpenChange={(next) => {
            reset();
            setOpen(next ? decision : null);
          }}
          serverError={open === decision ? result.serverError : undefined}
          fieldErrors={open === decision ? fieldErrors : undefined}
          onSign={(signed) => {
            execute({ id, decision, docType, ...signed });
          }}
        />
      ))}
    </div>
  );
}

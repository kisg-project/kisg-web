"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Alert02Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { NoteField } from "@/components/shared/form-bits";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { ApprovalDialog } from "@/features/approvals";
import { signWarningAction } from "../actions";
import type { WarningLetter } from "../types";
import { warningMeta, warningStatusLabel, warningTitle } from "../utils";
import { WarningDetail } from "./warning-detail";
import { WarningPdfButton } from "./warning-dialogs";

function SignWarningDialog({
  letter,
  fingerprint,
  face,
}: {
  letter: WarningLetter;
  fingerprint: boolean;
  face: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [response, setResponse] = useState("");
  const { execute, result, isPending, reset } = useAction(signWarningAction, {
    onSuccess: () => {
      setOpen(false);
      toast.success("Tanda terima disimpan.");
      router.refresh();
    },
  });
  return (
    <ApprovalDialog
      decision="disetujui"
      docType="surat_peringatan"
      docId={letter.id}
      fingerprint={fingerprint}
      face={face}
      withNote={false}
      labels={{
        trigger: "Tanda tangani tanda terima",
        title: `Tanda terima ${letter.number}`,
        submit: "Tanda tangani",
      }}
      summary={
        <>
          <span className="font-semibold">{warningTitle(letter)}</span>
          <span>{warningMeta(letter)}</span>
          <span className="[overflow-wrap:anywhere]">Pelanggaran: {letter.violation}</span>
          <div className="mt-2">
            <NoteField
              id={`tanggapan-sp-${letter.id}`}
              label="Tanggapan (opsional)"
              value={response}
              onChange={setResponse}
              error={result.validationErrors?.reply?._errors?.[0]}
            />
          </div>
        </>
      }
      pending={isPending}
      open={open}
      onOpenChange={(next) => {
        reset();
        if (next) setResponse("");
        setOpen(next);
      }}
      serverError={result.serverError}
      fieldErrors={{ password: result.validationErrors?.password?._errors?.[0] }}
      onSign={(signed) => {
        execute({
          id: letter.id,
          method: signed.method,
          password: signed.password,
          photoPath: signed.photoPath,
          response: signed.response,
          lat: signed.lat,
          lng: signed.lng,
          ...(response.trim() ? { reply: response.trim() } : {}),
        });
      }}
    />
  );
}

export function MyWarnings({
  letters,
  fingerprint,
  face,
  today,
  verifyBase,
}: {
  letters: readonly WarningLetter[];
  fingerprint: boolean;
  face: boolean;
  today: string;
  verifyBase: string;
}) {
  if (letters.length === 0) {
    return (
      <EmptyState
        title="Tidak ada surat peringatan."
        description="Surat peringatan dari perusahaan tampil di sini."
      />
    );
  }
  return (
    <ul aria-label="Surat peringatan saya" className="grid gap-2">
      {letters.map((item) => {
        const waiting = item.status === "terbit" && !item.acknowledgedAt;
        return (
          <DetailCard
            key={item.id}
            itemLabel={`Surat peringatan ${item.number}`}
            title={warningTitle(item)}
            meta={warningMeta(item)}
            leading={
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                <Icon icon={Alert02Icon} size={20} />
              </span>
            }
            status={
              <Badge variant={waiting ? "default" : "outline"}>
                {waiting ? "Perlu tanda tangan" : warningStatusLabel(item, today)}
              </Badge>
            }
            dialogTitle={`Surat peringatan ${item.number}`}
            dialogDescription={warningTitle(item)}
            dialogIcon={Alert02Icon}
            actions={
              <>
                <WarningPdfButton letter={item} verifyBase={verifyBase} />
                {waiting ? (
                  <SignWarningDialog letter={item} fingerprint={fingerprint} face={face} />
                ) : null}
              </>
            }
          >
            <WarningDetail letter={item} today={today} showInternal={false} />
          </DetailCard>
        );
      })}
    </ul>
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { LegalDocument01Icon, Comment01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { NoteField, ServerError } from "@/components/shared/form-bits";
import { FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CONTRACT_STATUS_LABEL } from "@/config/contracts";
import { ApprovalDialog } from "@/features/approvals";
import { declineContractAction, signContractAction } from "../actions";
import type { Contract } from "../queries";
import { contractEnded, contractMeta } from "../utils";
import { ContractDetail } from "./contract-detail";
import { ContractPdfButton } from "./contract-dialogs";

function SignContractDialog({
  contract,
  fingerprint,
  face,
}: {
  contract: Contract;
  fingerprint: boolean;
  face: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, result, isPending, reset } = useAction(signContractAction, {
    onSuccess: () => {
      setOpen(false);
      toast.success("Kontrak ditandatangani. HR akan menyiapkan salinan bermeterai.");
      router.refresh();
    },
  });
  return (
    <ApprovalDialog
      decision="disetujui"
      docType="kontrak_kerja"
      docId={contract.id}
      fingerprint={fingerprint}
      face={face}
      withNote={false}
      labels={{
        trigger: "Tanda tangani",
        title: `Tanda tangani kontrak ${contract.number}`,
        submit: "Tanda tangani",
      }}
      summary={
        <>
          <span className="font-semibold">{contract.title}</span>
          <span>{contractMeta(contract)}</span>
        </>
      }
      pending={isPending}
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      serverError={result.serverError}
      fieldErrors={{ password: result.validationErrors?.password?._errors?.[0] }}
      onSign={(signed) => {
        execute({
          id: contract.id,
          method: signed.method,
          password: signed.password,
          photoPath: signed.photoPath,
          response: signed.response,
          lat: signed.lat,
          lng: signed.lng,
        });
      }}
    />
  );
}

function DeclineContractDialog({ contract }: { contract: Contract }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [error, setError] = useState<string>();
  const { execute, isExecuting, result, reset } = useAction(declineContractAction, {
    onSuccess: () => {
      setOpen(false);
      toast.success("Catatan dikirim ke HR.");
      router.refresh();
    },
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          setError(undefined);
          reset();
        }
        setOpen(next);
      }}
      title="Minta perbaikan"
      description="Kontrak dikembalikan ke HR dengan catatan Anda."
      icon={Comment01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Comment01Icon} size={16} />
          Minta perbaikan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Minta perbaikan kontrak ${contract.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setError("Tulis bagian yang perlu diperbaiki, minimal 5 karakter.");
            return;
          }
          setError(undefined);
          execute({ id: contract.id, note });
        }}
      >
        <NoteField
          id={`perbaikan-kontrak-${contract.id}`}
          label="Yang perlu diperbaiki"
          value={note}
          onChange={setNote}
          error={error}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Kirim ke HR"
        />
      </form>
    </FormDialog>
  );
}

export function MyContracts({
  contracts,
  fingerprint,
  face,
  today,
  verifyBase,
}: {
  contracts: readonly Contract[];
  fingerprint: boolean;
  face: boolean;
  today: string;
  verifyBase: string;
}) {
  if (contracts.length === 0) {
    return (
      <EmptyState title="Belum ada kontrak kerja." description="Kontrak dari HR tampil di sini." />
    );
  }
  return (
    <ul aria-label="Kontrak saya" className="grid gap-2">
      {contracts.map((item) => (
        <DetailCard
          key={item.id}
          itemLabel={`Kontrak ${item.number}`}
          title={item.title}
          meta={contractMeta(item)}
          leading={
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
              <Icon icon={LegalDocument01Icon} size={20} />
            </span>
          }
          status={
            <Badge variant={item.status === "disetujui" ? "default" : "outline"}>
              {contractEnded(item, today)
                ? "Sudah berakhir"
                : item.status === "disetujui"
                  ? "Perlu tanda tangan"
                  : CONTRACT_STATUS_LABEL[item.status]}
            </Badge>
          }
          dialogTitle={`Kontrak ${item.number}`}
          dialogDescription={item.title}
          dialogIcon={LegalDocument01Icon}
          actions={
            <>
              {item.status === "disetujui" ? <DeclineContractDialog contract={item} /> : null}
              <ContractPdfButton contract={item} verifyBase={verifyBase} />
              {item.status === "disetujui" ? (
                <SignContractDialog contract={item} fingerprint={fingerprint} face={face} />
              ) : null}
            </>
          }
        >
          <ContractDetail contract={item} showNotes={false} />
        </DetailCard>
      ))}
    </ul>
  );
}

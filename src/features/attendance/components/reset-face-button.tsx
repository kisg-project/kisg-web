"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { ConfirmDialog } from "@/components/shared/form-dialog";
import { toast } from "@/components/shared/toast";
import { resetFaceAction } from "../actions/attendance";
import { FaceIdIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

export function ResetFaceButton({ userId, name }: { userId: string; name: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(resetFaceAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Wajah direset.");
      router.refresh();
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Reset wajah ${name}?`}
      description="Absen berikutnya perlu daftar wajah ulang."
      confirmLabel="Ya, reset"
      busyLabel="Mereset"
      icon={FaceIdIcon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ userId });
      }}
      trigger={
        <button
          type="button"
          aria-label={`Reset wajah ${name}`}
          title="Reset wajah"
          className="hit-44 flex size-9 items-center justify-center rounded-lg border border-(--line-strong) bg-card text-primary-700 transition-colors hover:bg-primary-50 dark:hover:bg-neutral-800"
        >
          <Icon icon={FaceIdIcon} className="size-4" />
        </button>
      }
    />
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { ConfirmDialog } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Delete02Icon } from "@hugeicons/core-free-icons";
import { deleteLandingPageAction } from "../../actions/builder";

export function DeleteLandingPageButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result } = useAction(deleteLandingPageAction, {
    onSuccess() {
      toast.success("Landing page dihapus.");
      setOpen(false);
      router.push("/cms/landing-page");
    },
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title={`Hapus ${title}?`}
      description="Halaman langsung berhenti tayang dan tautan iklannya menampilkan 404."
      confirmLabel="Hapus landing page"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id });
      }}
      icon={Delete02Icon}
      trigger={
        <Button variant="danger-outline">
          <Icon icon={Delete02Icon} aria-hidden="true" />
          Hapus
        </Button>
      }
    />
  );
}

"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { RepeatIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { retryMetaEventAction, retryMetaLeadAction, setMetaFormProjectAction } from "../actions";

const NO_PROJECT = "tanpa-proyek";

export function MetaRetryButton({ id, kind }: { id: string; kind: "event" | "lead" }) {
  const router = useRouter();
  const action = kind === "event" ? retryMetaEventAction : retryMetaLeadAction;
  const { execute, isExecuting } = useAction(action, {
    onSuccess() {
      toast.success(kind === "event" ? "Event dikirim ulang." : "Lead iklan diambil ulang.");
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Gagal. Coba lagi.");
    },
  });
  return (
    <Button
      type="button"
      disabled={isExecuting}
      onClick={() => {
        execute({ id });
      }}
    >
      <Icon icon={RepeatIcon} size={16} />
      {isExecuting ? "Memproses" : kind === "event" ? "Kirim ulang" : "Ambil ulang"}
    </Button>
  );
}

export function MetaFormProjectSelect({
  formId,
  formName,
  projectId,
  projects,
}: {
  formId: string;
  formName: string;
  projectId: string | null;
  projects: { id: string; name: string }[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(projectId ?? NO_PROJECT);
  const { execute, isExecuting } = useAction(setMetaFormProjectAction, {
    onSuccess() {
      toast.success("Proyek form iklan disimpan.");
      router.refresh();
    },
    onError({ error }) {
      setValue(projectId ?? NO_PROJECT);
      toast.error(error.serverError ?? "Gagal menyimpan. Coba lagi.");
    },
  });
  const id = `form-proyek-${formId}`;
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={id}>Proyek untuk {formName}</Label>
      <Select
        value={value}
        disabled={isExecuting}
        onValueChange={(next) => {
          setValue(next);
          execute({ formId, projectId: next === NO_PROJECT ? null : next });
        }}
      >
        <SelectTrigger id={id} className="h-11 w-full rounded-md px-3">
          <SelectValue placeholder="Pilih proyek" />
        </SelectTrigger>
        <SelectContent position="popper">
          <SelectItem value={NO_PROJECT}>Tanpa proyek</SelectItem>
          {projects.map((project) => (
            <SelectItem key={project.id} value={project.id}>
              {project.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

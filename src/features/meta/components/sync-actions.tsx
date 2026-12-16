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
import {
  retryMetaEventAction,
  retryMetaLeadAction,
  setMetaCampaignProjectAction,
  setMetaFormProjectAction,
} from "../actions";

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

type Project = { id: string; name: string };

function ProjectField({
  fieldId,
  name,
  value,
  disabled,
  projects,
  onChange,
}: {
  fieldId: string;
  name: string;
  value: string;
  disabled: boolean;
  projects: Project[];
  onChange: (value: string) => void;
}) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={fieldId}>Proyek untuk {name}</Label>
      <Select value={value} disabled={disabled} onValueChange={onChange}>
        <SelectTrigger id={fieldId} className="h-11 w-full rounded-md px-3">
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

function useProjectChoice(projectId: string | null, success: string) {
  const router = useRouter();
  const [value, setValue] = useState(projectId ?? NO_PROJECT);
  const callbacks = {
    onSuccess() {
      toast.success(success);
      router.refresh();
    },
    onError({ error }: { error: { serverError?: string } }) {
      setValue(projectId ?? NO_PROJECT);
      toast.error(error.serverError ?? "Gagal menyimpan. Coba lagi.");
    },
  };
  return { value, setValue, callbacks };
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
  projects: Project[];
}) {
  const { value, setValue, callbacks } = useProjectChoice(projectId, "Proyek form iklan disimpan.");
  const { execute, isExecuting } = useAction(setMetaFormProjectAction, callbacks);
  return (
    <ProjectField
      fieldId={`form-proyek-${formId}`}
      name={formName}
      value={value}
      disabled={isExecuting}
      projects={projects}
      onChange={(next) => {
        setValue(next);
        execute({ formId, projectId: next === NO_PROJECT ? null : next });
      }}
    />
  );
}

export function MetaCampaignProjectSelect({
  campaignId,
  campaignName,
  projectId,
  projects,
}: {
  campaignId: string;
  campaignName: string;
  projectId: string | null;
  projects: Project[];
}) {
  const { value, setValue, callbacks } = useProjectChoice(projectId, "Proyek kampanye disimpan.");
  const { execute, isExecuting } = useAction(setMetaCampaignProjectAction, callbacks);
  return (
    <ProjectField
      fieldId={`kampanye-proyek-${campaignId}`}
      name={campaignName}
      value={value}
      disabled={isExecuting}
      projects={projects}
      onChange={(next) => {
        setValue(next);
        execute({ campaignId, projectId: next === NO_PROJECT ? null : next });
      }}
    />
  );
}

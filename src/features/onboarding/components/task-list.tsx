"use client";

import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { CheckmarkCircle02Icon, CircleIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CHECKLIST_PARTY_LABEL } from "@/config/onboarding";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import { setChecklistTaskAction } from "../actions";
import type { Checklist, ChecklistTask } from "../queries";

const SYSTEM_HINT: Record<string, string> = {
  aset_kembali: "Selesai otomatis setelah semua aset diterima kembali.",
  exit_interview: "Selesai otomatis setelah exit interview diisi.",
};

function TaskToggle({ task }: { task: ChecklistTask }) {
  const router = useRouter();
  const done = task.doneAt !== null;
  const { execute, isExecuting } = useAction(setChecklistTaskAction, {
    onSuccess({ data }) {
      toast.success(
        data.status === "selesai"
          ? "Semua tugas selesai."
          : done
            ? "Tanda selesai dibatalkan."
            : "Tugas ditandai selesai.",
      );
      router.refresh();
    },
    onError({ error }) {
      toast.error(error.serverError ?? "Tugas gagal disimpan. Coba lagi.");
    },
  });
  return (
    <Button
      type="button"
      size="sm"
      variant={done ? "outline" : "default"}
      disabled={isExecuting}
      aria-busy={isExecuting}
      onClick={() => {
        execute({ taskId: task.id, done: !done });
      }}
    >
      {done ? "Batalkan tanda" : "Tandai selesai"}
      <span className="sr-only"> {task.title}</span>
    </Button>
  );
}

export function ChecklistTaskList({ checklist, today }: { checklist: Checklist; today: string }) {
  return (
    <ul aria-label={`Tugas ${checklist.name}`} className="grid gap-2">
      {checklist.tasks.map((task) => {
        const done = task.doneAt !== null;
        const late = !done && task.dueOn !== null && task.dueOn < today;
        return (
          <li
            key={task.id}
            aria-label={task.title}
            className="grid gap-1.5 rounded-lg border border-(--line-strong) px-3 py-2.5 text-sm"
          >
            <div className="flex items-start gap-2.5">
              <Icon
                icon={done ? CheckmarkCircle02Icon : CircleIcon}
                aria-hidden="true"
                className={
                  done
                    ? "mt-0.5 size-4 shrink-0 text-primary-700"
                    : "mt-0.5 size-4 shrink-0 text-muted-foreground"
                }
              />
              <div className="min-w-0 flex-1">
                <p className="font-medium">{task.title}</p>
                <p className="text-xs text-muted-foreground">
                  {CHECKLIST_PARTY_LABEL[task.party]}
                  {task.dueOn ? `, tenggat ${formatDateWIB(task.dueOn)}` : ""}
                </p>
                {task.description ? (
                  <p className="mt-1 text-xs whitespace-pre-line">{task.description}</p>
                ) : null}
              </div>
              <Badge variant="outline" className="shrink-0">
                {done ? "Selesai" : late ? "Lewat tenggat" : "Belum"}
              </Badge>
            </div>
            {task.doneAt ? (
              <p className="text-xs text-muted-foreground">
                {task.doneByName ? `${task.doneByName}, ` : ""}
                {formatDateTimeWIB(task.doneAt)}
                {task.note ? `. ${task.note}` : ""}
              </p>
            ) : null}
            {task.systemKey && !done ? (
              <p className="text-xs text-muted-foreground">{SYSTEM_HINT[task.systemKey]}</p>
            ) : null}
            {task.canToggle ? (
              <div>
                <TaskToggle task={task} />
              </div>
            ) : null}
          </li>
        );
      })}
    </ul>
  );
}

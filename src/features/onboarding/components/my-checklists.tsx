"use client";

import { Badge } from "@/components/ui/badge";
import { CHECKLIST_KIND_LABEL } from "@/config/onboarding";
import type { Checklist } from "../queries";
import { checklistMeta, progressOf } from "./checklist-board";
import { ExitInterviewDialog } from "./checklist-dialogs";
import { ChecklistTaskList } from "./task-list";

export function MyChecklists({ checklists, today }: { checklists: Checklist[]; today: string }) {
  return (
    <div className="grid gap-4">
      {checklists.map((checklist) => (
        <article
          key={checklist.id}
          aria-label={`${CHECKLIST_KIND_LABEL[checklist.kind]} saya`}
          className="grid gap-3"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold">{CHECKLIST_KIND_LABEL[checklist.kind]}</h3>
              <p className="text-xs text-muted-foreground">{checklistMeta(checklist)}</p>
            </div>
            <Badge variant="outline">{progressOf(checklist)}</Badge>
          </div>
          <ChecklistTaskList checklist={checklist} today={today} />
          {checklist.kind === "offboarding" ? (
            <div>
              <ExitInterviewDialog checklist={checklist} existing={checklist.exitInterview} />
            </div>
          ) : null}
        </article>
      ))}
    </div>
  );
}

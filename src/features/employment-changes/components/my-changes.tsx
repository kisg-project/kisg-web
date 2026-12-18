"use client";

import { UserSwitchIcon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { Badge } from "@/components/ui/badge";
import { CHANGE_STATUS_LABEL } from "@/config/employment-changes";
import type { EmploymentChange } from "../types";
import { changeMeta, changeTitle } from "../utils";
import { ChangeDetail } from "./change-detail";
import { ChangePdfButton } from "./change-dialogs";

export function MyChanges({
  changes,
  verifyBase,
}: {
  changes: readonly EmploymentChange[];
  verifyBase: string;
}) {
  if (changes.length === 0) {
    return (
      <EmptyState
        title="Belum ada surat keputusan."
        description="Mutasi, promosi, dan perubahan gaji Anda tampil di sini."
      />
    );
  }
  return (
    <ul aria-label="Surat keputusan saya" className="grid gap-2">
      {changes.map((item) => (
        <DetailCard
          key={item.id}
          itemLabel={`Surat keputusan ${item.number}`}
          title={changeTitle(item)}
          meta={changeMeta(item)}
          leading={
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
              <Icon icon={UserSwitchIcon} size={20} />
            </span>
          }
          status={<Badge variant="outline">{CHANGE_STATUS_LABEL[item.status]}</Badge>}
          dialogTitle={`Surat keputusan ${item.number}`}
          dialogDescription={changeTitle(item)}
          dialogIcon={UserSwitchIcon}
          actions={<ChangePdfButton change={item} verifyBase={verifyBase} />}
        >
          <ChangeDetail change={item} showNotes={false} />
        </DetailCard>
      ))}
    </ul>
  );
}

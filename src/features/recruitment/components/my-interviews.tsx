"use client";

import { Calendar03Icon, File01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { INTERVIEW_MODE_LABEL, INTERVIEW_RESULT_LABEL } from "@/config/recruitment";
import { formatDateTimeWIB } from "@/lib/format";
import type { MyInterview } from "../queries";
import { ScoreDialog } from "./shared";

export function MyInterviewList({ interviews }: { interviews: MyInterview[] }) {
  if (interviews.length === 0) {
    return (
      <EmptyState
        title="Belum ada jadwal wawancara."
        description="Jadwal dari HR tampil di sini."
      />
    );
  }
  return (
    <ul aria-label="Wawancara saya" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
      {interviews.map((item) => (
        <DetailCard
          key={item.id}
          itemLabel={item.candidateName}
          title={item.candidateName}
          meta={`${item.careerTitle}, ${formatDateTimeWIB(item.scheduledAt)} WIB`}
          status={
            item.result ? (
              <Badge variant="secondary">{INTERVIEW_RESULT_LABEL[item.result]}</Badge>
            ) : (
              <Badge variant="outline">Belum dinilai</Badge>
            )
          }
          dialogTitle={item.candidateName}
          dialogDescription={`${item.careerTitle}, tahap ${String(item.round)}`}
          dialogIcon={Calendar03Icon}
          actions={
            <ScoreDialog
              interviewId={item.id}
              candidateName={item.candidateName}
              round={item.round}
              current={item}
            />
          }
        >
          <dl className="grid gap-2 text-sm">
            <div>
              <dt className="text-xs text-muted-foreground">Jadwal</dt>
              <dd className="font-medium">
                {formatDateTimeWIB(item.scheduledAt)} WIB, {item.durationMinutes} menit
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">{INTERVIEW_MODE_LABEL[item.mode]}</dt>
              <dd className="font-medium break-all">{item.location}</dd>
            </div>
            {item.score ? (
              <div>
                <dt className="text-xs text-muted-foreground">Nilai</dt>
                <dd className="font-medium">{item.score} dari 5</dd>
              </div>
            ) : null}
            {item.notes ? (
              <div>
                <dt className="text-xs text-muted-foreground">Catatan</dt>
                <dd className="whitespace-pre-line">{item.notes}</dd>
              </div>
            ) : null}
          </dl>
          <div>
            <Button asChild size="sm" variant="outline">
              <a
                href={`/portal/rekrutmen/cv?lamaran=${item.applicationId}`}
                target="_blank"
                rel="noopener"
              >
                <Icon icon={File01Icon} size={16} />
                Buka CV
              </a>
            </Button>
          </div>
        </DetailCard>
      ))}
    </ul>
  );
}

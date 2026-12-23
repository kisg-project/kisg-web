"use client";

import { useState } from "react";
import { Attachment01Icon, Megaphone01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTimeWIB } from "@/lib/format";
import type { AnnouncementBoard, AnnouncementFile, FeedAnnouncement } from "../types";
import {
  ANNOUNCEMENT_STATE_LABEL,
  announcementState,
  audienceSummary,
  fileSize,
  readSummary,
} from "../utils";
import {
  AnnouncementDialog,
  MarkOnOpen,
  MarkReadButton,
  ReadersDialog,
  WithdrawAnnouncementDialog,
  fileUrl,
} from "./announcement-dialogs";

function Files({ files }: { files: readonly AnnouncementFile[] }) {
  if (files.length === 0) return null;
  return (
    <section aria-label="Lampiran" className="grid gap-1.5">
      <h3 className="text-sm font-semibold">Lampiran</h3>
      <ul className="grid gap-1.5">
        {files.map((file) => (
          <li key={file.id}>
            <a
              href={fileUrl(file.id)}
              className="flex min-h-11 min-w-0 items-center gap-2 rounded-lg border border-(--line-strong) px-3 text-[0.8125rem] hover:bg-(--band-soft)"
            >
              <Icon icon={Attachment01Icon} size={16} className="shrink-0" />
              <span className="min-w-0 truncate">{file.name}</span>
              <span className="ml-auto shrink-0 text-xs text-muted-foreground">
                {fileSize(file.size)}
              </span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}

function Body({ text }: { text: string }) {
  return <p className="text-[0.8125rem] [overflow-wrap:anywhere] whitespace-pre-line">{text}</p>;
}

const leading = (
  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
    <Icon icon={Megaphone01Icon} size={20} />
  </span>
);

function FeedCard({ item, focused }: { item: FeedAnnouncement; focused: boolean }) {
  const unread = !item.readAt;
  return (
    <DetailCard
      itemLabel={`Pengumuman ${item.title}`}
      title={item.title}
      meta={`${formatDateTimeWIB(item.publishAt)}, ${item.authorName}`}
      defaultOpen={focused}
      leading={leading}
      status={
        item.mustRead && unread ? (
          <Badge variant="outline">Wajib dibaca</Badge>
        ) : unread ? (
          <Badge variant="outline">Baru</Badge>
        ) : null
      }
      dialogTitle={item.title}
      dialogDescription={`${formatDateTimeWIB(item.publishAt)}, ${item.authorName}`}
      dialogIcon={Megaphone01Icon}
      actions={
        item.mustRead && unread ? <MarkReadButton id={item.id} title={item.title} /> : undefined
      }
    >
      {unread && !item.mustRead ? <MarkOnOpen id={item.id} /> : null}
      <Body text={item.body} />
      <Files files={item.files} />
    </DetailCard>
  );
}

function Feed({ board, focusId }: { board: AnnouncementBoard; focusId: string | null }) {
  if (board.feed.length === 0) {
    return (
      <EmptyState
        title="Belum ada pengumuman."
        description="Pengumuman perusahaan untuk Anda tampil di sini."
      />
    );
  }
  return (
    <ul aria-label="Pengumuman untuk saya" className="grid grid-cols-[minmax(0,1fr)] gap-2">
      {board.feed.map((item) => (
        <FeedCard key={item.id} item={item} focused={item.id === focusId} />
      ))}
    </ul>
  );
}

function Managed({ board, focusId }: { board: AnnouncementBoard; focusId: string | null }) {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex justify-end">
        <AnnouncementDialog board={board} />
      </div>
      {board.managed.length === 0 ? (
        <EmptyState
          title="Belum ada pengumuman."
          description="Buat pengumuman dari tombol Buat pengumuman."
        />
      ) : (
        <ul aria-label="Kelola pengumuman" className="grid grid-cols-[minmax(0,1fr)] gap-2">
          {board.managed.map((item) => {
            const state = announcementState(item);
            const target = audienceSummary(item, board.departments, board.locations);
            return (
              <DetailCard
                key={item.id}
                itemLabel={`Kelola ${item.title}`}
                title={item.title}
                meta={
                  state === "tayang"
                    ? readSummary(item.reads, item.recipients)
                    : `${ANNOUNCEMENT_STATE_LABEL[state]} ${formatDateTimeWIB(item.publishAt)}`
                }
                defaultOpen={item.id === focusId}
                leading={leading}
                status={<Badge variant="outline">{ANNOUNCEMENT_STATE_LABEL[state]}</Badge>}
                dialogTitle={item.title}
                dialogDescription={`${ANNOUNCEMENT_STATE_LABEL[state]}, ${target}`}
                dialogIcon={Megaphone01Icon}
                actions={
                  state === "ditarik" ? undefined : (
                    <>
                      <WithdrawAnnouncementDialog item={item} />
                      {state === "terjadwal" ? (
                        <AnnouncementDialog board={board} item={item} />
                      ) : null}
                      {state === "tayang" ? <ReadersDialog item={item} /> : null}
                    </>
                  )
                }
              >
                <dl className="grid gap-2.5 text-[0.8125rem] sm:grid-cols-2">
                  {(
                    [
                      ["Penerima", target],
                      ["Tayang", formatDateTimeWIB(item.publishAt)],
                      ["Wajib dibaca", item.mustRead ? "Ya" : "Tidak"],
                      ["Dibuat oleh", item.authorName],
                      ...(state === "tayang"
                        ? ([["Pembaca", readSummary(item.reads, item.recipients)]] as const)
                        : []),
                    ] as const
                  ).map(([term, value]) => (
                    <div key={term} className="grid gap-0.5">
                      <dt className="text-[0.6875rem] font-medium text-muted-foreground">{term}</dt>
                      <dd className="[overflow-wrap:anywhere]">{value}</dd>
                    </div>
                  ))}
                </dl>
                <Body text={item.body} />
                <Files files={item.files} />
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function AnnouncementBoardView({
  board,
  focusId,
}: {
  board: AnnouncementBoard;
  focusId: string | null;
}) {
  const inFeed = board.feed.some((item) => item.id === focusId);
  const [view, setView] = useState<"saya" | "kelola">(
    board.canManage && focusId && !inFeed ? "kelola" : "saya",
  );
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {board.canManage ? (
        <div role="group" aria-label="Tampilan pengumuman" className="flex flex-wrap gap-2">
          {(
            [
              ["saya", "Untuk saya"],
              ["kelola", "Kelola"],
            ] as const
          ).map(([value, label]) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={view === value ? "default" : "outline"}
              aria-pressed={view === value}
              onClick={() => {
                setView(value);
              }}
            >
              {label}
            </Button>
          ))}
        </div>
      ) : null}
      {view === "kelola" && board.canManage ? (
        <Managed board={board} focusId={focusId} />
      ) : (
        <Feed board={board} focusId={focusId} />
      )}
    </div>
  );
}

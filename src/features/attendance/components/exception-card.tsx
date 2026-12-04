import { formatDateWIB, formatTimeWIB } from "@/lib/format";
import type { OverviewException } from "../queries/attendance";
import { ExceptionDecision } from "./exception-decision";

export function ExceptionSummary({ item }: { item: OverviewException }) {
  return (
    <>
      <span className="font-semibold">{item.userName}</span>
      <span>
        {item.kind === "masuk" ? "Clock in" : "Clock out"} {formatDateWIB(item.requestedAt)} pukul{" "}
        {formatTimeWIB(item.requestedAt)}
      </span>
      <span>
        {item.cause === "wajah_tidak_cocok"
          ? "Wajah tidak cocok dengan wajah terdaftar"
          : item.nearestDistanceM !== null
            ? `${String(item.nearestDistanceM)} m dari ${item.nearestName ?? "titik terdekat"}`
            : "Jarak tidak diketahui"}
      </span>
      <span>Alasan: {item.reason}</span>
    </>
  );
}

export function ExceptionCard({
  item,
  fingerprint,
  face = false,
  context,
}: {
  item: OverviewException;
  fingerprint: boolean;
  face?: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Pengajuan ${item.userName}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="flex items-start gap-3">
        {item.photoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- signed URL privat berumur pendek, tidak lewat optimasi gambar
          <img
            src={item.photoUrl}
            alt={`Foto pengajuan ${item.userName}`}
            className="size-14 shrink-0 rounded-xl object-cover"
          />
        ) : null}
        <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
          <ExceptionSummary item={item} />
          {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
        </div>
      </div>
      <ExceptionDecision
        id={item.id}
        fingerprint={fingerprint}
        face={face}
        summary={<ExceptionSummary item={item} />}
      />
    </li>
  );
}

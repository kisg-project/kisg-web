import { ExceptionDecision } from "@/features/attendance";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import type { PriceListDetail } from "../price-lists";

function PriceListSummary({ item }: { item: PriceListDetail }) {
  return (
    <>
      <span className="font-semibold">
        Daftar harga {item.projectName} versi {item.version}
      </span>
      <span>
        {item.name}, berlaku mulai {formatDateWIB(item.effectiveAt)}
      </span>
      <ul aria-label={`Harga tipe versi ${String(item.version)}`} className="grid gap-0.5">
        {item.items.map((row) => (
          <li key={row.typeName} className="tabular-nums">
            {row.typeName}: {row.oldPrice ? `${formatRupiah(row.oldPrice)} menjadi ` : ""}
            {formatRupiah(row.newPrice)}
          </li>
        ))}
      </ul>
      <span className="tabular-nums">
        Hook +{formatRupiah(item.hookSurcharge)}, depan taman +{formatRupiah(item.gardenSurcharge)},
        kelebihan tanah {formatRupiah(item.excessLandPrice)}/m2.
      </span>
      <span>
        {item.affectedUnits} unit tersedia berubah harga
        {item.overrideCount ? `, ${String(item.overrideCount)} harga khusus` : ""}.
      </span>
      {item.note ? <span>Catatan: {item.note}</span> : null}
      {item.submittedByName ? <span>Diajukan {item.submittedByName}</span> : null}
    </>
  );
}

export function PriceListCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: PriceListDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Daftar harga ${item.projectName} versi ${String(item.version)}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <PriceListSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="daftar_harga"
        fingerprint={fingerprint}
        face={face}
        summary={<PriceListSummary item={item} />}
      />
    </li>
  );
}

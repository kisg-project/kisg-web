import { ExceptionDecision } from "@/features/attendance";
import { RECOMMENDATION_LABEL } from "@/config/sales";
import { formatRupiah } from "@/lib/format";
import type { AnalysisRequestDetail } from "../queries";

function percent(value: number): string {
  return `${String(value).replace(".", ",")}%`;
}

function AnalysisRequestSummary({ item }: { item: AnalysisRequestDetail }) {
  return (
    <>
      <span className="font-semibold">
        Analisa {item.number}, {item.fullName}
      </span>
      <span>
        {item.unitCode ? `Unit ${item.unitCode}, ${item.projectName ?? "-"}, ` : ""}
        harga {formatRupiah(item.price)}
      </span>
      <span>
        Penghasilan {formatRupiah(item.totalIncome)}, uang muka {formatRupiah(item.dpCapacity)},
        angsuran KPR {formatRupiah(item.kprInstallment)} (rasio {percent(item.kprRatio)} dari batas{" "}
        {percent(item.maxRatio)}).
      </span>
      <span>Rekomendasi: {RECOMMENDATION_LABEL[item.recommendation]}</span>
      <span>Kesimpulan: {item.conclusion}</span>
    </>
  );
}

export function ConsumerAnalysisCard({
  item,
  fingerprint,
  face,
  context,
}: {
  item: AnalysisRequestDetail;
  fingerprint: boolean;
  face: boolean;
  context?: string;
}) {
  return (
    <li
      aria-label={`Analisa ${item.number}`}
      className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
    >
      <div className="grid min-w-0 gap-0.5 text-sm">
        <AnalysisRequestSummary item={item} />
        {context ? <span className="text-xs text-muted-foreground">{context}</span> : null}
      </div>
      <ExceptionDecision
        id={item.id}
        docType="analisa_konsumen"
        fingerprint={fingerprint}
        face={face}
        summary={<AnalysisRequestSummary item={item} />}
      />
    </li>
  );
}

import { formatRupiah } from "@/lib/format";

export interface PromoValue {
  name: string;
  kind: "nominal" | "persen";
  amount: number | null;
  percent: number | null;
}

export function promoValueLabel(promo: Omit<PromoValue, "name">): string {
  return promo.kind === "nominal"
    ? formatRupiah(promo.amount ?? 0)
    : `${String(promo.percent ?? 0).replace(".", ",")}%`;
}

export function promoLabel(promo: PromoValue): string {
  return `${promo.name}, ${promoValueLabel(promo)}`;
}

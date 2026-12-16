export const PRICE_LIST_STATUSES = [
  "draf",
  "menunggu",
  "disetujui",
  "ditolak",
  "berlaku",
  "diganti",
  "dibatalkan",
] as const;
export type PriceListStatus = (typeof PRICE_LIST_STATUSES)[number];

export const PRICE_LIST_STATUS_META: Record<
  PriceListStatus,
  { label: string; tone: "neutral" | "warning" | "info" | "success" | "danger" }
> = {
  draf: { label: "Draf", tone: "neutral" },
  menunggu: { label: "Menunggu persetujuan", tone: "warning" },
  disetujui: { label: "Terjadwal", tone: "info" },
  ditolak: { label: "Ditolak", tone: "danger" },
  berlaku: { label: "Berlaku", tone: "success" },
  diganti: { label: "Diganti", tone: "neutral" },
  dibatalkan: { label: "Dibatalkan", tone: "neutral" },
};

export const PRICE_LIST_EDITABLE: readonly PriceListStatus[] = ["draf", "ditolak"];
export const PRICE_LIST_CANCELLABLE: readonly PriceListStatus[] = [
  "draf",
  "ditolak",
  "menunggu",
  "disetujui",
];

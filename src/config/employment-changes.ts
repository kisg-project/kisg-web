export const CHANGE_KINDS = ["mutasi", "promosi", "demosi", "penyesuaian_gaji"] as const;
export type ChangeKind = (typeof CHANGE_KINDS)[number];
export const CHANGE_KIND_LABEL: Record<ChangeKind, string> = {
  mutasi: "Mutasi",
  promosi: "Promosi",
  demosi: "Demosi",
  penyesuaian_gaji: "Penyesuaian gaji",
};

export const CHANGE_STATUSES = [
  "draf",
  "menunggu",
  "ditolak",
  "terjadwal",
  "berlaku",
  "dibatalkan",
] as const;
export type ChangeStatus = (typeof CHANGE_STATUSES)[number];
export const CHANGE_STATUS_LABEL: Record<ChangeStatus, string> = {
  draf: "Draf",
  menunggu: "Menunggu persetujuan",
  ditolak: "Perlu perbaikan",
  terjadwal: "Terjadwal",
  berlaku: "Berlaku",
  dibatalkan: "Dibatalkan",
};
export const CHANGE_OPEN_STATUSES: readonly ChangeStatus[] = [
  "draf",
  "menunggu",
  "ditolak",
  "terjadwal",
];

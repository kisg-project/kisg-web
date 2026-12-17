export const ASSET_CATEGORIES = [
  "kendaraan",
  "laptop",
  "hp",
  "peralatan",
  "furnitur",
  "lainnya",
] as const;
export type AssetCategory = (typeof ASSET_CATEGORIES)[number];
export const ASSET_CATEGORY_LABEL: Record<AssetCategory, string> = {
  kendaraan: "Kendaraan",
  laptop: "Laptop",
  hp: "HP",
  peralatan: "Peralatan",
  furnitur: "Furnitur",
  lainnya: "Lainnya",
};

export const ASSET_CONDITIONS = ["baik", "perlu_perbaikan", "rusak"] as const;
export type AssetCondition = (typeof ASSET_CONDITIONS)[number];
export const ASSET_CONDITION_LABEL: Record<AssetCondition, string> = {
  baik: "Baik",
  perlu_perbaikan: "Perlu perbaikan",
  rusak: "Rusak",
};

export const ASSET_STATUSES = ["tersedia", "dipegang", "perbaikan", "dilepas"] as const;
export type AssetStatus = (typeof ASSET_STATUSES)[number];
export const ASSET_STATUS_LABEL: Record<AssetStatus, string> = {
  tersedia: "Tersedia",
  dipegang: "Dipegang",
  perbaikan: "Perbaikan",
  dilepas: "Dilepas",
};

export const ASSET_DISPOSALS = ["dijual", "hilang", "rusak_total", "dihibahkan"] as const;
export type AssetDisposal = (typeof ASSET_DISPOSALS)[number];
export const ASSET_DISPOSAL_LABEL: Record<AssetDisposal, string> = {
  dijual: "Dijual",
  hilang: "Hilang",
  rusak_total: "Rusak total",
  dihibahkan: "Dihibahkan",
};

export const ASSET_ROLES = ["owner", "admin", "hr_manager", "hr_staff", "finance"] as const;
export const ASSET_PHOTO_MAX_BYTES = 1024 * 1024;

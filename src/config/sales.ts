export const PAYMENT_METHODS = ["cash_keras", "cash_bertahap", "kpr", "inhouse"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  cash_keras: "Cash keras",
  cash_bertahap: "Cash bertahap",
  kpr: "KPR bank",
  inhouse: "Cicilan inhouse",
};

export const BOOKING_FEE_STATUSES = [
  "menunggu_bukti",
  "menunggu_verifikasi",
  "terverifikasi",
  "ditolak",
] as const;
export type BookingFeeStatus = (typeof BOOKING_FEE_STATUSES)[number];

export const BOOKING_FEE_STATUS_META: Record<BookingFeeStatus, { label: string; tone: string }> = {
  menunggu_bukti: { label: "Menunggu bukti", tone: "bg-warning-100 text-warning-800" },
  menunggu_verifikasi: { label: "Dicek keuangan", tone: "bg-info-100 text-info-800" },
  terverifikasi: { label: "Booking fee diterima", tone: "bg-success-100 text-success-800" },
  ditolak: { label: "Bukti ditolak", tone: "bg-danger-100 text-danger-700" },
};

export const DEAL_STATUSES = ["booking", "spr", "ppjb", "akad", "serah_terima", "batal"] as const;
export type DealStatus = (typeof DEAL_STATUSES)[number];

export const DEAL_STATUS_LABEL: Record<DealStatus, string> = {
  booking: "Booking",
  spr: "SPR",
  ppjb: "PPJB",
  akad: "Akad",
  serah_terima: "Serah terima",
  batal: "Batal",
};

export const BOOKING_ROLES = ["owner", "admin", "marketing_manager", "marketing"] as const;
export const BOOKING_MANAGER_ROLES = ["owner", "admin", "marketing_manager"] as const;
export const BOOKING_FINANCE_ROLES = ["owner", "finance", "finance_manager"] as const;

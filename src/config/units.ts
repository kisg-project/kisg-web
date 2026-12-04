export const UNIT_STATUSES = ["tersedia", "hold", "booking", "terjual"] as const;

export type UnitStatus = (typeof UNIT_STATUSES)[number];

export const UNIT_STATUS_META: Record<
  UnitStatus,
  { label: string; tone: "success" | "warning" | "info" | "danger"; hatched: boolean }
> = {
  tersedia: { label: "Tersedia", tone: "success", hatched: false },
  hold: { label: "Hold", tone: "warning", hatched: false },
  booking: { label: "Booking", tone: "info", hatched: true },
  terjual: { label: "Terjual", tone: "danger", hatched: true },
};

export const UNIT_POSITIONS = ["standar", "hook", "depan_taman"] as const;
export type UnitPosition = (typeof UNIT_POSITIONS)[number];
export const UNIT_POSITION_LABEL: Record<UnitPosition, string> = {
  standar: "Standar",
  hook: "Hook",
  depan_taman: "Depan taman",
};
export const UNIT_MANAGER_ROLES = ["owner", "admin", "marketing_manager"] as const;

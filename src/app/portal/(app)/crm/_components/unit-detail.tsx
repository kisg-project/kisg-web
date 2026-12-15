import { DetailRows, DetailSection } from "@/components/shared/detail-card";
import { UNIT_POSITION_LABEL, UNIT_STATUS_META } from "@/config/units";
import type { listActivePromos, getOfferRules } from "@/features/sales/server";
import { BookUnitDialog, OfferDialog } from "@/features/sales";
import {
  HoldDialog,
  ReleaseHoldButton,
  UnitDialog,
  type StockUnit,
  type UnitStock,
} from "@/features/units";
import { formatDateTimeWIB, formatRupiah } from "@/lib/format";

export interface UnitDetailContext {
  userId: string;
  manager: boolean;
  stock: UnitStock;
  leads: { id: string; name: string }[];
  promos: Awaited<ReturnType<typeof listActivePromos>>;
  offerRules: Awaited<ReturnType<typeof getOfferRules>>;
}

export function UnitDetail({ unit, context }: { unit: StockUnit; context: UnitDetailContext }) {
  const { userId, manager, stock, leads, promos, offerRules } = context;
  const ownsHold = unit.status === "hold" && (unit.heldBy === userId || manager);
  const canBook = unit.status === "tersedia" || ownsHold;
  const actions = [
    unit.status === "tersedia" ? (
      <HoldDialog key="hold" unit={unit} hours={stock.settings.holdHours} leads={leads} />
    ) : null,
    canBook ? (
      <BookUnitDialog
        key="booking"
        unit={{ id: unit.id, code: unit.code, price: unit.price }}
        leads={leads}
        bookingFee={stock.settings.bookingFee}
        proofHours={stock.settings.bookingProofHours}
      />
    ) : null,
    canBook && unit.price && leads.length > 0 ? (
      <OfferDialog
        key="simulasi"
        units={[
          {
            id: unit.id,
            code: unit.code,
            projectId: unit.projectId,
            projectName: unit.projectName,
            price: unit.price,
          },
        ]}
        unitId={unit.id}
        promos={promos}
        rules={offerRules}
        leads={leads}
        label={`Simulasi bayar unit ${unit.code}`}
      />
    ) : null,
    ownsHold ? <ReleaseHoldButton key="lepas" unit={unit} /> : null,
    manager ? (
      <UnitDialog key="ubah" unit={unit} projects={stock.projects} types={stock.types} />
    ) : null,
  ].filter(Boolean);
  return (
    <>
      <DetailRows
        rows={[
          ["Status", UNIT_STATUS_META[unit.status].label],
          ["Harga", unit.price ? formatRupiah(unit.price) : "Belum diisi"],
          ["LT / LB", `${String(unit.landArea ?? "-")} / ${String(unit.buildingArea ?? "-")} m2`],
          ["Posisi", UNIT_POSITION_LABEL[unit.position]],
          ["Hadap", unit.facing ?? "-"],
          ["Tipe", unit.typeName ?? "-"],
        ]}
      />
      {unit.status === "hold" ? (
        <p className="rounded-lg bg-warning-50 p-3 text-xs text-warning-800 dark:bg-warning-950 dark:text-warning-200">
          Di-hold {unit.heldByName ?? "marketing"} sampai{" "}
          {unit.holdExpiresAt ? formatDateTimeWIB(unit.holdExpiresAt) : "-"}
          {unit.holdNote ? `. ${unit.holdNote}` : ""}
        </p>
      ) : null}
      {actions.length > 0 ? (
        <DetailSection title="Aksi">
          <div className="flex flex-wrap gap-2">{actions}</div>
        </DetailSection>
      ) : null}
    </>
  );
}

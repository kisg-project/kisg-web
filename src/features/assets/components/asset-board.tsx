"use client";

import { useMemo, useState } from "react";
import { LaptopIcon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Choice } from "@/components/shared/form-bits";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ASSET_CATEGORIES,
  ASSET_CATEGORY_LABEL,
  ASSET_DISPOSAL_LABEL,
  ASSET_STATUSES,
  ASSET_STATUS_LABEL,
  type AssetStatus,
} from "@/config/assets";
import { formatDateTimeWIB, formatDateWIB, formatRupiah } from "@/lib/format";
import type { Asset, AssetBoard } from "../queries";
import { AssetFacts, HandoverPdfButton, ScheduleDialog } from "./asset-parts";
import {
  AssetDialog,
  AssignDialog,
  DeleteAssetButton,
  DisposeDialog,
  RepairButton,
  ReturnDialog,
} from "./asset-dialogs";

function AssetDetail({ asset }: { asset: Asset }) {
  const values: [string, string][] = [
    ["Harga beli", formatRupiah(asset.purchasePrice)],
    ["Penyusutan per bulan", formatRupiah(asset.monthlyDepreciation)],
    ["Nilai sisa", formatRupiah(asset.residualValue)],
    ["Nilai buku", formatRupiah(asset.bookValue)],
  ];
  return (
    <>
      <AssetFacts asset={asset} />
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Nilai aset</h3>
        <dl className="grid gap-1 text-sm">
          {values.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
        <div>
          <ScheduleDialog asset={asset} />
        </div>
      </section>
      {asset.status === "dilepas" && asset.disposalKind && asset.disposedOn ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          {ASSET_DISPOSAL_LABEL[asset.disposalKind]} {formatDateWIB(asset.disposedOn)}
          {asset.disposalValue ? `, ${formatRupiah(asset.disposalValue)}` : ""}.{" "}
          {asset.disposalNote}
        </p>
      ) : null}
      {asset.notes ? <p className="text-sm whitespace-pre-line">{asset.notes}</p> : null}
      <section className="grid gap-2">
        <h3 className="text-sm font-semibold">Riwayat pemegang</h3>
        {asset.handovers.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum pernah diserahkan.</p>
        ) : (
          <ul aria-label={`Riwayat pemegang ${asset.code}`} className="grid gap-2">
            {asset.handovers.map((item) => (
              <li
                key={item.id}
                aria-label={item.number}
                className="grid gap-1 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">{item.holderName}</span>
                  <Badge variant="outline">
                    {item.returnedAt
                      ? "Sudah kembali"
                      : item.acknowledgedAt
                        ? "Dipegang"
                        : "Menunggu konfirmasi"}
                  </Badge>
                </div>
                <span className="text-muted-foreground">
                  {item.number}, diserahkan {formatDateTimeWIB(item.handedAt)}
                  {item.returnedAt ? `, kembali ${formatDateTimeWIB(item.returnedAt)}` : ""}
                </span>
                <div>
                  <HandoverPdfButton asset={asset} handover={item} />
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}

export function AssetBoardView({ board, today }: { board: AssetBoard; today: string }) {
  const [status, setStatus] = useState<AssetStatus | "semua">("semua");
  const [category, setCategory] = useState("semua");
  const [query, setQuery] = useState("");
  const scoped = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return board.assets.filter(
      (asset) =>
        (category === "semua" || asset.category === category) &&
        (!needle ||
          [asset.code, asset.name, asset.serialNumber, asset.plateNumber, asset.holder?.name].some(
            (value) => value?.toLowerCase().includes(needle),
          )),
    );
  }, [board.assets, category, query]);
  const visible = scoped.filter((asset) => status === "semua" || asset.status === status);
  const bookTotal = visible
    .filter((asset) => asset.status !== "dilepas")
    .reduce((sum, asset) => sum + asset.bookValue, 0);
  return (
    <div className="grid gap-4">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,16rem)_minmax(0,14rem)_1fr] sm:items-end">
        <TextField
          label="Cari aset"
          type="search"
          value={query}
          onChange={(event) => {
            setQuery(event.target.value);
          }}
        />
        <Choice
          id="aset-filter-kategori"
          label="Kategori"
          value={category}
          onChange={setCategory}
          options={[
            { value: "semua", label: "Semua kategori" },
            ...ASSET_CATEGORIES.map((value) => ({ value, label: ASSET_CATEGORY_LABEL[value] })),
          ]}
        />
        <div className="flex justify-start sm:justify-end">
          <AssetDialog today={today} />
        </div>
      </div>
      <div role="group" aria-label="Status aset" className="flex flex-wrap gap-2">
        {(["semua", ...ASSET_STATUSES] as const).map((value) => (
          <Button
            key={value}
            type="button"
            size="sm"
            variant={status === value ? "default" : "outline"}
            aria-pressed={status === value}
            onClick={() => {
              setStatus(value);
            }}
          >
            {value === "semua" ? "Semua" : ASSET_STATUS_LABEL[value]}
            <span className="tabular-nums">
              {value === "semua"
                ? scoped.length
                : scoped.filter((asset) => asset.status === value).length}
            </span>
          </Button>
        ))}
      </div>
      <p className="text-sm text-muted-foreground">
        Nilai buku {formatRupiah(bookTotal)} dari {visible.length} aset.
      </p>
      {visible.length === 0 ? (
        <EmptyState
          title="Tidak ada aset di daftar ini."
          description="Catat laptop, HP, kendaraan, atau peralatan lewat Tambah aset."
        />
      ) : (
        <ul aria-label="Daftar aset" className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {visible.map((asset) => (
            <DetailCard
              key={asset.id}
              itemLabel={`${asset.code} ${asset.name}`}
              title={asset.name}
              meta={`${asset.code}${asset.holder ? `, ${asset.holder.name}` : ""}`}
              leading={
                <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                  <Icon icon={LaptopIcon} size={20} />
                </span>
              }
              status={<Badge variant="outline">{ASSET_STATUS_LABEL[asset.status]}</Badge>}
              dialogTitle={`${asset.code} ${asset.name}`}
              dialogDescription={ASSET_STATUS_LABEL[asset.status]}
              dialogIcon={LaptopIcon}
              actions={
                asset.status === "dilepas" ? null : (
                  <>
                    {asset.status === "tersedia" ? (
                      <AssignDialog asset={asset} staff={board.staff} />
                    ) : null}
                    {asset.status === "dipegang" ? <ReturnDialog asset={asset} /> : null}
                    <AssetDialog asset={asset} today={today} />
                    {asset.status === "tersedia" || asset.status === "perbaikan" ? (
                      <RepairButton asset={asset} />
                    ) : null}
                    {asset.status !== "dipegang" ? (
                      <DisposeDialog asset={asset} today={today} />
                    ) : null}
                    {asset.handovers.length === 0 ? <DeleteAssetButton asset={asset} /> : null}
                  </>
                )
              }
            >
              <AssetDetail asset={asset} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { Download04Icon, Table01Icon } from "@hugeicons/core-free-icons";
import { FormDialog } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { ASSET_CATEGORY_LABEL, ASSET_CONDITION_LABEL } from "@/config/assets";
import { siteConfig } from "@/config/site";
import { formatDateWIB, formatRupiah } from "@/lib/format";
import { assetScheduleAction } from "../actions";
import { buildHandoverPdf, handoverFileName, type HandoverRecord } from "../handover-pdf";
import type { Asset, AssetHandover, DepreciationRow } from "../queries";

const MONTH = new Intl.DateTimeFormat("id-ID", {
  month: "short",
  year: "numeric",
  timeZone: "Asia/Jakarta",
});

async function logoDataUrl(): Promise<string | null> {
  try {
    const blob = await (await fetch(siteConfig.logo.src)).blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => {
        resolve(typeof reader.result === "string" ? reader.result : null);
      };
      reader.onerror = () => {
        resolve(null);
      };
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export function handoverRecordOf(asset: Asset, handover: AssetHandover): HandoverRecord {
  return {
    number: handover.number,
    assetCode: asset.code,
    assetName: asset.name,
    category: asset.category,
    brandModel: [asset.brand, asset.model].filter(Boolean).join(" ") || null,
    serialNumber: asset.serialNumber,
    plateNumber: asset.plateNumber,
    holderName: handover.holderName,
    handedAt: handover.handedAt,
    handedByName: handover.handedByName,
    conditionOut: handover.conditionOut,
    noteOut: handover.noteOut,
    acknowledgedAt: handover.acknowledgedAt,
    returnedAt: handover.returnedAt,
    receivedByName: handover.receivedByName,
    conditionIn: handover.conditionIn,
    noteIn: handover.noteIn,
  };
}

export function HandoverPdfButton({ asset, handover }: { asset: Asset; handover: AssetHandover }) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void (async () => {
          try {
            const bytes = await buildHandoverPdf(
              handoverRecordOf(asset, handover),
              await logoDataUrl(),
            );
            const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = handoverFileName(handover.number);
            link.click();
            URL.revokeObjectURL(url);
          } catch {
            toast.error("Berita acara gagal dibuat. Coba lagi.");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh berita acara"}
      <span className="sr-only"> {handover.number}</span>
    </Button>
  );
}

export function AssetFacts({ asset }: { asset: Asset }) {
  const brandModel = [asset.brand, asset.model].filter(Boolean).join(" ");
  const facts: [string, string][] = [
    ["Kategori", ASSET_CATEGORY_LABEL[asset.category]],
    ...(brandModel ? [["Merek dan model", brandModel] as [string, string]] : []),
    ...(asset.serialNumber ? [["Nomor seri", asset.serialNumber] as [string, string]] : []),
    ...(asset.plateNumber ? [["Nomor polisi", asset.plateNumber] as [string, string]] : []),
    ["Kondisi", ASSET_CONDITION_LABEL[asset.condition]],
    ...(asset.location ? [["Lokasi", asset.location] as [string, string]] : []),
    ["Tanggal beli", formatDateWIB(asset.purchaseDate)],
  ];
  return (
    <>
      {asset.photoUrl ? (
        // eslint-disable-next-line @next/next/no-img-element -- signed URL privat berumur pendek, tidak lewat optimasi gambar
        <img
          src={asset.photoUrl}
          alt={`Foto ${asset.name}`}
          className="aspect-video w-full rounded-xl border border-(--line-strong) object-cover"
        />
      ) : null}
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        {facts.map(([label, value]) => (
          <div key={label}>
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-medium">{value}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

export function ScheduleDialog({ asset }: { asset: Asset }) {
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<DepreciationRow[] | null>(null);
  const { execute, isExecuting, result } = useAction(assetScheduleAction, {
    onSuccess({ data }) {
      setRows(data);
    },
  });
  const current = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" })
    .format(new Date())
    .slice(0, 7);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next && !rows) execute({ assetId: asset.id });
        setOpen(next);
      }}
      title={`Jadwal penyusutan ${asset.code}`}
      description={`${formatRupiah(asset.monthlyDepreciation)} per bulan selama ${String(asset.usefulLifeMonths)} bulan.`}
      icon={Table01Icon}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Table01Icon} size={16} />
          Jadwal penyusutan
        </Button>
      }
    >
      {isExecuting || !rows ? (
        <p role="status" className="text-sm text-muted-foreground">
          {result.serverError ?? "Memuat jadwal penyusutan"}
        </p>
      ) : (
        <div className="max-h-[60vh] overflow-auto rounded-lg border border-(--line-strong)">
          <table className="w-full text-sm">
            <caption className="sr-only">Jadwal penyusutan {asset.code}</caption>
            <thead className="sticky top-0 bg-(--band-soft) text-xs">
              <tr>
                <th scope="col" className="px-3 py-2 text-center">
                  Bulan
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Penyusutan
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Akumulasi
                </th>
                <th scope="col" className="px-3 py-2 text-right">
                  Nilai buku
                </th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.period}
                  aria-current={row.period.startsWith(current) ? "date" : undefined}
                  className="border-t border-(--line-strong) aria-[current=date]:bg-primary-50 dark:aria-[current=date]:bg-primary-950"
                >
                  <td className="px-3 py-1.5 text-center tabular-nums">
                    {MONTH.format(new Date(`${row.period}T00:00:00+07:00`))}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatRupiah(row.depreciation)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatRupiah(row.accumulated)}
                  </td>
                  <td className="px-3 py-1.5 text-right tabular-nums">
                    {formatRupiah(row.bookValue)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-4 flex justify-end">
        <Button
          type="button"
          variant="outline"
          className="w-full sm:w-auto"
          onClick={() => {
            setOpen(false);
          }}
        >
          Tutup
        </Button>
      </div>
    </FormDialog>
  );
}

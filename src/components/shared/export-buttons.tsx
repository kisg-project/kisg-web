"use client";

import { useState } from "react";
import { Pdf01Icon, Xls01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { downloadReport } from "@/lib/export/download";
import type { ExportFormat, ExportReport } from "@/lib/export/format";

export function ExportButtons({
  onExport,
  label,
}: {
  onExport: (format: ExportFormat) => Promise<ExportReport | undefined>;
  label: string;
}) {
  const [busy, setBusy] = useState<ExportFormat | null>(null);
  const run = async (format: ExportFormat) => {
    if (busy) return;
    setBusy(format);
    try {
      const report = await onExport(format);
      if (!report) return;
      await downloadReport(report, format);
      toast.success(format === "xlsx" ? "File Excel diunduh." : "File PDF diunduh.");
    } catch {
      toast.error("File belum bisa dibuat. Coba lagi.");
    } finally {
      setBusy(null);
    }
  };
  return (
    <div role="group" aria-label={`Unduh ${label}`} className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy !== null}
        onClick={() => {
          void run("xlsx");
        }}
      >
        <Icon icon={Xls01Icon} size={16} />
        {busy === "xlsx" ? "Menyiapkan" : "Unduh Excel"}
      </Button>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={busy !== null}
        onClick={() => {
          void run("pdf");
        }}
      >
        <Icon icon={Pdf01Icon} size={16} />
        {busy === "pdf" ? "Menyiapkan" : "Unduh PDF"}
      </Button>
    </div>
  );
}

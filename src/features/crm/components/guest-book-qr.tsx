"use client";

import { useState } from "react";
import { QrCode01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";

export function QrPosterButton({
  url,
  slug,
  projectName,
}: {
  url: string;
  slug: string;
  projectName: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      aria-busy={busy}
      aria-label={`Unduh poster QR buku tamu ${projectName}`}
      onClick={() => {
        setBusy(true);
        void import("../utils/qr-poster-pdf")
          .then(({ downloadQrPoster }) => downloadQrPoster({ url, slug, projectName }))
          .catch(() => {
            toast.error("Poster QR gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={QrCode01Icon} size={16} />
      {busy ? "Membuat poster" : "Unduh poster QR"}
    </Button>
  );
}

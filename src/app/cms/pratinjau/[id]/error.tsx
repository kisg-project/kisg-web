"use client";

import { RotateLeft01Icon } from "@hugeicons/core-free-icons";
import { AppErrorScene } from "@/components/shared/app-error-scene";
import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";

export default function PreviewError({
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  return (
    <AppErrorScene
      code="500"
      pose="tablet"
      title="Pratinjau gagal dimuat"
      description="Muat ulang pratinjau. Kalau masih gagal, simpan perubahan lalu coba lagi."
      actions={
        <Button
          size="sm"
          onClick={() => {
            retry();
          }}
        >
          <Icon icon={RotateLeft01Icon} size={18} />
          Muat ulang
        </Button>
      }
    />
  );
}

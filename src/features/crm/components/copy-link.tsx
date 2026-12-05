"use client";

import { Copy01Icon, LinkSquare02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";

export function CopyLinkButtons({ url, label }: { url: string; label: string }) {
  return (
    <div className="flex flex-wrap gap-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        aria-label={`Salin tautan ${label}`}
        onClick={() => {
          void navigator.clipboard.writeText(url).then(() => {
            toast.success("Tautan disalin.");
          });
        }}
      >
        <Icon icon={Copy01Icon} size={16} />
        Salin tautan
      </Button>
      <Button asChild size="sm" variant="outline">
        <a href={url} target="_blank" rel="noopener" aria-label={`Buka ${label}`}>
          <Icon icon={LinkSquare02Icon} size={16} />
          Buka
        </a>
      </Button>
    </div>
  );
}

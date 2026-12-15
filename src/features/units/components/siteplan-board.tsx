"use client";

import { useState, type ReactNode } from "react";
import { Home04Icon } from "@hugeicons/core-free-icons";
import { FormDialog } from "@/components/shared/form-dialog";
import { SiteplanCanvas, type SiteplanShape } from "@/components/shared/siteplan-canvas";
import { Button } from "@/components/ui/button";
import type { SiteplanImage } from "@/lib/siteplan";

export interface SiteplanBoardItem extends SiteplanShape {
  title: string;
  description: string;
  detail: ReactNode;
}

export function SiteplanBoard({
  image,
  alt,
  items,
}: {
  image: SiteplanImage;
  alt: string;
  items: readonly SiteplanBoardItem[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const item = items.find((entry) => entry.id === selected);
  return (
    <>
      <SiteplanCanvas
        image={image}
        alt={alt}
        shapes={items}
        selectedId={selected}
        onSelect={setSelected}
        priority
      />
      <FormDialog
        open={item !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        title={item?.title ?? ""}
        description={item?.description}
        icon={Home04Icon}
      >
        <div className="grid gap-4 pb-1">{item?.detail}</div>
        <div className="sticky bottom-0 -mx-5 mt-5 flex flex-wrap justify-end gap-2.5 border-t border-border bg-popover px-5 py-3.5 *:h-10 *:flex-1 *:px-4 *:text-sm sm:-mx-6 sm:px-6 sm:py-4 sm:*:min-w-28 sm:*:flex-none">
          <Button
            type="button"
            variant="outline"
            onClick={() => {
              setSelected(null);
            }}
          >
            Tutup
          </Button>
        </div>
      </FormDialog>
    </>
  );
}

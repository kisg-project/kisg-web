"use client";

import { useState } from "react";
import Image from "next/image";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import type { ProjectImage } from "../types";
import { ArrowExpand01Icon, ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";

type Tile = readonly [span: string, aspect: string];
type Scale = { columns: number; normal: Tile; fill: readonly Tile[] };

const SCALES: readonly Scale[] = [
  { columns: 2, normal: ["col-span-1", "aspect-[4/3]"], fill: [["col-span-2", "aspect-[8/3]"]] },
  {
    columns: 3,
    normal: ["sm:col-span-2", "sm:aspect-[4/3]"],
    fill: [
      ["sm:col-span-6", "sm:aspect-[4/1]"],
      ["sm:col-span-3", "sm:aspect-[2/1]"],
    ],
  },
  {
    columns: 4,
    normal: ["lg:col-span-3", "lg:aspect-[4/3]"],
    fill: [
      ["lg:col-span-12", "lg:aspect-[16/3]"],
      ["lg:col-span-6", "lg:aspect-[8/3]"],
      ["lg:col-span-4", "lg:aspect-[16/9]"],
    ],
  },
];

function trailingCount(count: number, columns: number) {
  const rest = count - 1 - 2 * (columns - 2);
  return rest > 0 ? rest % columns : 0;
}

function tileLayout(index: number, count: number) {
  if (index === 0) {
    return {
      item: "col-span-2 row-span-2 sm:col-span-4 lg:col-span-6",
      tile: count >= 4 ? "aspect-[4/3] sm:aspect-auto sm:h-full" : "aspect-[4/3]",
      wide: true,
    };
  }
  const tiles = SCALES.map(({ columns, normal, fill }) => {
    const last = trailingCount(count, columns);
    return last > 0 && index >= count - last ? (fill[last - 1] ?? normal) : normal;
  });
  return {
    item: tiles.map(([span]) => span).join(" "),
    tile: tiles.map(([, aspect]) => aspect).join(" "),
    wide: tiles.some((tile, scale) => tile !== SCALES[scale]?.normal),
  };
}

export function ProjectGallery({
  images,
  projectName,
}: {
  images: ProjectImage[];
  projectName: string;
}) {
  const [open, setOpen] = useState<number | null>(null);
  const current = open === null ? undefined : images[open];
  const go = (step: number) => {
    setOpen((index) => (index === null ? index : (index + step + images.length) % images.length));
  };

  return (
    <>
      <ul
        className="grid grid-cols-2 gap-3 sm:grid-cols-6 lg:grid-cols-12"
        aria-label={`Galeri ${projectName}`}
      >
        {images.map((image, index) => {
          const layout = tileLayout(index, images.length);
          return (
            <li key={image.id} className={layout.item}>
              <button
                type="button"
                onClick={() => {
                  setOpen(index);
                }}
                className={cn(
                  "group relative block w-full overflow-hidden rounded-3xl bg-surface",
                  layout.tile,
                )}
                aria-label={`Perbesar foto: ${image.alt}`}
              >
                <Image
                  src={image.src}
                  alt={image.alt}
                  fill
                  sizes={
                    layout.wide
                      ? "(min-width: 1024px) 50vw, 100vw"
                      : "(min-width: 1024px) 25vw, 50vw"
                  }
                  className="object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                />
                <span className="absolute right-2 bottom-2 flex size-9 items-center justify-center rounded-full bg-primary-950/60 text-white opacity-0 transition-opacity duration-200 group-hover:opacity-100 group-focus-visible:opacity-100">
                  <Icon icon={ArrowExpand01Icon} aria-hidden="true" className="size-4" />
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      <Dialog
        open={current !== undefined}
        onOpenChange={(value) => {
          if (!value) setOpen(null);
        }}
      >
        <DialogContent
          className="max-w-[min(64rem,calc(100vw-2rem))] gap-3 p-3 sm:p-4"
          onKeyDown={(event) => {
            if (event.key === "ArrowRight") go(1);
            if (event.key === "ArrowLeft") go(-1);
          }}
        >
          {current ? (
            <>
              <DialogTitle className="pr-10 text-base">{current.alt}</DialogTitle>
              <DialogDescription className="sr-only">
                Foto {(open ?? 0) + 1} dari {images.length}. Gunakan tombol panah untuk berpindah
                foto.
              </DialogDescription>
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-2xl bg-surface sm:aspect-[16/10]">
                <Image
                  key={current.id}
                  src={current.src}
                  alt={current.alt}
                  fill
                  sizes="(min-width: 1024px) 64rem, 100vw"
                  className="object-contain motion-safe:animate-[fade-in_300ms_ease-out]"
                />
              </div>
              <div className="flex items-center justify-between gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    go(-1);
                  }}
                >
                  <Icon icon={ArrowLeft01Icon} aria-hidden="true" />
                  Sebelumnya
                </Button>
                <p className="text-sm text-muted-foreground tabular">
                  {(open ?? 0) + 1} / {images.length}
                </p>
                <Button
                  variant="outline"
                  onClick={() => {
                    go(1);
                  }}
                >
                  Berikutnya
                  <Icon icon={ArrowRight01Icon} aria-hidden="true" />
                </Button>
              </div>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

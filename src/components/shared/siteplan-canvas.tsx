"use client";

import { useId, type MouseEvent } from "react";
import Image from "next/image";
import { UNIT_STATUS_META, UNIT_STATUSES, type UnitStatus } from "@/config/units";
import {
  normalizePoint,
  toPolygonPoints,
  type SiteplanImage,
  type SiteplanPoint,
} from "@/lib/siteplan";
import { cn } from "@/lib/utils";

export interface SiteplanShape {
  id: string;
  label: string;
  status: UnitStatus;
  points: readonly SiteplanPoint[];
}

const SHAPE_TONE: Record<UnitStatus, string> = {
  tersedia: "fill-success-500/45 stroke-success-800",
  hold: "fill-warning-400/55 stroke-warning-800",
  booking: "fill-info-500/45 stroke-info-800",
  terjual: "fill-danger-500/45 stroke-danger-800",
};

const SWATCH: Record<UnitStatus, string> = {
  tersedia: "bg-success-500/60 border-success-800",
  hold: "bg-warning-400/70 border-warning-800",
  booking: "bg-info-500/60 border-info-800",
  terjual: "bg-danger-500/60 border-danger-800",
};

export function SiteplanCanvas({
  image,
  alt,
  shapes,
  selectedId,
  onSelect,
  draft,
  onPick,
  priority,
}: {
  image: SiteplanImage;
  alt: string;
  shapes: readonly SiteplanShape[];
  selectedId?: string | null;
  onSelect?: (id: string) => void;
  draft?: readonly SiteplanPoint[];
  onPick?: (point: SiteplanPoint) => void;
  priority?: boolean;
}) {
  const uid = useId();
  const hatch = `${uid}-arsir`;
  const { width, height } = image;
  const radius = Math.max(width, height) * 0.006;
  const pick = (event: MouseEvent<SVGSVGElement>) => {
    if (!onPick) return;
    onPick(
      normalizePoint(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect()),
    );
  };
  return (
    <div className="relative w-full overflow-hidden rounded-xl border border-(--line-strong) bg-white">
      <Image
        src={image.url}
        alt={alt}
        width={width}
        height={height}
        sizes="(min-width: 1280px) 1200px, 100vw"
        draggable={false}
        fetchPriority={priority ? "high" : undefined}
        className="block h-auto w-full select-none"
      />
      <svg
        viewBox={`0 0 ${String(width)} ${String(height)}`}
        preserveAspectRatio="none"
        role={onSelect ? "group" : undefined}
        aria-label={onSelect ? `Kavling di ${alt}` : undefined}
        aria-hidden={onSelect ? undefined : true}
        className={cn(
          "absolute inset-0 size-full",
          onPick && "cursor-crosshair touch-manipulation",
        )}
        onClick={onPick ? pick : undefined}
      >
        <defs>
          <pattern
            id={hatch}
            width={radius * 3}
            height={radius * 3}
            patternUnits="userSpaceOnUse"
            patternTransform="rotate(45)"
          >
            <line
              x1="0"
              y1="0"
              x2="0"
              y2={radius * 3}
              className="stroke-white/80"
              strokeWidth={radius * 0.9}
            />
          </pattern>
        </defs>
        {shapes.map((shape) => {
          const points = toPolygonPoints(shape.points, width, height);
          const selected = shape.id === selectedId;
          const label = `${shape.label}, ${UNIT_STATUS_META[shape.status].label}`;
          return (
            <g key={shape.id} className={onPick ? "pointer-events-none" : undefined}>
              <polygon
                points={points}
                role={onSelect ? "button" : undefined}
                tabIndex={onSelect ? 0 : undefined}
                aria-label={onSelect ? label : undefined}
                vectorEffect="non-scaling-stroke"
                strokeWidth={selected ? 4 : 1.5}
                className={cn(
                  SHAPE_TONE[shape.status],
                  onSelect &&
                    "cursor-pointer transition-opacity outline-none hover:opacity-80 focus-visible:stroke-neutral-950 focus-visible:[stroke-width:4]",
                )}
                onClick={
                  onSelect
                    ? () => {
                        onSelect(shape.id);
                      }
                    : undefined
                }
                onKeyDown={
                  onSelect
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelect(shape.id);
                        }
                      }
                    : undefined
                }
              >
                <title>{label}</title>
              </polygon>
              {UNIT_STATUS_META[shape.status].hatched ? (
                <polygon points={points} fill={`url(#${hatch})`} className="pointer-events-none" />
              ) : null}
            </g>
          );
        })}
        {draft && draft.length > 0 ? (
          <g className="pointer-events-none">
            <polygon
              points={toPolygonPoints(draft, width, height)}
              vectorEffect="non-scaling-stroke"
              strokeWidth={2.5}
              strokeDasharray="6 4"
              className="fill-primary-500/30 stroke-primary-800"
            />
            {draft.map(([x, y], index) => (
              <circle
                key={`${String(index)}-${String(x)}-${String(y)}`}
                cx={x * width}
                cy={y * height}
                r={radius}
                vectorEffect="non-scaling-stroke"
                strokeWidth={2}
                className="fill-white stroke-primary-800"
              />
            ))}
          </g>
        ) : null}
      </svg>
    </div>
  );
}

export function SiteplanLegend({ counts }: { counts: Record<UnitStatus, number> }) {
  return (
    <ul aria-label="Keterangan warna siteplan" className="flex flex-wrap gap-x-4 gap-y-2">
      {UNIT_STATUSES.map((status) => (
        <li key={status} className="flex items-center gap-2 text-xs font-medium">
          <span
            aria-hidden="true"
            className={cn(
              "size-3.5 rounded-sm border",
              SWATCH[status],
              UNIT_STATUS_META[status].hatched &&
                "bg-[repeating-linear-gradient(45deg,transparent_0_3px,var(--color-white)_3px_5px)]",
            )}
          />
          {UNIT_STATUS_META[status].label}
          <span className="text-muted-foreground tabular-nums">{counts[status]}</span>
        </li>
      ))}
    </ul>
  );
}

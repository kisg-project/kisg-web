"use client";

import { useState } from "react";
import { Call02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { SiteplanCanvas, SiteplanLegend } from "@/components/shared/siteplan-canvas";
import { UnitStatusBadge } from "@/components/shared/unit-status-badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from "@/components/ui/dialog";
import { UNIT_STATUSES, type UnitStatus } from "@/config/units";
import type { SiteplanImage, SiteplanPoint } from "@/lib/siteplan";

export interface ProjectSiteplanUnit {
  id: string;
  code: string;
  status: UnitStatus;
  points: SiteplanPoint[];
  rows: [string, string][];
  whatsapp: string | null;
}

export function ProjectSiteplan({
  image,
  projectName,
  units,
}: {
  image: SiteplanImage;
  projectName: string;
  units: ProjectSiteplanUnit[];
}) {
  const [selected, setSelected] = useState<string | null>(null);
  const unit = units.find((entry) => entry.id === selected);
  const counts = Object.fromEntries(
    UNIT_STATUSES.map((status) => [
      status,
      units.filter((entry) => entry.status === status).length,
    ]),
  ) as Record<UnitStatus, number>;
  return (
    <div className="grid gap-4">
      <SiteplanCanvas
        image={image}
        alt={`Siteplan ${projectName}`}
        shapes={units.map((entry) => ({
          id: entry.id,
          label: `Unit ${entry.code}`,
          status: entry.status,
          points: entry.points,
        }))}
        selectedId={selected}
        onSelect={setSelected}
      />
      <SiteplanLegend counts={counts} />
      <Dialog
        open={unit !== undefined}
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
      >
        <DialogContent
          showCloseButton={false}
          onPointerDownOutside={(event) => {
            event.preventDefault();
          }}
          onInteractOutside={(event) => {
            event.preventDefault();
          }}
          className="gap-4 p-5 sm:max-w-md"
        >
          {unit ? (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="grid gap-1">
                  <DialogTitle className="text-lg font-bold">Unit {unit.code}</DialogTitle>
                  <DialogDescription>{projectName}</DialogDescription>
                </div>
                <UnitStatusBadge status={unit.status} />
              </div>
              <dl className="grid gap-2 text-sm">
                {unit.rows.map(([label, value]) => (
                  <div key={label} className="grid grid-cols-[8rem_minmax(0,1fr)] gap-3">
                    <dt className="text-subtle-foreground">{label}</dt>
                    <dd className="font-medium tabular-nums">{value}</dd>
                  </div>
                ))}
              </dl>
              <DialogFooter className="-mx-5 -mb-5 p-5">
                <DialogClose asChild>
                  <Button variant="outline">Tutup</Button>
                </DialogClose>
                {unit.whatsapp ? (
                  <Button asChild>
                    <a href={unit.whatsapp} target="_blank" rel="noopener noreferrer">
                      <Icon icon={Call02Icon} aria-hidden="true" />
                      Tanya unit ini
                    </a>
                  </Button>
                ) : null}
              </DialogFooter>
            </>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}

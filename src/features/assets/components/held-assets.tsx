"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { CheckmarkCircle02Icon, LaptopIcon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { ConfirmDialog } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { formatDateTimeWIB } from "@/lib/format";
import { acknowledgeAssetAction } from "../actions";
import type { Asset } from "../queries";
import { AssetFacts, HandoverPdfButton } from "./asset-parts";

function AcknowledgeButton({ asset }: { asset: Asset }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(acknowledgeAssetAction, {
    onSuccess() {
      setOpen(false);
      toast.success("Terima aset dikonfirmasi.");
      router.refresh();
    },
  });
  const holder = asset.holder;
  if (!holder || holder.acknowledgedAt) return null;
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Terima ${asset.code}?`}
      description="Pastikan aset dan kelengkapannya sudah Anda pegang."
      confirmLabel="Ya, sudah diterima"
      icon={CheckmarkCircle02Icon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ assignmentId: holder.assignmentId });
      }}
      trigger={
        <Button type="button">
          <Icon icon={CheckmarkCircle02Icon} size={16} />
          Konfirmasi terima
        </Button>
      }
    />
  );
}

export function HeldAssetList({
  assets,
  selfService,
  emptyText,
}: {
  assets: Asset[];
  selfService: boolean;
  emptyText: string;
}) {
  if (assets.length === 0) return <p className="text-sm text-muted-foreground">{emptyText}</p>;
  return (
    <ul aria-label="Aset yang dipegang" className="grid gap-2 sm:grid-cols-2">
      {assets.map((asset) => {
        const current = asset.handovers.find((item) => item.id === asset.holder?.assignmentId);
        return (
          <DetailCard
            key={asset.id}
            itemLabel={`${asset.code} ${asset.name}`}
            title={asset.name}
            meta={asset.code}
            leading={
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                <Icon icon={LaptopIcon} size={20} />
              </span>
            }
            status={
              <Badge variant="outline">
                {asset.holder?.acknowledgedAt ? "Dipegang" : "Menunggu konfirmasi"}
              </Badge>
            }
            dialogTitle={`${asset.code} ${asset.name}`}
            dialogDescription={
              asset.holder ? `Diserahkan ${formatDateTimeWIB(asset.holder.handedAt)}` : undefined
            }
            dialogIcon={LaptopIcon}
            actions={
              <>
                {selfService ? <AcknowledgeButton asset={asset} /> : null}
                {current ? <HandoverPdfButton asset={asset} handover={current} /> : null}
              </>
            }
          >
            <AssetFacts asset={asset} />
            {current?.noteOut ? (
              <p className="text-sm whitespace-pre-line">{current.noteOut}</p>
            ) : null}
          </DetailCard>
        );
      })}
    </ul>
  );
}

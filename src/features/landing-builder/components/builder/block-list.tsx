"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { ConfirmDialog, FormDialog } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Delete02Icon,
  DragDropVerticalIcon,
  PencilEdit01Icon,
  PlusSignIcon,
  ViewIcon,
  ViewOffSlashIcon,
} from "@hugeicons/core-free-icons";
import {
  deleteLandingBlockAction,
  reorderLandingBlocksAction,
  setLandingBlockVisibilityAction,
} from "../../actions/builder";
import { LP_BLOCK_TYPES, type LpBlockType } from "../../schemas/blocks";
import { LP_BLOCK_LABEL, moveItem } from "../../schemas/builder";
import { BlockDialog } from "./block-dialog";

export interface BuilderBlock {
  id: string;
  type: LpBlockType;
  isVisible: boolean;
  content: Record<string, unknown>;
}

function summary(block: BuilderBlock): string {
  const value = block.type === "hero" ? block.content.headline : block.content.title;
  return typeof value === "string" && value ? value : "Judul bawaan";
}

export function BlockList({
  pageId,
  blocks,
  images,
}: {
  pageId: string;
  blocks: BuilderBlock[];
  images: { id: string; alt: string }[];
}) {
  const router = useRouter();
  const [order, setOrder] = useState(() => blocks.map((block) => block.id));
  const [dragging, setDragging] = useState<string | null>(null);
  const [editing, setEditing] = useState<BuilderBlock | null>(null);
  const [adding, setAdding] = useState<LpBlockType | null>(null);
  const [picker, setPicker] = useState(false);
  const [pickType, setPickType] = useState<LpBlockType>("keunggulan");
  const [deleting, setDeleting] = useState<BuilderBlock | null>(null);
  const rows = useRef(new Map<string, HTMLLIElement>());
  const dragStart = useRef<string[]>([]);

  const serverOrder = blocks.map((block) => block.id).join();
  const [synced, setSynced] = useState(serverOrder);
  if (synced !== serverOrder) {
    setSynced(serverOrder);
    setOrder(blocks.map((block) => block.id));
  }

  const byId = new Map(blocks.map((block) => [block.id, block]));
  const ordered = order.flatMap((id) => {
    const block = byId.get(id);
    return block ? [block] : [];
  });
  const hasHero = blocks.some((block) => block.type === "hero");

  const reorder = useAction(reorderLandingBlocksAction, {
    onSuccess() {
      toast.success("Urutan blok tersimpan.");
      router.refresh();
    },
    onError() {
      setOrder(blocks.map((block) => block.id));
    },
  });
  const visibility = useAction(setLandingBlockVisibilityAction, {
    onSuccess() {
      router.refresh();
    },
  });
  const remove = useAction(deleteLandingBlockAction, {
    onSuccess() {
      toast.success("Blok dihapus.");
      setDeleting(null);
      router.refresh();
    },
  });

  function commit(next: string[]) {
    setOrder(next);
    if (next.join() !== serverOrder) {
      reorder.execute({ pageId, ids: next });
    }
  }

  function move(index: number, to: number) {
    commit(moveItem(order, index, to));
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-semibold">Blok halaman</h2>
        <Button
          type="button"
          size="sm"
          onClick={() => {
            setPickType(hasHero ? "keunggulan" : "hero");
            setPicker(true);
          }}
        >
          <Icon icon={PlusSignIcon} aria-hidden="true" />
          Tambah blok
        </Button>
      </div>
      <ol aria-label="Urutan blok" className="grid grid-cols-[minmax(0,1fr)] gap-2">
        {ordered.map((block, index) => (
          <li
            key={block.id}
            ref={(node) => {
              if (node) rows.current.set(block.id, node);
              else rows.current.delete(block.id);
            }}
            className={cn(
              "flex flex-wrap items-center gap-2 rounded-xl border bg-card p-2.5 transition-shadow sm:flex-nowrap",
              dragging === block.id && "border-primary shadow-md",
              !block.isVisible && "bg-muted/60",
            )}
          >
            <button
              type="button"
              aria-label={`Seret ${LP_BLOCK_LABEL[block.type]} untuk memindah urutan`}
              aria-keyshortcuts="ArrowUp ArrowDown"
              className="flex size-10 shrink-0 cursor-grab touch-none items-center justify-center rounded-lg text-muted-foreground hover:bg-muted active:cursor-grabbing"
              onKeyDown={(event) => {
                if (event.key === "ArrowUp" && index > 0) {
                  event.preventDefault();
                  move(index, index - 1);
                }
                if (event.key === "ArrowDown" && index < ordered.length - 1) {
                  event.preventDefault();
                  move(index, index + 1);
                }
              }}
              onPointerDown={(event) => {
                event.currentTarget.setPointerCapture(event.pointerId);
                dragStart.current = order;
                setDragging(block.id);
              }}
              onPointerMove={(event) => {
                if (dragging !== block.id) return;
                const target = order.findIndex((id) => {
                  const rect = rows.current.get(id)?.getBoundingClientRect();
                  return rect ? event.clientY < rect.top + rect.height / 2 : false;
                });
                const from = order.indexOf(block.id);
                const to = target === -1 ? order.length - 1 : target > from ? target - 1 : target;
                const next = moveItem(order, from, to);
                if (next.join() !== order.join()) setOrder(next);
              }}
              onPointerUp={() => {
                if (dragging !== block.id) return;
                setDragging(null);
                if (order.join() !== dragStart.current.join()) commit(order);
              }}
              onPointerCancel={() => {
                setDragging(null);
                setOrder(dragStart.current);
              }}
            >
              <Icon icon={DragDropVerticalIcon} className="size-5" />
            </button>
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                {LP_BLOCK_LABEL[block.type]}
                {block.isVisible ? null : <Badge variant="secondary">Disembunyikan</Badge>}
              </span>
              <span className="block truncate text-xs text-muted-foreground">{summary(block)}</span>
            </span>
            <span className="flex shrink-0 items-center justify-end max-sm:w-full sm:gap-1">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Naikkan ${LP_BLOCK_LABEL[block.type]}`}
                disabled={index === 0 || reorder.isExecuting}
                onClick={() => {
                  move(index, index - 1);
                }}
              >
                <Icon icon={ArrowUp01Icon} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Turunkan ${LP_BLOCK_LABEL[block.type]}`}
                disabled={index === ordered.length - 1 || reorder.isExecuting}
                onClick={() => {
                  move(index, index + 1);
                }}
              >
                <Icon icon={ArrowDown01Icon} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`${block.isVisible ? "Sembunyikan" : "Tampilkan"} ${LP_BLOCK_LABEL[block.type]}`}
                disabled={visibility.isExecuting}
                onClick={() => {
                  visibility.execute({ id: block.id, visible: !block.isVisible });
                }}
              >
                <Icon icon={block.isVisible ? ViewIcon : ViewOffSlashIcon} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Ubah ${LP_BLOCK_LABEL[block.type]}`}
                onClick={() => {
                  setEditing(block);
                }}
              >
                <Icon icon={PencilEdit01Icon} />
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                aria-label={`Hapus ${LP_BLOCK_LABEL[block.type]}`}
                onClick={() => {
                  setDeleting(block);
                }}
              >
                <Icon icon={Delete02Icon} />
              </Button>
            </span>
          </li>
        ))}
      </ol>

      <FormDialog
        open={picker}
        onOpenChange={setPicker}
        title="Tambah blok"
        description="Pilih jenis blok yang ditambahkan di akhir halaman."
        icon={PlusSignIcon}
      >
        <form
          noValidate
          className="grid gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            setPicker(false);
            setAdding(pickType);
          }}
        >
          <div className="grid gap-1.5">
            <Label htmlFor="jenis-blok">Jenis blok</Label>
            <Select
              value={pickType}
              onValueChange={(value) => {
                const next = LP_BLOCK_TYPES.find((type) => type === value);
                if (next) setPickType(next);
              }}
            >
              <SelectTrigger id="jenis-blok" className="h-11 w-full rounded-md px-3">
                <SelectValue />
              </SelectTrigger>
              <SelectContent position="popper">
                {LP_BLOCK_TYPES.filter((type) => type !== "hero" || !hasHero).map((type) => (
                  <SelectItem key={type} value={type} className="min-h-10">
                    {LP_BLOCK_LABEL[type]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="-mx-5 mt-1 grid grid-cols-2 gap-2.5 border-t px-5 py-3.5 sm:-mx-6 sm:flex sm:justify-end sm:px-6">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setPicker(false);
              }}
            >
              Batal
            </Button>
            <Button type="submit">Lanjut</Button>
          </div>
        </form>
      </FormDialog>

      {adding ? (
        <BlockDialog
          key={`baru-${adding}`}
          open
          onOpenChange={(open) => {
            if (!open) setAdding(null);
          }}
          pageId={pageId}
          type={adding}
          images={images}
        />
      ) : null}
      {editing ? (
        <BlockDialog
          key={editing.id}
          open
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          pageId={pageId}
          type={editing.type}
          block={editing}
          images={images}
        />
      ) : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={deleting ? `Hapus ${LP_BLOCK_LABEL[deleting.type]}?` : "Hapus blok?"}
        description="Blok hilang dari halaman. Isinya tidak bisa dikembalikan."
        confirmLabel="Hapus blok"
        busy={remove.isExecuting}
        error={remove.result.serverError}
        onConfirm={() => {
          if (deleting) remove.execute({ id: deleting.id });
        }}
        icon={Delete02Icon}
      />
    </div>
  );
}

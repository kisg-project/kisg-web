"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Delete02Icon,
  ImageUpload01Icon,
  RefreshIcon,
  Tick02Icon,
  UndoIcon,
} from "@hugeicons/core-free-icons";
import { ConfirmDialog } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { SiteplanCanvas, SiteplanLegend } from "@/components/shared/siteplan-canvas";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { UNIT_STATUSES, type UnitStatus } from "@/config/units";
import { compressImage, ImageCompressionError } from "@/lib/image";
import {
  SITEPLAN_MAX_POINTS,
  SITEPLAN_MIN_POINTS,
  type SiteplanImage,
  type SiteplanPoint,
} from "@/lib/siteplan";
import { setUnitSiteplanAction } from "../actions";

const UPLOAD_URL = "/portal/crm/siteplan/gambar";

export interface SiteplanEditorUnit {
  id: string;
  code: string;
  status: UnitStatus;
  points: readonly SiteplanPoint[] | null;
}

function SiteplanUpload({ projectId, replace }: { projectId: string; replace: boolean }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string>();
  const upload = async (file: File) => {
    setProblem(undefined);
    setBusy(true);
    try {
      const ready = await compressImage(file, "content");
      const body = new FormData();
      body.set("proyek", projectId);
      body.set("gambar", ready.file);
      const response = await fetch(UPLOAD_URL, { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok) {
        setProblem(json?.message ?? "Siteplan gagal diunggah. Coba lagi.");
        return;
      }
      toast.success(replace ? "Gambar siteplan diganti." : "Siteplan tersimpan.");
      router.refresh();
    } catch (error) {
      setProblem(
        error instanceof ImageCompressionError
          ? error.message
          : "Siteplan gagal diunggah. Periksa koneksi, lalu coba lagi.",
      );
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  };
  return (
    <div className="grid gap-1.5">
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        aria-label="Gambar siteplan"
        className="sr-only"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) void upload(file);
        }}
      />
      <Button
        type="button"
        variant={replace ? "outline" : "default"}
        disabled={busy}
        onClick={() => input.current?.click()}
      >
        <Icon icon={ImageUpload01Icon} size={16} />
        {busy ? "Mengunggah" : replace ? "Ganti gambar" : "Unggah siteplan"}
      </Button>
      {problem ? (
        <p role="alert" className="text-sm text-destructive">
          {problem}
        </p>
      ) : null}
    </div>
  );
}

export function SiteplanEditor({
  projectId,
  projectName,
  image,
  units,
}: {
  projectId: string;
  projectName: string;
  image: SiteplanImage | null;
  units: readonly SiteplanEditorUnit[];
}) {
  const router = useRouter();
  const [unitId, setUnitId] = useState("");
  const [draft, setDraft] = useState<SiteplanPoint[]>([]);
  const [confirm, setConfirm] = useState(false);
  const unit = units.find((entry) => entry.id === unitId);
  const marked = units.filter((entry) => entry.points);
  const choose = (id: string) => {
    setUnitId(id);
    setDraft([...(units.find((entry) => entry.id === id)?.points ?? [])]);
  };
  const { execute, isExecuting, result, reset } = useAction(setUnitSiteplanAction, {
    onSuccess({ input }) {
      setConfirm(false);
      toast.success(
        input.points
          ? `Kavling ${unit?.code ?? ""} tersimpan.`
          : `Tanda ${unit?.code ?? ""} dihapus.`,
      );
      const next = input.points
        ? units.find((entry) => !entry.points && entry.id !== input.unitId)
        : undefined;
      if (next) choose(next.id);
      else {
        setUnitId("");
        setDraft([]);
      }
      router.refresh();
    },
  });
  const counts = Object.fromEntries(
    UNIT_STATUSES.map((status) => [
      status,
      marked.filter((entry) => entry.status === status).length,
    ]),
  ) as Record<UnitStatus, number>;

  if (!image) {
    return (
      <section aria-labelledby="unggah-siteplan" className="grid gap-3 app-card p-4">
        <h2 id="unggah-siteplan" className="text-sm font-semibold">
          Siteplan {projectName}
        </h2>
        <p className="text-xs text-muted-foreground">
          Unggah gambar siteplan, lalu tandai kavling.
        </p>
        <div className="sm:w-fit">
          <SiteplanUpload projectId={projectId} replace={false} />
        </div>
      </section>
    );
  }

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start">
      <div className="grid gap-3">
        <SiteplanCanvas
          image={image}
          alt={`Siteplan ${projectName}`}
          shapes={marked
            .filter((entry) => entry.id !== unitId)
            .map((entry) => ({
              id: entry.id,
              label: entry.code,
              status: entry.status,
              points: entry.points ?? [],
            }))}
          draft={draft}
          onPick={
            unit && draft.length < SITEPLAN_MAX_POINTS
              ? (point) => {
                  setDraft((current) => [...current, point]);
                }
              : undefined
          }
          priority
        />
        <SiteplanLegend counts={counts} />
      </div>
      <section aria-labelledby="tandai-kavling" className="grid gap-4 app-card p-4">
        <div className="grid gap-1">
          <h2 id="tandai-kavling" className="text-sm font-semibold">
            Tandai kavling
          </h2>
          <p className="text-xs text-muted-foreground tabular-nums">
            {marked.length} dari {units.length} unit sudah ditandai.
          </p>
        </div>
        {units.length === 0 ? (
          <p className="text-xs text-muted-foreground">Tambah unit proyek ini di stok unit dulu.</p>
        ) : (
          <div className="grid gap-1.5">
            <Label htmlFor="siteplan-unit">Unit</Label>
            <Select
              value={unitId}
              onValueChange={(value) => {
                reset();
                choose(value);
              }}
            >
              <SelectTrigger id="siteplan-unit" className="w-full">
                <SelectValue placeholder="Pilih unit" />
              </SelectTrigger>
              <SelectContent>
                {units.map((entry) => (
                  <SelectItem key={entry.id} value={entry.id}>
                    {entry.points ? `${entry.code}, sudah ditandai` : entry.code}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
        {unit ? (
          <>
            <p className="text-xs text-muted-foreground tabular-nums">
              Ketuk sudut kavling {unit.code} berurutan. {draft.length} titik.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={draft.length === 0 || isExecuting}
                onClick={() => {
                  setDraft((current) => current.slice(0, -1));
                }}
              >
                <Icon icon={UndoIcon} size={16} />
                Batalkan titik
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={draft.length === 0 || isExecuting}
                onClick={() => {
                  setDraft([]);
                }}
              >
                <Icon icon={RefreshIcon} size={16} />
                Ulang
              </Button>
            </div>
            <Button
              type="button"
              disabled={draft.length < SITEPLAN_MIN_POINTS || isExecuting}
              onClick={() => {
                execute({ unitId: unit.id, points: draft.map(([x, y]) => [x, y]) });
              }}
            >
              <Icon icon={Tick02Icon} size={16} />
              {isExecuting ? "Menyimpan" : "Simpan kavling"}
            </Button>
            {result.serverError && !confirm ? (
              <p role="alert" className="text-sm text-destructive">
                {result.serverError}
              </p>
            ) : null}
            {unit.points ? (
              <ConfirmDialog
                open={confirm}
                onOpenChange={(open) => {
                  reset();
                  setConfirm(open);
                }}
                title={`Hapus tanda ${unit.code}?`}
                description="Unit ini tidak tampil lagi di siteplan."
                confirmLabel="Ya, hapus"
                busyLabel="Menghapus"
                icon={Delete02Icon}
                busy={isExecuting}
                error={result.serverError}
                onConfirm={() => {
                  execute({ unitId: unit.id, points: null });
                }}
                trigger={
                  <Button type="button" variant="danger-outline" size="sm">
                    <Icon icon={Delete02Icon} size={16} />
                    Hapus tanda
                  </Button>
                }
              />
            ) : null}
          </>
        ) : null}
        <div className="border-t border-border pt-4">
          <SiteplanUpload projectId={projectId} replace />
        </div>
      </section>
    </div>
  );
}

"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  Calendar03Icon,
  Delete02Icon,
  LeftToRightListBulletIcon,
  LockIcon,
  PercentSquareIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons";
import { Choice, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { MAX_COMPETENCIES } from "@/config/performance";
import {
  closeCycleAction,
  deleteTemplateAction,
  openCycleAction,
  saveTemplateAction,
  saveWeightAction,
} from "../actions";
import type { PerformanceBoard } from "../queries";
import { cycleSchema, templateSchema, weightSchema } from "../schemas";
import type { PerformanceCycle } from "../types";
import { semesterOf } from "../utils";

const DEFAULT_TEMPLATE = "bawaan";

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

export function OpenCycleDialog({ today, goalWeight }: { today: string; goalWeight: number }) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(() => semesterOf(today));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Periode penilaian dibuka.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(openCycleAction, { onSuccess: done });
  const field = (key: keyof typeof form, label: string, type: "text" | "date") => (
    <TextField
      label={label}
      type={type}
      value={form[key]}
      error={errors[key]}
      onChange={(event) => {
        setForm((current) => ({ ...current, [key]: event.target.value }));
      }}
    />
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          reset();
          setErrors({});
          setForm(semesterOf(today));
        }
        setOpen(next);
      }}
      title="Buka periode penilaian"
      description={`Semua karyawan aktif ikut dinilai. Bobot sasaran ${String(goalWeight)}%, kompetensi ${String(100 - goalWeight)}%.`}
      icon={Calendar03Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm">
          <Icon icon={Calendar03Icon} size={16} />
          Buka periode
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Buka periode penilaian"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = cycleSchema.safeParse(form);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute(form);
        }}
      >
        {field("name", "Nama periode", "text")}
        <div className="grid gap-4 sm:grid-cols-2">
          {field("periodStart", "Awal periode", "date")}
          {field("periodEnd", "Akhir periode", "date")}
          {field("selfDue", "Tenggat penilaian diri", "date")}
          {field("managerDue", "Tenggat penilaian atasan", "date")}
        </div>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Buka periode"
          busyLabel="Membuka"
        />
      </form>
    </FormDialog>
  );
}

export function CloseCycleDialog({ cycle, pending }: { cycle: PerformanceCycle; pending: number }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Periode penilaian ditutup.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(closeCycleAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Tutup ${cycle.name}?`}
      description={
        pending > 0
          ? `${String(pending)} penilaian belum selesai. Periode ditutup setelah semuanya selesai.`
          : "Periode baru bisa dibuka setelah periode ini ditutup."
      }
      confirmLabel="Tutup periode"
      busyLabel="Menutup"
      icon={LockIcon}
      tone="danger"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ cycleId: cycle.id });
      }}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={LockIcon} size={16} />
          Tutup periode
        </Button>
      }
    />
  );
}

export function WeightDialog({ goalWeight }: { goalWeight: number }) {
  const [open, setOpen] = useState(false);
  const [value, setValue] = useState(goalWeight);
  const [error, setError] = useState<string>();
  const done = useDone("Bobot nilai disimpan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveWeightAction, { onSuccess: done });
  const valid = Number.isFinite(value);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          reset();
          setError(undefined);
          setValue(goalWeight);
        }
        setOpen(next);
      }}
      title="Bobot nilai akhir"
      description="Berlaku untuk periode yang dibuka setelah ini."
      icon={PercentSquareIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={PercentSquareIcon} size={16} />
          Bobot nilai
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Bobot nilai akhir"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const check = weightSchema.safeParse({ goalWeight: value });
          if (!check.success) {
            setError(check.error.issues[0]?.message);
            return;
          }
          setError(undefined);
          execute({ goalWeight: value });
        }}
      >
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor="bobot-sasaran">Bobot sasaran kerja</Label>
          <NumberInput
            id="bobot-sasaran"
            suffix="%"
            value={value}
            aria-invalid={error ? true : undefined}
            onValueChange={setValue}
          />
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
        </div>
        <p role="status" className="text-sm text-muted-foreground tabular-nums">
          Bobot kompetensi {valid ? Math.max(0, 100 - value) : "-"}%
        </p>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan bobot"
        />
      </form>
    </FormDialog>
  );
}

interface CompetencyDraft {
  key: number;
  name: string;
  description: string;
}

export function TemplateDialog({ board }: { board: PerformanceBoard }) {
  const counter = useRef(0);
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(DEFAULT_TEMPLATE);
  const [drafts, setDrafts] = useState<CompetencyDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Template kompetensi disimpan.", () => {
    setOpen(false);
  });
  const removed = useDone("Template jabatan dihapus. Jabatan ini memakai template bawaan.", () => {
    setOpen(false);
  });
  const save = useAction(saveTemplateAction, { onSuccess: done });
  const remove = useAction(deleteTemplateAction, { onSuccess: removed });
  const busy = save.isExecuting || remove.isExecuting;
  const templateOf = (value: string) =>
    board.templates.find((item) =>
      value === DEFAULT_TEMPLATE ? item.positionId === null : item.positionId === value,
    );
  const fallback = templateOf(DEFAULT_TEMPLATE);
  const load = (value: string) => {
    const source = templateOf(value) ?? fallback;
    setDrafts(
      (source?.items ?? [{ name: "", description: "" }]).map((item) => {
        counter.current += 1;
        return { key: counter.current, name: item.name, description: item.description };
      }),
    );
    setErrors({});
  };
  const own = position !== DEFAULT_TEMPLATE && Boolean(templateOf(position));
  const update = (key: number, patch: Partial<CompetencyDraft>) => {
    setDrafts((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  };
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          save.reset();
          remove.reset();
          setPosition(DEFAULT_TEMPLATE);
          load(DEFAULT_TEMPLATE);
        }
        setOpen(next);
      }}
      title="Template kompetensi"
      description="Disalin ke penilaian saat periode baru dibuka."
      icon={LeftToRightListBulletIcon}
      busy={busy}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={LeftToRightListBulletIcon} size={16} />
          Template kompetensi
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Template kompetensi"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            positionId: position === DEFAULT_TEMPLATE ? null : position,
            items: drafts.map((item) => ({ name: item.name, description: item.description })),
          };
          const check = templateSchema.safeParse(input);
          if (!check.success) {
            const found: Record<string, string> = {};
            for (const issue of check.error.issues) {
              const key = issue.path.map(String).join(".") || "form";
              found[key] ??= issue.message;
            }
            setErrors(found);
            return;
          }
          setErrors({});
          save.execute(input);
        }}
      >
        <Choice
          id="template-jabatan"
          label="Jabatan"
          value={position}
          onChange={(value) => {
            setPosition(value);
            load(value);
          }}
          options={[
            { value: DEFAULT_TEMPLATE, label: "Bawaan (semua jabatan)" },
            ...board.positions.map((item) => ({
              value: item.value,
              label: board.templates.some((entry) => entry.positionId === item.value)
                ? `${item.label}, template sendiri`
                : item.label,
            })),
          ]}
        />
        {position !== DEFAULT_TEMPLATE && !own ? (
          <p className="rounded-lg bg-muted px-3 py-2 text-xs text-muted-foreground">
            Jabatan ini memakai template bawaan. Simpan untuk membuat template sendiri.
          </p>
        ) : null}
        <ol className="grid gap-3">
          {drafts.map((item, index) => {
            const number = String(index + 1);
            return (
              <li
                key={item.key}
                className="grid gap-3 rounded-lg border border-(--line-strong) p-3"
              >
                <TextField
                  label={`Kompetensi ${number}`}
                  value={item.name}
                  error={errors[`items.${String(index)}.name`]}
                  onChange={(event) => {
                    update(item.key, { name: event.target.value });
                  }}
                />
                <TextField
                  label={`Keterangan ${number} (opsional)`}
                  value={item.description}
                  error={errors[`items.${String(index)}.description`]}
                  onChange={(event) => {
                    update(item.key, { description: event.target.value });
                  }}
                />
                {drafts.length > 1 ? (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="justify-self-end"
                    onClick={() => {
                      setDrafts((list) => list.filter((entry) => entry.key !== item.key));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                    Hapus kompetensi {number}
                  </Button>
                ) : null}
              </li>
            );
          })}
        </ol>
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="justify-self-start"
          disabled={drafts.length >= MAX_COMPETENCIES}
          onClick={() => {
            counter.current += 1;
            const key = counter.current;
            setDrafts((list) => [...list, { key, name: "", description: "" }]);
          }}
        >
          <Icon icon={PlusSignIcon} size={16} />
          Tambah kompetensi
        </Button>
        {errors.items ? <p className="text-xs text-destructive">{errors.items}</p> : null}
        <ServerError message={save.result.serverError ?? remove.result.serverError} />
        {own ? (
          <Button
            type="button"
            variant="danger-outline"
            className="justify-self-start"
            disabled={busy}
            onClick={() => {
              remove.execute({ positionId: position });
            }}
          >
            <Icon icon={Delete02Icon} size={16} />
            Pakai template bawaan
          </Button>
        ) : null}
        <FormDialogFooter
          busy={busy}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan template"
        />
      </form>
    </FormDialog>
  );
}

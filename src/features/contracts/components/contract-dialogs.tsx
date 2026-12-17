"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  ArrowDown01Icon,
  ArrowUp01Icon,
  Cancel01Icon,
  Delete02Icon,
  Download04Icon,
  File01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  SentIcon,
  Settings02Icon,
  Upload04Icon,
} from "@hugeicons/core-free-icons";
import { Choice, NoteField, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  CONTRACT_MAX_CLAUSES,
  CONTRACT_PDF_MAX_BYTES,
  CONTRACT_PLACEHOLDERS,
  CONTRACT_SALARY_LABEL,
} from "@/config/contracts";
import {
  EMPLOYMENT_NEEDS_END,
  EMPLOYMENT_STATUSES,
  EMPLOYMENT_STATUS_LABEL,
  type EmploymentStatus,
} from "@/config/hr";
import {
  cancelContractAction,
  saveContractAction,
  saveContractTemplateAction,
  sealContractAction,
  submitContractAction,
} from "../actions";
import type { Contract, ContractCandidate, ContractTemplate } from "../queries";
import { contractSchema, contractTemplateSchema, sealContractSchema } from "../schemas";
import type { ContractClause, ContractDocument } from "../types";
import { unknownPlaceholders } from "../utils";

const BERKAS_PATH = "/portal/akun/berkas";
const KNOWN = CONTRACT_PLACEHOLDERS.map((item) => item.key);

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function isStatus(value: string): value is EmploymentStatus {
  return (EMPLOYMENT_STATUSES as readonly string[]).includes(value);
}

export function ContractFormDialog({
  candidates,
  contract,
  presetUserId,
}: {
  candidates: readonly ContractCandidate[];
  contract?: Contract;
  presetUserId?: string;
}) {
  const [open, setOpen] = useState(false);
  const [userId, setUserId] = useState("");
  const [status, setStatus] = useState("");
  const [positionName, setPositionName] = useState("");
  const [workLocation, setWorkLocation] = useState("");
  const [startsOn, setStartsOn] = useState("");
  const [endsOn, setEndsOn] = useState("");
  const [baseSalary, setBaseSalary] = useState(0);
  const [allowance, setAllowance] = useState(0);
  const [extraTerms, setExtraTerms] = useState("");
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone(contract ? "Kontrak diperbarui." : "Draf kontrak dibuat.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveContractAction, {
    onSuccess: done,
  });
  const choices = candidates.filter(
    (person) => !person.hasOpen || person.userId === contract?.userId,
  );
  const pick = (id: string) => {
    setUserId(id);
    const person = candidates.find((item) => item.userId === id);
    if (!person) return;
    setPositionName(person.position ?? "");
    setWorkLocation(person.location ?? "");
    setStatus(person.status);
    if (person.endsOn) {
      const next = new Date(`${person.endsOn}T00:00:00Z`);
      next.setUTCDate(next.getUTCDate() + 1);
      setStartsOn(next.toISOString().slice(0, 10));
    } else {
      setStartsOn(person.joinedOn);
    }
  };
  const needsEnd = isStatus(status) && EMPLOYMENT_NEEDS_END.includes(status);
  const salaryLabel = isStatus(status) ? CONTRACT_SALARY_LABEL[status] : "Gaji pokok per bulan";
  const showAllowance = status !== "harian" && status !== "magang";
  const name = contract ? `Ubah kontrak ${contract.number}` : "Buat kontrak kerja";
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setErrors({});
          reset();
          if (contract) {
            setUserId(contract.userId);
            setStatus(contract.employmentStatus);
            setPositionName(contract.positionName);
            setWorkLocation(contract.workLocation ?? "");
            setStartsOn(contract.startsOn);
            setEndsOn(contract.endsOn ?? "");
            setBaseSalary(contract.baseSalary);
            setAllowance(contract.allowance);
            setExtraTerms(contract.extraTerms ?? "");
            setNote(contract.note ?? "");
          } else {
            setUserId("");
            setStatus("");
            setPositionName("");
            setWorkLocation("");
            setStartsOn("");
            setEndsOn("");
            setBaseSalary(0);
            setAllowance(0);
            setExtraTerms("");
            setNote("");
            if (presetUserId) pick(presetUserId);
          }
        }
        setOpen(next);
      }}
      title={contract ? "Ubah kontrak" : "Buat kontrak kerja"}
      description="Pasal diambil dari template sesuai status kerja."
      icon={contract ? PencilEdit01Icon : PlusSignIcon}
      busy={isExecuting}
      trigger={
        contract ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm" variant={presetUserId ? "outline" : "default"}>
            <Icon icon={PlusSignIcon} size={16} />
            {presetUserId ? "Buat kontrak baru" : "Buat kontrak"}
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={name}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = {
            id: contract?.id ?? null,
            userId,
            status,
            positionName,
            workLocation,
            startsOn,
            endsOn: needsEnd || (status === "harian" && endsOn) ? endsOn || null : null,
            baseSalary,
            allowance: showAllowance ? allowance : 0,
            extraTerms,
            note,
          };
          const check = contractSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, status: check.data.status });
        }}
      >
        {contract ? (
          <p className="text-sm font-medium">{contract.fullName}</p>
        ) : (
          <Choice
            id="kontrak-karyawan"
            label="Karyawan"
            value={userId}
            onChange={pick}
            error={errors.userId}
            options={choices.map((person) => ({
              value: person.userId,
              label: `${person.name}, ${person.nip}`,
            }))}
          />
        )}
        <Choice
          id={`kontrak-status-${contract?.id ?? "baru"}`}
          label="Status kerja"
          value={status}
          onChange={setStatus}
          error={errors.status}
          options={EMPLOYMENT_STATUSES.map((value) => ({
            value,
            label: EMPLOYMENT_STATUS_LABEL[value],
          }))}
        />
        <TextField
          label="Jabatan"
          value={positionName}
          maxLength={80}
          error={errors.positionName}
          onChange={(event) => {
            setPositionName(event.target.value);
          }}
        />
        <TextField
          label="Lokasi kerja (opsional)"
          value={workLocation}
          maxLength={120}
          error={errors.workLocation}
          onChange={(event) => {
            setWorkLocation(event.target.value);
          }}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Mulai"
            type="date"
            value={startsOn}
            error={errors.startsOn}
            onChange={(event) => {
              setStartsOn(event.target.value);
            }}
          />
          {status === "tetap" || status === "" ? null : (
            <TextField
              label={needsEnd ? "Berakhir" : "Berakhir (opsional)"}
              type="date"
              min={startsOn || undefined}
              value={endsOn}
              error={errors.endsOn}
              onChange={(event) => {
                setEndsOn(event.target.value);
              }}
            />
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`kontrak-gaji-${contract?.id ?? "baru"}`}>{salaryLabel}</Label>
            <NumberInput
              id={`kontrak-gaji-${contract?.id ?? "baru"}`}
              prefix="Rp"
              value={baseSalary}
              aria-invalid={errors.baseSalary ? true : undefined}
              onValueChange={setBaseSalary}
            />
            {errors.baseSalary ? (
              <p className="text-xs text-destructive">{errors.baseSalary}</p>
            ) : null}
          </div>
          {showAllowance ? (
            <div className="flex min-w-0 flex-col gap-1.5">
              <Label htmlFor={`kontrak-tunjangan-${contract?.id ?? "baru"}`}>
                Tunjangan tetap per bulan
              </Label>
              <NumberInput
                id={`kontrak-tunjangan-${contract?.id ?? "baru"}`}
                prefix="Rp"
                value={allowance}
                aria-invalid={errors.allowance ? true : undefined}
                onValueChange={setAllowance}
              />
              {errors.allowance ? (
                <p className="text-xs text-destructive">{errors.allowance}</p>
              ) : null}
            </div>
          ) : null}
        </div>
        <NoteField
          id={`kontrak-tambahan-${contract?.id ?? "baru"}`}
          label="Ketentuan tambahan (opsional)"
          value={extraTerms}
          onChange={setExtraTerms}
          error={errors.extraTerms}
        />
        <NoteField
          id={`kontrak-catatan-${contract?.id ?? "baru"}`}
          label="Catatan internal (opsional)"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan draf"
        />
      </form>
    </FormDialog>
  );
}

export function SubmitContractButton({ contract }: { contract: Contract }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Kontrak diajukan untuk disetujui.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(submitContractAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Ajukan kontrak ${contract.number}?`}
      description="Isi kontrak terkunci sampai diputuskan."
      confirmLabel="Ajukan"
      busyLabel="Mengajukan"
      icon={SentIcon}
      tone="primary"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: contract.id });
      }}
      trigger={
        <Button type="button">
          <Icon icon={SentIcon} size={16} />
          Ajukan
        </Button>
      }
    />
  );
}

export function CancelContractDialog({ contract }: { contract: Contract }) {
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const done = useDone("Kontrak dibatalkan.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(cancelContractAction, {
    onSuccess: done,
  });
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setNote("");
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={`Batalkan kontrak ${contract.number}?`}
      description="Kontrak tidak bisa dipakai lagi. Buat kontrak baru kalau perlu."
      icon={Cancel01Icon}
      tone="danger"
      busy={isExecuting}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan
        </Button>
      }
    >
      <form
        noValidate
        aria-label={`Batalkan kontrak ${contract.number}`}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (note.trim().length < 5) {
            setErrors({ note: "Tulis alasan pembatalan minimal 5 karakter." });
            return;
          }
          setErrors({});
          execute({ id: contract.id, note });
        }}
      >
        <NoteField
          id={`batal-kontrak-${contract.id}`}
          label="Alasan pembatalan"
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Ya, batalkan"
          tone="danger"
        />
      </form>
    </FormDialog>
  );
}

export function SealContractDialog({ contract }: { contract: Contract }) {
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [serial, setSerial] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const router = useRouter();
  const { execute, isExecuting, result, reset } = useAction(sealContractAction, {
    onSuccess: ({ data }) => {
      setOpen(false);
      toast.success(
        data.status === "berlaku"
          ? `Kontrak ${contract.number} berlaku.`
          : `Kontrak ${contract.number} berlaku mulai tanggalnya.`,
      );
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const submit = async () => {
    setProblem(undefined);
    const issues: Record<string, string> = {};
    if (serial.trim().length < 5) issues.meteraiSerial = "Isi nomor seri meterai.";
    if (!file) issues.file = "Pilih PDF kontrak bermeterai.";
    else if (file.type !== "application/pdf") issues.file = "Kontrak bermeterai harus PDF.";
    else if (file.size > CONTRACT_PDF_MAX_BYTES) issues.file = "Ukuran PDF maksimal 5 MB.";
    setErrors(issues);
    if (Object.keys(issues).length > 0 || !file) return;
    setUploading(true);
    try {
      const body = new FormData();
      body.set("karyawan", contract.userId);
      body.set("file", file);
      const response = await fetch(BERKAS_PATH, { method: "POST", body });
      const json = (await response.json().catch(() => null)) as {
        ok?: boolean;
        path?: string;
        size?: number;
        message?: string;
      } | null;
      if (!response.ok || !json?.ok || !json.path || !json.size) {
        setProblem(json?.message ?? "PDF gagal diunggah. Coba lagi.");
        return;
      }
      const values = { id: contract.id, path: json.path, size: json.size, meteraiSerial: serial };
      const check = sealContractSchema.safeParse(values);
      if (!check.success) {
        setErrors(issuesByField(check.error.issues));
        return;
      }
      execute(check.data);
    } catch {
      setProblem("PDF gagal diunggah. Periksa koneksi, lalu coba lagi.");
    } finally {
      setUploading(false);
    }
  };
  const title = `Unggah kontrak ${contract.number} bermeterai`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSerial("");
          setFile(null);
          setErrors({});
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="PDF hasil pindai kontrak yang sudah ditandatangani dan diberi meterai."
      icon={Upload04Icon}
      busy={busy}
      trigger={
        <Button type="button">
          <Icon icon={Upload04Icon} size={16} />
          Unggah bermeterai
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <TextField
          label="Nomor seri meterai"
          value={serial}
          maxLength={60}
          error={errors.meteraiSerial}
          onChange={(event) => {
            setSerial(event.target.value);
          }}
        />
        <div className="grid gap-1.5">
          <input
            ref={input}
            type="file"
            accept="application/pdf"
            className="sr-only"
            tabIndex={-1}
            aria-label="File kontrak bermeterai"
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
            }}
          />
          <Button
            type="button"
            variant="outline"
            className="justify-self-start"
            onClick={() => input.current?.click()}
          >
            <Icon icon={Upload04Icon} size={16} />
            {file ? "Ganti PDF" : "Pilih PDF"}
          </Button>
          {file ? <p className="text-xs break-all text-muted-foreground">{file.name}</p> : null}
          {errors.file ? <p className="text-xs text-destructive">{errors.file}</p> : null}
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan"
        />
      </form>
    </FormDialog>
  );
}

export function ContractPdfButton({
  contract,
  verifyBase,
}: {
  contract: ContractDocument;
  verifyBase: string;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <Button
      type="button"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void import("../contract-pdf")
          .then(({ downloadContractPdf }) => downloadContractPdf(contract, verifyBase))
          .catch(() => {
            toast.error("PDF kontrak gagal dibuat. Coba lagi.");
          })
          .finally(() => {
            setBusy(false);
          });
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh PDF"}
    </Button>
  );
}

function ClauseEditor({
  index,
  clause,
  count,
  errors,
  onChange,
  onMove,
  onRemove,
}: {
  index: number;
  clause: ContractClause;
  count: number;
  errors: Record<string, string>;
  onChange: (clause: ContractClause) => void;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  const label = `Pasal ${String(index + 1)}`;
  const unknown = unknownPlaceholders(`${clause.title} ${clause.body}`, KNOWN);
  return (
    <li aria-label={label} className="grid gap-2 rounded-lg border border-(--line-strong) p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-muted-foreground">{label}</span>
        <div className="flex gap-1">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={index === 0}
            onClick={() => {
              onMove(index - 1);
            }}
          >
            <Icon icon={ArrowUp01Icon} size={16} />
            <span className="sr-only">Naikkan {label}</span>
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={index === count - 1}
            onClick={() => {
              onMove(index + 1);
            }}
          >
            <Icon icon={ArrowDown01Icon} size={16} />
            <span className="sr-only">Turunkan {label}</span>
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={count === 1} onClick={onRemove}>
            <Icon icon={Delete02Icon} size={16} />
            <span className="sr-only">Hapus {label}</span>
          </Button>
        </div>
      </div>
      <TextField
        label={`Judul ${label.toLowerCase()}`}
        value={clause.title}
        maxLength={80}
        error={errors[`clauses.${String(index)}.title`]}
        onChange={(event) => {
          onChange({ ...clause, title: event.target.value });
        }}
      />
      <div className="grid gap-1.5">
        <Label htmlFor={`pasal-isi-${String(index)}`}>Isi {label.toLowerCase()}</Label>
        <Textarea
          id={`pasal-isi-${String(index)}`}
          rows={4}
          maxLength={2000}
          value={clause.body}
          aria-invalid={errors[`clauses.${String(index)}.body`] ? true : undefined}
          onChange={(event) => {
            onChange({ ...clause, body: event.target.value });
          }}
        />
        {errors[`clauses.${String(index)}.body`] ? (
          <p className="text-xs text-destructive">{errors[`clauses.${String(index)}.body`]}</p>
        ) : null}
        {unknown.length > 0 ? (
          <p className="text-xs text-destructive">
            Isian tidak dikenal: {unknown.map((key) => `{${key}}`).join(", ")}
          </p>
        ) : null}
      </div>
    </li>
  );
}

export function ContractTemplateDialog({ templates }: { templates: readonly ContractTemplate[] }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState<EmploymentStatus>("kontrak");
  const [title, setTitle] = useState("");
  const [clauses, setClauses] = useState<ContractClause[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const router = useRouter();
  const { execute, isExecuting, result, reset } = useAction(saveContractTemplateAction, {
    onSuccess: () => {
      toast.success(`Template ${EMPLOYMENT_STATUS_LABEL[status].toLowerCase()} disimpan.`);
      router.refresh();
    },
  });
  const load = (next: EmploymentStatus) => {
    const template = templates.find((item) => item.status === next);
    setStatus(next);
    setTitle(template?.title ?? "");
    setClauses(template?.clauses.map((clause) => ({ ...clause })) ?? [{ title: "", body: "" }]);
    setErrors({});
    reset();
  };
  const unknown = clauses.some(
    (clause) => unknownPlaceholders(`${clause.title} ${clause.body}`, KNOWN).length > 0,
  );
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) load(status);
        setOpen(next);
      }}
      title="Template kontrak"
      description="Pasal untuk kontrak baru. Kontrak yang sudah diajukan tidak berubah."
      icon={Settings02Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" size="sm" variant="outline">
          <Icon icon={Settings02Icon} size={16} />
          Atur template
        </Button>
      }
    >
      <form
        noValidate
        aria-label="Template kontrak"
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { status, title, clauses };
          const check = contractTemplateSchema.safeParse(input);
          if (!check.success) {
            const found: Record<string, string> = {};
            for (const issue of check.error.issues) {
              found[issue.path.map(String).join(".") || "clauses"] ??= issue.message;
            }
            setErrors(found);
            return;
          }
          if (unknown) {
            setErrors({ clauses: "Perbaiki isian yang tidak dikenal." });
            return;
          }
          setErrors({});
          execute(check.data);
        }}
      >
        <div role="group" aria-label="Status kerja template" className="flex flex-wrap gap-2">
          {EMPLOYMENT_STATUSES.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={status === value ? "default" : "outline"}
              aria-pressed={status === value}
              onClick={() => {
                load(value);
              }}
            >
              {EMPLOYMENT_STATUS_LABEL[value]}
            </Button>
          ))}
        </div>
        <TextField
          label="Judul perjanjian"
          value={title}
          maxLength={120}
          error={errors.title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <p className="text-xs text-muted-foreground">
          Isian otomatis:{" "}
          {CONTRACT_PLACEHOLDERS.map((item) => `{${item.key}} ${item.label.toLowerCase()}`).join(
            ", ",
          )}
          .
        </p>
        <ol aria-label="Pasal template" className="grid gap-2">
          {clauses.map((clause, index) => (
            <ClauseEditor
              key={index}
              index={index}
              clause={clause}
              count={clauses.length}
              errors={errors}
              onChange={(next) => {
                setClauses((list) => list.map((item, at) => (at === index ? next : item)));
              }}
              onMove={(to) => {
                setClauses((list) => {
                  const copy = [...list];
                  const [moved] = copy.splice(index, 1);
                  if (moved) copy.splice(to, 0, moved);
                  return copy;
                });
              }}
              onRemove={() => {
                setClauses((list) => list.filter((_, at) => at !== index));
              }}
            />
          ))}
        </ol>
        {errors.clauses ? <p className="text-xs text-destructive">{errors.clauses}</p> : null}
        <Button
          type="button"
          variant="outline"
          className="justify-self-start"
          disabled={clauses.length >= CONTRACT_MAX_CLAUSES}
          onClick={() => {
            setClauses((list) => [...list, { title: "", body: "" }]);
          }}
        >
          <Icon icon={File01Icon} size={16} />
          Tambah pasal
        </Button>
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan template"
        />
      </form>
    </FormDialog>
  );
}

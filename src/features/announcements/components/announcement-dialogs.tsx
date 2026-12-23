"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import {
  CheckmarkCircle02Icon,
  Delete02Icon,
  Megaphone01Icon,
  PencilEdit01Icon,
  PlusSignIcon,
  Upload04Icon,
  UserMultipleIcon,
} from "@hugeicons/core-free-icons";
import { Choice, ServerError, issuesByField } from "@/components/shared/form-bits";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_AUDIENCE_LABEL,
  ANNOUNCEMENT_FILE_MAX_BYTES,
  ANNOUNCEMENT_FILE_PATH,
  ANNOUNCEMENT_FILE_TYPES,
  ANNOUNCEMENT_MAX_FILES,
  type AnnouncementAudience,
  type AnnouncementFileType,
} from "@/config/announcements";
import { PORTAL_ROLES, ROLE_LABELS, type AppRole } from "@/config/roles";
import { formatDateTimeWIB } from "@/lib/format";
import { compressImage } from "@/lib/image";
import {
  announcementReadersAction,
  markAnnouncementReadAction,
  saveAnnouncementAction,
  withdrawAnnouncementAction,
} from "../actions";
import { announcementSchema, type AnnouncementFileInput } from "../schemas";
import type {
  AnnouncementBoard,
  AnnouncementOption,
  AnnouncementReader,
  ManagedAnnouncement,
} from "../types";
import { fileSize, isoToWibInput } from "../utils";

const isAudience = (value: string): value is AnnouncementAudience =>
  (ANNOUNCEMENT_AUDIENCES as readonly string[]).includes(value);

const isFileType = (value: string): value is AnnouncementFileType =>
  (ANNOUNCEMENT_FILE_TYPES as readonly string[]).includes(value);

function uploadUrl(): string {
  return window.location.pathname.startsWith("/portal")
    ? ANNOUNCEMENT_FILE_PATH
    : ANNOUNCEMENT_FILE_PATH.replace(/^\/portal/, "");
}

export function fileUrl(id: string): string {
  return `${uploadUrl()}?lampiran=${id}`;
}

async function uploadFile(file: File): Promise<AnnouncementFileInput> {
  const ready =
    file.type === "application/pdf" ? file : (await compressImage(file, "document")).file;
  if (ready.size > ANNOUNCEMENT_FILE_MAX_BYTES) throw new Error("Ukuran lampiran maksimal 5 MB.");
  const body = new FormData();
  body.set("file", ready);
  const response = await fetch(uploadUrl(), { method: "POST", body });
  const json = (await response.json().catch(() => null)) as {
    ok?: boolean;
    path?: string;
    mimeType?: string;
    size?: number;
    message?: string;
  } | null;
  if (!response.ok || !json?.ok || !json.path || !json.size || !json.mimeType) {
    throw new Error(json?.message ?? "Lampiran gagal diunggah. Coba lagi.");
  }
  if (!isFileType(json.mimeType)) throw new Error("Lampiran harus foto atau PDF.");
  return { path: json.path, name: file.name.slice(0, 120), mime: json.mimeType, size: json.size };
}

function useDone(message: string, close: () => void) {
  const router = useRouter();
  return () => {
    close();
    toast.success(message);
    router.refresh();
  };
}

function CheckList<T extends string>({
  id,
  label,
  options,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  options: readonly { value: T; label: string }[];
  value: readonly T[];
  error?: string;
  onChange: (next: T[]) => void;
}) {
  return (
    <fieldset className="grid min-w-0 gap-1.5" aria-describedby={error ? `${id}-error` : undefined}>
      <legend className="mb-1 text-sm font-medium">{label}</legend>
      {options.length === 0 ? (
        <p className="text-xs text-muted-foreground">Belum ada pilihan.</p>
      ) : (
        <div className="grid max-h-56 grid-cols-[minmax(0,1fr)] gap-0.5 overflow-y-auto rounded-lg border border-(--line-strong) p-2 sm:grid-cols-2">
          {options.map((option) => {
            const checkId = `${id}-${option.value}`;
            return (
              <label
                key={option.value}
                htmlFor={checkId}
                className="flex min-h-11 min-w-0 items-center gap-3 text-[0.8125rem]"
              >
                <Checkbox
                  id={checkId}
                  checked={value.includes(option.value)}
                  onCheckedChange={(checked) => {
                    onChange(
                      checked === true
                        ? [...value, option.value]
                        : value.filter((item) => item !== option.value),
                    );
                  }}
                />
                <span className="min-w-0 truncate">{option.label}</span>
              </label>
            );
          })}
        </div>
      )}
      {error ? (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
    </fieldset>
  );
}

const ROLE_OPTIONS = PORTAL_ROLES.filter((role) => role !== "admin").map((role) => ({
  value: role,
  label: ROLE_LABELS[role],
}));

const optionsOf = (items: readonly AnnouncementOption[]) =>
  items.map((item) => ({ value: item.id, label: item.name }));

interface Pending {
  key: number;
  file: File;
}

export function AnnouncementDialog({
  board,
  item,
}: {
  board: AnnouncementBoard;
  item?: ManagedAnnouncement;
}) {
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [audience, setAudience] = useState<string>("semua");
  const [departmentIds, setDepartmentIds] = useState<string[]>([]);
  const [roles, setRoles] = useState<AppRole[]>([]);
  const [locationIds, setLocationIds] = useState<string[]>([]);
  const [mustRead, setMustRead] = useState(false);
  const [schedule, setSchedule] = useState(false);
  const [publishAt, setPublishAt] = useState("");
  const [kept, setKept] = useState<AnnouncementFileInput[]>([]);
  const [pending, setPending] = useState<Pending[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [problem, setProblem] = useState<string>();
  const [uploading, setUploading] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const counter = useRef(0);
  const router = useRouter();
  const { execute, isExecuting, result, reset } = useAction(saveAnnouncementAction, {
    onSuccess: ({ data }) => {
      setOpen(false);
      toast.success(
        item
          ? "Pengumuman disimpan."
          : data.scheduled
            ? "Pengumuman dijadwalkan."
            : "Pengumuman diterbitkan.",
      );
      router.refresh();
    },
  });
  const busy = uploading || isExecuting;
  const prefix = item ? `pengumuman-${item.id}` : "pengumuman-baru";
  const total = kept.length + pending.length;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (busy) return;
        if (next) {
          setTitle(item?.title ?? "");
          setBody(item?.body ?? "");
          setAudience(item?.audience ?? "semua");
          setDepartmentIds(item?.departmentIds ?? []);
          setRoles(item?.roles ?? []);
          setLocationIds(item?.locationIds ?? []);
          setMustRead(item?.mustRead ?? false);
          setSchedule(Boolean(item));
          setPublishAt(item ? isoToWibInput(item.publishAt) : "");
          setKept(
            (item?.files ?? []).map((file) => ({
              path: file.path,
              name: file.name,
              mime: file.mime,
              size: file.size,
            })),
          );
          setPending([]);
          setErrors({});
          setProblem(undefined);
          reset();
        }
        setOpen(next);
      }}
      title={item ? `Ubah ${item.title}` : "Buat pengumuman"}
      description="Penerima mendapat notifikasi saat pengumuman tayang."
      icon={item ? PencilEdit01Icon : Megaphone01Icon}
      busy={busy}
      trigger={
        item ? (
          <Button type="button" variant="outline">
            <Icon icon={PencilEdit01Icon} size={16} />
            Ubah
          </Button>
        ) : (
          <Button type="button" size="sm">
            <Icon icon={PlusSignIcon} size={16} />
            Buat pengumuman
          </Button>
        )
      }
    >
      <form
        noValidate
        aria-label={item ? `Ubah ${item.title}` : "Buat pengumuman"}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) return;
          const draft = {
            id: item?.id ?? null,
            title,
            body,
            audience,
            departmentIds,
            roles,
            locationIds,
            mustRead,
            publishAt: schedule ? publishAt : "",
            files: kept,
          };
          const check = announcementSchema.safeParse(draft);
          const issues: Record<string, string> = check.success
            ? {}
            : issuesByField(check.error.issues);
          if (schedule && !publishAt) issues.publishAt = "Pilih tanggal dan jam tayang.";
          if (total > ANNOUNCEMENT_MAX_FILES)
            issues.files = `Lampiran paling banyak ${String(ANNOUNCEMENT_MAX_FILES)} berkas.`;
          if (!check.success || Object.keys(issues).length > 0) {
            setErrors(issues);
            return;
          }
          setErrors({});
          setProblem(undefined);
          setUploading(true);
          void (async () => {
            try {
              const uploaded = [];
              for (const entry of pending) uploaded.push(await uploadFile(entry.file));
              execute({ ...check.data, files: [...check.data.files, ...uploaded] });
            } catch (error) {
              setProblem(error instanceof Error ? error.message : "Lampiran gagal diunggah.");
            } finally {
              setUploading(false);
            }
          })();
        }}
      >
        <TextField
          label="Judul"
          value={title}
          maxLength={120}
          error={errors.title}
          onChange={(event) => {
            setTitle(event.target.value);
          }}
        />
        <div className="flex min-w-0 flex-col gap-1.5">
          <Label htmlFor={`${prefix}-isi`}>Isi pengumuman</Label>
          <Textarea
            id={`${prefix}-isi`}
            rows={8}
            value={body}
            maxLength={5000}
            aria-invalid={errors.body ? true : undefined}
            aria-describedby={errors.body ? `${prefix}-isi-error` : undefined}
            onChange={(event) => {
              setBody(event.target.value);
            }}
          />
          {errors.body ? (
            <p id={`${prefix}-isi-error`} className="text-xs text-destructive">
              {errors.body}
            </p>
          ) : null}
        </div>
        <Choice
          id={`${prefix}-penerima`}
          label="Penerima"
          value={audience}
          options={ANNOUNCEMENT_AUDIENCES.map((value) => ({
            value,
            label: ANNOUNCEMENT_AUDIENCE_LABEL[value],
          }))}
          error={errors.audience}
          onChange={(value) => {
            if (isAudience(value)) setAudience(value);
          }}
        />
        {audience === "departemen" ? (
          <CheckList
            id={`${prefix}-departemen`}
            label="Departemen"
            options={optionsOf(board.departments)}
            value={departmentIds}
            error={errors.departmentIds}
            onChange={setDepartmentIds}
          />
        ) : null}
        {audience === "role" ? (
          <CheckList
            id={`${prefix}-role`}
            label="Role"
            options={ROLE_OPTIONS}
            value={roles}
            error={errors.roles}
            onChange={setRoles}
          />
        ) : null}
        {audience === "lokasi" ? (
          <CheckList
            id={`${prefix}-lokasi`}
            label="Lokasi kerja"
            options={optionsOf(board.locations)}
            value={locationIds}
            error={errors.locationIds}
            onChange={setLocationIds}
          />
        ) : null}
        <label
          htmlFor={`${prefix}-wajib`}
          className="flex min-h-11 items-center gap-3 text-[0.8125rem]"
        >
          <Checkbox
            id={`${prefix}-wajib`}
            checked={mustRead}
            onCheckedChange={(value) => {
              setMustRead(value === true);
            }}
          />
          Wajib dibaca, tampil di beranda sampai ditandai sudah dibaca
        </label>
        <label
          htmlFor={`${prefix}-jadwal`}
          className="flex min-h-11 items-center gap-3 text-[0.8125rem]"
        >
          <Checkbox
            id={`${prefix}-jadwal`}
            checked={schedule}
            onCheckedChange={(value) => {
              setSchedule(value === true);
            }}
          />
          Jadwalkan tayang
        </label>
        {schedule ? (
          <TextField
            label="Tayang pada (WIB)"
            type="datetime-local"
            value={publishAt}
            error={errors.publishAt}
            onChange={(event) => {
              setPublishAt(event.target.value);
            }}
          />
        ) : null}
        <div className="grid min-w-0 gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Lampiran (opsional)</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={busy || total >= ANNOUNCEMENT_MAX_FILES}
              onClick={() => input.current?.click()}
            >
              <Icon icon={Upload04Icon} size={16} />
              Pilih berkas
            </Button>
          </div>
          {total > 0 ? (
            <ul aria-label="Lampiran" className="grid gap-1.5">
              {kept.map((file) => (
                <li
                  key={file.path}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-1.5 text-[0.8125rem]"
                >
                  <span className="min-w-0 truncate">
                    {file.name} <span className="text-muted-foreground">{fileSize(file.size)}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${file.name}`}
                    onClick={() => {
                      setKept((list) => list.filter((entry) => entry.path !== file.path));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                  </Button>
                </li>
              ))}
              {pending.map((entry) => (
                <li
                  key={entry.key}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-1.5 text-[0.8125rem]"
                >
                  <span className="min-w-0 truncate">
                    {entry.file.name}{" "}
                    <span className="text-muted-foreground">{fileSize(entry.file.size)}</span>
                  </span>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Hapus ${entry.file.name}`}
                    onClick={() => {
                      setPending((list) => list.filter((item) => item.key !== entry.key));
                    }}
                  >
                    <Icon icon={Delete02Icon} size={16} />
                  </Button>
                </li>
              ))}
            </ul>
          ) : null}
          {errors.files ? <p className="text-xs text-destructive">{errors.files}</p> : null}
          <input
            ref={input}
            type="file"
            multiple
            accept="application/pdf,image/*"
            className="sr-only"
            tabIndex={-1}
            aria-label="File lampiran"
            onChange={(event) => {
              const files = [...(event.target.files ?? [])];
              event.target.value = "";
              setPending((list) => [
                ...list,
                ...files.map((file) => {
                  counter.current += 1;
                  return { key: counter.current, file };
                }),
              ]);
            }}
          />
        </div>
        <ServerError message={problem ?? result.serverError} />
        <FormDialogFooter
          busy={busy}
          busyLabel={uploading ? "Mengunggah" : "Menyimpan"}
          saveLabel={item ? "Simpan" : schedule ? "Jadwalkan" : "Terbitkan"}
          onCancel={() => {
            setOpen(false);
          }}
        />
      </form>
    </FormDialog>
  );
}

export function WithdrawAnnouncementDialog({ item }: { item: ManagedAnnouncement }) {
  const [open, setOpen] = useState(false);
  const done = useDone("Pengumuman ditarik.", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(withdrawAnnouncementAction, {
    onSuccess: done,
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        if (next) reset();
        setOpen(next);
      }}
      icon={Delete02Icon}
      tone="danger"
      title={`Tarik ${item.title}?`}
      description="Pengumuman hilang dari daftar dan beranda penerima."
      confirmLabel="Ya, tarik"
      busyLabel="Menarik"
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ id: item.id });
      }}
      trigger={
        <Button type="button" variant="danger-outline">
          <Icon icon={Delete02Icon} size={16} />
          Tarik
        </Button>
      }
    />
  );
}

export function ReadersDialog({ item }: { item: ManagedAnnouncement }) {
  const [open, setOpen] = useState(false);
  const [readers, setReaders] = useState<AnnouncementReader[] | null>(null);
  const { execute, isExecuting, result, reset } = useAction(announcementReadersAction, {
    onSuccess: ({ data }) => {
      setReaders(data.readers);
    },
  });
  const unread = (readers ?? []).filter((reader) => !reader.readAt);
  const read = (readers ?? []).filter((reader) => reader.readAt);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setReaders(null);
          reset();
          execute({ id: item.id });
        }
        setOpen(next);
      }}
      title={`Pembaca ${item.title}`}
      description={`Dibaca ${String(item.reads)} dari ${String(item.recipients)} penerima.`}
      icon={UserMultipleIcon}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={UserMultipleIcon} size={16} />
          Pembaca
        </Button>
      }
    >
      <ServerError message={result.serverError} />
      {isExecuting || !readers ? (
        <p className="text-[0.8125rem] text-muted-foreground">Memuat daftar pembaca.</p>
      ) : (
        <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
          {(
            [
              ["Belum membaca", unread],
              ["Sudah membaca", read],
            ] as const
          ).map(([label, list]) => (
            <section key={label} aria-label={label} className="grid gap-1.5">
              <h3 className="text-sm font-semibold">
                {label} <span className="tabular-nums">({list.length})</span>
              </h3>
              {list.length === 0 ? (
                <p className="text-xs text-muted-foreground">Tidak ada.</p>
              ) : (
                <ul className="grid gap-1">
                  {list.map((reader) => (
                    <li
                      key={reader.userId}
                      className="flex min-w-0 items-center justify-between gap-2 text-[0.8125rem]"
                    >
                      <span className="min-w-0 truncate">
                        {reader.fullName}
                        {reader.nip ? (
                          <span className="text-muted-foreground">, {reader.nip}</span>
                        ) : null}
                      </span>
                      {reader.readAt ? (
                        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                          {formatDateTimeWIB(reader.readAt)}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
      <div className="sticky bottom-0 -mx-5 mt-5 flex justify-end border-t border-border bg-popover px-5 py-3.5 sm:-mx-6 sm:px-6 sm:py-4">
        <Button
          type="button"
          variant="outline"
          className="h-10 flex-1 sm:min-w-28 sm:flex-none"
          onClick={() => {
            setOpen(false);
          }}
        >
          Tutup
        </Button>
      </div>
    </FormDialog>
  );
}

export function MarkReadButton({ id, title }: { id: string; title: string }) {
  const router = useRouter();
  const { execute, isExecuting } = useAction(markAnnouncementReadAction, {
    onSuccess: () => {
      toast.success("Ditandai sudah dibaca.");
      router.refresh();
    },
    onError: ({ error }) => {
      toast.error(error.serverError ?? "Tanda baca gagal disimpan. Coba lagi.");
    },
  });
  return (
    <Button
      type="button"
      size="sm"
      disabled={isExecuting}
      aria-label={`Sudah dibaca: ${title}`}
      onClick={() => {
        execute({ id });
      }}
    >
      <Icon icon={CheckmarkCircle02Icon} size={16} />
      Sudah dibaca
    </Button>
  );
}

export function MarkOnOpen({ id }: { id: string }) {
  const router = useRouter();
  const sent = useRef(false);
  const { execute } = useAction(markAnnouncementReadAction, {
    onSuccess: () => {
      router.refresh();
    },
  });
  useEffect(() => {
    if (sent.current) return;
    sent.current = true;
    execute({ id });
  }, [execute, id]);
  return null;
}

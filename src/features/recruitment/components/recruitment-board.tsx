"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useAction } from "next-safe-action/hooks";
import {
  ArrowDataTransferHorizontalIcon,
  Calendar03Icon,
  Cancel01Icon,
  Download04Icon,
  File01Icon,
  Mail01Icon,
  UserAdd01Icon,
} from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { Icon } from "@/components/shared/icon";
import { NumberInput } from "@/components/shared/number-input";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { toast } from "@/components/shared/toast";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { EMPLOYMENT_STATUSES, EMPLOYMENT_STATUS_LABEL } from "@/config/hr";
import { siteConfig } from "@/config/site";
import {
  APPLICATION_STATUSES,
  APPLICATION_STATUS_LABEL,
  INTERVIEW_MODES,
  INTERVIEW_MODE_LABEL,
  INTERVIEW_RESULT_LABEL,
  MANUAL_STAGES,
  type ApplicationStatus,
} from "@/config/recruitment";
import { InviteForm, InviteResultCard, type InviteResult } from "@/features/users/client";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay } from "@/lib/format";
import {
  cancelInterviewAction,
  moveApplicationAction,
  saveOfferAction,
  scheduleInterviewAction,
} from "../actions";
import { buildOfferLetter, offerLetterFileName, offerLetterRows } from "../offer-pdf";
import type { RecruitmentApplication, RecruitmentBoard } from "../queries";
import { interviewSchema, moveApplicationSchema, offerSchema } from "../schemas";
import { Choice, NoteField, ScoreDialog, ServerError, issuesByField, useRefresh } from "./shared";

const FINAL: readonly ApplicationStatus[] = ["diterima"];

function EmailToggle({
  id,
  checked,
  onChange,
  label,
}: {
  id: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
}) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox
        id={id}
        checked={checked}
        onCheckedChange={(value) => {
          onChange(value === true);
        }}
      />
      <Label htmlFor={id}>{label}</Label>
    </div>
  );
}

function emailToast(emailed: boolean | undefined, wanted: boolean, saved: string) {
  if (!wanted) toast.success(saved);
  else if (emailed) toast.success(`${saved} Email terkirim ke pelamar.`);
  else toast.warning(`${saved} Email belum terkirim, hubungi pelamar langsung.`);
}

function MoveDialog({ application }: { application: RecruitmentApplication }) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("");
  const [note, setNote] = useState("");
  const [sendEmail, setSendEmail] = useState(true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refresh = useRefresh("", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(moveApplicationAction, {
    onSuccess({ data }) {
      emailToast(data.emailed, sendEmail && status === "ditolak", "Tahap lamaran diubah.");
      refresh();
    },
  });
  const title = `Pindah tahap ${application.fullName}`;
  const options = MANUAL_STAGES.filter((value) => value !== application.status);
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setStatus("");
          setNote("");
          setSendEmail(true);
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Tahap Penawaran dan Diterima lewat offering letter."
      icon={ArrowDataTransferHorizontalIcon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={ArrowDataTransferHorizontalIcon} size={16} />
          Pindah tahap
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { applicationId: application.id, status, note, sendEmail };
          const check = moveApplicationSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, status: check.data.status });
        }}
      >
        <Choice
          id={`tahap-${application.id}`}
          label="Tahap baru"
          value={status}
          onChange={setStatus}
          error={errors.status}
          options={options.map((value) => ({ value, label: APPLICATION_STATUS_LABEL[value] }))}
        />
        <NoteField
          id={`tahap-catatan-${application.id}`}
          label={status === "ditolak" ? "Alasan penolakan" : "Catatan"}
          value={note}
          onChange={setNote}
          error={errors.note}
        />
        {status === "ditolak" ? (
          <EmailToggle
            id={`tahap-email-${application.id}`}
            checked={sendEmail}
            onChange={setSendEmail}
            label="Kirim email pemberitahuan ke pelamar"
          />
        ) : null}
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan tahap"
        />
      </form>
    </FormDialog>
  );
}

function InterviewDialog({
  application,
  interviewers,
  today,
}: {
  application: RecruitmentApplication;
  interviewers: RecruitmentBoard["interviewers"];
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({
    date: "",
    time: "",
    durationMinutes: 60,
    mode: "",
    location: "",
    interviewerId: "",
    sendEmail: true,
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refresh = useRefresh("", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(scheduleInterviewAction, {
    onSuccess({ data }) {
      emailToast(data.emailed, form.sendEmail, "Wawancara dijadwalkan.");
      refresh();
    },
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((current) => ({ ...current, [key]: value }));
  };
  const title = `Jadwalkan wawancara ${application.fullName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm({
            date: "",
            time: "",
            durationMinutes: 60,
            mode: "",
            location: "",
            interviewerId: "",
            sendEmail: true,
          });
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Pewawancara mendapat notifikasi."
      icon={Calendar03Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={Calendar03Icon} size={16} />
          Jadwalkan wawancara
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { applicationId: application.id, ...form };
          const check = interviewSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, mode: check.data.mode });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Tanggal"
            type="date"
            min={today}
            value={form.date}
            error={errors.date}
            onChange={(event) => {
              set("date", event.target.value);
            }}
          />
          <TextField
            label="Jam (WIB)"
            type="time"
            value={form.time}
            error={errors.time}
            onChange={(event) => {
              set("time", event.target.value);
            }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Choice
            id={`wawancara-cara-${application.id}`}
            label="Cara"
            value={form.mode}
            onChange={(value) => {
              set("mode", value);
            }}
            error={errors.mode}
            options={INTERVIEW_MODES.map((value) => ({
              value,
              label: INTERVIEW_MODE_LABEL[value],
            }))}
          />
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`wawancara-durasi-${application.id}`}>Durasi (menit)</Label>
            <NumberInput
              id={`wawancara-durasi-${application.id}`}
              value={form.durationMinutes}
              aria-invalid={errors.durationMinutes ? true : undefined}
              onValueChange={(value) => {
                set("durationMinutes", value);
              }}
            />
            {errors.durationMinutes ? (
              <p className="text-xs text-destructive">{errors.durationMinutes}</p>
            ) : null}
          </div>
        </div>
        <TextField
          label={form.mode === "online" ? "Tautan rapat" : "Tempat"}
          value={form.location}
          error={errors.location}
          onChange={(event) => {
            set("location", event.target.value);
          }}
        />
        <Choice
          id={`wawancara-pewawancara-${application.id}`}
          label="Pewawancara"
          value={form.interviewerId}
          onChange={(value) => {
            set("interviewerId", value);
          }}
          error={errors.interviewerId}
          options={interviewers.map((person) => ({ value: person.id, label: person.name }))}
        />
        <EmailToggle
          id={`wawancara-email-${application.id}`}
          checked={form.sendEmail}
          onChange={(value) => {
            set("sendEmail", value);
          }}
          label="Kirim undangan ke email pelamar"
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Jadwalkan"
        />
      </form>
    </FormDialog>
  );
}

function CancelInterviewButton({ interviewId, round }: { interviewId: string; round: number }) {
  const [open, setOpen] = useState(false);
  const { execute, isExecuting, result, reset } = useAction(cancelInterviewAction, {
    onSuccess: useRefresh("Wawancara dibatalkan.", () => {
      setOpen(false);
    }),
  });
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={(next) => {
        reset();
        setOpen(next);
      }}
      title={`Batalkan wawancara tahap ${String(round)}?`}
      description="Kabari pelamar dan pewawancara kalau jadwal batal."
      confirmLabel="Ya, batalkan"
      busyLabel="Membatalkan"
      icon={Cancel01Icon}
      busy={isExecuting}
      error={result.serverError}
      onConfirm={() => {
        execute({ interviewId });
      }}
      trigger={
        <Button type="button" size="sm" variant="ghost">
          <Icon icon={Cancel01Icon} size={16} />
          Batalkan<span className="sr-only"> wawancara tahap {round}</span>
        </Button>
      }
    />
  );
}

function OfferDialog({
  application,
  today,
}: {
  application: RecruitmentApplication;
  today: string;
}) {
  const current = application.offer;
  const initial = () => ({
    positionTitle: current?.positionTitle ?? application.careerTitle,
    department: current?.department ?? "",
    employmentStatus: current?.employmentStatus ?? "",
    startOn: current?.startOn ?? "",
    endsOn: current?.endsOn ?? "",
    monthlySalary: current?.monthlySalary ?? Number.NaN,
    validUntil: current?.validUntil ?? "",
    notes: current?.notes ?? "",
    sendEmail: true,
  });
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(initial);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const refresh = useRefresh("", () => {
    setOpen(false);
  });
  const { execute, isExecuting, result, reset } = useAction(saveOfferAction, {
    onSuccess({ data }) {
      emailToast(data.emailed, form.sendEmail, `Offering letter ${data.number} disimpan.`);
      refresh();
    },
  });
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => {
    setForm((state) => ({ ...state, [key]: value }));
  };
  const title = current
    ? `Ubah offering letter ${application.fullName}`
    : `Buat offering letter ${application.fullName}`;
  return (
    <FormDialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setForm(initial());
          setErrors({});
          reset();
        }
        setOpen(next);
      }}
      title={title}
      description="Pelamar pindah ke tahap Penawaran."
      icon={File01Icon}
      busy={isExecuting}
      trigger={
        <Button type="button" variant="outline">
          <Icon icon={File01Icon} size={16} />
          {current ? "Ubah offering letter" : "Buat offering letter"}
        </Button>
      }
    >
      <form
        noValidate
        aria-label={title}
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          const input = { applicationId: application.id, ...form };
          const check = offerSchema.safeParse(input);
          if (!check.success) {
            setErrors(issuesByField(check.error.issues));
            return;
          }
          setErrors({});
          execute({ ...input, employmentStatus: check.data.employmentStatus });
        }}
      >
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Jabatan"
            value={form.positionTitle}
            error={errors.positionTitle}
            onChange={(event) => {
              set("positionTitle", event.target.value);
            }}
          />
          <TextField
            label="Departemen (opsional)"
            value={form.department}
            error={errors.department}
            onChange={(event) => {
              set("department", event.target.value);
            }}
          />
        </div>
        <Choice
          id={`tawaran-status-${application.id}`}
          label="Status kerja"
          value={form.employmentStatus}
          onChange={(value) => {
            set("employmentStatus", value);
          }}
          error={errors.employmentStatus}
          options={EMPLOYMENT_STATUSES.map((value) => ({
            value,
            label: EMPLOYMENT_STATUS_LABEL[value],
          }))}
        />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            label="Mulai kerja"
            type="date"
            value={form.startOn}
            error={errors.startOn}
            onChange={(event) => {
              set("startOn", event.target.value);
            }}
          />
          <TextField
            label="Tanggal berakhir"
            type="date"
            value={form.endsOn}
            error={errors.endsOn}
            onChange={(event) => {
              set("endsOn", event.target.value);
            }}
          />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex min-w-0 flex-col gap-1.5">
            <Label htmlFor={`tawaran-gaji-${application.id}`}>Gaji pokok per bulan</Label>
            <NumberInput
              id={`tawaran-gaji-${application.id}`}
              prefix="Rp"
              value={form.monthlySalary}
              aria-invalid={errors.monthlySalary ? true : undefined}
              onValueChange={(value) => {
                set("monthlySalary", value);
              }}
            />
            {errors.monthlySalary ? (
              <p className="text-xs text-destructive">{errors.monthlySalary}</p>
            ) : null}
          </div>
          <TextField
            label="Batas jawaban"
            type="date"
            min={today}
            value={form.validUntil}
            error={errors.validUntil}
            onChange={(event) => {
              set("validUntil", event.target.value);
            }}
          />
        </div>
        <NoteField
          id={`tawaran-catatan-${application.id}`}
          label="Catatan di surat (opsional)"
          value={form.notes}
          onChange={(value) => {
            set("notes", value);
          }}
          error={errors.notes}
        />
        <EmailToggle
          id={`tawaran-email-${application.id}`}
          checked={form.sendEmail}
          onChange={(value) => {
            set("sendEmail", value);
          }}
          label="Kirim offering letter ke email pelamar"
        />
        <ServerError message={result.serverError} />
        <FormDialogFooter
          busy={isExecuting}
          onCancel={() => {
            setOpen(false);
          }}
          saveLabel="Simpan offering letter"
        />
      </form>
    </FormDialog>
  );
}

function DownloadOfferButton({ application }: { application: RecruitmentApplication }) {
  const [busy, setBusy] = useState(false);
  const offer = application.offer;
  if (!offer) return null;
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={busy}
      onClick={() => {
        setBusy(true);
        void (async () => {
          try {
            const logo = await fetch(siteConfig.logo.src)
              .then((response) => response.blob())
              .then(
                (blob) =>
                  new Promise<string | null>((resolve) => {
                    const reader = new FileReader();
                    reader.onload = () => {
                      resolve(typeof reader.result === "string" ? reader.result : null);
                    };
                    reader.onerror = () => {
                      resolve(null);
                    };
                    reader.readAsDataURL(blob);
                  }),
              )
              .catch(() => null);
            const bytes = await buildOfferLetter(
              { ...offer, candidateName: application.fullName, issuedAt: offer.createdAt },
              logo,
            );
            const url = URL.createObjectURL(new Blob([bytes], { type: "application/pdf" }));
            const link = document.createElement("a");
            link.href = url;
            link.download = offerLetterFileName(offer.number);
            link.click();
            URL.revokeObjectURL(url);
          } catch {
            toast.error("Offering letter gagal dibuat. Coba lagi.");
          } finally {
            setBusy(false);
          }
        })();
      }}
    >
      <Icon icon={Download04Icon} size={16} />
      {busy ? "Membuat PDF" : "Unduh offering letter"}
    </Button>
  );
}

function HireDialog({
  application,
  onHired,
}: {
  application: RecruitmentApplication;
  onHired: (invited: InviteResult) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <FormDialog
      open={open}
      onOpenChange={setOpen}
      title={`Jadikan karyawan ${application.fullName}`}
      description="Akun dibuat dan undangan aktivasi dikirim ke email pelamar."
      icon={UserAdd01Icon}
      trigger={
        <Button type="button">
          <Icon icon={UserAdd01Icon} size={16} />
          Jadikan karyawan
        </Button>
      }
    >
      <InviteForm
        allowOwner={false}
        defaults={{ fullName: application.fullName, email: application.email }}
        jobApplicationId={application.id}
        onCancel={() => {
          setOpen(false);
        }}
        onInvited={(invited) => {
          setOpen(false);
          onHired(invited);
        }}
      />
    </FormDialog>
  );
}

function Block({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-2">
      <h3 className="text-sm font-semibold">{title}</h3>
      {children}
    </section>
  );
}

function ApplicationDetail({ application }: { application: RecruitmentApplication }) {
  const active = application.interviews.filter((item) => !item.cancelled);
  return (
    <>
      <dl className="grid gap-2 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-xs text-muted-foreground">Lowongan</dt>
          <dd className="font-medium">{application.careerTitle}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Masuk</dt>
          <dd className="font-medium">{formatDateWIB(application.createdAt)}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">Email</dt>
          <dd className="font-medium break-all">{application.email}</dd>
        </div>
        <div>
          <dt className="text-xs text-muted-foreground">HP</dt>
          <dd className="font-medium tabular-nums">{formatPhoneDisplay(application.phone)}</dd>
        </div>
      </dl>
      {application.coverNote ? (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm whitespace-pre-line">
          {application.coverNote}
        </p>
      ) : null}
      <div>
        <Button asChild size="sm" variant="outline">
          <a href={`/portal/rekrutmen/cv?lamaran=${application.id}`} target="_blank" rel="noopener">
            <Icon icon={File01Icon} size={16} />
            Buka CV
          </a>
        </Button>
      </div>

      <Block title="Wawancara">
        {active.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada jadwal wawancara.</p>
        ) : (
          <ul aria-label={`Wawancara ${application.fullName}`} className="grid gap-2">
            {active.map((item) => (
              <li
                key={item.id}
                aria-label={`Tahap ${String(item.round)}`}
                className="grid gap-1 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold">
                    Tahap {item.round}, {formatDateTimeWIB(item.scheduledAt)} WIB
                  </span>
                  {item.result ? (
                    <Badge variant={item.result === "lolos" ? "secondary" : "outline"}>
                      {INTERVIEW_RESULT_LABEL[item.result]}, nilai {item.score}
                    </Badge>
                  ) : (
                    <Badge variant="outline">Belum dinilai</Badge>
                  )}
                </div>
                <span className="text-muted-foreground">
                  {INTERVIEW_MODE_LABEL[item.mode]}, {item.location}. Pewawancara{" "}
                  {item.interviewerName}.
                </span>
                {item.notes ? <span className="whitespace-pre-line">{item.notes}</span> : null}
                <div className="flex flex-wrap gap-2">
                  <ScoreDialog
                    interviewId={item.id}
                    candidateName={application.fullName}
                    round={item.round}
                    current={item}
                  />
                  {item.score === null ? (
                    <CancelInterviewButton interviewId={item.id} round={item.round} />
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Block>

      {application.offer ? (
        <Block title={`Offering letter ${application.offer.number}`}>
          <dl className="grid gap-1 text-sm">
            {offerLetterRows({
              ...application.offer,
              candidateName: application.fullName,
              issuedAt: application.offer.createdAt,
            }).map(([label, value]) => (
              <div key={label} className="flex justify-between gap-3">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="text-right font-medium tabular-nums">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Icon icon={Mail01Icon} size={14} />
            {application.offer.sentAt
              ? `Terkirim ${formatDateTimeWIB(application.offer.sentAt)} WIB`
              : "Belum dikirim ke email pelamar"}
            {`, berlaku sampai ${formatDateWIB(application.offer.validUntil)}`}
          </p>
          <div>
            <DownloadOfferButton application={application} />
          </div>
        </Block>
      ) : null}

      <Block title="Riwayat tahap">
        <ol aria-label={`Riwayat ${application.fullName}`} className="grid gap-1.5 text-sm">
          <li className="text-muted-foreground">
            {formatDateTimeWIB(application.createdAt)} WIB, lamaran masuk dari website
          </li>
          {application.events.map((event) => (
            <li key={event.id}>
              <span className="text-muted-foreground">
                {formatDateTimeWIB(event.createdAt)} WIB,{" "}
              </span>
              {APPLICATION_STATUS_LABEL[event.toStatus]}
              {event.actorName ? ` oleh ${event.actorName}` : ""}
              {event.note ? `. ${event.note}` : ""}
              {event.emailed ? ". Email terkirim." : ""}
            </li>
          ))}
        </ol>
      </Block>
    </>
  );
}

export function RecruitmentBoardView({
  board,
  canHire,
  today,
}: {
  board: RecruitmentBoard;
  canHire: boolean;
  today: string;
}) {
  const [career, setCareer] = useState("semua");
  const [stage, setStage] = useState<ApplicationStatus>("baru");
  const [hired, setHired] = useState<InviteResult | null>(null);
  const scoped = useMemo(
    () =>
      career === "semua"
        ? board.applications
        : board.applications.filter((item) => item.careerId === career),
    [board.applications, career],
  );
  const countOf = (value: ApplicationStatus) =>
    scoped.filter((item) => item.status === value).length;
  const visible = scoped.filter((item) => item.status === stage);
  return (
    <div className="grid gap-4">
      <FormDialog
        open={hired !== null}
        onOpenChange={(next) => {
          if (!next) setHired(null);
        }}
        title="Pelamar menjadi karyawan"
        description="Akun dibuat dengan status kerja dari offering letter."
        icon={UserAdd01Icon}
      >
        {hired ? (
          <InviteResultCard
            invited={hired}
            onClose={() => {
              setHired(null);
            }}
          />
        ) : null}
      </FormDialog>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,18rem)_1fr] sm:items-end">
        <Choice
          id="rekrutmen-lowongan"
          label="Lowongan"
          value={career}
          onChange={setCareer}
          options={[
            { value: "semua", label: "Semua lowongan" },
            ...board.careers.map((item) => ({ value: item.id, label: item.title })),
          ]}
        />
        <div role="group" aria-label="Tahap" className="flex flex-wrap gap-2">
          {APPLICATION_STATUSES.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={stage === value ? "default" : "outline"}
              aria-pressed={stage === value}
              onClick={() => {
                setStage(value);
              }}
            >
              {APPLICATION_STATUS_LABEL[value]}
              <span className="tabular-nums">{countOf(value)}</span>
            </Button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={`Tidak ada lamaran di tahap ${APPLICATION_STATUS_LABEL[stage]}.`}
          description="Lamaran dari halaman karir website masuk ke tahap Baru."
        />
      ) : (
        <ul
          aria-label={`Lamaran ${APPLICATION_STATUS_LABEL[stage]}`}
          className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((application) => (
            <DetailCard
              key={application.id}
              itemLabel={application.fullName}
              title={application.fullName}
              meta={`${application.careerTitle}, ${formatDateWIB(application.createdAt)}`}
              status={
                <Badge variant="outline">{APPLICATION_STATUS_LABEL[application.status]}</Badge>
              }
              dialogTitle={application.fullName}
              dialogDescription={`${application.careerTitle}, tahap ${APPLICATION_STATUS_LABEL[application.status]}`}
              dialogIcon={File01Icon}
              actions={
                FINAL.includes(application.status) ? null : (
                  <>
                    <MoveDialog application={application} />
                    {application.status === "ditolak" ? null : (
                      <>
                        <InterviewDialog
                          application={application}
                          interviewers={board.interviewers}
                          today={today}
                        />
                        <OfferDialog application={application} today={today} />
                      </>
                    )}
                    {canHire && application.status === "penawaran" && application.offer ? (
                      <HireDialog application={application} onHired={setHired} />
                    ) : null}
                  </>
                )
              }
            >
              <ApplicationDetail application={application} />
            </DetailCard>
          ))}
        </ul>
      )}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAction } from "next-safe-action/hooks";
import { Avatar } from "@/components/shared/avatar";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Button } from "@/components/ui/button";
import { ConfirmDialog, FormDialog, FormDialogFooter } from "@/components/shared/form-dialog";
import { ResetFingerprintButton } from "@/features/approvals";
import { ResetFaceButton } from "@/features/attendance/client";
import { isExternalRole, isInvitableRole, ROLE_LABELS, type AppRole } from "@/config/roles";
import { formatDateWIB } from "@/lib/format";
import {
  cancelInviteAction,
  resendInviteAction,
  setUserActiveAction,
  setUserRolesAction,
} from "../actions/users";
import type { AccountStatus, PortalAccount } from "../queries/list";
import { manageProblem } from "../utils/rules";
import { InviteResultCard } from "./invite-form";
import { RolePicker, type RoleSelection } from "./role-picker";
import {
  MailRemove01Icon,
  MailSend01Icon,
  ProfileIcon,
  PencilEdit01Icon,
  SecurityCheckIcon,
  UserCheck01Icon,
  UserRemove01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { cn } from "@/lib/utils";

const STATUS: Record<AccountStatus, { label: string; tone: string; dot: string }> = {
  aktif: {
    label: "Aktif",
    tone: "bg-success-50 text-success-800 dark:bg-success-950 dark:text-success-200",
    dot: "bg-success-600",
  },
  menunggu_aktivasi: {
    label: "Menunggu aktivasi",
    tone: "bg-warning-50 text-warning-800 dark:bg-warning-950 dark:text-warning-200",
    dot: "bg-warning-500",
  },
  nonaktif: {
    label: "Nonaktif",
    tone: "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
    dot: "bg-neutral-500",
  },
};

export function AccountList({
  accounts,
  actor,
  certificateIssues = {},
}: {
  accounts: readonly PortalAccount[];
  actor: { id: string; roles: AppRole[] };
  certificateIssues?: Readonly<Record<string, number>>;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<PortalAccount | null>(null);
  const [confirming, setConfirming] = useState<{
    kind: "nonaktifkan" | "batalkan";
    account: PortalAccount;
  } | null>(null);
  const onSuccess = () => {
    setConfirming(null);
    router.refresh();
  };
  const activeAction = useAction(setUserActiveAction, { onSuccess });
  const resendAction = useAction(resendInviteAction, { onSuccess });
  const cancelAction = useAction(cancelInviteAction, { onSuccess });
  const error =
    activeAction.result.serverError ??
    resendAction.result.serverError ??
    cancelAction.result.serverError;
  const busy = activeAction.isExecuting || resendAction.isExecuting || cancelAction.isExecuting;

  const [target, setTarget] = useState<string | null>(null);

  return (
    <div className="grid gap-3">
      <ul
        aria-label="Daftar karyawan"
        className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
      >
        {accounts.map((account) => {
          const name = account.fullName || account.email;
          const locked =
            manageProblem({
              actorId: actor.id,
              actorRoles: actor.roles,
              targetId: account.id,
              targetRoles: account.roles,
            }) !== null;
          const pending = account.status === "menunggu_aktivasi";
          const status = STATUS[account.status];
          const primary = account.roles[0];
          const self = account.id === actor.id;
          const chip = (
            <span
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                status.tone,
              )}
            >
              <span aria-hidden="true" className={cn("size-1.5 rounded-full", status.dot)} />
              {status.label}
            </span>
          );
          const issues = certificateIssues[account.id] ?? 0;
          return (
            <DetailCard
              key={account.id}
              itemLabel={name}
              title={`${account.fullName || "Tanpa nama"}${self ? " (Anda)" : ""}`}
              meta={
                primary
                  ? `${ROLE_LABELS[primary]}${account.roles.length > 1 ? `, +${String(account.roles.length - 1)} role` : ""}`
                  : account.email
              }
              leading={<Avatar src={account.avatarUrl} name={name} className="size-9" />}
              status={
                issues > 0 ? (
                  <span className="flex flex-wrap justify-end gap-1">
                    {chip}
                    <span className="inline-flex items-center rounded-full bg-danger-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-danger-700 dark:bg-danger-950 dark:text-danger-200">
                      Sertifikat kurang
                    </span>
                  </span>
                ) : (
                  chip
                )
              }
              dialogTitle={name}
              dialogDescription={account.email}
              dialogIcon={UserCheck01Icon}
            >
              {target === account.id && error ? (
                <p role="alert" className="text-sm text-destructive">
                  {error}
                </p>
              ) : null}
              {target === account.id && resendAction.result.data ? (
                <InviteResultCard invited={resendAction.result.data} />
              ) : null}
              <DetailRows
                rows={[
                  ["Email", account.email],
                  ["Status", status.label],
                  [
                    pending ? "Diundang" : "Bergabung",
                    formatDateWIB(
                      pending && account.invitedAt ? account.invitedAt : account.createdAt,
                    ),
                  ],
                ]}
              />
              <DetailSection title="Role">
                <ul aria-label={`Role ${name}`} className="flex flex-wrap gap-1.5">
                  {account.roles.map((role, index) => (
                    <li
                      key={role}
                      className={cn(
                        "rounded-md px-2 py-0.5 text-xs font-medium",
                        index === 0
                          ? "bg-primary-100 text-primary-800 dark:bg-primary-900 dark:text-primary-100"
                          : "bg-neutral-100 text-neutral-700 dark:bg-neutral-800 dark:text-neutral-200",
                      )}
                    >
                      {ROLE_LABELS[role]}
                      {index === 0 && account.roles.length > 1 ? " (utama)" : ""}
                    </li>
                  ))}
                </ul>
              </DetailSection>
              <DetailSection title="Aksi">
                <div className="flex flex-wrap gap-2">
                  {account.roles.some((role) => !isExternalRole(role)) ? (
                    <Button asChild size="sm" variant="outline">
                      <Link href={`/portal/owner/karyawan/${account.id}`}>
                        <Icon icon={ProfileIcon} size={16} />
                        Data karyawan
                      </Link>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={locked || busy}
                    onClick={() => {
                      setTarget(account.id);
                      setEditing(account);
                    }}
                  >
                    <Icon icon={PencilEdit01Icon} size={16} />
                    Ubah role
                  </Button>
                  {!pending && account.hasFingerprint && !locked ? (
                    <ResetFingerprintButton userId={account.id} name={name} />
                  ) : null}
                  {!pending && account.hasFace && !locked ? (
                    <ResetFaceButton userId={account.id} name={name} />
                  ) : null}
                  {pending ? (
                    <>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        disabled={locked || busy}
                        onClick={() => {
                          setTarget(account.id);
                          resendAction.execute({ userId: account.id });
                        }}
                      >
                        <Icon icon={MailSend01Icon} size={16} />
                        Kirim ulang undangan
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="danger-outline"
                        disabled={locked || busy}
                        onClick={() => {
                          setTarget(account.id);
                          setConfirming({ kind: "batalkan", account });
                        }}
                      >
                        <Icon icon={MailRemove01Icon} size={16} />
                        Batalkan undangan
                      </Button>
                    </>
                  ) : account.isActive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="danger-outline"
                      disabled={locked || busy}
                      onClick={() => {
                        setTarget(account.id);
                        setConfirming({ kind: "nonaktifkan", account });
                      }}
                    >
                      <Icon icon={UserRemove01Icon} size={16} />
                      Nonaktifkan
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={locked || busy}
                      onClick={() => {
                        setTarget(account.id);
                        activeAction.execute({ userId: account.id, active: true });
                      }}
                    >
                      <Icon icon={UserCheck01Icon} size={16} />
                      Aktifkan
                    </Button>
                  )}
                </div>
              </DetailSection>
            </DetailCard>
          );
        })}
      </ul>{" "}
      {confirming ? (
        <ConfirmDialog
          open
          onOpenChange={(open) => {
            if (!open) setConfirming(null);
          }}
          title={
            confirming.kind === "nonaktifkan"
              ? `Nonaktifkan akun ${confirming.account.fullName || confirming.account.email}?`
              : `Batalkan undangan ${confirming.account.fullName || confirming.account.email}?`
          }
          description={
            confirming.kind === "nonaktifkan"
              ? "Akun langsung keluar dari semua perangkat dan tidak bisa masuk sampai diaktifkan lagi."
              : "Tautan aktivasi tidak berlaku lagi dan akun dihapus dari daftar."
          }
          confirmLabel={confirming.kind === "nonaktifkan" ? "Ya, nonaktifkan" : "Ya, batalkan"}
          icon={confirming.kind === "nonaktifkan" ? UserRemove01Icon : MailRemove01Icon}
          busy={busy}
          error={error}
          onConfirm={() => {
            if (confirming.kind === "nonaktifkan") {
              activeAction.execute({ userId: confirming.account.id, active: false });
            } else {
              cancelAction.execute({ userId: confirming.account.id });
            }
          }}
        />
      ) : null}
      {editing ? (
        <EditRolesDialog
          account={editing}
          allowOwner={actor.roles.includes("owner")}
          onClose={() => {
            setEditing(null);
          }}
          onSaved={() => {
            setEditing(null);
            router.refresh();
          }}
        />
      ) : null}
    </div>
  );
}

function EditRolesDialog({
  account,
  allowOwner,
  onClose,
  onSaved,
}: {
  account: PortalAccount;
  allowOwner: boolean;
  onClose: () => void;
  onSaved: () => void;
}) {
  const current = account.roles.filter(isInvitableRole);
  const [value, setValue] = useState<RoleSelection>({
    roles: current,
    primaryRole: current[0] ?? "marketing",
  });
  const action = useAction(setUserRolesAction, { onSuccess: onSaved });
  const name = account.fullName || account.email;

  return (
    <FormDialog
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={`Ubah role ${name}`}
      description="Hak akses adalah gabungan semua role yang dipilih. Perubahan berlaku saat itu juga."
      busy={action.isExecuting}
      icon={SecurityCheckIcon}
    >
      <form
        noValidate
        className="grid gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (value.roles.length > 0) action.execute({ userId: account.id, ...value });
        }}
      >
        <RolePicker
          idPrefix="ubah"
          allowOwner={allowOwner}
          disabled={action.isExecuting}
          value={value}
          onChange={setValue}
          rolesError={value.roles.length === 0 ? "Pilih minimal satu role." : undefined}
        />
        {action.result.serverError ? (
          <p role="alert" className="text-sm text-destructive">
            {action.result.serverError}
          </p>
        ) : null}
        <FormDialogFooter
          busy={action.isExecuting}
          disabled={value.roles.length === 0}
          saveLabel="Simpan role"
          onCancel={onClose}
        />
      </form>
    </FormDialog>
  );
}

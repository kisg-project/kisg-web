"use client";

import { useState } from "react";
import { Certificate01Icon, Briefcase01Icon } from "@hugeicons/core-free-icons";
import { DetailCard } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
import { EmptyState } from "@/components/shared/state-message";
import { TextField } from "@/components/shared/text-field";
import { Button } from "@/components/ui/button";
import {
  CERTIFICATE_STATUS_LABEL,
  CERTIFICATE_STATUS_TONE,
  needsAttention,
} from "@/config/certificates";
import { formatDateWIB } from "@/lib/format";
import type { CertificateBoard, ComplianceEmployee } from "../types";
import { attentionCount, validityLabel, worstStatus } from "../utils";
import {
  CertificateTypeDialog,
  PositionCertificatesDialog,
  RemoveCertificateTypeDialog,
} from "./certificate-dialogs";

const VIEWS = {
  kepatuhan: "Kepatuhan",
  jenis: "Jenis sertifikat",
  jabatan: "Wajib per jabatan",
} as const;
type View = keyof typeof VIEWS;

function StatusChip({ status }: { status: ComplianceEmployee["items"][number]["status"] }) {
  return (
    <span
      className={`shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold ${CERTIFICATE_STATUS_TONE[status]}`}
    >
      {CERTIFICATE_STATUS_LABEL[status]}
    </span>
  );
}

function ComplianceList({
  employees,
  focusUserId,
}: {
  employees: readonly ComplianceEmployee[];
  focusUserId: string | null;
}) {
  const [onlyAttention, setOnlyAttention] = useState(true);
  const [query, setQuery] = useState(
    focusUserId ? (employees.find((item) => item.userId === focusUserId)?.fullName ?? "") : "",
  );
  const needle = query.trim().toLowerCase();
  const scoped = employees.filter(
    (item) =>
      !needle ||
      item.fullName.toLowerCase().includes(needle) ||
      item.nip.toLowerCase().includes(needle),
  );
  const flagged = scoped.filter((item) => attentionCount(item) > 0);
  const visible = onlyAttention ? flagged : scoped;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="w-full sm:max-w-xs">
          <TextField
            label="Cari karyawan atau NIP"
            type="search"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
            }}
          />
        </div>
        <div role="group" aria-label="Saring kepatuhan" className="flex flex-wrap gap-2">
          {[true, false].map((value) => (
            <Button
              key={String(value)}
              type="button"
              size="sm"
              variant={onlyAttention === value ? "default" : "outline"}
              aria-pressed={onlyAttention === value}
              onClick={() => {
                setOnlyAttention(value);
              }}
            >
              {value ? "Perlu tindakan" : "Semua"}
              <span className="tabular-nums">{value ? flagged.length : scoped.length}</span>
            </Button>
          ))}
        </div>
      </div>
      {visible.length === 0 ? (
        <EmptyState
          title={onlyAttention ? "Semua sertifikat wajib lengkap." : "Belum ada sertifikat wajib."}
          description={
            onlyAttention
              ? "Karyawan dengan sertifikat kurang atau habis tampil di sini."
              : "Atur sertifikat wajib di tab Wajib per jabatan."
          }
        />
      ) : (
        <ul
          aria-label="Kepatuhan sertifikat"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {visible.map((employee) => {
            const count = attentionCount(employee);
            return (
              <DetailCard
                key={employee.userId}
                itemLabel={`Sertifikat ${employee.fullName}`}
                title={employee.fullName}
                meta={
                  count > 0
                    ? `${String(count)} dari ${String(employee.items.length)} perlu tindakan`
                    : `${String(employee.items.length)} sertifikat lengkap`
                }
                defaultOpen={employee.userId === focusUserId}
                leading={
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                    <Icon icon={Certificate01Icon} size={20} />
                  </span>
                }
                status={<StatusChip status={worstStatus(employee)} />}
                dialogTitle={`Sertifikat ${employee.fullName}`}
                dialogDescription={
                  employee.nip ? `NIP ${employee.nip}` : "Sertifikat wajib jabatan"
                }
                dialogIcon={Certificate01Icon}
              >
                <ul
                  aria-label={`Sertifikat wajib ${employee.fullName}`}
                  className="grid grid-cols-[minmax(0,1fr)] gap-2"
                >
                  {employee.items.map((item) => (
                    <li
                      key={item.typeId}
                      className="flex items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[0.8125rem] font-medium">{item.typeName}</p>
                        <p className="text-xs text-muted-foreground">
                          {item.expiresOn
                            ? `Berlaku sampai ${formatDateWIB(item.expiresOn)}`
                            : needsAttention(item.status)
                              ? "Belum diunggah"
                              : "Tanpa masa berlaku"}
                        </p>
                      </div>
                      <StatusChip status={item.status} />
                    </li>
                  ))}
                </ul>
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function TypeList({ board }: { board: CertificateBoard }) {
  const titles = new Map(board.positions.map((item) => [item.id, item.title]));
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      <div className="flex justify-end">
        <CertificateTypeDialog />
      </div>
      {board.types.length === 0 ? (
        <EmptyState
          title="Belum ada jenis sertifikat."
          description="Tambahkan dari tombol Tambah sertifikat."
        />
      ) : (
        <ul
          aria-label="Jenis sertifikat"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
        >
          {board.types.map((type) => {
            const required = type.positionIds.flatMap((id) => titles.get(id) ?? []);
            return (
              <DetailCard
                key={type.id}
                itemLabel={`Jenis sertifikat ${type.name}`}
                title={type.name}
                meta={[type.issuer, validityLabel(type.validMonths)].filter(Boolean).join(", ")}
                leading={
                  <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
                    <Icon icon={Certificate01Icon} size={20} />
                  </span>
                }
                dialogTitle={type.name}
                dialogDescription={validityLabel(type.validMonths)}
                dialogIcon={Certificate01Icon}
                actions={
                  <>
                    <RemoveCertificateTypeDialog type={type} />
                    <CertificateTypeDialog type={type} />
                  </>
                }
              >
                <dl className="grid gap-2.5 text-[0.8125rem]">
                  <div className="grid gap-0.5">
                    <dt className="text-[0.6875rem] font-medium text-muted-foreground">Penerbit</dt>
                    <dd>{type.issuer ?? "Belum diisi"}</dd>
                  </div>
                  <div className="grid gap-0.5">
                    <dt className="text-[0.6875rem] font-medium text-muted-foreground">
                      Wajib untuk jabatan
                    </dt>
                    <dd>{required.length > 0 ? required.join(", ") : "Belum ada"}</dd>
                  </div>
                  {type.description ? (
                    <div className="grid gap-0.5">
                      <dt className="text-[0.6875rem] font-medium text-muted-foreground">
                        Keterangan
                      </dt>
                      <dd className="whitespace-pre-line">{type.description}</dd>
                    </div>
                  ) : null}
                </dl>
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function PositionList({ board }: { board: CertificateBoard }) {
  const names = new Map(board.types.map((item) => [item.id, item.name]));
  if (board.types.length === 0) {
    return (
      <EmptyState
        title="Belum ada jenis sertifikat."
        description="Tambahkan jenis sertifikat dulu di tab Jenis sertifikat."
      />
    );
  }
  return (
    <ul
      aria-label="Sertifikat wajib per jabatan"
      className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3"
    >
      {board.positions.map((position) => {
        const required = position.typeIds.flatMap((id) => names.get(id) ?? []);
        return (
          <li
            key={position.id}
            aria-label={`Jabatan ${position.title}`}
            className="flex items-center gap-3 app-card rounded-xl border border-(--line-strong) bg-card p-3"
          >
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-(--band-soft)">
              <Icon icon={Briefcase01Icon} size={20} />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-[0.8125rem] font-semibold">{position.title}</p>
              <p className="truncate text-xs text-muted-foreground">
                {required.length > 0 ? required.join(", ") : "Tanpa sertifikat wajib"}
              </p>
            </div>
            <PositionCertificatesDialog position={position} types={board.types} />
          </li>
        );
      })}
    </ul>
  );
}

export function CertificateBoardView({
  board,
  focusUserId,
}: {
  board: CertificateBoard;
  focusUserId: string | null;
}) {
  const [view, setView] = useState<View>("kepatuhan");
  const views = board.canManage ? (Object.keys(VIEWS) as View[]) : (["kepatuhan"] as View[]);
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-4">
      {views.length > 1 ? (
        <div role="group" aria-label="Tampilan sertifikat" className="flex flex-wrap gap-2">
          {views.map((value) => (
            <Button
              key={value}
              type="button"
              size="sm"
              variant={view === value ? "default" : "outline"}
              aria-pressed={view === value}
              onClick={() => {
                setView(value);
              }}
            >
              {VIEWS[value]}
            </Button>
          ))}
        </div>
      ) : null}
      {view === "kepatuhan" ? (
        <ComplianceList employees={board.employees} focusUserId={focusUserId} />
      ) : view === "jenis" ? (
        <TypeList board={board} />
      ) : (
        <PositionList board={board} />
      )}
    </div>
  );
}

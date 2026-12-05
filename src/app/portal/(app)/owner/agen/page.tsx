import type { Metadata } from "next";
import {
  Agreement01Icon,
  Clock01Icon,
  UserCheck01Icon,
  UserGroupIcon,
} from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import {
  AGENT_KIND_LABEL,
  AgentActiveButton,
  AgentDialog,
  AgreementUpload,
  ClaimSettingsDialog,
  InviteAgentButton,
  PortalSwitch,
  PphSettingsDialog,
  SchemeActiveButton,
  SchemeDialog,
  COMMISSION_BASIS_LABEL,
  type AgentAccountStatus,
} from "@/features/agents";
import {
  getAgentAdmin,
  getPphSettings,
  listCommissionSchemes,
  listSchemeTargets,
} from "@/features/agents/server";
import { todayWib } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";
import { formatDateWIB, formatPhoneDisplay, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Agen dan broker" };

const ACCOUNT: Record<AgentAccountStatus, { label: string; tone: string }> = {
  belum_diundang: { label: "Belum diundang", tone: "bg-neutral-100 text-neutral-700" },
  menunggu_aktivasi: { label: "Menunggu aktivasi", tone: "bg-warning-100 text-warning-800" },
  aktif: { label: "Aktif", tone: "bg-success-100 text-success-800" },
  nonaktif: { label: "Nonaktif", tone: "bg-danger-100 text-danger-700" },
};

function maskAccount(value: string | null): string {
  return value ? `****${value.slice(-4)}` : "";
}

export default async function AgentAdminPage() {
  await requirePortalUser(["owner"]);
  const today = todayWib();
  const [{ settings, agents, summary }, schemes, targets, pph] = await Promise.all([
    getAgentAdmin(today),
    listCommissionSchemes(),
    listSchemeTargets(),
    getPphSettings(),
  ]);
  return (
    <div className="tone-gold grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Agen dan broker"
        description="Agen mitra, perjanjian, dan akses portal agen."
        actions={<AgentDialog />}
      />
      <section
        aria-labelledby="status-portal-agen"
        className="flex flex-col gap-3 rounded-xl border border-(--line-strong) bg-card p-4 sm:flex-row sm:items-center sm:justify-between"
      >
        <div className="grid gap-1">
          <h2 id="status-portal-agen" className="text-sm font-semibold">
            {settings.enabled ? "Portal agen aktif" : "Portal agen nonaktif"}
          </h2>
          <p className="text-xs text-muted-foreground">
            {settings.enabled
              ? `Agen masuk lewat portal agen. Masa klaim konsumen ${String(settings.claimDays)} hari.`
              : "Agen belum bisa masuk. Daftarkan agen dulu, lalu aktifkan saat siap."}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <ClaimSettingsDialog settings={settings} />
          <PphSettingsDialog rates={pph} />
          <PortalSwitch settings={settings} />
        </div>
      </section>
      <section aria-labelledby="ringkasan-agen" className="grid gap-3">
        <h2 id="ringkasan-agen" className="sr-only">
          Ringkasan agen
        </h2>
        <StatStrip>
          <StatCard
            icon={UserGroupIcon}
            tone="amber"
            label="Agen terdaftar"
            value={String(summary.total)}
          />
          <StatCard
            icon={UserCheck01Icon}
            tone="green"
            label="Akun aktif"
            value={String(summary.active)}
          />
          <StatCard
            icon={Clock01Icon}
            tone="orange"
            label="Menunggu aktivasi"
            value={String(summary.pendingInvite)}
          />
          <StatCard
            icon={Agreement01Icon}
            tone="red"
            label="Perjanjian habis 30 hari"
            value={String(summary.agreementEnding)}
          />
        </StatStrip>
      </section>
      {agents.length === 0 ? (
        <EmptyState
          title="Belum ada agen"
          description="Daftarkan agen atau kantor agen yang sudah menandatangani perjanjian kerja sama."
          action={<AgentDialog />}
        />
      ) : (
        <ul aria-label="Daftar agen" className="grid gap-3 lg:grid-cols-2">
          {agents.map((agent) => {
            const account = ACCOUNT[agent.account];
            const ended = agent.agreementEnd !== null && agent.agreementEnd < today;
            return (
              <li
                key={agent.id}
                aria-label={`Agen ${agent.name}`}
                className="grid gap-3 rounded-xl border border-(--line-strong) bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{agent.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {agent.code}, {AGENT_KIND_LABEL[agent.kind]}
                      {agent.officeName ? `, ${agent.officeName}` : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      account.tone,
                    )}
                  >
                    {account.label}
                  </span>
                </div>
                <dl className="grid grid-cols-1 gap-x-3 gap-y-1.5 text-xs sm:grid-cols-2">
                  <div className="min-w-0">
                    <dt className="text-muted-foreground">Kontak</dt>
                    <dd className="truncate">
                      {formatPhoneDisplay(agent.phone)}, {agent.email}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Perjanjian</dt>
                    <dd className={cn(ended && "font-semibold text-danger-700")}>
                      {agent.agreementStart || agent.agreementEnd
                        ? `${agent.agreementStart ? formatDateWIB(agent.agreementStart) : "-"} sampai ${
                            agent.agreementEnd ? formatDateWIB(agent.agreementEnd) : "-"
                          }${ended ? ", sudah berakhir" : ""}`
                        : "Belum diisi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Rekening komisi</dt>
                    <dd>
                      {agent.finance.accountNumber
                        ? `${agent.finance.bankName ?? ""} ${maskAccount(agent.finance.accountNumber)}`
                        : "Belum diisi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">NPWP</dt>
                    <dd>{agent.finance.npwp ? "Ada" : "Belum diisi"}</dd>
                  </div>
                </dl>
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <AgreementUpload agent={agent} />
                  {agent.isActive &&
                  (agent.account === "belum_diundang" || agent.account === "menunggu_aktivasi") ? (
                    <InviteAgentButton agent={agent} />
                  ) : null}
                  <AgentActiveButton agent={agent} />
                  <AgentDialog agent={agent} />
                </div>
              </li>
            );
          })}
        </ul>
      )}
      <section aria-labelledby="skema-komisi" className="grid gap-3">
        <div className="flex items-center justify-between gap-2">
          <h2 id="skema-komisi" className="text-sm font-semibold">
            Skema komisi
          </h2>
          <SchemeDialog projects={targets.projects} types={targets.types} />
        </div>
        {schemes.length === 0 ? (
          <EmptyState
            title="Belum ada skema komisi"
            description="Atur komisi per proyek atau tipe sebelum agen closing."
          />
        ) : (
          <ul aria-label="Daftar skema komisi" className="grid gap-3 lg:grid-cols-2">
            {schemes.map((scheme) => {
              const label = `${scheme.projectName ?? "semua proyek"}${
                scheme.unitTypeName ? `, tipe ${scheme.unitTypeName}` : ""
              }`;
              return (
                <li
                  key={scheme.id}
                  aria-label={`Skema ${label}`}
                  className={cn(
                    "grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5",
                    !scheme.isActive && "opacity-70",
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold first-letter:uppercase">{label}</p>
                      <p className="text-xs text-muted-foreground">
                        {COMMISSION_BASIS_LABEL[scheme.basis]}:{" "}
                        {scheme.basis === "persen"
                          ? `${String(scheme.rate ?? 0).replace(".", ",")}%`
                          : formatRupiah(scheme.amount ?? 0)}
                        . Booking {scheme.bookingShare}%, akad {100 - scheme.bookingShare}%.
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                        scheme.isActive
                          ? "bg-success-100 text-success-800"
                          : "bg-neutral-100 text-neutral-700",
                      )}
                    >
                      {scheme.isActive ? "Aktif" : "Nonaktif"}
                    </span>
                  </div>
                  <div className="flex flex-wrap justify-end gap-2">
                    <SchemeActiveButton scheme={scheme} label={label} />
                    {scheme.isActive ? (
                      <SchemeDialog
                        scheme={scheme}
                        projects={targets.projects}
                        types={targets.types}
                      />
                    ) : null}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>{" "}
    </div>
  );
}

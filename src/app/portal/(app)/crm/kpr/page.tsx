import type { Metadata } from "next";
import {
  BankIcon,
  CheckmarkCircle02Icon,
  File02Icon,
  Route01Icon,
  Agreement01Icon,
} from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { BOOKING_FINANCE_ROLES, KPR_MANAGE_ROLES, KPR_VIEW_ROLES } from "@/config/sales";
import { requirePortalUser } from "@/features/auth";
import { KprBankDialog, KprCard } from "@/features/sales";
import { listDeals, listKprApplications, listKprBanks } from "@/features/sales/server";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "KPR" };

export default async function KprPage() {
  const user = await requirePortalUser(KPR_VIEW_ROLES);
  const [applications, banks, deals] = await Promise.all([
    listKprApplications(),
    listKprBanks(),
    listDeals(),
  ]);
  const owner = user.roles.includes("owner") || user.roles.includes("admin");
  const canManage = user.roles.some((role) =>
    (KPR_MANAGE_ROLES as readonly string[]).includes(role),
  );
  const finance = user.roles.some((role) =>
    (BOOKING_FINANCE_ROLES as readonly string[]).includes(role),
  );
  const dealOf = new Map(deals.map((deal) => [deal.id, deal]));
  const count = (stages: string[]) =>
    applications.filter((item) => stages.includes(item.stage)).length;
  return (
    <div className="tone-blue grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="KPR"
        description="Pengajuan KPR konsumen ke bank mitra."
        actions={owner ? <KprBankDialog /> : undefined}
      />
      <section aria-labelledby="ringkasan-kpr" className="grid gap-3">
        <h2 id="ringkasan-kpr" className="sr-only">
          Ringkasan KPR
        </h2>
        <StatStrip>
          <StatCard
            icon={File02Icon}
            tone="blue"
            label="Diproses"
            value={String(count(["berkas", "slik", "appraisal"]))}
          />
          <StatCard
            icon={Route01Icon}
            tone="violet"
            label="SP3K terbit"
            value={String(count(["sp3k"]))}
          />
          <StatCard
            icon={Agreement01Icon}
            tone="amber"
            label="Akad dan pencairan"
            value={String(count(["akad_kredit", "pencairan"]))}
          />
          <StatCard
            icon={CheckmarkCircle02Icon}
            tone="green"
            label="Selesai"
            value={String(count(["selesai"]))}
          />
        </StatStrip>
      </section>

      <section aria-labelledby="daftar-kpr" className="grid gap-3">
        <h2 id="daftar-kpr" className="text-sm font-semibold">
          Pengajuan
        </h2>
        {applications.length === 0 ? (
          <EmptyState
            icon={BankIcon}
            title="Belum ada pengajuan KPR"
            description="Pengajuan dibuat dari detail booking dengan cara bayar KPR."
          />
        ) : (
          <ul
            aria-label="Daftar pengajuan KPR"
            className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
          >
            {applications.map((application) => {
              const deal = dealOf.get(application.dealId);
              return (
                <KprCard
                  key={application.id}
                  application={application}
                  title={deal ? `${deal.code}, ${deal.leadName}` : application.bankName}
                  canManage={canManage}
                  finance={finance}
                />
              );
            })}
          </ul>
        )}
      </section>

      {owner || canManage ? (
        <section aria-labelledby="bank-mitra" className="grid gap-3">
          <h2 id="bank-mitra" className="text-sm font-semibold">
            Bank mitra
          </h2>
          {banks.length === 0 ? (
            <EmptyState
              icon={BankIcon}
              title="Belum ada bank mitra"
              description={
                owner
                  ? "Tambah bank supaya marketing bisa mengajukan KPR."
                  : "Bank mitra diisi owner."
              }
              action={owner ? <KprBankDialog /> : undefined}
            />
          ) : (
            <ul
              aria-label="Daftar bank mitra"
              className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
            >
              {banks.map((bank) => (
                <li
                  key={bank.id}
                  aria-label={`Bank ${bank.name}`}
                  className="flex min-h-16 min-w-0 items-center gap-3 rounded-xl border border-(--line-strong) bg-card px-3.5 py-3"
                >
                  <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-info-100 text-info-700">
                    <Icon icon={BankIcon} className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[0.8125rem] font-semibold">
                      {bank.name}
                    </span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {[bank.branch, bank.contactName].filter(Boolean).join(", ") || "Tanpa kontak"}
                    </span>
                  </span>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      bank.isActive
                        ? "bg-success-100 text-success-800"
                        : "bg-neutral-100 text-neutral-700",
                    )}
                  >
                    {bank.isActive ? "Aktif" : "Nonaktif"}
                  </span>
                  {owner ? <KprBankDialog bank={bank} /> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      ) : null}
    </div>
  );
}

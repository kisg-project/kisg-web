import type { Metadata } from "next";
import { CheckmarkCircle02Icon, Clock01Icon, UserMultiple02Icon } from "@hugeicons/core-free-icons";
import { PageHeader } from "@/components/shared/page-header";
import { StatCard, StatStrip } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/state-message";
import { LEAD_STAGE_LABEL } from "@/config/crm";
import { CLAIM_STATUS_META, RegisterClaimDialog } from "@/features/agents";
import {
  getAgentSettings,
  listMyClaims,
  listSellingProjects,
  requireAgentUser,
} from "@/features/agents/server";
import { formatDateTimeWIB, formatDateWIB, formatPhoneDisplay } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Konsumen saya" };

export default async function AgentClaimsPage() {
  await requireAgentUser();
  const [claims, projects, settings] = await Promise.all([
    listMyClaims(),
    listSellingProjects(),
    getAgentSettings(),
  ]);
  const options = projects.map((project) => ({ id: project.id, name: project.name }));
  const active = claims.filter((claim) => claim.status === "aktif").length;
  const closing = claims.filter((claim) => claim.status === "closing").length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Konsumen saya"
        description={`Masa perlindungan ${String(settings.claimDays)} hari sejak didaftarkan.`}
        actions={<RegisterClaimDialog projects={options} claimDays={settings.claimDays} />}
      />
      <section aria-labelledby="ringkasan-konsumen" className="grid gap-3">
        <h2 id="ringkasan-konsumen" className="sr-only">
          Ringkasan konsumen
        </h2>
        <StatStrip columns={3}>
          <StatCard
            icon={UserMultiple02Icon}
            tone="violet"
            label="Didaftarkan"
            value={String(claims.length)}
          />
          <StatCard icon={Clock01Icon} tone="green" label="Terlindungi" value={String(active)} />
          <StatCard
            icon={CheckmarkCircle02Icon}
            tone="blue"
            label="Closing"
            value={String(closing)}
          />
        </StatStrip>
      </section>
      {claims.length === 0 ? (
        <EmptyState
          title="Belum ada konsumen"
          description="Daftarkan calon pembeli supaya terlindungi atas nama Anda."
          action={<RegisterClaimDialog projects={options} claimDays={settings.claimDays} />}
        />
      ) : (
        <ul aria-label="Daftar konsumen" className="grid gap-3 lg:grid-cols-2">
          {claims.map((claim) => {
            const meta = CLAIM_STATUS_META[claim.status];
            return (
              <li
                key={claim.id}
                aria-label={`Konsumen ${claim.fullName}`}
                className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{claim.fullName}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatPhoneDisplay(claim.phone)}
                      {claim.projectName ? `, ${claim.projectName}` : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      meta.tone,
                    )}
                  >
                    {meta.label}
                  </span>
                </div>
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
                  <div>
                    <dt className="text-muted-foreground">Tahap</dt>
                    <dd>{LEAD_STAGE_LABEL[claim.stage]}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Marketing</dt>
                    <dd>{claim.marketingName ?? "Sedang dibagikan"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Didaftarkan</dt>
                    <dd>{formatDateWIB(claim.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {claim.status === "aktif" ? "Berlaku sampai" : "Status"}
                    </dt>
                    <dd>
                      {claim.status === "aktif"
                        ? formatDateTimeWIB(claim.expiresAt)
                        : claim.status === "dibatalkan"
                          ? (claim.cancelReason ?? meta.label)
                          : meta.label}
                    </dd>
                  </div>
                </dl>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

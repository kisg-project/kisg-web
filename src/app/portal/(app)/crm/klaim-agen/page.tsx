import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { LEAD_STAGE_LABEL } from "@/config/crm";
import {
  AGENT_CLAIM_MANAGER_ROLES,
  AGENT_CLAIM_VIEW_ROLES,
  CancelClaimDialog,
  CLAIM_STATUS_META,
  CLAIM_STATUSES,
  ExtendClaimDialog,
  type ClaimStatus,
} from "@/features/agents";
import { getAgentSettings, listAgentClaims } from "@/features/agents/server";
import { requirePortalUser } from "@/features/auth";
import { formatDateTimeWIB, formatDateWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Klaim agen" };

function isStatus(value: unknown): value is ClaimStatus {
  return typeof value === "string" && (CLAIM_STATUSES as readonly string[]).includes(value);
}

export default async function AgentClaimsAdminPage({
  searchParams,
}: PageProps<"/portal/crm/klaim-agen">) {
  const user = await requirePortalUser(AGENT_CLAIM_VIEW_ROLES);
  const settings = await getAgentSettings();
  if (!settings.enabled) notFound();
  const params = await searchParams;
  const status = isStatus(params.status) ? params.status : undefined;
  const claims = await listAgentClaims(status);
  const canManage = user.roles.some((role) =>
    (AGENT_CLAIM_MANAGER_ROLES as readonly string[]).includes(role),
  );
  const chip =
    "inline-flex min-h-9 items-center rounded-full border border-(--line-strong) px-3 text-xs font-semibold";
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/crm"
        backLabel="Kembali ke CRM"
        title="Klaim agen"
        description={`Konsumen yang didaftarkan agen. Masa klaim ${String(settings.claimDays)} hari.`}
      />
      <nav aria-label="Saring status klaim" className="flex flex-wrap gap-2">
        <Link
          href="/portal/crm/klaim-agen"
          aria-current={status ? undefined : "page"}
          className={cn(chip, !status && "bg-primary-700 text-white")}
        >
          Semua
        </Link>
        {CLAIM_STATUSES.map((item) => (
          <Link
            key={item}
            href={`/portal/crm/klaim-agen?status=${item}`}
            aria-current={status === item ? "page" : undefined}
            className={cn(chip, status === item && "bg-primary-700 text-white")}
          >
            {CLAIM_STATUS_META[item].label}
          </Link>
        ))}
      </nav>
      {claims.length === 0 ? (
        <EmptyState
          title={status ? "Tidak ada klaim dengan status ini" : "Belum ada klaim agen"}
          description="Konsumen yang didaftarkan agen muncul di sini dan langsung masuk CRM."
        />
      ) : (
        <ul aria-label="Daftar klaim agen" className="grid gap-3 lg:grid-cols-2">
          {claims.map((claim) => {
            const meta = CLAIM_STATUS_META[claim.status];
            const label = claim.leadName ?? "konsumen";
            const open = claim.status === "aktif" || claim.status === "kedaluwarsa";
            return (
              <li
                key={claim.id}
                aria-label={`Klaim ${label}`}
                className="grid gap-2 rounded-xl border border-(--line-strong) bg-card p-3.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    {claim.leadName ? (
                      <Link
                        href={`/portal/crm/${claim.leadId}`}
                        className="truncate text-sm font-semibold hover:underline"
                      >
                        {claim.leadName}
                      </Link>
                    ) : (
                      <p className="text-sm font-semibold">Konsumen tim lain</p>
                    )}
                    <p className="text-xs text-muted-foreground">
                      {claim.agentName} ({claim.agentCode})
                      {claim.officeName ? `, ${claim.officeName}` : ""}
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
                <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs sm:grid-cols-4">
                  <div>
                    <dt className="text-muted-foreground">Tahap</dt>
                    <dd>{claim.leadStage ? LEAD_STAGE_LABEL[claim.leadStage] : "-"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Marketing</dt>
                    <dd>{claim.marketingName ?? "Antrean"}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">Didaftarkan</dt>
                    <dd>{formatDateWIB(claim.createdAt)}</dd>
                  </div>
                  <div>
                    <dt className="text-muted-foreground">
                      {claim.status === "aktif" ? "Berlaku sampai" : "Selesai"}
                    </dt>
                    <dd>
                      {claim.status === "aktif" || claim.status === "kedaluwarsa"
                        ? formatDateTimeWIB(claim.expiresAt)
                        : claim.closedAt
                          ? formatDateWIB(claim.closedAt)
                          : "-"}
                    </dd>
                  </div>
                </dl>
                {claim.cancelReason ? (
                  <p className="text-xs text-muted-foreground">Alasan: {claim.cancelReason}</p>
                ) : null}
                {canManage && open ? (
                  <div className="flex flex-wrap justify-end gap-2">
                    <ExtendClaimDialog claimId={claim.id} label={label} />
                    <CancelClaimDialog claimId={claim.id} label={label} />
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

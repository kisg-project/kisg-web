import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { UserAccountIcon } from "@hugeicons/core-free-icons";
import { DetailCard, DetailRows, DetailSection } from "@/components/shared/detail-card";
import { Icon } from "@/components/shared/icon";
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
        <ul
          aria-label="Daftar klaim agen"
          className="grid grid-cols-[minmax(0,1fr)] gap-2 lg:grid-cols-2"
        >
          {claims.map((claim) => {
            const meta = CLAIM_STATUS_META[claim.status];
            const label = claim.leadName ?? "konsumen";
            const open = claim.status === "aktif" || claim.status === "kedaluwarsa";
            return (
              <DetailCard
                key={claim.id}
                itemLabel={`Klaim ${label}`}
                title={claim.leadName ?? "Konsumen tim lain"}
                meta={`${claim.agentName} (${claim.agentCode})`}
                leading={
                  <span className="flex size-9 items-center justify-center rounded-full bg-violet-100 text-violet-700">
                    <Icon icon={UserAccountIcon} className="size-4" />
                  </span>
                }
                status={
                  <span
                    className={cn(
                      "rounded-full px-2 py-0.5 text-[0.6875rem] font-semibold",
                      meta.tone,
                    )}
                  >
                    {meta.label}
                  </span>
                }
                dialogTitle={`Klaim ${label}`}
                dialogDescription={`${claim.agentName} (${claim.agentCode})${claim.officeName ? `, ${claim.officeName}` : ""}`}
                dialogIcon={UserAccountIcon}
              >
                <DetailRows
                  rows={[
                    ["Status", meta.label],
                    ["Tahap", claim.leadStage ? LEAD_STAGE_LABEL[claim.leadStage] : "-"],
                    ["Marketing", claim.marketingName ?? "Antrean"],
                    ["Didaftarkan", formatDateWIB(claim.createdAt)],
                    [
                      claim.status === "aktif" ? "Berlaku sampai" : "Selesai",
                      open
                        ? formatDateTimeWIB(claim.expiresAt)
                        : claim.closedAt
                          ? formatDateWIB(claim.closedAt)
                          : "-",
                    ],
                    ...(claim.cancelReason ? ([["Alasan", claim.cancelReason]] as const) : []),
                    ...(claim.leadName
                      ? ([
                          [
                            "Konsumen",
                            <Link
                              key="lead"
                              href={`/portal/crm/${claim.leadId}`}
                              className="font-medium text-primary underline-offset-2 hover:underline"
                            >
                              Buka data lead
                            </Link>,
                          ],
                        ] as const)
                      : []),
                  ]}
                />
                {canManage && open ? (
                  <DetailSection title="Aksi">
                    <div className="flex flex-wrap gap-2">
                      <ExtendClaimDialog claimId={claim.id} label={label} />
                      <CancelClaimDialog claimId={claim.id} label={label} />
                    </div>
                  </DetailSection>
                ) : null}
              </DetailCard>
            );
          })}
        </ul>
      )}
    </div>
  );
}

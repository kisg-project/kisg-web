import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { FlowCard } from "@/features/approvals";
import { getApprovalFlows } from "@/features/approvals/server";
import { requirePortalUser } from "@/features/auth";
import { getOrgChart } from "@/features/organization/server";

export const metadata: Metadata = { title: "Alur persetujuan" };

export default async function ApprovalFlowPage() {
  await requirePortalUser(["owner"]);
  const [flows, chart] = await Promise.all([getApprovalFlows(), getOrgChart()]);
  const positions = chart.positions
    .filter((position) => position.defaultRole !== "owner")
    .map((position) => ({ id: position.id, title: position.title }));
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/owner"
        backLabel="Kembali ke dashboard"
        title="Alur persetujuan"
        description="Urutan penyetuju setiap jenis pengajuan"
      />
      <div className="grid gap-4 lg:grid-cols-2">
        {flows.map((flow) => (
          <FlowCard key={flow.docType} flow={flow} positions={positions} />
        ))}
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/state-message";
import { CRM_MANAGER_ROLES } from "@/config/crm";
import { requirePortalUser } from "@/features/auth";
import { DistributionList } from "@/features/crm";
import { listDistribution } from "@/features/crm/server";

export const metadata: Metadata = { title: "Pembagian lead" };

export default async function DistributionPage() {
  await requirePortalUser(CRM_MANAGER_ROLES);
  const rows = await listDistribution();
  const onDuty = rows.filter((row) => row.status === "bertugas").length;
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/crm"
        backLabel="Kembali ke CRM"
        title="Pembagian lead"
        description={`${String(onDuty)} dari ${String(rows.length)} marketing ikut giliran saat ini`}
      />
      {rows.length === 0 ? (
        <EmptyState
          title="Belum ada akun marketing"
          description="Undang marketing dari menu Karyawan. Lead dibagi setelah mereka clock in."
        />
      ) : (
        <DistributionList rows={rows} />
      )}
    </div>
  );
}

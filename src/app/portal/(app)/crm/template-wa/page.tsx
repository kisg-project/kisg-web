import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { CRM_MANAGER_ROLES } from "@/config/crm";
import { requirePortalUser } from "@/features/auth";
import { WaTemplateDialog, WaTemplateList } from "@/features/crm";
import { listWaTemplates } from "@/features/crm/server";

export const metadata: Metadata = { title: "Template WhatsApp" };

export default async function WaTemplatePage() {
  await requirePortalUser([...CRM_MANAGER_ROLES]);
  const templates = await listWaTemplates();
  return (
    <div className="tone-violet grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        backHref="/portal/crm"
        backLabel="Kembali ke CRM"
        title="Template WhatsApp"
        description="Pesan siap kirim per tahap lead."
        actions={<WaTemplateDialog />}
      />
      <WaTemplateList templates={templates} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/features/auth";
import { EmployeeFileView } from "@/features/hr";
import { getEmployeeFile } from "@/features/hr/server";

export const metadata: Metadata = { title: "Data karyawan saya" };

export default async function MyEmployeeFilePage() {
  const user = await requirePortalUser(undefined, { skipWorkReport: true });
  const file = await getEmployeeFile(user.id, { id: user.id, roles: user.roles });
  if (!file?.employment) notFound();
  return (
    <div className="tone-gold grid gap-4">
      <PageHeader
        title="Data karyawan saya"
        description={file.employment.nip}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/portal/akun">
              <Icon icon={ArrowLeft01Icon} size={16} />
              Akun saya
            </Link>
          </Button>
        }
      />
      <div className="mx-auto w-full max-w-3xl">
        <EmployeeFileView file={file} self />
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { HeldAssetList } from "@/features/assets";
import { listAssetsHeldBy } from "@/features/assets/server";
import { requirePortalUser } from "@/features/auth";
import { EmployeeFileView } from "@/features/hr";
import { getEmployeeFile } from "@/features/hr/server";

export const metadata: Metadata = { title: "Data karyawan" };

export default async function EmployeeFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requirePortalUser(["owner", "admin"]);
  const file = await getEmployeeFile(id, { id: user.id, roles: user.roles });
  if (!file?.employment) notFound();
  const assets = await listAssetsHeldBy(id);
  return (
    <div className="tone-violet grid gap-4">
      <PageHeader
        title={file.fullName || file.email}
        description={`${file.employment.nip}, ${file.email}`}
        actions={
          <Button asChild size="sm" variant="outline">
            <Link href="/portal/owner/karyawan">
              <Icon icon={ArrowLeft01Icon} size={16} />
              Semua karyawan
            </Link>
          </Button>
        }
      />
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <EmployeeFileView file={file} self={file.id === user.id} />
        <section
          aria-labelledby="karyawan-aset"
          className="rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <h2 id="karyawan-aset" className="mb-3 text-sm font-semibold">
            Aset yang dipegang
          </h2>
          <HeldAssetList
            assets={assets}
            selfService={false}
            emptyText="Tidak sedang memegang aset perusahaan."
          />
        </section>
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft01Icon, ArrowRight01Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { HeldAssetList } from "@/features/assets";
import { listAssetsHeldBy } from "@/features/assets/server";
import { requirePortalUser } from "@/features/auth";
import { listContractsOf } from "@/features/contracts/server";
import { CONTRACT_STATUS_LABEL } from "@/config/contracts";
import { contractMeta } from "@/features/contracts";
import { CHANGE_STATUS_LABEL } from "@/config/employment-changes";
import { changeMeta } from "@/features/employment-changes";
import { listChangesOf } from "@/features/employment-changes/server";
import { EmployeeFileView } from "@/features/hr";
import { warningMeta, warningStatusLabel } from "@/features/warnings";
import { listWarningsOf } from "@/features/warnings/server";
import { toJakartaDateString } from "@/lib/format";
import { getEmployeeFile } from "@/features/hr/server";

export const metadata: Metadata = { title: "Data karyawan" };

export default async function EmployeeFilePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const user = await requirePortalUser(["owner", "admin"]);
  const file = await getEmployeeFile(id, { id: user.id, roles: user.roles });
  if (!file?.employment) notFound();
  const [assets, contracts, changes, warnings] = await Promise.all([
    listAssetsHeldBy(id),
    listContractsOf(id),
    listChangesOf(id),
    listWarningsOf(id),
  ]);
  const today = toJakartaDateString(new Date());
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
          aria-labelledby="karyawan-kontrak"
          className="rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="karyawan-kontrak" className="text-sm font-semibold">
              Riwayat kontrak
            </h2>
            <Button asChild size="sm" variant="outline">
              <Link href={`/portal/kontrak?karyawan=${id}`}>
                Kelola kontrak
                <Icon icon={ArrowRight01Icon} size={16} className="arrow-nudge" />
              </Link>
            </Button>
          </div>
          {contracts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada kontrak di aplikasi.</p>
          ) : (
            <ul aria-label="Riwayat kontrak" className="grid gap-2">
              {contracts.map((contract) => (
                <li
                  key={contract.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{contractMeta(contract)}</span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {CONTRACT_STATUS_LABEL[contract.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section
          aria-labelledby="karyawan-mutasi"
          className="rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="karyawan-mutasi" className="text-sm font-semibold">
              Riwayat mutasi
            </h2>
            <Button asChild size="sm" variant="outline">
              <Link href={`/portal/mutasi?karyawan=${id}`}>
                Kelola mutasi
                <Icon icon={ArrowRight01Icon} size={16} className="arrow-nudge" />
              </Link>
            </Button>
          </div>
          {changes.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada mutasi atau promosi.</p>
          ) : (
            <ul aria-label="Riwayat mutasi" className="grid gap-2">
              {changes.map((change) => (
                <li
                  key={change.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{changeMeta(change)}</span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {CHANGE_STATUS_LABEL[change.status]}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section
          aria-labelledby="karyawan-sp"
          className="rounded-xl border border-(--line-strong) bg-card p-4"
        >
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 id="karyawan-sp" className="text-sm font-semibold">
              Riwayat surat peringatan
            </h2>
            <Button asChild size="sm" variant="outline">
              <Link href={`/portal/surat-peringatan?karyawan=${id}`}>
                Kelola surat peringatan
                <Icon icon={ArrowRight01Icon} size={16} className="arrow-nudge" />
              </Link>
            </Button>
          </div>
          {warnings.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum pernah mendapat surat peringatan.</p>
          ) : (
            <ul aria-label="Riwayat surat peringatan" className="grid gap-2">
              {warnings.map((letter) => (
                <li
                  key={letter.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-(--line-strong) px-3 py-2 text-sm"
                >
                  <span className="min-w-0 [overflow-wrap:anywhere]">{warningMeta(letter)}</span>
                  <span className="text-xs font-medium text-muted-foreground">
                    {warningStatusLabel(letter, today)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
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

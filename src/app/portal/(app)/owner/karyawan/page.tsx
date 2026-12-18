import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { requirePortalUser } from "@/features/auth";
import { getCertificateAttention } from "@/features/certificates/server";
import { AccountDirectory, InviteDialog, listPortalAccounts } from "@/features/users";

export const metadata: Metadata = { title: "Karyawan" };

export default async function EmployeesPage() {
  const user = await requirePortalUser(["owner", "admin"]);
  const [accounts, attention] = await Promise.all([
    listPortalAccounts(),
    getCertificateAttention(),
  ]);
  return (
    <div className="tone-violet grid gap-4">
      <PageHeader
        title="Karyawan"
        description={`${String(accounts.length)} akun`}
        actions={<InviteDialog allowOwner={user.roles.includes("owner")} />}
      />
      <section aria-labelledby="daftar-judul" className="grid gap-3">
        <h2 id="daftar-judul" className="sr-only">
          Semua karyawan
        </h2>
        <AccountDirectory
          accounts={accounts}
          actor={{ id: user.id, roles: user.roles }}
          certificateIssues={Object.fromEntries(attention)}
        />
      </section>
    </div>
  );
}

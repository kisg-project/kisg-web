import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ChangePasswordForm } from "@/features/account";
import { requireAgentUser } from "@/features/agents/server";
import { formatPhoneDisplay } from "@/lib/format";

export const metadata: Metadata = { title: "Akun saya" };

export default async function AgentAccountPage() {
  const user = await requireAgentUser();
  const panel = "rounded-xl border border-(--line-strong) bg-card p-4";
  return (
    <div className="tone-gold grid gap-4">
      <PageHeader title="Akun saya" description={user.email} />
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <section aria-labelledby="akun-agen-data" className={panel}>
          <h2 id="akun-agen-data" className="mb-3 text-sm font-semibold">
            Data agen
          </h2>
          <dl className="grid gap-2 text-xs sm:grid-cols-2">
            <div>
              <dt className="text-muted-foreground">Nama</dt>
              <dd className="font-medium">{user.agent.name}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Kode agen</dt>
              <dd className="font-medium">{user.agent.code}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Nomor HP</dt>
              <dd>{formatPhoneDisplay(user.phone ?? user.agent.phone)}</dd>
            </div>
            <div>
              <dt className="text-muted-foreground">Email</dt>
              <dd>{user.email}</dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-muted-foreground">
            Perubahan data agen dan rekening lewat marketing KIS Group.
          </p>
        </section>
        <section aria-labelledby="akun-agen-password" className={panel}>
          <h2 id="akun-agen-password" className="mb-3 text-sm font-semibold">
            Password
          </h2>
          <ChangePasswordForm />
        </section>
      </div>
    </div>
  );
}

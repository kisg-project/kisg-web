import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { AgentActivationForm } from "@/features/agents";
import { requireAgentUser } from "@/features/agents/server";

export const metadata: Metadata = { title: "Aktifkan akun" };

export default async function AgentActivationPage() {
  const user = await requireAgentUser({ allowIncomplete: true });
  if (user.activated) redirect("/agen");
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight">Aktifkan akun agen</h1>
      <p className="mt-3 text-subtle-foreground">
        Isi nomor HP dan buat password. Setelah itu Anda langsung masuk ke portal agen.
      </p>
      <div className="mt-6">
        <AgentActivationForm email={user.email} phone={user.phone ?? user.agent.phone} />
      </div>
    </>
  );
}

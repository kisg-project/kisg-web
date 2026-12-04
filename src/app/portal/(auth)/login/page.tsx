import type { Metadata } from "next";
import { LoginForm } from "@/features/auth";
import { InstallButton } from "@/features/pwa";

export const metadata: Metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: PageProps<"/portal/login">) {
  const params = await searchParams;
  const next = typeof params.next === "string" ? params.next : undefined;
  const message = typeof params.error === "string" ? params.error : undefined;
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight">
        Masuk ke KIS Operasional
      </h1>
      <p className="mt-1.5 text-sm text-muted-foreground">Pakai email kantor dan password Anda.</p>
      <div className="mt-6">
        <LoginForm next={next} message={message} />
      </div>
      <div className="mt-4 empty:hidden">
        <InstallButton />
      </div>
    </>
  );
}

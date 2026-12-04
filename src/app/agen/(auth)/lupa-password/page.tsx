import type { Metadata } from "next";
import { ForgotPasswordForm } from "@/features/auth";

export const metadata: Metadata = { title: "Lupa password" };

export default function AgentForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight">Lupa password</h1>
      <p className="mt-3 text-subtle-foreground">
        Masukkan email akun agen. Kami kirim kode untuk membuat password baru.
      </p>
      <div className="mt-6">
        <ForgotPasswordForm app="agen" />
      </div>
    </>
  );
}

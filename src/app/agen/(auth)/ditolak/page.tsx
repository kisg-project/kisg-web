import type { Metadata } from "next";
import { LogoutButton } from "@/features/auth";

export const metadata: Metadata = { title: "Akses ditolak" };

export default function AgentDeniedPage() {
  return (
    <>
      <h1 className="text-2xl leading-tight font-semibold tracking-tight">
        Akun ini tidak bisa membuka portal agen
      </h1>
      <p className="mt-3 text-subtle-foreground">
        Portal agen memakai akun khusus agen mitra. Karyawan masuk lewat portal karyawan.
      </p>
      <div className="mt-6">
        <LogoutButton action="/agen/auth/keluar" />
      </div>
    </>
  );
}

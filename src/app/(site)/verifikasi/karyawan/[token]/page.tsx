import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SecurityCheckIcon, SecurityWarningIcon } from "@hugeicons/core-free-icons";
import { Avatar } from "@/components/shared/avatar";
import { Container } from "@/components/shared/container";
import { Icon } from "@/components/shared/icon";
import { siteConfig } from "@/config/site";
import { verifyEmployeeCard } from "@/features/hr/server";
import { formatDateWIB } from "@/lib/format";
import { cn } from "@/lib/utils";

export const metadata: Metadata = {
  title: "Verifikasi kartu pegawai",
  description: `Periksa keaslian kartu pegawai ${siteConfig.legalName}.`,
  robots: { index: false, follow: false },
};

export default async function EmployeeCardVerificationPage({
  params,
}: PageProps<"/verifikasi/karyawan/[token]">) {
  const { token } = await params;
  const card = await verifyEmployeeCard(token);
  if (!card) notFound();
  const rows = [
    { label: "NIP", value: card.nip },
    { label: "Jabatan", value: card.position?.title ?? "Belum ada jabatan" },
    ...(card.position?.department
      ? [{ label: "Departemen", value: card.position.department }]
      : []),
    { label: "Diterbitkan", value: formatDateWIB(card.issuedAt) },
  ];

  return (
    <Container className="grid max-w-2xl gap-6 py-12 sm:py-16">
      <h1 className="text-3xl font-bold tracking-tight">Verifikasi kartu pegawai</h1>
      <div
        role="status"
        className={cn(
          "flex items-start gap-3 rounded-3xl p-5",
          card.active ? "bg-success-50 text-success-800" : "bg-danger-50 text-danger-800",
        )}
      >
        <Icon
          icon={card.active ? SecurityCheckIcon : SecurityWarningIcon}
          aria-hidden="true"
          className="size-6 shrink-0"
        />
        <p className="font-semibold">
          {card.active
            ? `Kartu asli. Pemegang kartu adalah karyawan aktif ${siteConfig.legalName}.`
            : "Kartu tidak berlaku. Pemegang kartu bukan karyawan aktif lagi."}
        </p>
      </div>
      <div className="grid gap-5 rounded-3xl border p-5 sm:p-6">
        <div className="flex items-center gap-4">
          {card.active ? (
            <Avatar src={card.photoUrl} name={card.fullName} className="size-20 rounded-2xl" />
          ) : null}
          <p className="text-xl font-semibold">{card.fullName}</p>
        </div>
        <dl className="grid gap-4">
          {rows.map((row) => (
            <div key={row.label} className="grid gap-0.5 sm:grid-cols-[8rem_1fr] sm:gap-4">
              <dt className="text-sm text-subtle-foreground">{row.label}</dt>
              <dd className="font-semibold">{row.value}</dd>
            </div>
          ))}
        </dl>
      </div>
      <p className="text-sm text-subtle-foreground">
        Kartu yang sudah diterbitkan ulang tidak berlaku lagi dan tidak bisa diverifikasi.
      </p>
    </Container>
  );
}

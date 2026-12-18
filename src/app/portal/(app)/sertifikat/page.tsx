import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/shared/page-header";
import { CERTIFICATE_MANAGE_ROLES, CERTIFICATE_ROLES } from "@/config/certificates";
import { requirePortalUser } from "@/features/auth";
import { CertificateBoardView, attentionCount } from "@/features/certificates";
import { getCertificateBoard } from "@/features/certificates/server";

export const metadata: Metadata = { title: "Sertifikat" };

const UUID = /^[0-9a-f-]{36}$/i;

const hasAny = (roles: readonly string[], allowed: readonly string[]) =>
  roles.some((role) => allowed.includes(role));

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<{ karyawan?: string | string[] }>;
}) {
  const user = await requirePortalUser();
  if (!hasAny(user.roles, CERTIFICATE_ROLES)) notFound();
  const board = await getCertificateBoard({
    canManage: hasAny(user.roles, CERTIFICATE_MANAGE_ROLES),
  });
  const { karyawan } = await searchParams;
  const focusUserId = typeof karyawan === "string" && UUID.test(karyawan) ? karyawan : null;
  const flagged = board.employees.filter((item) => attentionCount(item) > 0).length;
  return (
    <div className="tone-gold grid grid-cols-[minmax(0,1fr)] gap-4">
      <PageHeader
        title="Sertifikat"
        description={`${String(flagged)} karyawan perlu tindakan, ${String(board.types.length)} jenis sertifikat`}
      />
      <CertificateBoardView board={board} focusUserId={focusUserId} />
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { safeNextPath } from "@/config/portal";
import { FaceEnroll, getFaceStatus } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";

export const metadata: Metadata = { title: "Daftar wajah" };

export default async function AccountFaceEnrollPage({
  searchParams,
}: PageProps<"/portal/akun/wajah">) {
  const user = await requirePortalUser(undefined, { skipWorkReport: true });
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === "string" ? next : "/portal/akun", user.roles);
  const face = await getFaceStatus();

  return (
    <div className="tone-green grid gap-4">
      <PageHeader
        backHref="/portal/akun"
        backLabel="Kembali ke Akun saya"
        title="Daftar wajah"
        description="Sekali saja. Dipakai untuk absen dan persetujuan."
      />
      <div className="mx-auto grid w-full max-w-lg">
        {face.enrolled ? (
          <section
            aria-labelledby="wajah-terdaftar"
            className="grid gap-3 rounded-2xl bg-success-50 p-5 text-center dark:bg-success-950"
          >
            <Icon icon={CheckmarkCircle02Icon} className="mx-auto size-10 text-success-600" />
            <h2 id="wajah-terdaftar" className="font-semibold">
              Wajah sudah terdaftar
            </h2>
            <p className="text-[0.8125rem] text-muted-foreground">
              Untuk mengganti wajah, minta owner mereset dari daftar karyawan.
            </p>
            <Button asChild>
              <Link href={target}>Lanjut</Link>
            </Button>
          </section>
        ) : (
          <FaceEnroll nextHref={target} />
        )}
      </div>
    </div>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { CheckmarkCircle02Icon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { PORTAL_AREAS, safeNextPath } from "@/config/portal";
import { FaceEnroll, getFaceStatus } from "@/features/attendance";
import { requirePortalUser } from "@/features/auth";

export const metadata: Metadata = { title: "Daftar wajah" };

const ROLES = PORTAL_AREAS.find((area) => area.prefix === "/portal/absensi")?.roles ?? [];

export default async function FaceEnrollPage({ searchParams }: PageProps<"/portal/absensi/wajah">) {
  const user = await requirePortalUser(ROLES, { skipWorkReport: true });
  const { next } = await searchParams;
  const target = safeNextPath(typeof next === "string" ? next : "/portal/absensi", user.roles);
  const face = await getFaceStatus();

  return (
    <div className="tone-green grid gap-4">
      <PageHeader
        backHref="/portal/absensi"
        backLabel="Kembali ke absensi"
        title="Daftar wajah"
        description="Sekali saja. Setiap absen dicocokkan dengan wajah ini."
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

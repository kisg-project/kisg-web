import type { Metadata } from "next";
import { PageHeader } from "@/components/shared/page-header";
import { ROLE_LABELS } from "@/config/roles";
import { ChangePasswordForm, ProfileForm, ProfilePhotoForm } from "@/features/account";
import Link from "next/link";
import { CheckmarkCircle02Icon, FaceIdIcon, ProfileIcon } from "@hugeicons/core-free-icons";
import { Icon } from "@/components/shared/icon";
import { Button } from "@/components/ui/button";
import { AwayPanel, FingerprintSetup } from "@/features/approvals";
import { getFaceStatus } from "@/features/attendance";
import { activeCredential, getAwayOverview } from "@/features/approvals/server";
import { HeldAssetList } from "@/features/assets";
import { listAssetsHeldBy } from "@/features/assets/server";
import { requirePortalUser } from "@/features/auth";
import { MyContracts } from "@/features/contracts";
import { listMyContracts } from "@/features/contracts/server";
import { MyChanges } from "@/features/employment-changes";
import { listChangesOf } from "@/features/employment-changes/server";
import { MyChecklists } from "@/features/onboarding";
import { MyWarnings } from "@/features/warnings";
import { listWarningsOf } from "@/features/warnings/server";
import { listMyChecklists } from "@/features/onboarding/server";
import { PushSetup } from "@/features/notifications";
import { pushConfigured } from "@/features/notifications/server";
import { env } from "@/env";
import { getOrgChart } from "@/features/organization/server";
import { avatarUrl } from "@/features/users";

export const metadata: Metadata = { title: "Akun saya" };

export default async function AccountPage() {
  const user = await requirePortalUser(undefined, { skipWorkReport: true });
  const [away, chart, face, assets, checklists, contracts, allChanges, credential, warnings] =
    await Promise.all([
      getAwayOverview(user.id),
      getOrgChart(),
      getFaceStatus(),
      listAssetsHeldBy(user.id),
      listMyChecklists({ id: user.id, roles: user.roles }),
      listMyContracts({ id: user.id, roles: user.roles }),
      listChangesOf(user.id),
      activeCredential(user.id),
      listWarningsOf(user.id),
    ]);
  const changes = allChanges.filter(
    (item) => item.status === "terjadwal" || item.status === "berlaku",
  );
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
  const panel = "rounded-xl border border-(--line-strong) bg-card p-4";
  const heading = "mb-3 text-sm font-semibold";
  return (
    <div className="tone-gold grid gap-4">
      <PageHeader title="Akun saya" description={user.email} />
      <div className="mx-auto grid w-full max-w-3xl gap-4">
        <section aria-labelledby="akun-foto" className={panel}>
          <h2 id="akun-foto" className="sr-only">
            Foto profil
          </h2>
          <ProfilePhotoForm name={user.fullName} avatarUrl={await avatarUrl(user.avatarPath)} />
        </section>

        <section aria-labelledby="akun-data" className={panel}>
          <h2 id="akun-data" className={heading}>
            Data diri
          </h2>
          <ProfileForm fullName={user.fullName} phone={user.phone} />
        </section>

        <section aria-labelledby="akun-karyawan" className={panel}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 id="akun-karyawan" className="text-sm font-semibold">
                Data karyawan
              </h2>
              <p className="mt-0.5 text-xs text-muted-foreground">
                Data pribadi, keluarga, rekening, dan BPJS.
              </p>
            </div>
            <Button asChild size="sm" variant="outline">
              <Link href="/portal/akun/data-karyawan">
                <Icon icon={ProfileIcon} size={18} />
                Lihat dan lengkapi
              </Link>
            </Button>
          </div>
        </section>

        {checklists.length > 0 ? (
          <section id="checklist" aria-labelledby="akun-checklist" className={panel}>
            <h2 id="akun-checklist" className={heading}>
              Checklist saya
            </h2>
            <MyChecklists checklists={checklists} today={today} />
          </section>
        ) : null}

        {contracts.length > 0 ? (
          <section id="kontrak" aria-labelledby="akun-kontrak" className={panel}>
            <h2 id="akun-kontrak" className={heading}>
              Kontrak kerja
            </h2>
            <MyContracts
              contracts={contracts}
              fingerprint={Boolean(credential)}
              face={face.enrolled}
              today={today}
              verifyBase={env.NEXT_PUBLIC_SITE_URL}
            />
          </section>
        ) : null}

        {changes.length > 0 ? (
          <section id="mutasi" aria-labelledby="akun-mutasi" className={panel}>
            <h2 id="akun-mutasi" className={heading}>
              Riwayat jabatan
            </h2>
            <MyChanges changes={changes} verifyBase={env.NEXT_PUBLIC_SITE_URL} />
          </section>
        ) : null}

        {warnings.length > 0 ? (
          <section id="sp" aria-labelledby="akun-sp" className={panel}>
            <h2 id="akun-sp" className={heading}>
              Surat peringatan
            </h2>
            <MyWarnings
              letters={warnings}
              fingerprint={Boolean(credential)}
              face={face.enrolled}
              today={today}
              verifyBase={env.NEXT_PUBLIC_SITE_URL}
            />
          </section>
        ) : null}

        <section id="aset" aria-labelledby="akun-aset" className={panel}>
          <h2 id="akun-aset" className={heading}>
            Aset yang saya pegang
          </h2>
          <HeldAssetList
            assets={assets}
            selfService
            emptyText="Anda tidak sedang memegang aset perusahaan."
          />
        </section>

        <section aria-labelledby="akun-role" className={panel}>
          <h2 id="akun-role" className="text-sm font-semibold">
            Role
          </h2>
          <p className="mt-0.5 text-xs text-muted-foreground">Role hanya bisa diubah owner.</p>
          <ul aria-label="Role saya" className="mt-3 flex flex-wrap gap-1.5">
            {user.ownRoles.map((role, index) => (
              <li
                key={role}
                className="inline-flex items-center gap-1.5 rounded-full border border-(--line-strong) bg-(--band-soft) px-2.5 py-0.5 text-[0.6875rem] font-medium"
              >
                <span aria-hidden="true" className="size-1.5 rounded-full bg-primary-600" />
                {ROLE_LABELS[role]}
                {index === 0 && user.ownRoles.length > 1 ? " (utama)" : ""}
              </li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="akun-sidik-jari" className={panel}>
          <h2 id="akun-sidik-jari" className={heading}>
            Sidik jari
          </h2>
          <FingerprintSetup registered={credential} />
        </section>

        <section aria-labelledby="akun-wajah" className={panel}>
          <h2 id="akun-wajah" className={heading}>
            Wajah
          </h2>
          {face.enrolled ? (
            <p className="flex items-center gap-2 text-[0.8125rem]">
              <Icon icon={CheckmarkCircle02Icon} className="size-5 text-success-600" />
              Wajah terdaftar untuk absen dan persetujuan.
            </p>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-[0.8125rem] text-muted-foreground">
                Dipakai untuk absen dan menyetujui pengajuan.
              </p>
              <Button asChild size="sm">
                <Link href="/portal/akun/wajah">
                  <Icon icon={FaceIdIcon} size={18} />
                  Daftarkan wajah
                </Link>
              </Button>
            </div>
          )}
        </section>

        <section aria-labelledby="akun-tidak-di-kantor" className={panel}>
          <AwayPanel
            away={away}
            today={today}
            people={chart.employees.filter((person) => person.id !== user.id)}
          />
        </section>

        <section aria-labelledby="akun-notifikasi" className={panel}>
          <h2 id="akun-notifikasi" className={heading}>
            Notifikasi HP
          </h2>
          <PushSetup publicKey={pushConfigured() ? (env.VAPID_PUBLIC_KEY ?? null) : null} />
        </section>

        <section aria-labelledby="akun-password" className={panel}>
          <h2 id="akun-password" className={heading}>
            Ganti password
          </h2>
          <ChangePasswordForm />
        </section>
      </div>
    </div>
  );
}

import { PageHeader } from "@/components/shared/page-header";
import { ROLE_LABELS, type AppRole } from "@/config/roles";
import type { InheritedDuty } from "@/lib/auth/account-roles";

const longDate = new Intl.DateTimeFormat("id-ID", {
  timeZone: "Asia/Jakarta",
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
});

export function HomeHeader({
  roles,
  duties = [],
  description,
}: {
  roles: readonly AppRole[];
  duties?: readonly InheritedDuty[];
  description?: string;
}) {
  const own = roles.filter((role) => !duties.some((duty) => duty.role === role));
  return (
    <>
      <PageHeader
        title={longDate.format(new Date())}
        description={description}
        actions={
          <ul aria-label="Role" className="flex flex-wrap gap-1.5">
            {own.map((role) => (
              <li
                key={role}
                className="inline-flex h-7 items-center gap-1.5 rounded-full border border-(--line-strong) bg-card px-2.5 text-[0.6875rem] font-medium"
              >
                <span aria-hidden="true" className="size-1.5 rounded-full bg-primary-600" />
                {ROLE_LABELS[role]}
              </li>
            ))}
          </ul>
        }
      />
      {duties.length > 0 ? (
        <section aria-label="Tugas jabatan yang belum terisi">
          <details className="group rounded-xl border border-(--line-strong) bg-card text-[0.8125rem]">
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 px-4 py-2.5 [&::-webkit-details-marker]:hidden">
              <span className="flex min-w-0 items-center gap-2">
                <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-warning-500" />
                <span className="truncate">Juga memegang {duties.length} tugas jabatan kosong</span>
              </span>
              <span className="shrink-0 text-xs font-medium text-primary-700 group-open:hidden">
                Lihat
              </span>
              <span className="hidden shrink-0 text-xs font-medium text-primary-700 group-open:inline">
                Tutup
              </span>
            </summary>
            <ul className="flex flex-wrap gap-1.5 border-t border-(--line-strong) px-4 py-3">
              {duties.map((duty) => (
                <li
                  key={`${duty.role}-${duty.positionTitle}`}
                  className="rounded-full border border-(--line-strong) bg-(--band-soft) px-2.5 py-0.5 text-[0.6875rem] font-medium"
                >
                  {duty.positionTitle}
                </li>
              ))}
            </ul>
          </details>
        </section>
      ) : null}
    </>
  );
}

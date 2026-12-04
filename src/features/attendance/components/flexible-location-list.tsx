"use client";

import { useState } from "react";
import { useAction } from "next-safe-action/hooks";
import { toast } from "@/components/shared/toast";
import { cn } from "@/lib/utils";
import { setFlexibleLocationAction } from "../actions/attendance";
import type { FlexibleLocationRow } from "../queries/attendance";

export function FlexibleLocationList({ people }: { people: readonly FlexibleLocationRow[] }) {
  const [state, setState] = useState(
    () => new Map(people.map((person) => [person.id, person.flexible])),
  );
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const nameOf = new Map(people.map((person) => [person.id, person.name]));

  const settle = (userId: string, flexible: boolean | null) => {
    setBusy((current) => new Set([...current].filter((id) => id !== userId)));
    if (flexible !== null) {
      setState((current) => new Map(current).set(userId, flexible));
    }
  };

  const { execute } = useAction(setFlexibleLocationAction, {
    onSuccess: ({ input }) => {
      settle(input.userId, input.flexible);
      const name = nameOf.get(input.userId) ?? "Karyawan";
      toast.success(
        input.flexible
          ? `${name} bisa absen dari mana saja.`
          : `${name} kembali absen di titik absensi.`,
      );
    },
    onError: ({ input, error }) => {
      settle(input.userId, !input.flexible);
      toast.error(error.serverError ?? "Lokasi fleksibel gagal disimpan. Coba lagi.");
    },
  });

  return (
    <ul
      aria-label="Lokasi fleksibel per karyawan"
      className="divide-y divide-(--line-soft) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
    >
      {people.map((person) => {
        const flexible = state.get(person.id) ?? false;
        const pending = busy.has(person.id);
        return (
          <li key={person.id} className="flex items-center gap-3 px-4 py-3">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[0.8125rem] font-semibold">{person.name}</span>
              <span className="block truncate text-xs text-muted-foreground">{person.roles}</span>
            </span>
            {flexible ? (
              <span className="shrink-0 rounded-full bg-info-50 px-2 py-0.5 text-[0.6875rem] font-semibold text-info-800 dark:bg-info-950 dark:text-info-200">
                Fleksibel
              </span>
            ) : null}
            <button
              type="button"
              role="switch"
              aria-checked={flexible}
              aria-label={`Lokasi fleksibel ${person.name}`}
              disabled={pending}
              onClick={() => {
                setBusy((current) => new Set(current).add(person.id));
                setState((current) => new Map(current).set(person.id, !flexible));
                execute({ userId: person.id, flexible: !flexible });
              }}
              className={cn(
                "hit-44 relative flex h-6 w-11 shrink-0 items-center rounded-full border px-0.5 transition-colors disabled:opacity-60",
                flexible
                  ? "border-primary-800 bg-primary-700"
                  : "border-(--line-strong) bg-neutral-200 dark:bg-neutral-700",
              )}
            >
              <span
                className={cn(
                  "size-5 rounded-full bg-white shadow-sm transition-transform duration-200",
                  flexible && "translate-x-[1.125rem]",
                )}
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

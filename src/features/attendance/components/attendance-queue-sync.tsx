"use client";

import { useEffect } from "react";
import { usePathname, useRouter } from "next/navigation";
import { toast } from "@/components/shared/toast";
import { ATTENDANCE_KIND_LABEL, CLOCK_RETRY_MS } from "@/config/attendance";
import { formatTimeWIB } from "@/lib/format";
import { listQueued, queueAvailable } from "../utils/clock-queue";
import { sendClock, withQueueLock } from "../utils/send-clock";

export function AttendanceQueueSync() {
  const router = useRouter();
  const pathname = usePathname();
  const onClockPage = /\/absensi\/(masuk|pulang)$/.test(pathname);

  useEffect(() => {
    if (onClockPage || !queueAvailable()) return;
    let stopped = false;
    const flush = async () => {
      if (!navigator.onLine) return;
      await withQueueLock(async () => {
        const items = await listQueued().catch(() => []);
        let changed = false;
        for (const item of items) {
          if (stopped) break;
          const outcome = await sendClock(item);
          if (outcome.kind === "tertunda") break;
          changed = true;
          const label = ATTENDANCE_KIND_LABEL[item.kind];
          if (outcome.kind === "ok") {
            toast.success(`${label} terkirim`, {
              description: `Tercatat pukul ${formatTimeWIB(outcome.result.clock_at)}.`,
            });
          } else if (outcome.kind === "di_luar_radius") {
            toast.warning(`${label} di luar titik absensi`, {
              description: "Buka Absensi untuk mengajukan absen di luar lokasi.",
            });
          } else {
            toast.error(outcome.message);
          }
        }
        if (changed && !stopped) router.refresh();
      });
    };
    void flush();
    const onOnline = () => {
      void flush();
    };
    window.addEventListener("online", onOnline);
    const timer = window.setInterval(onOnline, CLOCK_RETRY_MS);
    return () => {
      stopped = true;
      window.removeEventListener("online", onOnline);
      window.clearInterval(timer);
    };
  }, [onClockPage, router]);

  return null;
}

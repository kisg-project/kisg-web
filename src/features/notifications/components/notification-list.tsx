"use client";

import { useAction } from "next-safe-action/hooks";
import {
  Alert02Icon,
  Award01Icon,
  ArrowRight01Icon,
  BubbleChatIcon,
  Calendar03Icon,
  CalendarRemove01Icon,
  Cancel01Icon,
  Location01Icon,
  FingerPrintIcon,
  CheckmarkCircle02Icon,
  Clock01Icon,
  InboxIcon,
  LegalDocument01Icon,
  Mail01Icon,
  Megaphone01Icon,
  Task01Icon,
  UserAdd01Icon,
  UserSwitchIcon,
  Wallet01Icon,
  WorkHistoryIcon,
} from "@hugeicons/core-free-icons";
import { Icon, type AppIcon } from "@/components/shared/icon";
import { toast } from "@/components/shared/toast";
import { Button } from "@/components/ui/button";
import { formatDateTimeWIB } from "@/lib/format";
import { cn } from "@/lib/utils";
import { markAllReadAction, openNotificationAction } from "../actions";
import type { NotificationItem } from "../queries";

const KIND_ICON: Record<NotificationItem["kind"], { icon: AppIcon; tone: string }> = {
  aset_diserahkan: { icon: Task01Icon, tone: "bg-info-100 text-info-800" },
  checklist_tugas: { icon: Task01Icon, tone: "bg-primary-100 text-primary-800" },
  kontrak_kerja_tanda_tangan: { icon: LegalDocument01Icon, tone: "bg-violet-100 text-violet-700" },
  kontrak_kerja_diputuskan: { icon: LegalDocument01Icon, tone: "bg-primary-100 text-primary-700" },
  kontrak_kerja_ditandatangani: { icon: LegalDocument01Icon, tone: "bg-info-100 text-info-800" },
  mutasi_diputuskan: { icon: UserSwitchIcon, tone: "bg-primary-100 text-primary-700" },
  mutasi_berlaku: { icon: UserSwitchIcon, tone: "bg-orange-100 text-orange-700" },
  penilaian_sasaran: { icon: Award01Icon, tone: "bg-violet-100 text-violet-700" },
  penilaian_diri: { icon: Award01Icon, tone: "bg-violet-100 text-violet-700" },
  penilaian_atasan: { icon: Award01Icon, tone: "bg-warning-100 text-warning-800" },
  penilaian_hr: { icon: Award01Icon, tone: "bg-info-100 text-info-800" },
  penilaian_selesai: { icon: Award01Icon, tone: "bg-primary-100 text-primary-700" },
  sp_diputuskan: { icon: Alert02Icon, tone: "bg-primary-100 text-primary-700" },
  sp_terbit: { icon: Alert02Icon, tone: "bg-danger-100 text-danger-700" },
  sp_diterima: { icon: Alert02Icon, tone: "bg-info-100 text-info-800" },
  sp_berakhir: { icon: Alert02Icon, tone: "bg-neutral-100 text-neutral-700" },
  offboarding_tertunda: { icon: Task01Icon, tone: "bg-warning-100 text-warning-800" },
  lamaran_baru: { icon: UserAdd01Icon, tone: "bg-violet-100 text-violet-700" },
  wawancara_dijadwalkan: { icon: Calendar03Icon, tone: "bg-violet-100 text-violet-700" },
  absen_luar_lokasi_diajukan: { icon: Location01Icon, tone: "bg-orange-100 text-orange-700" },
  absen_luar_lokasi_diputuskan: {
    icon: CheckmarkCircle02Icon,
    tone: "bg-primary-100 text-primary-700",
  },
  sidik_jari_direset: { icon: FingerPrintIcon, tone: "bg-violet-100 text-violet-700" },
  lead_baru: { icon: UserAdd01Icon, tone: "bg-info-100 text-info-800" },
  lead_antrean: { icon: InboxIcon, tone: "bg-warning-100 text-warning-800" },
  lead_sla_lewat: { icon: Clock01Icon, tone: "bg-danger-100 text-danger-700" },
  persetujuan_baru: { icon: Task01Icon, tone: "bg-violet-100 text-violet-700" },
  persetujuan_pengingat: { icon: Clock01Icon, tone: "bg-warning-100 text-warning-800" },
  absen_belum_pulang: { icon: Clock01Icon, tone: "bg-orange-100 text-orange-700" },
  koreksi_absen_diajukan: { icon: Task01Icon, tone: "bg-orange-100 text-orange-700" },
  koreksi_absen_diputuskan: {
    icon: CheckmarkCircle02Icon,
    tone: "bg-primary-100 text-primary-700",
  },
  janji_temu_pengingat: { icon: Clock01Icon, tone: "bg-violet-100 text-violet-700" },
  tugas_jatuh_tempo: { icon: Task01Icon, tone: "bg-warning-100 text-warning-800" },
  hold_unit_berakhir: { icon: Clock01Icon, tone: "bg-info-100 text-info-800" },
  klaim_agen_berakhir: { icon: Clock01Icon, tone: "bg-warning-100 text-warning-800" },
  konsumen_agen_closing: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  komisi_agen_siap: { icon: Task01Icon, tone: "bg-amber-100 text-amber-800" },
  komisi_agen_dibayar: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  komisi_tim_siap: { icon: Task01Icon, tone: "bg-amber-100 text-amber-800" },
  chat_menunggu: { icon: BubbleChatIcon, tone: "bg-warning-100 text-warning-800" },
  chat_pesan: { icon: BubbleChatIcon, tone: "bg-info-100 text-info-800" },
  kontrak_karyawan_berakhir: { icon: Calendar03Icon, tone: "bg-warning-100 text-warning-800" },
  dokumen_karyawan_berakhir: { icon: Calendar03Icon, tone: "bg-warning-100 text-warning-800" },
  sertifikat_berakhir: { icon: Calendar03Icon, tone: "bg-warning-100 text-warning-800" },
  pelatihan_peserta: { icon: Calendar03Icon, tone: "bg-info-100 text-info-800" },
  pelatihan_diputuskan: { icon: Calendar03Icon, tone: "bg-info-100 text-info-800" },
  surat_hr_diajukan: { icon: Mail01Icon, tone: "bg-info-100 text-info-800" },
  surat_hr_diputuskan: { icon: Mail01Icon, tone: "bg-success-100 text-success-800" },
  cuti_diajukan: { icon: CalendarRemove01Icon, tone: "bg-orange-100 text-orange-700" },
  cuti_diputuskan: { icon: CalendarRemove01Icon, tone: "bg-primary-100 text-primary-700" },
  lembur_diajukan: { icon: WorkHistoryIcon, tone: "bg-violet-100 text-violet-700" },
  lembur_diputuskan: { icon: WorkHistoryIcon, tone: "bg-primary-100 text-primary-700" },
  kasbon_diputuskan: { icon: Wallet01Icon, tone: "bg-primary-100 text-primary-700" },
  terlambat_berulang: { icon: Clock01Icon, tone: "bg-orange-100 text-orange-700" },
  pengumuman: { icon: Megaphone01Icon, tone: "bg-warning-100 text-warning-800" },
  komisi_tim_disetujui: { icon: CheckmarkCircle02Icon, tone: "bg-sky-100 text-sky-800" },
  komisi_tim_dibayar: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  referral_hadiah_siap: { icon: Task01Icon, tone: "bg-amber-100 text-amber-800" },
  booking_perlu_verifikasi: { icon: Task01Icon, tone: "bg-amber-100 text-amber-800" },
  booking_diverifikasi: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  booking_dibatalkan: { icon: Clock01Icon, tone: "bg-danger-100 text-danger-700" },
  spr_diputuskan: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  ppjb_diputuskan: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  pembatalan_diputuskan: { icon: Cancel01Icon, tone: "bg-danger-100 text-danger-700" },
  refund_dibayar: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  pindah_unit_diputuskan: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  diskon_diputuskan: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  alih_nama_diputuskan: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  analisa_konsumen_diputuskan: {
    icon: CheckmarkCircle02Icon,
    tone: "bg-primary-100 text-primary-700",
  },
  daftar_harga_diputuskan: {
    icon: CheckmarkCircle02Icon,
    tone: "bg-primary-100 text-primary-700",
  },
  tagihan_jatuh_tempo: { icon: Clock01Icon, tone: "bg-warning-100 text-warning-800" },
  pembayaran_perlu_verifikasi: { icon: Task01Icon, tone: "bg-amber-100 text-amber-800" },
  pembayaran_diverifikasi: { icon: CheckmarkCircle02Icon, tone: "bg-primary-100 text-primary-700" },
  berkas_konsumen_ditolak: { icon: Cancel01Icon, tone: "bg-danger-100 text-danger-700" },
  kpr_tahap: { icon: Task01Icon, tone: "bg-info-100 text-info-800" },
};

function NotificationRow({ item }: { item: NotificationItem }) {
  const open = useAction(openNotificationAction, {
    onError: () => toast.error("Notifikasi gagal dibuka. Coba lagi."),
  });
  const look = KIND_ICON[item.kind];
  const unread = !item.readAt;
  return (
    <li>
      <button
        type="button"
        disabled={open.isPending}
        onClick={() => {
          open.execute({ id: item.id });
        }}
        className={cn(
          "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors hover:bg-(--band-soft) disabled:opacity-60",
          unread && "bg-(--band-soft)/60",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(look.tone, "grid size-9 shrink-0 place-items-center rounded-lg")}
        >
          <Icon icon={look.icon} size={18} />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                "min-w-0 truncate text-[0.8125rem]",
                unread ? "font-semibold" : "font-medium",
              )}
            >
              {item.title}
            </span>
            {unread ? (
              <span className="inline-flex shrink-0 items-center gap-1 text-[0.6875rem] font-medium text-primary-700">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-primary-600" />
                Baru
              </span>
            ) : null}
          </span>
          {item.body ? (
            <span className="line-clamp-2 text-xs text-muted-foreground">{item.body}</span>
          ) : null}
          <span className="text-[0.6875rem] text-muted-foreground tabular-nums">
            {formatDateTimeWIB(item.createdAt)}
          </span>
        </span>
        <Icon
          icon={ArrowRight01Icon}
          size={16}
          className="arrow-nudge mt-2.5 text-muted-foreground"
        />
      </button>
    </li>
  );
}

export function NotificationList({ items }: { items: NotificationItem[] }) {
  return (
    <ul
      aria-label="Daftar notifikasi"
      className="divide-y divide-(--line-strong) overflow-hidden rounded-xl border border-(--line-strong) bg-card"
    >
      {items.map((item) => (
        <NotificationRow key={item.id} item={item} />
      ))}
    </ul>
  );
}

export function MarkAllReadButton({ disabled }: { disabled: boolean }) {
  const mark = useAction(markAllReadAction, {
    onSuccess: () => toast.success("Semua notifikasi sudah dibaca."),
    onError: () => toast.error("Notifikasi gagal ditandai. Coba lagi."),
  });
  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      disabled={disabled || mark.isPending}
      onClick={() => {
        mark.execute();
      }}
    >
      Tandai semua dibaca
    </Button>
  );
}

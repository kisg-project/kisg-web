import { formatDateWIB } from "@/lib/format";
import type { TrainingParticipant, TrainingProgram } from "./types";

export function trainingDates(item: { startsOn: string; endsOn: string }): string {
  return item.startsOn === item.endsOn
    ? formatDateWIB(item.startsOn)
    : `${formatDateWIB(item.startsOn)} sampai ${formatDateWIB(item.endsOn)}`;
}

export type TrainingGroup = "akan_datang" | "berjalan" | "riwayat";

export function trainingGroup(program: TrainingProgram, today: string): TrainingGroup {
  if (program.status !== "terjadwal") return "riwayat";
  if (program.startsOn > today) return "akan_datang";
  return "berjalan";
}

export function attendanceSummary(participants: readonly TrainingParticipant[]): string {
  const present = participants.filter((item) => item.attendance === "hadir").length;
  const pending = participants.filter((item) => item.attendance === "terdaftar").length;
  if (participants.length === 0) return "Belum ada peserta";
  if (pending === participants.length) return `${String(participants.length)} peserta`;
  return `${String(present)} dari ${String(participants.length)} hadir`;
}

export function totalCost(program: TrainingProgram): number {
  return program.costPerPerson * program.participants.length;
}

export function parseRupiah(value: string): number {
  const digits = value.replace(/\D/g, "");
  return digits === "" ? 0 : Number(digits);
}

export function parseScore(value: string): number | null {
  const text = value.trim().replace(",", ".");
  return text === "" ? null : Number(text);
}

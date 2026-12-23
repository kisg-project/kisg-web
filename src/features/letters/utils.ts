import { LETTER_PLACEHOLDERS, type LetterPlaceholder, type LetterStatus } from "@/config/letters";
import { EMPLOYMENT_STATUS_LABEL, type EmploymentStatus } from "@/config/hr";
import { formatDateWIB, formatRupiah } from "@/lib/format";

const KEYS: readonly string[] = LETTER_PLACEHOLDERS.map((item) => item.key);
const PATTERN = /\{([a-z_]+)\}/g;

export type LetterValues = Record<LetterPlaceholder, string>;

export function unknownLetterPlaceholders(text: string): string[] {
  const found = [...text.matchAll(PATTERN)].map((match) => match[1] ?? "");
  return [...new Set(found.filter((key) => !KEYS.includes(key)))];
}

export function fillLetter(text: string, values: LetterValues): string {
  return text.replace(PATTERN, (match, key: string) =>
    KEYS.includes(key) ? values[key as LetterPlaceholder] : match,
  );
}

export function letterValues(input: {
  fullName: string;
  nip: string | null;
  position: string | null;
  department: string | null;
  employmentStatus: EmploymentStatus | null;
  joinedOn: string | null;
  endsOn: string | null;
  monthlyPay: number | null;
  purpose: string;
  destination: string | null;
  taskStartsOn: string | null;
  taskEndsOn: string | null;
  company: string;
}): LetterValues {
  const date = (value: string | null) => (value ? formatDateWIB(value) : "-");
  return {
    nama: input.fullName,
    nip: input.nip ?? "-",
    jabatan: input.position ?? "-",
    departemen: input.department ?? "-",
    status: input.employmentStatus ? EMPLOYMENT_STATUS_LABEL[input.employmentStatus] : "-",
    mulai: date(input.joinedOn),
    berakhir: date(input.endsOn),
    gaji: input.monthlyPay === null ? "-" : formatRupiah(input.monthlyPay),
    keperluan: input.purpose,
    tujuan: input.destination ?? "-",
    tugas_mulai: date(input.taskStartsOn),
    tugas_selesai: date(input.taskEndsOn),
    perusahaan: input.company,
  };
}

export type LetterGroup = "periksa" | "proses" | "terbit" | "lainnya";

export const LETTER_GROUP_LABEL: Record<LetterGroup, string> = {
  periksa: "Perlu diperiksa",
  proses: "Menunggu persetujuan",
  terbit: "Terbit",
  lainnya: "Ditolak dan dibatalkan",
};

export function letterGroup(status: LetterStatus): LetterGroup {
  if (status === "diajukan" || status === "dikembalikan") return "periksa";
  if (status === "menunggu") return "proses";
  if (status === "terbit") return "terbit";
  return "lainnya";
}

export function letterFileName(number: string): string {
  return `surat-${number.toLowerCase()}.pdf`;
}

import { z } from "zod";
import {
  EDUCATION_LEVELS,
  EMPLOYMENT_NEEDS_END,
  EMPLOYMENT_STATUSES,
  FAMILY_RELATIONS,
  GENDERS,
  MARITAL_STATUSES,
} from "@/config/hr";
import { normalizePhoneID, toJakartaDateString } from "@/lib/format";

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${String(max)} karakter.`)
    .optional()
    .transform((value) => value || null);

const optionalDate = (label: string) =>
  z
    .union([z.literal(""), z.iso.date(`Tanggal ${label} tidak valid.`)])
    .optional()
    .transform((value) => value || null);

const optionalEnum = <T extends readonly [string, ...string[]]>(values: T) =>
  z
    .union([z.literal(""), z.enum(values)])
    .optional()
    .transform((value) => (value ? value : null));

const digits = (label: string, pattern: RegExp, hint: string) =>
  z
    .string()
    .optional()
    .transform((value) => (value ?? "").replace(/[\s.-]/g, ""))
    .refine((value) => value === "" || pattern.test(value), `${label} ${hint}.`)
    .transform((value) => value || null);

export const employmentSchema = z
  .object({
    userId: z.uuid(),
    employmentStatus: z.enum(EMPLOYMENT_STATUSES, "Pilih status kerja."),
    joinedOn: z.iso.date("Isi tanggal masuk."),
    endsOn: optionalDate("berakhir"),
    workLocationId: z.uuid().nullable(),
    managerId: z.uuid().nullable(),
  })
  .superRefine((value, ctx) => {
    const needsEnd = EMPLOYMENT_NEEDS_END.includes(value.employmentStatus);
    if (needsEnd && !value.endsOn) {
      ctx.addIssue({ code: "custom", path: ["endsOn"], message: "Isi tanggal berakhir." });
    }
    if (value.endsOn && value.endsOn < value.joinedOn) {
      ctx.addIssue({
        code: "custom",
        path: ["endsOn"],
        message: "Tanggal berakhir tidak boleh sebelum tanggal masuk.",
      });
    }
    if (value.managerId === value.userId) {
      ctx.addIssue({
        code: "custom",
        path: ["managerId"],
        message: "Atasan tidak boleh diri sendiri.",
      });
    }
  })
  .transform((value) => ({
    ...value,
    endsOn: value.employmentStatus === "tetap" ? null : value.endsOn,
  }));
export type EmploymentInput = z.input<typeof employmentSchema>;

export const personalSchema = z
  .object({
    userId: z.uuid(),
    birthPlace: text("Tempat lahir", 60),
    birthDate: optionalDate("lahir"),
    gender: optionalEnum(GENDERS),
    maritalStatus: optionalEnum(MARITAL_STATUSES),
    address: text("Alamat KTP", 300),
    domicileAddress: text("Alamat domisili", 300),
    emergencyName: text("Nama kontak darurat", 80),
    emergencyRelation: text("Hubungan kontak darurat", 30),
    emergencyPhone: z
      .string()
      .trim()
      .optional()
      .transform((value, ctx) => {
        if (!value) return null;
        const phone = normalizePhoneID(value);
        if (!phone) {
          ctx.addIssue({ code: "custom", message: "Nomor HP kontak darurat tidak valid." });
          return z.NEVER;
        }
        return phone;
      }),
    educationLevel: optionalEnum(EDUCATION_LEVELS),
    educationInstitution: text("Nama sekolah atau kampus", 120),
    educationMajor: text("Jurusan", 80),
    graduationYear: z
      .union([z.literal(""), z.coerce.number().int("Tahun lulus tanpa koma.")])
      .optional()
      .transform((value) => (value === "" || value === undefined ? null : value))
      .pipe(
        z
          .number()
          .min(1950, "Tahun lulus minimal 1950.")
          .max(new Date().getFullYear() + 5, "Tahun lulus terlalu jauh.")
          .nullable(),
      ),
  })
  .superRefine((value, ctx) => {
    if (
      value.birthDate &&
      (value.birthDate < "1940-01-01" || value.birthDate > toJakartaDateString(new Date()))
    ) {
      ctx.addIssue({ code: "custom", path: ["birthDate"], message: "Tanggal lahir tidak valid." });
    }
  });
export type PersonalInput = z.input<typeof personalSchema>;

export const familyMemberSchema = z.object({
  id: z.uuid().optional(),
  userId: z.uuid(),
  fullName: z
    .string()
    .trim()
    .min(2, "Isi nama anggota keluarga.")
    .max(80, "Nama maksimal 80 karakter."),
  relation: z.enum(FAMILY_RELATIONS, "Pilih hubungan keluarga."),
  birthDate: optionalDate("lahir"),
  isDependent: z.boolean(),
});
export type FamilyMemberInput = z.input<typeof familyMemberSchema>;

export const removeFamilyMemberSchema = z.object({ id: z.uuid() });

export const sensitiveSchema = z.object({
  userId: z.uuid(),
  nik: digits("NIK", /^[0-9]{16}$/, "harus 16 angka"),
  npwp: digits("NPWP", /^[0-9]{15,16}$/, "harus 15 atau 16 angka"),
  bankName: text("Nama bank", 40),
  bankAccountNumber: digits("Nomor rekening", /^[0-9]{6,20}$/, "harus 6 sampai 20 angka"),
  bankAccountName: text("Nama pemilik rekening", 80),
  bpjsKesehatan: digits("Nomor BPJS Kesehatan", /^[0-9]{13}$/, "harus 13 angka"),
  bpjsKetenagakerjaan: digits(
    "Nomor BPJS Ketenagakerjaan",
    /^[0-9]{8,16}$/,
    "harus 8 sampai 16 angka",
  ),
});
export type SensitiveInput = z.input<typeof sensitiveSchema>;

import { z } from "zod";
import { MAX_COMPETENCIES, MAX_GOALS } from "@/config/performance";
import { toJakartaDateString } from "@/lib/format";

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const optionalText = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} maksimal ${max.toLocaleString("id-ID")} karakter.`)
    .optional()
    .transform((value) => value || null);

export const cycleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(5, "Tulis nama periode minimal 5 karakter.")
      .max(80, "Nama periode maksimal 80 karakter."),
    periodStart: z.string().regex(DATE, "Isi awal periode."),
    periodEnd: z.string().regex(DATE, "Isi akhir periode."),
    selfDue: z.string().regex(DATE, "Isi tenggat penilaian diri."),
    managerDue: z.string().regex(DATE, "Isi tenggat penilaian atasan."),
  })
  .superRefine((value, context) => {
    const issue = (path: string, message: string) => {
      context.addIssue({ code: "custom", path: [path], message });
    };
    if (value.periodEnd <= value.periodStart)
      issue("periodEnd", "Akhir periode harus setelah awal periode.");
    if (value.selfDue < toJakartaDateString(new Date()))
      issue("selfDue", "Tenggat penilaian diri paling cepat hari ini.");
    if (value.managerDue < value.selfDue)
      issue("managerDue", "Tenggat atasan tidak boleh sebelum tenggat penilaian diri.");
  });
export type CycleInput = z.input<typeof cycleSchema>;

export const goalSchema = z.object({
  title: z
    .string()
    .trim()
    .min(3, "Tulis nama sasaran minimal 3 karakter.")
    .max(120, "Nama sasaran maksimal 120 karakter."),
  target: optionalText(300, "Target"),
  weight: z
    .number("Isi bobot.")
    .int("Bobot tanpa desimal.")
    .min(1, "Bobot minimal 1 persen.")
    .max(100, "Bobot maksimal 100 persen."),
});

export const goalsSchema = z
  .object({
    reviewId: z.uuid(),
    goals: z
      .array(goalSchema)
      .min(1, "Tambahkan minimal satu sasaran.")
      .max(MAX_GOALS, `Maksimal ${String(MAX_GOALS)} sasaran.`),
  })
  .superRefine((value, context) => {
    const total = value.goals.reduce((sum, goal) => sum + goal.weight, 0);
    if (total !== 100)
      context.addIssue({
        code: "custom",
        path: ["goals"],
        message: `Total bobot harus 100 persen (sekarang ${String(total)}).`,
      });
  });
export type GoalsInput = z.input<typeof goalsSchema>;

export const scoresSchema = z.object({
  reviewId: z.uuid(),
  scores: z
    .array(
      z.object({
        id: z.uuid(),
        score: z.number("Pilih nilai.").int().min(1, "Pilih nilai.").max(5, "Pilih nilai."),
        note: optionalText(500, "Catatan"),
      }),
    )
    .min(1, "Beri nilai untuk semua butir."),
  comment: optionalText(1000, "Komentar"),
});
export type ScoresInput = z.input<typeof scoresSchema>;

export const managerScoresSchema = scoresSchema.extend({
  comment: z
    .string("Tulis catatan atasan minimal 5 karakter.")
    .trim()
    .min(5, "Tulis catatan atasan minimal 5 karakter.")
    .max(1000, "Catatan maksimal 1.000 karakter."),
});

export const reviewIdSchema = z.object({ reviewId: z.uuid() });

export const returnSchema = z.object({
  reviewId: z.uuid(),
  note: z
    .string("Tulis alasan pengembalian minimal 5 karakter.")
    .trim()
    .min(5, "Tulis alasan pengembalian minimal 5 karakter.")
    .max(1000, "Alasan maksimal 1.000 karakter."),
});

export const finalizeSchema = z.object({
  reviewId: z.uuid(),
  note: optionalText(1000, "Catatan"),
});

export const acknowledgeSchema = z.object({
  reviewId: z.uuid(),
  comment: optionalText(1000, "Komentar"),
});

export const cycleIdSchema = z.object({ cycleId: z.uuid() });

export const weightSchema = z.object({
  goalWeight: z
    .number("Isi bobot sasaran.")
    .int("Bobot tanpa desimal.")
    .min(0, "Bobot minimal 0 persen.")
    .max(100, "Bobot maksimal 100 persen."),
});

export const competencySchema = z.object({
  name: z
    .string()
    .trim()
    .min(3, "Tulis nama kompetensi minimal 3 karakter.")
    .max(120, "Nama kompetensi maksimal 120 karakter."),
  description: z
    .string()
    .trim()
    .max(300, "Keterangan maksimal 300 karakter.")
    .optional()
    .transform((value) => value ?? ""),
});

export const templateSchema = z.object({
  positionId: z.uuid().nullable(),
  items: z
    .array(competencySchema)
    .min(1, "Tambahkan minimal satu kompetensi.")
    .max(MAX_COMPETENCIES, `Maksimal ${String(MAX_COMPETENCIES)} kompetensi.`),
});
export type TemplateInput = z.input<typeof templateSchema>;

export const templatePositionSchema = z.object({ positionId: z.uuid() });

export const performanceExportSchema = z.object({
  cycleId: z.uuid(),
  format: z.enum(["xlsx", "pdf"]),
});

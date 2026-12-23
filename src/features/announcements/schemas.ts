import { z } from "zod";
import {
  ANNOUNCEMENT_AUDIENCES,
  ANNOUNCEMENT_FILE_MAX_BYTES,
  ANNOUNCEMENT_FILE_TYPES,
  ANNOUNCEMENT_MAX_FILES,
  ANNOUNCEMENT_SCHEDULE_DAYS,
} from "@/config/announcements";
import { PORTAL_ROLES } from "@/config/roles";
import { scheduleTooFar } from "./utils";

export const announcementFileSchema = z.object({
  path: z.string().min(3).max(200),
  name: z.string().trim().min(1).max(120),
  mime: z.enum(ANNOUNCEMENT_FILE_TYPES),
  size: z.number().int().min(1).max(ANNOUNCEMENT_FILE_MAX_BYTES),
});
export type AnnouncementFileInput = z.infer<typeof announcementFileSchema>;

export const announcementSchema = z
  .object({
    id: z.uuid().nullable(),
    title: z
      .string()
      .trim()
      .min(3, "Isi judul minimal 3 karakter.")
      .max(120, "Judul paling panjang 120 karakter."),
    body: z
      .string()
      .trim()
      .min(10, "Isi pengumuman minimal 10 karakter.")
      .max(5000, "Isi pengumuman paling panjang 5.000 karakter."),
    audience: z.enum(ANNOUNCEMENT_AUDIENCES, { error: "Pilih penerima." }),
    departmentIds: z.array(z.uuid()).max(50),
    roles: z.array(z.enum(PORTAL_ROLES)).max(50),
    locationIds: z.array(z.uuid()).max(50),
    mustRead: z.boolean(),
    publishAt: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Pilih tanggal dan jam tayang.")
      .or(z.literal("")),
    files: z
      .array(announcementFileSchema)
      .max(
        ANNOUNCEMENT_MAX_FILES,
        `Lampiran paling banyak ${String(ANNOUNCEMENT_MAX_FILES)} berkas.`,
      ),
  })
  .superRefine((value, ctx) => {
    if (value.audience === "departemen" && value.departmentIds.length === 0)
      ctx.addIssue({
        code: "custom",
        message: "Pilih minimal satu departemen.",
        path: ["departmentIds"],
      });
    if (value.audience === "role" && value.roles.length === 0)
      ctx.addIssue({ code: "custom", message: "Pilih minimal satu role.", path: ["roles"] });
    if (value.audience === "lokasi" && value.locationIds.length === 0)
      ctx.addIssue({
        code: "custom",
        message: "Pilih minimal satu lokasi kerja.",
        path: ["locationIds"],
      });
    if (value.publishAt && scheduleTooFar(value.publishAt))
      ctx.addIssue({
        code: "custom",
        message: `Jadwal tayang paling lama ${String(ANNOUNCEMENT_SCHEDULE_DAYS)} hari ke depan.`,
        path: ["publishAt"],
      });
  });
export type AnnouncementInput = z.infer<typeof announcementSchema>;

export const announcementIdSchema = z.object({ id: z.uuid() });

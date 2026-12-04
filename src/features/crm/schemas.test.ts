import { describe, expect, it } from "vitest";
import {
  agendaInstant,
  appointmentOutcomeSchema,
  appointmentSchema,
  leadTaskSchema,
} from "./schemas";

const LEAD = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const CLIENT = "5d3f1c2b-8a7e-4f6d-9c0b-1a2b3c4d5e6f";

describe("agenda lead", () => {
  it("jadwal valid, lokasi kosong jadi undefined", () => {
    const parsed = appointmentSchema.parse({
      leadId: LEAD,
      kind: "survei",
      date: "2026-12-05",
      time: "10:30",
      location: "  ",
      clientId: CLIENT,
    });
    expect(parsed.location).toBeUndefined();
    expect(agendaInstant(parsed.date, parsed.time)).toBe("2026-12-05T10:30:00+07:00");
  });

  it("jam dan tanggal salah ditolak dengan pesan jelas", () => {
    const result = appointmentSchema.safeParse({
      leadId: LEAD,
      kind: "survei",
      date: "besok",
      time: "25:00",
      clientId: CLIENT,
    });
    expect(result.success).toBe(false);
    const messages = result.error?.issues.map((issue) => issue.message) ?? [];
    expect(messages).toContain("Pilih tanggal.");
    expect(messages).toContain("Isi jam, contoh 10:00.");
  });

  it("hasil selesai wajib ditulis, tidak datang boleh tanpa keterangan", () => {
    const done = appointmentOutcomeSchema.safeParse({ id: LEAD, status: "selesai", outcome: "ok" });
    expect(done.error?.issues[0]?.message).toBe("Tulis hasil minimal 5 karakter.");
    expect(appointmentOutcomeSchema.safeParse({ id: LEAD, status: "tidak_datang" }).success).toBe(
      true,
    );
  });

  it("tugas minimal 3 karakter", () => {
    const result = leadTaskSchema.safeParse({
      leadId: LEAD,
      title: "ok",
      date: "2026-12-05",
      time: "16:00",
      clientId: CLIENT,
    });
    expect(result.error?.issues[0]?.message).toBe("Tulis tugas minimal 3 karakter.");
  });
});

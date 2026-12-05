import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

test.describe("Dashboard direktur utama", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("widget jam kerja, persetujuan, tabel kehadiran, dan jadwal", async ({ page }) => {
    const employee = await createPortalUser({ role: "marketing", prefix: "dasbor" });
    await adminClient()
      .from("attendance_records")
      .insert({
        user_id: employee.id,
        work_date: todayWib(),
        clock_in_at: new Date().toISOString(),
        clock_in_lat: -6.25,
        clock_in_lng: 107.05,
        clock_in_photo_path: `${employee.id}/${todayWib()}/masuk-dasbor.webp`,
        late_minutes: 100_000,
      });
    await adminClient().from("work_reports").insert({
      user_id: employee.id,
      work_date: todayWib(),
      kind: "rencana",
      content: "Survei calon pembeli di lokasi proyek.",
    });

    await page.goto("/portal/owner");
    await expect(page.getByRole("list", { name: "Role" }).getByRole("listitem")).toHaveCount(1);
    await expect(page.getByRole("region", { name: "Tugas jabatan yang belum terisi" })).toHaveCount(
      0,
    );
    const clock = page.getByRole("region", { name: "Jam kerja hari ini" });
    await expect(clock.getByText(/^\d{2}:\d{2}:\d{2}$/)).toBeVisible();
    await expect(clock.getByText(/^Hadir \d+ dari \d+$/)).toBeVisible();

    await expect(page.getByRole("region", { name: "Persetujuan" })).toBeVisible();

    const attention = page.getByRole("region", { name: "Perlu perhatian" });
    const row = attention
      .getByRole("list", { name: "Karyawan perlu perhatian" })
      .getByRole("listitem")
      .filter({ hasText: employee.fullName });
    await expect(row).toHaveCount(1);
    await expect(row.getByText("Terlambat", { exact: true })).toBeVisible();
    await expect(attention.getByRole("searchbox")).toHaveCount(0);

    const schedule = page.getByRole("region", { name: "Jadwal" });
    const agenda = schedule.getByRole("list", { name: "Agenda hari ini" });
    await expect(agenda.getByText("Kehadiran")).toBeVisible();
    await expect(agenda.getByText(/terlambat/)).toBeVisible();
    await expectNoA11yViolations(page);
  });
});

import { randomInt, randomUUID } from "node:crypto";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

function tomorrowWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + 86_400_000),
  );
}

async function marketingWithLead(prefix: string): Promise<{
  marketing: TestUser;
  lead: { id: string; name: string };
}> {
  const marketing = await createPortalUser({ role: "marketing", prefix });
  const admin = adminClient();
  await admin
    .from("crm_marketing_settings")
    .insert({ user_id: marketing.id, accepts_leads: false });
  const name = `Konsumen ${randomUUID().slice(0, 6)}`;
  const { data, error } = await admin
    .from("leads")
    .insert({
      full_name: name,
      phone: `+62812${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "website",
      owner_id: marketing.id,
      consent_pdp_at: new Date().toISOString(),
      consent_text_version: "uji",
    })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat lead test: ${error.message}`);
  return { marketing, lead: { id: data.id, name } };
}

test.describe("Agenda CRM", () => {
  test("jadwalkan survei, catat hasil, lalu tugas follow-up sampai selesai", async ({ page }) => {
    const { marketing, lead } = await marketingWithLead("agenda");
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto(`/portal/crm/${lead.id}`);

    const agenda = page.getByRole("region", { name: "Jadwal dan tugas" });
    await expect(agenda.getByText("Belum ada jadwal atau tugas")).toBeVisible();
    await agenda.getByRole("button", { name: "Jadwalkan" }).click();
    const schedule = page.getByRole("dialog", { name: "Jadwalkan survei atau janji temu" });
    await schedule.getByLabel("Tanggal", { exact: true }).fill(tomorrowWib());
    await schedule.getByLabel("Jam", { exact: true }).fill("10:30");
    await schedule.getByLabel("Lokasi (opsional)").fill("Kantor pemasaran SGV");
    await expectNoA11yViolations(page);
    await schedule.getByRole("button", { name: "Simpan jadwal" }).click();
    await expect(page.getByText("Jadwal tersimpan.")).toBeVisible();
    const list = agenda.getByRole("list", { name: "Jadwal dan tugas lead" });
    await expect(list.getByText(/Survei lokasi,/)).toBeVisible();
    await expect(list.getByText("Kantor pemasaran SGV")).toBeVisible();
    await expect(list.getByText("Terjadwal", { exact: true })).toBeVisible();

    const { data: appointment } = await adminClient()
      .from("lead_appointments")
      .select("id, kind, status, starts_at, assigned_to")
      .eq("lead_id", lead.id)
      .single();
    expect(appointment).toMatchObject({
      kind: "survei",
      status: "terjadwal",
      assigned_to: marketing.id,
    });
    expect(Date.parse(appointment?.starts_at ?? "")).toBe(
      Date.parse(`${tomorrowWib()}T10:30:00+07:00`),
    );

    await page.goto("/portal/crm");
    await expect(
      page.getByRole("list", { name: "Agenda saya" }).getByText(`Survei lokasi, ${lead.name}`),
    ).toBeVisible();
    await expectResponsive(page);
    await page.goto(`/portal/crm/${lead.id}`);

    await list.getByRole("button", { name: "Catat hasil survei lokasi" }).click();
    const outcome = page.getByRole("dialog", { name: "Hasil survei lokasi" });
    await outcome.getByRole("button", { name: "Simpan hasil" }).click();
    await expect(outcome.getByText("Tulis hasil minimal 5 karakter.")).toBeVisible();
    await outcome
      .getByLabel("Hasil dan tindak lanjut")
      .fill("Suka tipe 36, minta simulasi KPR 15 tahun.");
    await outcome.getByRole("button", { name: "Simpan hasil" }).click();
    await expect(page.getByText("Hasil jadwal tercatat.")).toBeVisible();
    await expect(list.getByText("Selesai", { exact: true })).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Riwayat" })
        .getByText(/Survei lokasi selesai: Suka tipe 36/),
    ).toBeVisible();

    await agenda.getByRole("button", { name: "Tugas" }).click();
    const task = page.getByRole("dialog", { name: "Tambah tugas follow-up" });
    await task.getByLabel("Tugas", { exact: true }).fill("Kirim simulasi KPR");
    await task.getByRole("button", { name: "Simpan tugas" }).click();
    await expect(page.getByText("Tugas tersimpan.")).toBeVisible();
    await list.getByRole("button", { name: "Tandai selesai: Kirim simulasi KPR" }).click();
    await expect(page.getByText("Tugas selesai.")).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("lead_tasks")
          .select("done_at")
          .eq("lead_id", lead.id)
          .single();
        return data?.done_at ?? null;
      })
      .not.toBeNull();
    await expect(
      page.getByRole("region", { name: /Notifications/ }).getByRole("listitem"),
    ).toHaveCount(0, {
      timeout: 15_000,
    });
    await expectNoA11yViolations(page);
  });

  test("pengingat survei dikirim ke marketing pemilik lead", async () => {
    const { marketing, lead } = await marketingWithLead("ingat-survei");
    const { data: appointment } = await adminClient()
      .from("lead_appointments")
      .insert({
        lead_id: lead.id,
        kind: "survei",
        starts_at: new Date(Date.now() + 20 * 60_000).toISOString(),
        assigned_to: marketing.id,
      })
      .select("id")
      .single();
    await adminClient().rpc("crm_agenda_sweep");
    const { data } = await adminClient()
      .from("notifications")
      .select("kind, title, href")
      .eq("user_id", marketing.id)
      .eq("dedupe_key", `janji-temu:${appointment?.id ?? ""}`);
    expect(data).toEqual([
      {
        kind: "janji_temu_pengingat",
        title: `Survei ${lead.name}`,
        href: `/portal/crm/${lead.id}`,
      },
    ]);
  });
});

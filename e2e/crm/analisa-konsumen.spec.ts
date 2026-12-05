import { randomInt, randomUUID } from "node:crypto";
import type { Browser, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

async function fakeCamera(page: Page) {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const context = canvas.getContext("2d");
      const draw = () => {
        if (!context) return;
        context.fillStyle = "#556677";
        context.fillRect(0, 0, 640, 640);
        context.fillStyle = "#e8c3a0";
        context.beginPath();
        context.arc(320, 300, 170, 0, Math.PI * 2);
        context.fill();
        requestAnimationFrame(draw);
      };
      draw();
      return Promise.resolve(canvas.captureStream(15));
    };
  });
}

async function login(browser: Browser, user: TestUser, camera = false): Promise<Page> {
  const context = await browser.newContext({ storageState: undefined });
  const page = await context.newPage();
  if (camera) await fakeCamera(page);
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
  return page;
}

async function seed(marketing: TestUser) {
  await adminClient()
    .from("sales_settings")
    .update({
      dp_min_percent: 10,
      max_cash_bertahap_months: 12,
      max_inhouse_months: 36,
      analysis_max_ratio: 35,
    })
    .eq("id", true);
  const slug = `uji-analisa-${randomUUID().slice(0, 6)}`;
  const { data: project } = await adminClient()
    .from("projects")
    .insert({ slug, name: `Proyek ${slug}`, status: "tersedia" })
    .select("id, name")
    .single();
  const block = `A${String(randomInt(100, 999))}`;
  const { data: unit } = await adminClient()
    .from("units")
    .insert({
      project_id: project?.id ?? "",
      block,
      number: "1",
      code: `${block}-1`,
      price: 500_000_000,
      status: "tersedia",
    })
    .select("id, code")
    .single();
  const leadName = `Calon Analisa ${randomUUID().slice(0, 6)}`;
  const { data: lead } = await adminClient()
    .from("leads")
    .insert({
      full_name: leadName,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: marketing.id,
      stage: "prospek",
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  return {
    projectName: project?.name ?? "",
    unitId: unit?.id ?? "",
    unitCode: unit?.code ?? "",
    leadId: lead?.id ?? "",
    leadName,
  };
}

async function decide(page: Page, number: string, decision: "Setujui" | "Tolak", note?: string) {
  await page.goto("/portal/persetujuan");
  const card = page.getByRole("listitem", { name: `Analisa ${number}` });
  await expect(card.getByText(/^Rekomendasi:/)).toBeVisible();
  await card.getByRole("button", { name: decision }).click();
  const dialog = page.getByRole("dialog", { name: `${decision} pengajuan` });
  if (note) await dialog.getByLabel("Alasan penolakan").fill(note);
  await dialog.getByRole("button", { name: decision }).click();
  await page
    .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
    .getByRole("button", { name: "Ambil foto (mode uji)" })
    .click();
  await expect(
    page.getByText(decision === "Setujui" ? "Pengajuan disetujui." : "Pengajuan ditolak."),
  ).toBeVisible();
}

test.describe("Analisa konsumen", () => {
  test("marketing mengajukan analisa KPR, owner menyetujui, lalu PDF berisi cap diunduh", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "analisa" });
    const data = await seed(marketing);
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/${data.leadId}`);
    const section = page.getByRole("region", { name: "Analisa konsumen" });
    await expect(section.getByText("Belum ada analisa")).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    const label = `Analisa konsumen ${data.leadName}`;
    await section.getByRole("button", { name: label }).click();
    const dialog = page.getByRole("dialog", { name: label });
    await expect(dialog.getByLabel("Nama sesuai KTP")).toHaveValue(data.leadName);
    await dialog.getByRole("button", { name: "Ajukan analisa" }).click();
    await expect(dialog.getByText("Isi penghasilan per bulan.")).toBeVisible();
    await expect(dialog.getByText("Pilih unit atau isi harga rumah.")).toBeVisible();
    await expect(dialog.getByText("Tulis kesimpulan marketing, minimal 10 huruf.")).toBeVisible();

    await dialog.getByLabel("NIK (opsional)").fill("3216");
    await dialog.getByRole("combobox", { name: "Status pernikahan" }).click();
    await page.getByRole("option", { name: "Menikah", exact: true }).click();
    await dialog.getByLabel("Jumlah tanggungan").fill("2");
    await dialog.getByLabel("Tempat kerja atau usaha").fill("PT Maju Bersama");
    await dialog.getByLabel("Jabatan").fill("Supervisor");
    await dialog.getByLabel("Lama bekerja (tahun)").fill("5");
    await dialog.getByLabel("Penghasilan per bulan (Rp)").fill("15000000");
    await dialog.getByLabel("Penghasilan pasangan (Rp)").fill("5000000");
    await dialog.getByLabel("Cicilan berjalan (Rp)").fill("2000000");
    await dialog.getByLabel("Biaya hidup (Rp)").fill("5000000");
    await dialog.getByRole("combobox", { name: "Unit" }).click();
    await page
      .getByRole("option", { name: `${data.unitCode}, ${data.projectName}, Rp 500.000.000` })
      .click();
    await expect(dialog.getByLabel("Harga rumah (Rp)")).toHaveCount(0);
    await dialog.getByLabel("Kemampuan uang muka (Rp)").fill("60000000");
    await dialog.getByLabel("Tenor KPR (tahun)").fill("15");
    await dialog.getByLabel("Bunga KPR (% per tahun)").fill("0");

    const result = dialog.getByRole("region", { name: "Hasil analisa" });
    await expect(result.getByText("Rp 20.000.000", { exact: true })).toBeVisible();
    await expect(result.getByText("Rp 2.444.444 per bulan")).toBeVisible();
    await expect(result.getByText("22,22%")).toBeVisible();
    await expect(result.getByText("Rekomendasi: KPR bank")).toBeVisible();

    await dialog
      .getByLabel("Kesimpulan marketing")
      .fill("Penghasilan suami istri stabil, cocok KPR 15 tahun.");
    await dialog.getByRole("button", { name: "Ajukan analisa" }).click();
    await expect(dialog.getByText("NIK harus 16 angka.")).toBeVisible();
    await dialog.getByLabel("NIK (opsional)").fill("3216010101900001");
    await dialog.getByRole("button", { name: "Ajukan analisa" }).click();
    await expect(page.getByText("Analisa konsumen diajukan untuk persetujuan.")).toBeVisible();

    const { data: row } = await adminClient()
      .from("consumer_analyses")
      .select(
        "id, number, status, price, unit_id, nik, marital_status, dependents, total_income, kpr_installment, kpr_ratio, max_installment, recommendation, requested_by",
      )
      .eq("lead_id", data.leadId)
      .single();
    expect(row).toMatchObject({
      status: "menunggu",
      price: 500_000_000,
      unit_id: data.unitId,
      nik: "3216010101900001",
      marital_status: "menikah",
      dependents: 2,
      total_income: 20_000_000,
      kpr_installment: 2_444_444,
      kpr_ratio: 22.22,
      max_installment: 5_000_000,
      recommendation: "kpr",
      requested_by: marketing.id,
    });
    const number = row?.number ?? "";
    expect(number).toMatch(/^AK\/KIS\/\d{4}\/\d{2}\/\d{4}$/);
    const { count } = await adminClient()
      .from("approval_tasks")
      .select("id", { count: "exact", head: true })
      .eq("doc_type", "analisa_konsumen")
      .eq("doc_id", row?.id ?? "")
      .eq("status", "menunggu");
    expect(count).toBe(1);
    await expect(
      section
        .getByRole("listitem", { name: `Analisa ${number}` })
        .getByText("Menunggu persetujuan"),
    ).toBeVisible();
    await expect(section.getByRole("button", { name: label })).toHaveCount(0);

    const owner = await createPortalUser({ role: "owner", prefix: "owner-analisa" });
    const ownerPage = await login(browser, owner, true);
    await decide(ownerPage, number, "Setujui");
    await ownerPage.context().close();

    const { data: approved } = await adminClient()
      .from("consumer_analyses")
      .select("status, decided_by")
      .eq("id", row?.id ?? "")
      .single();
    expect(approved).toEqual({ status: "disetujui", decided_by: owner.id });

    await page.reload();
    const card = section.getByRole("listitem", { name: `Analisa ${number}` });
    await expect(card.getByText("Disetujui")).toBeVisible();
    await card.getByRole("button", { name: /^Lihat detail/ }).click();
    const detail = page.getByRole("dialog", { name: `Analisa ${number}` });
    await expect(detail.getByRole("list", { name: `Persetujuan ${number}` })).toContainText(
      "Disetujui oleh",
    );
    const download = page.waitForEvent("download");
    await detail.getByRole("button", { name: `Unduh PDF ${number}` }).click();
    expect((await download).suggestedFilename()).toBe(
      `${number.replaceAll("/", "-").toLowerCase()}.pdf`,
    );
    await page.context().close();
  });

  test("analisa belum layak menampilkan alasan, owner menolak, marketing bisa mengajukan ulang", async ({
    browser,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "analisa-tolak" });
    const data = await seed(marketing);
    const page = await login(browser, marketing);
    await page.goto(`/portal/crm/${data.leadId}`);
    const section = page.getByRole("region", { name: "Analisa konsumen" });
    const label = `Analisa konsumen ${data.leadName}`;
    await section.getByRole("button", { name: label }).click();
    const dialog = page.getByRole("dialog", { name: label });
    await dialog.getByRole("combobox", { name: "Jenis pekerjaan" }).click();
    await page.getByRole("option", { name: "Lainnya", exact: true }).click();
    await dialog.getByLabel("Penghasilan per bulan (Rp)").fill("5000000");
    await dialog.getByLabel("Biaya hidup (Rp)").fill("3000000");
    await dialog.getByLabel("Harga rumah (Rp)").fill("800000000");
    await dialog.getByLabel("Kemampuan uang muka (Rp)").fill("10000000");

    const result = dialog.getByRole("region", { name: "Hasil analisa" });
    await expect(result.getByText("Rekomendasi: Belum layak")).toBeVisible();
    const reasons = result.getByRole("list", { name: "Catatan analisa" });
    await expect(reasons.getByText(/^Uang muka kurang Rp 70\.000\.000/)).toBeVisible();
    await expect(reasons.getByText("KPR butuh bukti penghasilan tetap atau usaha.")).toBeVisible();

    await dialog
      .getByLabel("Kesimpulan marketing")
      .fill("Penghasilan belum cukup, tawarkan unit lebih kecil.");
    await dialog.getByRole("button", { name: "Ajukan analisa" }).click();
    await expect(page.getByText("Analisa konsumen diajukan untuk persetujuan.")).toBeVisible();

    const { data: row } = await adminClient()
      .from("consumer_analyses")
      .select("id, number, unit_id, price, recommendation, reasons")
      .eq("lead_id", data.leadId)
      .single();
    expect(row).toMatchObject({ unit_id: null, price: 800_000_000, recommendation: "belum_layak" });
    expect(row?.reasons).toContain("KPR butuh bukti penghasilan tetap atau usaha.");

    const owner = await createPortalUser({ role: "owner", prefix: "owner-analisa-tolak" });
    const ownerPage = await login(browser, owner, true);
    await decide(
      ownerPage,
      row?.number ?? "",
      "Tolak",
      "Cari unit dengan harga di bawah 400 juta.",
    );
    await ownerPage.context().close();

    const { data: rejected } = await adminClient()
      .from("consumer_analyses")
      .select("status, decision_note")
      .eq("id", row?.id ?? "")
      .single();
    expect(rejected).toEqual({
      status: "ditolak",
      decision_note: "Cari unit dengan harga di bawah 400 juta.",
    });
    await expect
      .poll(async () => {
        const { data: notice } = await adminClient()
          .from("notifications")
          .select("title")
          .eq("user_id", marketing.id)
          .eq("kind", "analisa_konsumen_diputuskan");
        return (notice ?? []).map((item) => item.title);
      })
      .toContain(`Analisa konsumen ${row?.number ?? ""} ditolak`);

    await page.reload();
    await expect(
      section.getByRole("listitem", { name: `Analisa ${row?.number ?? ""}` }).getByText("Ditolak"),
    ).toBeVisible();
    await expect(section.getByRole("button", { name: label })).toBeVisible();
    await page.context().close();
  });
});

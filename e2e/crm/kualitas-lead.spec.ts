import { randomInt, randomUUID } from "node:crypto";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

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

async function leadOf(id: string) {
  const { data } = await adminClient()
    .from("leads")
    .select("stage, temperature, tags, lost_reason_code, lost_reason")
    .eq("id", id)
    .single();
  return data;
}

test.describe("Kualitas lead: marketing", () => {
  test("isi suhu dan tag, lalu saring daftar lead", async ({ page }) => {
    const { marketing, lead } = await marketingWithLead("label-lead");
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto(`/portal/crm/${lead.id}`);

    await page.getByRole("button", { name: "Ubah label" }).click();
    const dialog = page.getByRole("dialog", { name: "Label lead" });
    await dialog.getByRole("combobox", { name: "Suhu lead" }).click();
    await page.getByRole("option", { name: "Panas" }).click();
    await dialog.getByLabel("Tag", { exact: true }).fill("a, kpr");
    await dialog.getByRole("button", { name: "Simpan label" }).click();
    await expect(dialog.getByText("Setiap tag minimal 2 karakter.")).toBeVisible();
    await expectNoA11yViolations(page);

    await dialog.getByLabel("Tag", { exact: true }).fill("KPR, rumah  pertama, kpr");
    await dialog.getByRole("button", { name: "Simpan label" }).click();
    await expect(page.getByText("Label lead tersimpan.")).toBeVisible();
    await expect(dialog).toBeHidden();
    const data = page.getByRole("region", { name: "Data lead" });
    await expect(data.getByText("Panas")).toBeVisible();
    await expect(data.getByRole("list", { name: "Tag lead" })).toHaveText(/kpr\s*rumah pertama/);
    expect(await leadOf(lead.id)).toMatchObject({
      temperature: "panas",
      tags: ["kpr", "rumah pertama"],
    });

    await page.goto("/portal/crm");
    const list = page.getByRole("list", { name: "Daftar lead" });
    const row = list.getByRole("listitem", { name: lead.name });
    await expect(row).toContainText("Panas");
    await page.getByRole("combobox", { name: "Filter suhu" }).click();
    await page.getByRole("option", { name: "Dingin" }).click();
    await expect(row).toBeHidden();
    await page.getByRole("combobox", { name: "Filter suhu" }).click();
    await page.getByRole("option", { name: "Panas" }).click();
    await expect(row).toBeVisible();
    await page.getByRole("searchbox", { name: "Cari lead" }).fill("rumah pertama");
    await expect(row).toBeVisible();
    await expectResponsive(page, page.getByRole("main"));
  });

  test("kirim WhatsApp dari template, aktivitas tercatat otomatis", async ({ page }) => {
    const { marketing, lead } = await marketingWithLead("wa-lead");
    await page
      .context()
      .route("https://wa.me/**", (route) =>
        route.fulfill({ status: 200, contentType: "text/html", body: "<title>WhatsApp</title>" }),
      );
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto(`/portal/crm/${lead.id}`);

    await page.getByRole("button", { name: "WhatsApp", exact: true }).click();
    const dialog = page.getByRole("dialog", { name: "Kirim WhatsApp" });
    const template = dialog
      .getByRole("list", { name: "Template pesan" })
      .getByRole("listitem", { name: "Sapaan pertama" });
    await expect(template).toContainText(`Bapak/Ibu ${lead.name}, saya ${marketing.fullName}`);
    await expect(template).toContainText("proyek KIS Group");
    await expectNoA11yViolations(page);

    const popupOpened = page.waitForEvent("popup");
    await template.getByRole("link", { name: "Kirim Sapaan pertama" }).click();
    const popup = await popupOpened;
    await popup.waitForLoadState();
    const url = new URL(popup.url());
    expect(url.hostname).toBe("wa.me");
    expect(url.searchParams.get("text")).toContain(lead.name);
    await popup.close();

    await expect(page.getByText("Aktivitas WhatsApp tercatat.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(page.getByRole("list", { name: "Riwayat lead" })).toContainText(
      "Kirim pesan WhatsApp: Sapaan pertama",
    );
    const { data: activities } = await adminClient()
      .from("lead_activities")
      .select("type, actor_id, body")
      .eq("lead_id", lead.id)
      .eq("type", "whatsapp");
    expect(activities).toEqual([
      { type: "whatsapp", actor_id: marketing.id, body: "Kirim pesan WhatsApp: Sapaan pertama" },
    ]);
  });

  test("batal wajib memilih alasan terstandar", async ({ page }) => {
    const { marketing, lead } = await marketingWithLead("batal-lead");
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto(`/portal/crm/${lead.id}`);

    await page.getByRole("button", { name: "Ubah tahap" }).click();
    const stage = page.getByRole("dialog", { name: "Ubah tahap" });
    await stage.getByRole("combobox", { name: "Tahap" }).click();
    await page.getByRole("option", { name: "Batal" }).click();
    await stage.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(stage.getByText("Pilih alasan batal.")).toBeVisible();

    await stage.getByRole("combobox", { name: "Alasan batal" }).click();
    await page.getByRole("option", { name: "Lainnya" }).click();
    await stage.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(stage.getByText("Tulis alasan batal minimal 5 karakter.")).toBeVisible();
    await expectNoA11yViolations(page);

    await stage.getByRole("combobox", { name: "Alasan batal" }).click();
    await page.getByRole("option", { name: "KPR ditolak bank" }).click();
    await stage.getByLabel("Keterangan (opsional)").fill("Slip gaji belum tiga bulan.");
    await stage.getByRole("button", { name: "Simpan tahap" }).click();
    await expect(page.getByText("Tahap tersimpan.")).toBeVisible();
    await expect(page.getByRole("region", { name: "Data lead" })).toContainText(
      "KPR ditolak bank, Slip gaji belum tiga bulan.",
    );
    expect(await leadOf(lead.id)).toMatchObject({
      stage: "batal",
      lost_reason_code: "kpr_ditolak",
      lost_reason: "Slip gaji belum tiga bulan.",
    });
  });
});

test.describe("Template WhatsApp: manajer", () => {
  test.use({ storageState: storageStateFor("marketing_manager") });

  test("tambah, ubah, dan hapus template", async ({ page }) => {
    const title = `Promo akhir bulan ${randomUUID().slice(0, 6)}`;
    await page.goto("/portal/crm");
    await page.getByRole("link", { name: "Template WhatsApp" }).click();
    await expect(page).toHaveURL("/portal/crm/template-wa");
    await expect(page.getByRole("heading", { level: 1, name: "Template WhatsApp" })).toBeVisible();
    await expect(
      page.getByRole("region", { name: "Baru" }).getByRole("listitem", { name: "Sapaan pertama" }),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page, page.getByRole("main"));

    await page.getByRole("button", { name: "Tambah template" }).click();
    const add = page.getByRole("dialog", { name: "Tambah template" });
    await add.getByRole("combobox", { name: "Tahap" }).click();
    await page.getByRole("option", { name: "Negosiasi" }).click();
    await add.getByLabel("Judul").fill("ab");
    await add.getByLabel("Isi pesan").fill("Halo");
    await add.getByRole("button", { name: "Simpan template" }).click();
    await expect(add.getByText("Judul minimal 3 karakter.")).toBeVisible();
    await expect(add.getByText("Isi pesan minimal 10 karakter.")).toBeVisible();
    await expectNoA11yViolations(page);

    await add.getByLabel("Judul").fill(title);
    await add
      .getByLabel("Isi pesan")
      .fill("Bapak/Ibu {nama}, ada potongan harga unit {proyek} sampai akhir bulan.");
    await add.getByRole("button", { name: "Simpan template" }).click();
    await expect(page.getByText("Template tersimpan.")).toBeVisible();
    const item = page
      .getByRole("region", { name: "Negosiasi" })
      .getByRole("listitem", { name: title });
    await expect(item).toBeVisible();
    const templateRow = async () =>
      (
        await adminClient()
          .from("wa_templates")
          .select("stage, body, deleted_at")
          .eq("title", title)
          .single()
      ).data;
    expect(await templateRow()).toMatchObject({ stage: "negosiasi", deleted_at: null });

    await item.getByRole("button", { name: `Ubah template ${title}` }).click();
    const edit = page.getByRole("dialog", { name: "Ubah template" });
    await edit
      .getByLabel("Isi pesan")
      .fill("Bapak/Ibu {nama}, potongan harga {proyek} berlaku minggu ini.");
    await edit.getByRole("button", { name: "Simpan template" }).click();
    await expect(edit).toBeHidden();
    await expect(item).toContainText("berlaku minggu ini");
    expect((await templateRow())?.body).toBe(
      "Bapak/Ibu {nama}, potongan harga {proyek} berlaku minggu ini.",
    );

    await item.getByRole("button", { name: `Hapus template ${title}` }).click();
    await page
      .getByRole("dialog", { name: "Hapus template?" })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText("Template dihapus.")).toBeVisible();
    await expect(item).toBeHidden();
    expect((await templateRow())?.deleted_at).not.toBeNull();
  });
});

test.describe("Template WhatsApp: akses", () => {
  test.use({ storageState: storageStateFor("marketing") });

  test("marketing tidak bisa membuka halaman template", async ({ page, consoleErrors }) => {
    await page.goto("/portal/crm/template-wa");
    await expect(page).toHaveURL("/portal/crm/template-wa");
    await expectNotFound(page, consoleErrors);
    await page.goto("/portal/crm");
    await expect(page.getByRole("link", { name: "Template WhatsApp" })).toHaveCount(0);
  });
});

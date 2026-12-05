import { randomInt } from "node:crypto";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

const PDF = Buffer.from("%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF\n");

test.describe.configure({ mode: "serial" });

async function setProgram(enabled: boolean, rewardAmount = 2_500_000) {
  const { error } = await adminClient()
    .from("referral_settings")
    .update({ enabled, reward_amount: rewardAmount })
    .eq("id", true);
  if (error) throw new Error(`Gagal mengatur referral: ${error.message}`);
}

function phone(): string {
  return `0813${String(randomInt(10_000_000, 99_999_999))}`;
}

test.describe("Referral konsumen", () => {
  test("owner mengaktifkan program, marketing membuat kode, karyawan lain tidak melihat saat nonaktif", async ({
    browser,
  }) => {
    await setProgram(false);
    const marketingContext = await browser.newContext({
      storageState: storageStateFor("marketing"),
    });
    const marketing = await marketingContext.newPage();
    await marketing.goto("/portal/crm");
    await expect(marketing.getByRole("link", { name: "Referral" })).toHaveCount(0);

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/referral");
    await expect(owner.getByText("Program referral nonaktif")).toBeVisible();
    await owner.getByRole("button", { name: "Aktifkan program" }).click();
    const settings = owner.getByRole("dialog", { name: "Pengaturan referral" });
    await settings.getByLabel("Program referral aktif").check();
    await settings.getByLabel("Hadiah per pembeli akad (Rp)").fill("200000000");
    await settings.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(settings.getByText("Nominal maksimal Rp100.000.000.")).toBeVisible();
    await settings.getByLabel("Hadiah per pembeli akad (Rp)").fill("2500000");
    await settings.getByRole("button", { name: "Simpan pengaturan" }).click();
    await expect(owner.getByText("Program referral aktif.")).toBeVisible();
    await ownerContext.close();

    await marketing.goto("/portal/crm");
    await marketing.getByRole("link", { name: "Referral" }).click();
    await expect(marketing).toHaveURL("/portal/crm/referral");
    await expectNoA11yViolations(marketing);
    await expectResponsive(marketing);
    await marketing.getByRole("button", { name: "Buat kode" }).first().click();
    const dialog = marketing.getByRole("dialog", { name: "Buat kode referral" });
    await dialog.getByRole("button", { name: "Buat kode" }).click();
    await expect(dialog.getByText("Isi nama pemilik kode, minimal 2 huruf.")).toBeVisible();
    const holderPhone = phone();
    await dialog.getByLabel("Nama konsumen lama").fill("Bu Sari Lama");
    await dialog.getByLabel("Nomor HP konsumen lama").fill(holderPhone);
    await dialog.getByRole("button", { name: "Buat kode" }).click();
    await expect(marketing.getByText(/Kode KIS[A-Z0-9]{5} siap dibagikan\./)).toBeVisible();
    const { data: code } = await adminClient()
      .from("referral_codes")
      .select("code, holder_phone, is_active")
      .eq("holder_phone", `+62${holderPhone.slice(1)}`)
      .single();
    expect(code?.is_active).toBe(true);
    await expect(
      marketing.getByRole("listitem", { name: `Kode ${code?.code ?? ""}` }),
    ).toBeVisible();
    await marketingContext.close();
  });

  test("lead dari tautan referral, akad, owner menyetujui, keuangan mentransfer dengan bukti", async ({
    browser,
    page,
  }) => {
    await setProgram(true);
    const holder = phone();
    const code = `KIS${String(randomInt(10_000, 99_999))}`;
    await adminClient()
      .from("referral_codes")
      .insert({ code, holder_name: "Pak Budi Lama", holder_phone: `+62${holder.slice(1)}` });

    await page.goto(`/proyek/sejahtera-green-village?ref=${code.toLowerCase()}`);
    const buyer = phone();
    const name = `Pembeli Referral ${String(randomInt(100, 999))}`;
    const form = page.getByRole("form", { name: "Form minat" });
    await form.getByLabel("Nama").fill(name);
    await form.getByLabel("Nomor WhatsApp").fill(buyer);
    await form.getByRole("checkbox").check();
    await form.getByRole("button", { name: "Kirim" }).click();
    await expect(page.getByRole("status").filter({ hasText: "Terima kasih" })).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("leads")
          .select("referral_code_id")
          .eq("phone", `+62${buyer.slice(1)}`)
          .maybeSingle();
        return data?.referral_code_id ?? null;
      })
      .not.toBeNull();
    const { data: lead } = await adminClient()
      .from("leads")
      .select("id")
      .eq("phone", `+62${buyer.slice(1)}`)
      .single();
    await adminClient()
      .from("leads")
      .update({ stage: "akad" })
      .eq("id", lead?.id ?? "");

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/crm/referral");
    await owner
      .getByRole("listitem", { name: `Kode ${code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const ownerBox = owner.getByRole("dialog", { name: `Kode ${code}` });
    await expectNoA11yViolations(owner);
    const reward = ownerBox.getByRole("listitem", { name: `Hadiah ${name}` });
    await expect(reward.getByText("Perlu persetujuan")).toBeVisible();
    await reward.getByRole("button", { name: `Setujui hadiah ${name}` }).click();
    await owner
      .getByRole("dialog", { name: `Setujui hadiah ${name}?` })
      .getByRole("button", { name: "Ya, setujui" })
      .click();
    await expect(owner.getByText("Hadiah disetujui.")).toBeVisible();
    await ownerContext.close();

    const financeContext = await browser.newContext({ storageState: storageStateFor("finance") });
    const finance = await financeContext.newPage();
    await finance.goto("/portal/crm/referral");
    await finance
      .getByRole("listitem", { name: `Kode ${code}` })
      .getByRole("button", { name: /^Lihat detail/ })
      .click();
    const card = finance
      .getByRole("dialog", { name: `Kode ${code}` })
      .getByRole("listitem", { name: `Hadiah ${name}` });
    await card.getByRole("button", { name: `Catat transfer hadiah ${name}` }).click();
    const pay = finance.getByRole("dialog", { name: `Catat transfer hadiah ${name}` });
    await pay.getByLabel("File bukti transfer hadiah").setInputFiles({
      name: "bukti.pdf",
      mimeType: "application/pdf",
      buffer: PDF,
    });
    await pay.getByRole("button", { name: "Simpan pembayaran" }).click();
    await expect(finance.getByText("Pembayaran hadiah tercatat.")).toBeVisible();
    await expect(card.getByText("Sudah ditransfer")).toBeVisible();
    const { data: paid } = await adminClient()
      .from("referral_rewards")
      .select("status, amount, proof_path")
      .eq("lead_id", lead?.id ?? "")
      .single();
    expect(paid?.status).toBe("dibayar");
    expect(paid?.amount).toBe(2_500_000);
    expect(paid?.proof_path).toMatch(/\/bukti-.+\.pdf$/);
    await financeContext.close();
  });

  test("manajer menautkan kode referral ke lead walk in dari detail lead", async ({ browser }) => {
    await setProgram(true);
    const code = `KIS${String(randomInt(10_000, 99_999))}`;
    await adminClient()
      .from("referral_codes")
      .insert({ code, holder_name: "Bu Rina Lama", holder_phone: `+62${phone().slice(1)}` });
    const { data: lead } = await adminClient()
      .from("leads")
      .insert({
        full_name: "Walk In Referral",
        phone: `+62${phone().slice(1)}`,
        source_kind: "walk_in",
      })
      .select("id")
      .single();
    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto(`/portal/crm/${lead?.id ?? ""}`);
    await owner.getByRole("button", { name: "Kode referral" }).click();
    const dialog = owner.getByRole("dialog", { name: "Tautkan kode referral" });
    await dialog.getByLabel("Kode referral", { exact: true }).fill("salah");
    await dialog.getByRole("button", { name: "Tautkan kode" }).click();
    await expect(
      dialog.getByText("Kode referral berbentuk KIS diikuti 5 huruf atau angka."),
    ).toBeVisible();
    await dialog.getByLabel("Kode referral", { exact: true }).fill(code.toLowerCase());
    await dialog.getByRole("button", { name: "Tautkan kode" }).click();
    await expect(owner.getByText("Kode referral ditautkan.")).toBeVisible();
    await expect(owner.getByText(`${code} dari Bu Rina Lama`)).toBeVisible();
    await ownerContext.close();
  });
});

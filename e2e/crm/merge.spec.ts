import { randomInt, randomUUID } from "node:crypto";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, storageStateFor, test } from "../fixtures/portal";

test.use({ storageState: storageStateFor("owner") });

async function insertLead(fullName: string, email: string | null) {
  const { data, error } = await adminClient()
    .from("leads")
    .insert({
      full_name: fullName,
      phone: `+62813${String(randomInt(10_000_000, 99_999_999))}`,
      email,
      source_kind: "manual",
    })
    .select("id, phone")
    .single();
  if (error) throw new Error(`Gagal membuat lead: ${error.message}`);
  return data;
}

test.describe("Gabung lead duplikat", () => {
  test("owner menggabungkan lead yang namanya sama, lead lama dialihkan ke lead utama", async ({
    page,
  }) => {
    const name = `Duplikat ${randomUUID().slice(0, 6)}`;
    const primary = await insertLead(name, null);
    const duplicate = await insertLead(name, `dup-${randomUUID().slice(0, 6)}@contoh.test`);
    await adminClient()
      .from("lead_activities")
      .insert({ lead_id: duplicate.id, type: "catatan", body: "Catatan dari lead kedua." });

    await page.goto(`/portal/crm/${primary.id}`);
    await page.getByRole("button", { name: "Gabungkan duplikat" }).click();
    const dialog = page.getByRole("dialog", { name: "Gabungkan lead duplikat" });
    await expect(dialog.getByText("Kemungkinan duplikat")).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Gabungkan lead" }).click();
    await expect(dialog.getByText("Pilih lead yang akan digabung.")).toBeVisible();
    await dialog.getByRole("radio", { name: new RegExp(name) }).check();
    await dialog.getByRole("button", { name: "Gabungkan lead" }).click();
    await expect(page.getByText("Lead digabung.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Riwayat penggabungan" })).toBeVisible();
    await expect(page.getByText("Catatan dari lead kedua.")).toBeVisible();

    const { data: merged } = await adminClient()
      .from("leads")
      .select("merged_into_id")
      .eq("id", duplicate.id)
      .single();
    expect(merged?.merged_into_id).toBe(primary.id);
    const { data: kept } = await adminClient()
      .from("leads")
      .select("email")
      .eq("id", primary.id)
      .single();
    expect(kept?.email).toMatch(/^dup-/);

    await page.goto(`/portal/crm/${duplicate.id}`);
    await expect(page).toHaveURL(`/portal/crm/${primary.id}`);
  });
});

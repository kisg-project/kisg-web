import { randomInt, randomUUID } from "node:crypto";
import { createPortalUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

async function ownedLead(ownerId: string) {
  const name = `Kanban ${randomUUID().slice(0, 6)}`;
  const { data, error } = await adminClient()
    .from("leads")
    .insert({
      full_name: name,
      phone: `+62812${String(randomInt(10_000_000, 99_999_999))}`,
      source_kind: "manual",
      owner_id: ownerId,
      first_response_at: new Date().toISOString(),
    })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat lead: ${error.message}`);
  return { id: data.id, name };
}

async function stageOf(id: string) {
  const { data } = await adminClient().from("leads").select("stage").eq("id", id).single();
  return data?.stage;
}

test.describe("Papan tahap lead", () => {
  test("marketing memindahkan lead lewat menu dan seret, riwayat tahap tercatat", async ({
    page,
  }) => {
    const marketing = await createPortalUser({ role: "marketing", prefix: "kanban" });
    const first = await ownedLead(marketing.id);
    const second = await ownedLead(marketing.id);
    await page.goto("/portal/login");
    await loginViaForm(page, marketing);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto("/portal/crm");
    await page.getByRole("button", { name: "Papan" }).click();
    const board = page.getByRole("region", { name: "Papan tahap lead" });
    await expect(board.getByRole("region", { name: "Tahap Baru" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await board.getByRole("combobox", { name: `Pindah tahap ${first.name}` }).click();
    await page.getByRole("option", { name: "Dihubungi" }).click();
    await expect(page.getByText("Tahap lead diperbarui.")).toBeVisible();
    await expect(
      board
        .getByRole("region", { name: "Tahap Dihubungi" })
        .getByRole("listitem", { name: first.name }),
    ).toBeVisible();
    await expect.poll(() => stageOf(first.id)).toBe("dihubungi");
    const { data: history } = await adminClient()
      .from("lead_activities")
      .select("type, meta")
      .eq("lead_id", first.id)
      .eq("type", "perubahan_tahap");
    expect(history).toContainEqual({
      type: "perubahan_tahap",
      meta: { from: "baru", to: "dihubungi" },
    });

    await board
      .getByRole("listitem", { name: second.name })
      .dragTo(board.getByRole("region", { name: "Tahap Prospek" }));
    await expect.poll(() => stageOf(second.id)).toBe("prospek");
  });
});

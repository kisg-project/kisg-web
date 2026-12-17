import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function createProject(): Promise<{ id: string; name: string }> {
  const slug = `tim-${randomUUID().slice(0, 8)}`;
  const name = `Proyek ${slug}`;
  const { data, error } = await adminClient()
    .from("projects")
    .insert({ slug, name, status: "tersedia" })
    .select("id")
    .single();
  if (error) throw new Error(error.message);
  return { id: data.id, name };
}

async function openCard(page: Page, name: string) {
  await page
    .getByRole("listitem", { name })
    .getByRole("button", { name: /^Lihat detail/ })
    .click();
  return page.getByRole("dialog", { name, exact: true });
}

test.describe("Tim dan proyek (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("owner membuat tim dengan ketua, menambah anggota tanpa giliran lead, lalu mengeluarkannya", async ({
    page,
  }) => {
    const leader = await createPortalUser({ role: "marketing", prefix: "tim-ketua" });
    const member = await createPortalUser({ role: "marketing", prefix: "tim-anggota" });
    const teamName = `Tim ${randomUUID().slice(0, 8)}`;

    await page.goto("/portal/owner/tim");
    await expect(page.getByRole("heading", { level: 1, name: "Tim dan proyek" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Tambah tim" }).click();
    const form = page.getByRole("form", { name: "Tambah tim" });
    await form.getByRole("button", { name: "Buat tim" }).click();
    await expect(form.getByText("Nama tim minimal 2 karakter.")).toBeVisible();
    await expect(form.getByText("Pilih jenis tim.")).toBeVisible();
    await form.getByLabel("Nama tim").fill(teamName);
    await choose(page, form, "Jenis tim", "Marketing");
    await choose(page, form, "Ketua tim", leader.fullName);
    await form.getByRole("button", { name: "Buat tim" }).click();
    await expect(page.getByText("Tim dibuat.")).toBeVisible();

    const supabase = adminClient();
    const { data: team } = await supabase
      .from("teams")
      .select("id, kind, leader_id")
      .eq("name", teamName)
      .is("deleted_at", null)
      .single();
    expect(team).toMatchObject({ kind: "marketing", leader_id: leader.id });
    if (!team) throw new Error("Tim tidak tersimpan.");
    await expect
      .poll(async () => {
        const { data } = await supabase
          .from("team_members")
          .select("team_id")
          .eq("user_id", leader.id)
          .maybeSingle();
        return data?.team_id;
      })
      .toBe(team.id);

    const detail = await openCard(page, teamName);
    await detail.getByRole("button", { name: "Tambah anggota" }).click();
    const add = page.getByRole("form", { name: `Tambah anggota ${teamName}` });
    await add.getByRole("button", { name: "Tambah" }).click();
    await expect(add.getByText("Pilih karyawan.")).toBeVisible();
    await choose(page, add, "Karyawan", member.fullName);
    await add.getByLabel("Ikut giliran lead").click();
    await add.getByRole("button", { name: "Tambah" }).click();
    await expect(page.getByText("Anggota ditambahkan.")).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await supabase
          .from("team_members")
          .select("team_id, receives_leads")
          .eq("user_id", member.id)
          .maybeSingle();
        return data ? `${data.team_id} ${String(data.receives_leads)}` : null;
      })
      .toBe(`${team.id} false`);

    const members = detail.getByRole("list", { name: `Anggota ${teamName}` });
    await expect(members.getByRole("listitem", { name: member.fullName })).toBeVisible();
    await expect(
      members.getByRole("button", { name: `Keluarkan ${leader.fullName} dari ${teamName}` }),
    ).toHaveCount(0);
    await members
      .getByRole("button", { name: `Keluarkan ${member.fullName} dari ${teamName}` })
      .click();
    await page
      .getByRole("dialog", { name: `Keluarkan ${member.fullName}?` })
      .getByRole("button", { name: "Ya, keluarkan" })
      .click();
    await expect(page.getByText("Anggota dikeluarkan.")).toBeVisible();
    await expect
      .poll(async () => {
        const { data } = await supabase
          .from("team_members")
          .select("team_id")
          .eq("user_id", member.id)
          .maybeSingle();
        return data;
      })
      .toBeNull();
  });

  test("owner menugaskan site manager dan marketing ke proyek, peran marketing hanya untuk akun marketing", async ({
    page,
  }) => {
    const site = await createPortalUser({ role: "site_manager", prefix: "tim-site" });
    const sales = await createPortalUser({ role: "marketing", prefix: "tim-sales" });
    const project = await createProject();
    const supabase = adminClient();
    const roleOf = async (userId: string) => {
      const { data } = await supabase
        .from("project_assignments")
        .select("role_on_project")
        .eq("project_id", project.id)
        .eq("user_id", userId)
        .maybeSingle();
      return data?.role_on_project ?? null;
    };

    await page.goto("/portal/owner/tim");
    const detail = await openCard(page, project.name);
    await expect(detail.getByText("Belum ada yang ditugaskan.")).toBeVisible();

    await detail.getByRole("button", { name: "Tugaskan" }).click();
    const form = page.getByRole("form", { name: `Tugaskan ke ${project.name}` });
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(form.getByText("Pilih karyawan.")).toBeVisible();
    await choose(page, form, "Karyawan", site.fullName);
    await form.getByRole("combobox", { name: "Peran di proyek" }).click();
    await expect(page.getByRole("option", { name: "Marketing", exact: true })).toHaveCount(0);
    await page.getByRole("option", { name: "Manajer", exact: true }).click();
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Penugasan disimpan.")).toBeVisible();
    await expect.poll(() => roleOf(site.id)).toBe("manager");

    await detail.getByRole("button", { name: "Tugaskan" }).click();
    await choose(page, form, "Karyawan", sales.fullName);
    await choose(page, form, "Peran di proyek", "Marketing");
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect.poll(() => roleOf(sales.id)).toBe("marketing");

    const list = detail.getByRole("list", { name: `Tim ${project.name}` });
    await expect(list.getByRole("listitem", { name: sales.fullName })).toBeVisible();
    await list
      .getByRole("button", { name: `Keluarkan ${site.fullName} dari ${project.name}` })
      .click();
    await page
      .getByRole("dialog", { name: `Keluarkan ${site.fullName} dari ${project.name}?` })
      .getByRole("button", { name: "Ya, keluarkan" })
      .click();
    await expect(page.getByText("Penugasan dihapus.")).toBeVisible();
    await expect.poll(() => roleOf(site.id)).toBeNull();
  });
});

test.describe("Tim dan proyek (akses)", () => {
  test.use({ allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka halaman tim dan proyek", async ({ page, consoleErrors }) => {
    const user: TestUser = await createPortalUser({ role: "marketing", prefix: "tim-tolak" });
    await page.context().clearCookies();
    await page.goto("/portal/login");
    await loginViaForm(page, user);
    await expect(page).not.toHaveURL(/\/portal\/login/);
    await page.goto("/portal/owner/tim");
    await expectNotFound(page, consoleErrors);
  });
});

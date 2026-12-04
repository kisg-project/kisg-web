import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

const DOC = "absen_luar_lokasi" as const;

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

async function signedUser(role: TestUser["roles"][number], prefix: string): Promise<TestUser> {
  const user = await createPortalUser({ role, prefix });
  await adminClient()
    .from("webauthn_credentials")
    .insert({ user_id: user.id, credential_id: `uji-${randomUUID()}`, public_key: "eA" });
  return user;
}

async function login(page: Page, user: TestUser) {
  await page.context().clearCookies();
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

async function setFlow(steps: { kind: "atasan" | "jabatan"; code?: string; label: string }[]) {
  const admin = adminClient();
  await admin.from("approval_flow_steps").delete().eq("doc_type", DOC);
  const { data: positions } = await admin.from("positions").select("id, code");
  const rows = steps.map((step, index) => ({
    doc_type: DOC,
    step_order: index + 1,
    kind: step.kind,
    label: step.label,
    position_id: positions?.find((row) => row.code === step.code)?.id ?? null,
  }));
  const { error } = await admin.from("approval_flow_steps").insert(rows);
  if (error) throw new Error(`Alur gagal diatur: ${error.message}`);
  await admin
    .from("approval_settings")
    .update({ escalate_hours: 24, reminder_hours: 12 })
    .eq("doc_type", DOC);
}

async function pendingException(reason: string) {
  const employee = await createPortalUser({ role: "marketing", prefix: "rantai-luar" });
  const photo = `${employee.id}/${todayWib()}/masuk-${randomUUID()}.webp`;
  await adminClient()
    .storage.from("attendance-photos")
    .upload(photo, Buffer.from("RIFF0000WEBPVP8 "), { contentType: "image/webp" });
  const { data, error } = await adminClient()
    .from("attendance_exceptions")
    .insert({
      user_id: employee.id,
      work_date: todayWib(),
      kind: "masuk",
      lat: -6.25,
      lng: 107.05,
      accuracy_m: 15,
      nearest_distance_m: 1250,
      reason,
      photo_path: photo,
    })
    .select("id")
    .single();
  if (error) throw new Error(`Gagal membuat pengajuan: ${error.message}`);
  return { employee, exceptionId: data.id };
}

async function approveWithPassword(page: Page, reason: string, user: TestUser) {
  const card = page
    .getByRole("list", { name: "Menunggu persetujuan Anda" })
    .getByRole("listitem")
    .filter({ hasText: reason });
  await card.getByRole("button", { name: "Setujui" }).click();
  const dialog = page.getByRole("dialog", { name: "Setujui pengajuan" });
  await dialog.getByRole("button", { name: "Pakai password" }).click();
  await dialog.getByLabel("Password akun Anda", { exact: true }).fill(user.password);
  await dialog.getByRole("button", { name: "Setujui" }).click();
  await expect(dialog).toBeHidden();
}

test.describe("Alur persetujuan berjenjang", () => {
  test.describe.configure({ mode: "serial" });
  test.afterAll(async () => {
    await setFlow([{ kind: "atasan", label: "Atasan langsung" }]);
  });

  test("Direktur Utama menambah langkah jabatan ke alur", async ({ page }) => {
    await setFlow([{ kind: "atasan", label: "Atasan langsung" }]);
    const owner = await createPortalUser({ role: "owner", prefix: "alur" });
    await login(page, owner);
    await page.goto("/portal/owner/alur-persetujuan");
    await expect(page.getByRole("heading", { level: 1, name: "Alur persetujuan" })).toBeVisible();
    const card = page.getByRole("region", { name: "Absen di luar lokasi" });
    const steps = card.getByRole("list", { name: "Langkah Absen di luar lokasi" });
    await expect(steps.getByRole("listitem")).toHaveCount(1);
    await expect(steps).toContainText("Atasan langsung");
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await card.getByRole("button", { name: "Ubah alur Absen di luar lokasi" }).click();
    const dialog = page.getByRole("dialog", { name: "Alur absen di luar lokasi" });
    await dialog.getByRole("button", { name: "Tambah langkah" }).click();
    await dialog.getByLabel("Penyetuju langkah 2").click();
    await page.getByRole("option", { name: "Jabatan tertentu" }).click();
    await dialog.getByLabel("Pengingat (jam)").fill("30");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByText("Pilih jabatan.")).toBeVisible();
    await expect(dialog.getByText("Pengingat harus sebelum batas waktu.")).toBeVisible();

    await dialog.getByLabel("Jabatan langkah 2").click();
    await page.getByRole("option", { name: "Manajer Keuangan", exact: true }).click();
    await dialog.getByLabel("Pengingat (jam)").fill("6");
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Alur persetujuan tersimpan.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(steps.getByRole("listitem")).toHaveCount(2);
    await expect(steps).toContainText("Manajer Keuangan");

    const { data } = await adminClient()
      .from("approval_flow_steps")
      .select("step_order, kind, label")
      .eq("doc_type", DOC)
      .order("step_order");
    expect(data).toEqual([
      { step_order: 1, kind: "atasan", label: "Atasan langsung" },
      { step_order: 2, kind: "jabatan", label: "Manajer Keuangan" },
    ]);
    const { data: setting } = await adminClient()
      .from("approval_settings")
      .select("escalate_hours, reminder_hours")
      .eq("doc_type", DOC)
      .single();
    expect(setting).toEqual({ escalate_hours: 24, reminder_hours: 6 });
  });

  test("atasan menyetujui, diteruskan ke Manajer Keuangan, lalu final", async ({ page }) => {
    await setFlow([
      { kind: "atasan", label: "Atasan langsung" },
      { kind: "jabatan", code: "manajer_keuangan", label: "Manajer Keuangan" },
    ]);
    const approver = await signedUser("marketing_manager", "rantai-atasan");
    const financeManager = await signedUser("finance_manager", "rantai-keuangan");
    const reason = `Survei lahan bersama calon pembeli ${randomUUID().slice(0, 6)}.`;
    const { employee, exceptionId } = await pendingException(reason);
    await adminClient()
      .from("approval_tasks")
      .update({ assignee_ids: [approver.id] })
      .eq("doc_id", exceptionId)
      .eq("status", "menunggu");

    await login(page, approver);
    await page.goto("/portal/persetujuan");
    await expect(page.getByRole("heading", { level: 1, name: "Persetujuan" })).toBeVisible();
    await expect(
      page.getByRole("list", { name: "Menunggu persetujuan Anda" }).getByText(reason),
    ).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await approveWithPassword(page, reason, approver);
    await expect(page.getByText("Disetujui, diteruskan ke penyetuju berikutnya.")).toBeVisible();
    await expect(page.getByRole("list", { name: "Keputusan saya" })).toContainText(
      employee.fullName,
    );

    const { data: tasks } = await adminClient()
      .from("approval_tasks")
      .select("label, status, acted_by, assignee_ids")
      .eq("doc_id", exceptionId)
      .order("created_at");
    expect(tasks?.[0]).toMatchObject({
      label: "Atasan langsung",
      status: "disetujui",
      acted_by: approver.id,
    });
    expect(tasks?.[1]).toMatchObject({ label: "Manajer Keuangan", status: "menunggu" });
    expect(tasks?.[1]?.assignee_ids).toContain(financeManager.id);
    const { data: still } = await adminClient()
      .from("attendance_exceptions")
      .select("status")
      .eq("id", exceptionId)
      .single();
    expect(still?.status).toBe("menunggu");
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("kind, href")
          .eq("user_id", financeManager.id);
        return data;
      })
      .toContainEqual({ kind: "persetujuan_baru", href: "/portal/persetujuan" });

    await login(page, financeManager);
    await page.goto("/portal/persetujuan");
    await approveWithPassword(page, reason, financeManager);
    await expect(page.getByText("Pengajuan disetujui.")).toBeVisible();

    const { data: done } = await adminClient()
      .from("attendance_exceptions")
      .select("status, decided_by")
      .eq("id", exceptionId)
      .single();
    expect(done).toEqual({ status: "disetujui", decided_by: financeManager.id });
    const { data: stamps } = await adminClient()
      .from("approval_stamps")
      .select("signer_id")
      .eq("doc_id", exceptionId);
    expect(stamps?.map((row) => row.signer_id).sort()).toEqual(
      [approver.id, financeManager.id].sort(),
    );
    const { data: record } = await adminClient()
      .from("attendance_records")
      .select("clock_in_exception_id")
      .eq("user_id", employee.id)
      .single();
    expect(record?.clock_in_exception_id).toBe(exceptionId);

    await login(page, employee);
    await page.goto("/portal/persetujuan");
    const mine = page.getByRole("list", { name: "Pengajuan saya" });
    await expect(mine).toContainText("Absen di luar lokasi");
    await expect(mine).toContainText("Disetujui");
  });
});

test.describe("Tidak di kantor", () => {
  test("atur pengganti di Akun saya lalu hapus", async ({ page }) => {
    const user = await createPortalUser({ role: "marketing_manager", prefix: "cuti-setuju" });
    const colleague = await createPortalUser({ role: "marketing_supervisor", prefix: "pengganti" });
    await login(page, user);
    await page.goto("/portal/akun");
    const section = page.getByRole("region", { name: "Tidak di kantor" });
    await section.getByRole("button", { name: "Tambah jadwal" }).click();
    const dialog = page.getByRole("dialog", { name: "Tidak di kantor" });
    const today = todayWib();
    const [year = 0, month = 1, day = 1] = today.split("-").map(Number);
    const later = new Date(Date.UTC(year, month - 1, day + 3)).toISOString().slice(0, 10);
    await dialog.getByLabel("Mulai").fill(later);
    await dialog.getByLabel("Sampai").fill(today);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(
      dialog.getByText("Tanggal selesai tidak boleh sebelum tanggal mulai."),
    ).toBeVisible();

    await dialog.getByLabel("Mulai").fill(today);
    await dialog.getByLabel("Sampai").fill(later);
    await dialog.getByLabel("Pengganti").click();
    await page.getByRole("option", { name: colleague.fullName }).click();
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Jadwal tidak di kantor tersimpan.")).toBeVisible();
    const list = section.getByRole("list", { name: "Jadwal tidak di kantor" });
    await expect(list).toContainText(`Diganti ${colleague.fullName}`);
    const { data } = await adminClient()
      .from("approval_delegations")
      .select("delegate_id, starts_on, ends_on")
      .eq("user_id", user.id);
    expect(data).toEqual([{ delegate_id: colleague.id, starts_on: today, ends_on: later }]);

    await section.getByRole("button", { name: /^Hapus jadwal / }).click();
    await page
      .getByRole("dialog", { name: "Hapus jadwal tidak di kantor?" })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText("Jadwal tidak di kantor dihapus.")).toBeVisible();
    await expect(list).toBeHidden();
    await expect
      .poll(async () => {
        const { data: rows } = await adminClient()
          .from("approval_delegations")
          .select("id")
          .eq("user_id", user.id);
        return rows?.length;
      })
      .toBe(0);
  });
});

test.describe("Persetujuan: akses", () => {
  test("karyawan tanpa tugas melihat keadaan kosong", async ({ page }) => {
    const user = await createPortalUser({ role: "marketing", prefix: "setuju-kosong" });
    await login(page, user);
    await page.goto("/portal/persetujuan");
    await expect(page.getByText("Tidak ada yang menunggu persetujuan Anda")).toBeVisible();
    await expectNoA11yViolations(page);
  });

  test.describe("bukan Direktur Utama", () => {
    test.use({ storageState: storageStateFor("marketing") });

    test("alur persetujuan tidak bisa dibuka", async ({ page, consoleErrors }) => {
      await page.goto("/portal/owner/alur-persetujuan");
      await expect(page).toHaveURL("/portal/owner/alur-persetujuan");
      await expectNotFound(page, consoleErrors);
    });
  });
});

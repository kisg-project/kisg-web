import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations } from "../fixtures/test";
import { expect, loginViaForm, test } from "../fixtures/portal";

function todayWib(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(new Date());
}

async function useFakeCamera(page: Page) {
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

async function login(page: Page, user: TestUser) {
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

async function pendingException(reason: string) {
  const employee = await createPortalUser({ role: "marketing", prefix: "wajah-ttd" });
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
  return data.id;
}

test.describe("Persetujuan dengan wajah", () => {
  test("owner menyetujui pengajuan dengan foto wajah, cap mencatat metode wajah", async ({
    page,
  }) => {
    const owner = await createPortalUser({ role: "owner", prefix: "owner-wajah" });
    const reason = `Survei lahan calon pembeli ${randomUUID().slice(0, 6)}.`;
    const exceptionId = await pendingException(reason);
    await useFakeCamera(page);
    await login(page, owner);
    await page.goto("/portal/persetujuan");

    const card = page.getByRole("listitem").filter({ hasText: reason });
    await card.getByRole("button", { name: "Setujui" }).click();
    const dialog = page.getByRole("dialog", { name: "Setujui pengajuan" });
    await expect(dialog.getByText("Konfirmasi dengan foto wajah.")).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Pakai password" })).toBeVisible();
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Setujui" }).click();
    await page
      .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(page.getByText("Pengajuan disetujui.")).toBeVisible();

    const { data: stamp } = await adminClient()
      .from("approval_stamps")
      .select("method, credential_id, signer_id")
      .eq("doc_id", exceptionId)
      .single();
    expect(stamp).toEqual({ method: "wajah", credential_id: null, signer_id: owner.id });
    const { data: checks } = await adminClient()
      .from("face_checks")
      .select("purpose, matched")
      .eq("user_id", owner.id);
    expect(checks).toContainEqual({ purpose: "tanda_tangan", matched: true });
  });

  test("owner tanpa sidik jari dan wajah diarahkan mendaftar wajah dari Akun saya", async ({
    page,
  }) => {
    const owner = await createPortalUser({ role: "owner", prefix: "owner-daftar", face: false });
    const reason = `Pertemuan bank mitra ${randomUUID().slice(0, 6)}.`;
    await pendingException(reason);
    await useFakeCamera(page);
    await login(page, owner);
    await page.goto("/portal/persetujuan");
    await page
      .getByRole("listitem")
      .filter({ hasText: reason })
      .getByRole("button", { name: "Setujui" })
      .click();
    const gate = page.getByRole("dialog", { name: "Daftarkan sidik jari atau wajah dulu" });
    await gate.getByRole("link", { name: "Daftar sekarang" }).click();
    await expect(page).toHaveURL("/portal/akun");

    await page
      .getByRole("region", { name: "Wajah" })
      .getByRole("link", { name: "Daftarkan wajah" })
      .click();
    await expect(page).toHaveURL("/portal/akun/wajah");
    await page.getByLabel(/Saya setuju foto wajah saya dipakai/).check();
    await page.getByRole("button", { name: "Buka kamera" }).click();
    await page
      .getByRole("dialog", { name: "Kamera daftar wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(page.getByText("Wajah terdaftar", { exact: true })).toBeVisible();
    await expect(page).toHaveURL("/portal/akun");
    await expect(
      page
        .getByRole("region", { name: "Wajah" })
        .getByText("Wajah terdaftar untuk absen dan persetujuan."),
    ).toBeVisible();
    const { data } = await adminClient()
      .from("face_templates")
      .select("photo_path")
      .eq("user_id", owner.id)
      .single();
    expect(data?.photo_path).toMatch(new RegExp(`^${owner.id}/wajah/daftar-`));
  });
});

import { randomInt, randomUUID } from "node:crypto";
import type { BrowserContext, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

interface Point {
  latitude: number;
  longitude: number;
}

/**
 * Koordinat acak per test (wilayah Indonesia), supaya titik absensi test yang jalan paralel tidak
 * saling berdekatan. Peluang dua titik acak berjarak di bawah 2 km sangat kecil.
 */
function randomPoint(): Point {
  // Dibulatkan 6 desimal, sama dengan presisi kolom numeric(9, 6) dan isian form.
  const round = (value: number) => Number(value.toFixed(6));
  return {
    latitude: round(-8 + randomInt(0, 7_000_000) / 1_000_000),
    longitude: round(100 + randomInt(0, 20_000_000) / 1_000_000),
  };
}

async function createWorkLocation(point: Point, radiusM = 100) {
  const name = `Uji titik ${randomUUID().slice(0, 8)}`;
  const { data, error } = await adminClient()
    .from("work_locations")
    .insert({ name, kind: "kantor", lat: point.latitude, lng: point.longitude, radius_m: radiusM })
    .select("id, name")
    .single();
  if (error) throw new Error(`Gagal membuat titik absensi: ${error.message}`);
  return data;
}

/**
 * Kamera palsu dari canvas (wajah berupa lingkaran di latar yang berganti warna). Dipakai di semua
 * browser, termasuk WebKit yang tidak punya flag kamera palsu. Build CI memakai
 * NEXT_PUBLIC_E2E_FACE_STUB=1, jadi deteksi wajah dan kedip diganti tombol "Ambil foto (mode uji)".
 */
async function useFakeCamera(page: Page) {
  await page.addInitScript(() => {
    const stream = () => {
      const canvas = document.createElement("canvas");
      canvas.width = 640;
      canvas.height = 640;
      const context = canvas.getContext("2d");
      let hue = 0;
      const draw = () => {
        if (!context) return;
        hue = (hue + 3) % 360;
        context.fillStyle = `hsl(${String(hue)} 30% 40%)`;
        context.fillRect(0, 0, 640, 640);
        context.fillStyle = "#e8c3a0";
        context.beginPath();
        context.arc(320, 300, 170, 0, Math.PI * 2);
        context.fill();
        requestAnimationFrame(draw);
      };
      draw();
      return canvas.captureStream(15);
    };
    navigator.mediaDevices.getUserMedia = () => Promise.resolve(stream());
  });
}

async function standAt(context: BrowserContext, point: Point) {
  await context.grantPermissions(["geolocation"]);
  await context.setGeolocation({ ...point, accuracy: 12 });
}

async function loginEmployee(page: Page, user: TestUser) {
  await page.goto("/portal/login");
  await loginViaForm(page, user);
  await expect(page).not.toHaveURL(/\/portal\/login/);
}

async function takeSelfie(page: Page, kind: "clock in" | "clock out" = "clock in") {
  await page.getByRole("button", { name: "Buka kamera" }).click();
  const camera = page.getByRole("dialog", { name: `Kamera ${kind}` });
  await expect(camera.getByRole("list", { name: "Cek warna wajah" })).toBeVisible();
  await camera.getByRole("button", { name: "Ambil foto (mode uji)" }).click();
  await expect(camera).toBeHidden();
  await expect(page.getByRole("img", { name: "Foto absensi yang diambil" })).toBeVisible();
}

async function attendanceOf(userId: string) {
  const { data } = await adminClient()
    .from("attendance_records")
    .select(
      "work_date, clock_in_at, clock_in_location_id, clock_in_distance_m, clock_in_photo_path, clock_in_client_id, clock_in_liveness, clock_in_delayed, clock_in_flexible, clock_in_area, clock_out_at, clock_out_location_id, clock_out_photo_path",
    )
    .eq("user_id", userId);
  return data ?? [];
}

async function workReportsOf(userId: string) {
  const { data } = await adminClient()
    .from("work_reports")
    .select("kind, content, attachments")
    .eq("user_id", userId);
  return (data ?? []).map((row) => ({
    ...row,
    attachments: row.attachments as { path: string; name: string; type: string; size: number }[],
  }));
}

test.describe("Absensi karyawan", () => {
  test("clock in dan clock out di dalam radius, foto tersimpan di bucket privat", async ({
    page,
    context,
  }) => {
    const user = await createPortalUser({ role: "marketing", prefix: "absen" });
    const point = randomPoint();
    const location = await createWorkLocation(point);
    await useFakeCamera(page);
    await standAt(context, point);
    await loginEmployee(page, user);

    await page.goto("/portal/absensi");
    await expect(page.getByRole("heading", { level: 1, name: "Absensi" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("link", { name: "Clock in sekarang" }).click();
    await expect(page).toHaveURL("/portal/absensi/masuk");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    const send = page.getByRole("button", { name: "Kirim clock in" });
    await expect(send).toBeDisabled();
    await page.screenshot({
      path: "test-results/tampilan/absensi-kamera.png",
      fullPage: true,
      animations: "disabled",
    });
    await takeSelfie(page);
    await page.screenshot({
      path: "test-results/tampilan/absensi-foto.png",
      fullPage: true,
      animations: "disabled",
    });
    await expectNoA11yViolations(page);
    await send.click();
    await expect(
      page.getByRole("status").filter({ hasText: /Clock in tercatat pukul/ }),
    ).toBeVisible();
    await expect(
      page.getByText(`${location.name}, 0 m dari titik.`, { exact: false }),
    ).toBeVisible();

    const [record] = await attendanceOf(user.id);
    expect(record?.clock_in_location_id).toBe(location.id);
    expect(record?.clock_in_distance_m).toBe(0);
    expect(record?.clock_in_photo_path).toMatch(
      new RegExp(`^${user.id}/\\d{4}-\\d{2}-\\d{2}/masuk-`),
    );
    const folder = `${user.id}/${record?.work_date ?? ""}`;
    const { data: files } = await adminClient().storage.from("attendance-photos").list(folder);
    const stored = files?.find((file) => record?.clock_in_photo_path.endsWith(file.name));
    expect(stored, "Foto absensi ada di storage").toBeDefined();
    expect(Number(stored?.metadata?.size)).toBeLessThanOrEqual(150 * 1024);

    // Setelah clock in: rencana kegiatan wajib sebelum modul lain bisa dibuka.
    await page.getByRole("link", { name: "Lanjut" }).click();
    await expect(page).toHaveURL("/portal/absensi/rencana");
    await page.goto("/portal/crm");
    await expect(page).toHaveURL("/portal/absensi/rencana");
    const plan = page.getByRole("form", { name: "Rencana kegiatan hari ini" });
    await expect(plan).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await plan.getByRole("button", { name: "Simpan rencana" }).click();
    await expect(plan.getByText("Tulis minimal 10 karakter.")).toBeVisible();

    // Format lain ditolak di HP sebelum diunggah. Foto kamera besar dikompres lalu diunggah.
    await plan.getByLabel("Tambah file").setInputFiles({
      name: "catatan.txt",
      mimeType: "text/plain",
      buffer: Buffer.from("catatan"),
    });
    await expect(plan.getByText(/Format file tidak didukung/)).toBeVisible();
    await plan.getByRole("button", { name: "Hapus lampiran catatan.txt" }).click();
    await plan.getByLabel("Tambah foto").setInputFiles("e2e/fixtures/files/exif-gps-rotated.jpg");
    const attachments = plan.getByRole("list", { name: "Lampiran" });
    await expect(attachments.getByRole("listitem")).toHaveCount(1);
    await expect(attachments.getByText(/\d+ KB$/)).toBeVisible();

    await plan
      .getByLabel("Rencana kegiatan")
      .fill("Follow up 5 calon pembeli dan survei unit blok A bersama konsumen.");
    await plan.getByRole("button", { name: "Simpan rencana" }).click();
    await expect(page).toHaveURL("/portal/crm");

    const reports = await workReportsOf(user.id);
    expect(reports).toHaveLength(1);
    expect(reports[0]?.kind).toBe("rencana");
    const [photo] = reports[0]?.attachments ?? [];
    expect(photo?.path).toMatch(
      new RegExp(`^${user.id}/\\d{4}-\\d{2}-\\d{2}/[\\w-]+\\.(webp|jpg)$`),
    );
    const { data: photoFile } = await adminClient()
      .storage.from("work-attachments")
      .download(photo?.path ?? "");
    expect(photoFile?.size ?? Infinity, "Foto lampiran dikompres").toBeLessThanOrEqual(300 * 1024);

    // Clock in kedua di hari yang sama tidak bisa: halaman masuk kembali ke absensi.
    await page.goto("/portal/absensi/masuk");
    await expect(page).toHaveURL("/portal/absensi");
    await expect(page.getByRole("link", { name: "Ubah rencana kegiatan" })).toBeVisible();

    await page.getByRole("link", { name: "Clock out sekarang" }).click();
    await expect(page).toHaveURL("/portal/absensi/pulang");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page, "clock out");
    await page.getByRole("button", { name: "Kirim clock out" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Clock out tercatat pukul/ }),
    ).toBeVisible();
    const [done] = await attendanceOf(user.id);
    expect(done?.clock_out_at).not.toBeNull();
    expect(done?.clock_out_location_id).toBe(location.id);
    expect(done?.clock_out_photo_path).toMatch(/\/pulang-/);

    // Setelah clock out: hasil kerja wajib, dengan lampiran PDF.
    await page.getByRole("link", { name: "Lanjut" }).click();
    await expect(page).toHaveURL("/portal/absensi/hasil");
    await page.goto("/portal/crm");
    await expect(page).toHaveURL("/portal/absensi/hasil");
    const result = page.getByRole("form", { name: "Hasil kerja hari ini" });
    await result.getByLabel("Tambah file").setInputFiles({
      name: "laporan-survei.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n1 0 obj << >> endobj\ntrailer << >>\n%%EOF\n"),
    });
    await expect(result.getByText("laporan-survei.pdf")).toBeVisible();
    await expect(result.getByRole("button", { name: "Kirim hasil kerja" })).toBeEnabled();
    await result
      .getByLabel("Hasil kerja")
      .fill("3 calon pembeli dihubungi, 1 jadwal survei hari Sabtu. Kendala: hujan.");
    await result.getByRole("button", { name: "Kirim hasil kerja" }).click();
    await expect(page).toHaveURL("/portal/absensi");
    await expect(page.getByText("Absensi dan laporan hari ini lengkap.")).toBeVisible();

    const final = await workReportsOf(user.id);
    const hasil = final.find((row) => row.kind === "hasil");
    expect(hasil?.content).toContain("3 calon pembeli");
    expect(hasil?.attachments).toEqual([
      expect.objectContaining({ name: "laporan-survei.pdf", type: "application/pdf" }),
    ]);
    await page.goto("/portal/crm");
    await expect(page).toHaveURL("/portal/crm");
  });

  test("di luar radius ditolak, lalu mengajukan absen di luar lokasi", async ({
    page,
    context,
  }) => {
    const user = await createPortalUser({ role: "site_supervisor", prefix: "luar" });
    const point = randomPoint();
    const location = await createWorkLocation(point);
    await useFakeCamera(page);
    // Sekitar 1,1 km di utara titik absensi.
    await standAt(context, {
      latitude: Number((point.latitude + 0.01).toFixed(6)),
      longitude: point.longitude,
    });
    await loginEmployee(page, user);

    await page.goto("/portal/absensi/masuk");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page);
    await page.getByRole("button", { name: "Kirim clock in" }).click();
    const outside = page.getByRole("region", { name: "Anda di luar radius absensi" });
    await expect(outside).toBeVisible();
    await expect(
      outside.getByText(new RegExp(`Titik terdekat ${location.name} berjarak \\d+ m`)),
    ).toBeVisible();
    expect(await attendanceOf(user.id), "Absen di luar radius tidak tercatat").toEqual([]);

    // Alasan terlalu pendek ditolak.
    await outside.getByLabel("Alasan").fill("Survei");
    await outside.getByRole("button", { name: "Ajukan absen di luar lokasi" }).click();
    await expect(outside.getByText(/minimal 10 karakter/)).toBeVisible();

    await outside.getByLabel("Alasan").fill("Survei lahan bersama calon pembeli di lokasi lain.");
    await outside.getByRole("button", { name: "Ajukan absen di luar lokasi" }).click();
    await expect(page.getByText("Pengajuan terkirim")).toBeVisible();

    const { data: requests } = await adminClient()
      .from("attendance_exceptions")
      .select("kind, status, nearest_location_id, nearest_distance_m, reason")
      .eq("user_id", user.id);
    expect(requests).toHaveLength(1);
    expect(requests?.[0]).toMatchObject({
      kind: "masuk",
      status: "menunggu",
      nearest_location_id: location.id,
    });
    expect(requests?.[0]?.nearest_distance_m).toBeGreaterThan(1000);
    const { data: request } = await adminClient()
      .from("attendance_exceptions")
      .select("id")
      .eq("user_id", user.id)
      .single();
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("notifications")
          .select("user_id, kind, href")
          .eq("dedupe_key", `absen-luar:${request?.id ?? ""}:diajukan`);
        return data ?? [];
      })
      .toContainEqual(
        expect.objectContaining({
          kind: "absen_luar_lokasi_diajukan",
          href: "/portal/persetujuan",
        }),
      );
    const [{ data: notified }, { data: task }] = await Promise.all([
      adminClient()
        .from("notifications")
        .select("user_id")
        .eq("dedupe_key", `absen-luar:${request?.id ?? ""}:diajukan`),
      adminClient()
        .from("approval_tasks")
        .select("assignee_ids")
        .eq("doc_id", request?.id ?? "")
        .eq("status", "menunggu")
        .single(),
    ]);
    expect(notified?.map((row) => row.user_id).sort()).toEqual(
      [...(task?.assignee_ids ?? [])].sort(),
    );
    expect(notified?.map((row) => row.user_id)).not.toContain(user.id);

    await page.getByRole("status").getByRole("link", { name: "Kembali ke absensi" }).click();
    const pendingSection = page.getByRole("region", { name: "Pengajuan di luar lokasi" });
    await expect(pendingSection).toBeVisible();
    await expect(pendingSection.getByText("Menunggu persetujuan", { exact: true })).toBeVisible();
  });

  test("sinyal putus: absen tersimpan di HP lalu terkirim otomatis dengan jam foto", async ({
    page,
    context,
  }) => {
    const user = await createPortalUser({ role: "marketing", prefix: "antre" });
    const point = randomPoint();
    const location = await createWorkLocation(point);
    await useFakeCamera(page);
    await standAt(context, point);
    await loginEmployee(page, user);

    await page.goto("/portal/absensi/masuk");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page);
    await context.setOffline(true);
    await page.getByRole("button", { name: "Kirim clock in" }).click();
    const waiting = page.getByRole("region", { name: "Tersimpan di HP" });
    await expect(waiting).toBeVisible();
    await expect(waiting.getByText(/terkirim otomatis saat sinyal kembali/)).toBeVisible();
    await expectNoA11yViolations(page);
    expect(await attendanceOf(user.id)).toEqual([]);

    await context.setOffline(false);
    await expect(
      page.getByRole("status").filter({ hasText: /Clock in tercatat pukul/ }),
    ).toBeVisible();
    await expect(
      page.getByText(`${location.name}, 0 m dari titik.`, { exact: false }),
    ).toBeVisible();
    const records = await attendanceOf(user.id);
    expect(records).toHaveLength(1);
    expect(records[0]).toMatchObject({
      clock_in_location_id: location.id,
      clock_in_liveness: "kedip",
      clock_in_flexible: false,
    });
    expect(records[0]?.clock_in_client_id).toMatch(/^[0-9a-f-]{36}$/);
  });
  test("izin lokasi ditolak: tombol kirim tetap mati dan ada petunjuk", async ({
    page,
    context,
  }) => {
    const user = await createPortalUser({ role: "finance", prefix: "gps" });
    await useFakeCamera(page);
    await context.clearPermissions();
    await loginEmployee(page, user);
    await page.goto("/portal/absensi/masuk");
    await expect(page.getByText(/Izinkan akses lokasi di browser/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Kirim clock in" })).toBeDisabled();
  });
});

test.describe("Lokasi fleksibel", () => {
  test("owner mengizinkan, karyawan absen jauh dari titik, laporan menampilkan daerah", async ({
    browser,
  }) => {
    const user = await createPortalUser({ role: "site_supervisor", prefix: "fleksibel" });
    const point = randomPoint();
    await createWorkLocation(point);

    const ownerContext = await browser.newContext({ storageState: storageStateFor("owner") });
    const owner = await ownerContext.newPage();
    await owner.goto("/portal/owner/titik-absensi");
    const list = owner.getByRole("list", { name: "Lokasi fleksibel per karyawan" });
    const toggle = list.getByRole("switch", { name: `Lokasi fleksibel ${user.fullName}` });
    await expect(toggle).toHaveAttribute("aria-checked", "false");
    await expectNoA11yViolations(owner);
    await toggle.click();
    await expect(owner.getByText(`${user.fullName} bisa absen dari mana saja.`)).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-checked", "true");
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("attendance_user_settings")
          .select("flexible_location")
          .eq("user_id", user.id)
          .maybeSingle();
        return data?.flexible_location ?? false;
      })
      .toBe(true);

    const employeeContext = await browser.newContext();
    const page = await employeeContext.newPage();
    await useFakeCamera(page);
    await standAt(employeeContext, {
      latitude: Number((point.latitude + 0.5).toFixed(6)),
      longitude: point.longitude,
    });
    await loginEmployee(page, user);
    await page.goto("/portal/absensi/masuk");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page);
    await page.getByRole("button", { name: "Kirim clock in" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Clock in tercatat pukul/ }),
    ).toBeVisible();
    await expect(page.getByText("Lokasi fleksibel.", { exact: false })).toBeVisible();

    await expect
      .poll(async () => (await attendanceOf(user.id))[0]?.clock_in_area ?? null)
      .toBe("Kelurahan Uji, Kecamatan Uji, Kota Uji");
    const [record] = await attendanceOf(user.id);
    expect(record).toMatchObject({ clock_in_location_id: null, clock_in_flexible: true });

    await owner.goto("/portal/owner/absensi");
    const row = owner.getByRole("listitem").filter({ hasText: user.fullName });
    await expect(row.getByText("Lokasi fleksibel", { exact: true }).first()).toBeVisible();
    const places = row.getByRole("list", { name: "Lokasi absen" });
    await expect(places.getByText("Kelurahan Uji, Kecamatan Uji, Kota Uji")).toBeVisible();
    await expect(places.getByRole("link", { name: "Peta lokasi masuk" })).toHaveAttribute(
      "href",
      /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?\d/,
    );
    await expectNoA11yViolations(owner);

    await owner.goto("/portal/owner/titik-absensi");
    await toggle.click();
    await expect(owner.getByText(`${user.fullName} kembali absen di titik absensi.`)).toBeVisible();
    await ownerContext.close();
    await employeeContext.close();
  });
});
test.describe("Pengenal wajah", () => {
  test.beforeAll(async () => {
    const { error } = await adminClient()
      .from("face_settings")
      .update({ required: true })
      .eq("id", true);
    if (error) throw new Error(`Gagal menyalakan pencocokan wajah: ${error.message}`);
  });

  test("karyawan baru wajib daftar wajah dengan persetujuan sebelum absen", async ({
    page,
    context,
  }) => {
    const user = await createPortalUser({ role: "marketing", prefix: "daftar-wajah", face: false });
    const point = randomPoint();
    await createWorkLocation(point);
    await useFakeCamera(page);
    await standAt(context, point);
    await loginEmployee(page, user);

    await page.goto("/portal");
    await expect(page.getByText("Daftarkan wajah dulu", { exact: true })).toBeVisible();
    await page.goto("/portal/absensi");
    await page.getByRole("link", { name: "Daftarkan wajah dulu" }).click();
    await expect(page).toHaveURL(/\/portal\/absensi\/wajah\?next=/);
    await page.goto("/portal/absensi/masuk");
    await expect(page).toHaveURL(/\/portal\/absensi\/wajah\?next=/);
    await expect(page.getByRole("heading", { level: 1, name: "Daftar wajah" })).toBeVisible();
    const open = page.getByRole("button", { name: "Buka kamera" });
    await expect(open).toBeDisabled();
    await expectNoA11yViolations(page);
    await expectResponsive(page);
    await page.getByLabel(/Saya setuju foto wajah saya dipakai/).check();
    await open.click();
    const camera = page.getByRole("dialog", { name: "Kamera daftar wajah" });
    await camera.getByRole("button", { name: "Ambil foto (mode uji)" }).click();
    await expect(page.getByText("Wajah terdaftar", { exact: true })).toBeVisible();
    await expect(page).toHaveURL("/portal/absensi/masuk");

    const [{ data: template }, { data: checks }] = await Promise.all([
      adminClient()
        .from("face_templates")
        .select("model, photo_path, template")
        .eq("user_id", user.id)
        .single(),
      adminClient().from("face_checks").select("purpose, matched").eq("user_id", user.id),
    ]);
    expect(template?.model).toBe("sface-2021dec-int8");
    expect(template?.photo_path).toMatch(new RegExp(`^${user.id}/wajah/daftar-`));
    expect(template?.template).toMatch(/^v1\./);
    expect(checks).toContainEqual({ purpose: "daftar", matched: true });

    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page);
    await page.getByRole("button", { name: "Kirim clock in" }).click();
    await expect(
      page.getByRole("status").filter({ hasText: /Clock in tercatat pukul/ }),
    ).toBeVisible();
  });

  test("wajah yang sudah terdaftar di akun lain ditolak", async ({ page, context }) => {
    const owner = await createPortalUser({ role: "marketing", prefix: "wajah-asli" });
    const user = await createPortalUser({ role: "marketing", prefix: "wajah-titip", face: false });
    await useFakeCamera(page);
    await context.addCookies([
      { name: "e2e-wajah", value: owner.id, domain: "127.0.0.1", path: "/" },
    ]);
    await loginEmployee(page, user);
    await page.goto("/portal/absensi/wajah");
    await page.getByLabel(/Saya setuju foto wajah saya dipakai/).check();
    await page.getByRole("button", { name: "Buka kamera" }).click();
    await page
      .getByRole("dialog", { name: "Kamera daftar wajah" })
      .getByRole("button", { name: "Ambil foto (mode uji)" })
      .click();
    await expect(
      page
        .getByRole("alert")
        .filter({ hasText: "Wajah ini sudah terdaftar di akun lain. Hubungi owner." }),
    ).toBeVisible();
    const { data } = await adminClient()
      .from("face_templates")
      .select("user_id")
      .eq("user_id", user.id);
    expect(data).toEqual([]);
  });

  test("wajah tidak cocok: absen ditolak, lalu diajukan ke atasan", async ({ page, context }) => {
    const user = await createPortalUser({ role: "site_supervisor", prefix: "beda-wajah" });
    const point = randomPoint();
    await createWorkLocation(point);
    await useFakeCamera(page);
    await standAt(context, point);
    await context.addCookies([
      { name: "e2e-wajah", value: "orang-lain", domain: "127.0.0.1", path: "/" },
    ]);
    await loginEmployee(page, user);

    await page.goto("/portal/absensi/masuk");
    await expect(page.getByText(/Lokasi ditemukan/)).toBeVisible();
    await takeSelfie(page);
    await page.getByRole("button", { name: "Kirim clock in" }).click();
    const mismatch = page.getByRole("region", { name: "Wajah tidak cocok" });
    await expect(mismatch).toBeVisible();
    await expectNoA11yViolations(page);
    expect(await attendanceOf(user.id)).toEqual([]);
    const { data: checks } = await adminClient()
      .from("face_checks")
      .select("purpose, matched")
      .eq("user_id", user.id);
    expect(checks).toContainEqual({ purpose: "absen", matched: false });

    await mismatch
      .getByLabel("Alasan pengajuan")
      .fill("Kamera HP buram, wajah tidak terbaca jelas pagi ini.");
    await mismatch.getByRole("button", { name: "Ajukan ke atasan" }).click();
    await expect(page.getByText("Pengajuan terkirim")).toBeVisible();
    const { data: request } = await adminClient()
      .from("attendance_exceptions")
      .select("cause, status")
      .eq("user_id", user.id)
      .single();
    expect(request).toEqual({ cause: "wajah_tidak_cocok", status: "menunggu" });
  });

  test("owner mereset wajah karyawan dari daftar akun", async ({ browser }) => {
    const user = await createPortalUser({ role: "marketing", prefix: "reset-wajah" });
    const context = await browser.newContext({ storageState: storageStateFor("owner") });
    const page = await context.newPage();
    await page.goto("/portal/owner/karyawan");
    await page.getByRole("searchbox", { name: "Cari karyawan" }).fill(user.email);
    const card = page.getByRole("listitem", { name: user.fullName });
    await card.getByRole("button", { name: "Reset wajah" }).click();
    const dialog = page.getByRole("dialog", { name: `Reset wajah ${user.fullName}?` });
    await dialog.getByRole("button", { name: "Ya, reset" }).click();
    await expect(page.getByText("Wajah direset.")).toBeVisible();
    const { data } = await adminClient()
      .from("face_templates")
      .select("user_id")
      .eq("user_id", user.id);
    expect(data).toEqual([]);
    await expect(card.getByRole("button", { name: "Reset wajah" })).toHaveCount(0);
    await context.close();
  });
});
test.describe("Absensi: akses", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("owner tidak wajib absensi", async ({ page, consoleErrors }) => {
    await page.goto("/portal/absensi");
    await expect(page).toHaveURL("/portal/absensi");
    await expectNotFound(page, consoleErrors);
  });
});

test.describe("Titik absensi dan jam kerja (owner)", () => {
  test.use({ storageState: storageStateFor("owner") });

  test("tambah titik absensi dengan lokasi saya sekarang", async ({ page, context }) => {
    const point = randomPoint();
    await standAt(context, point);
    await page.goto("/portal/owner");
    await page.getByRole("link", { name: /Titik absensi/ }).click();
    await expect(page).toHaveURL("/portal/owner/titik-absensi");
    await expect(page.getByRole("heading", { level: 1, name: "Titik absensi" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    await page.getByRole("button", { name: "Tambah titik absensi" }).click();
    const dialog = page.getByRole("dialog", { name: "Tambah titik absensi" });
    await expect(dialog).toBeVisible();
    await expectNoA11yViolations(page);
    await page.mouse.click(5, 5);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByRole("button", { name: "Batal" })).toHaveAttribute(
      "data-variant",
      "outline",
    );
    await expect(dialog.getByRole("button", { name: "Simpan" })).toHaveAttribute(
      "data-variant",
      "default",
    );
    await dialog.getByRole("button", { name: "Batal" }).click();
    await expect(dialog).toBeHidden();

    await page.getByRole("button", { name: "Tambah titik absensi" }).click();
    const form = dialog.getByRole("form", { name: "Tambah titik absensi" });
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(form.getByText("Nama titik minimal 3 karakter.")).toBeVisible();

    const name = `Kantor uji ${randomUUID().slice(0, 8)}`;
    await form.getByLabel("Nama titik").fill(name);
    await form.getByRole("button", { name: "Pakai lokasi saya sekarang" }).click();
    await expect(form.getByLabel("Lintang")).toHaveValue(String(point.latitude));
    await expect(form.getByLabel("Bujur")).toHaveValue(String(point.longitude));
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Titik absensi ditambahkan.")).toBeVisible();
    await expect(dialog).toBeHidden();
    await expect(
      page.getByRole("list", { name: "Daftar titik absensi" }).getByText(name),
    ).toBeVisible();

    const { data } = await adminClient()
      .from("work_locations")
      .select("kind, lat, lng, radius_m, is_active")
      .eq("name", name)
      .single();
    expect(data).toMatchObject({
      kind: "kantor",
      lat: point.latitude,
      lng: point.longitude,
      radius_m: 100,
      is_active: true,
    });
  });

  test("jam kerja khusus per titik: simpan lalu hapus", async ({ page }) => {
    const location = await createWorkLocation(randomPoint());
    await page.goto("/portal/owner/jam-kerja");
    await expect(page.getByRole("heading", { level: 1, name: "Jam kerja" })).toBeVisible();
    await expectNoA11yViolations(page);
    await expectResponsive(page);

    // Jalur gagal di form perusahaan: jam pulang sebelum jam masuk. Tidak disimpan.
    const company = page.getByRole("form", { name: "Jam kerja perusahaan" });
    await company.getByLabel("Jam pulang").fill("07:00");
    await company.getByRole("button", { name: "Simpan jam kerja" }).click();
    await expect(company.getByText("Jam pulang harus setelah jam masuk.")).toBeVisible();

    await page.getByRole("button", { name: "Tambah jam khusus" }).click();
    const form = page
      .getByRole("dialog", { name: "Tambah jam khusus" })
      .getByRole("form", { name: "Jam kerja khusus" });
    await form.getByRole("combobox", { name: "Titik absensi" }).click();
    await page.getByRole("option", { name: location.name }).click();
    await form.getByLabel("Jam masuk").fill("07:30");
    await form.getByLabel("Jam pulang").fill("16:30");
    await form.getByLabel("Minggu").check();
    await form.getByRole("button", { name: "Simpan" }).click();
    await expect(page.getByText("Jam kerja tersimpan.")).toBeVisible();

    const item = page
      .getByRole("list", { name: "Daftar jam khusus" })
      .getByRole("listitem")
      .filter({
        hasText: location.name,
      });
    await expect(item).toContainText("07:30 sampai 16:30");
    const { data } = await adminClient()
      .from("work_schedules")
      .select("start_time, end_time, workdays, late_tolerance_min")
      .eq("work_location_id", location.id)
      .single();
    expect(data).toMatchObject({
      start_time: "07:30:00",
      end_time: "16:30:00",
      workdays: [1, 2, 3, 4, 5, 6, 7],
      late_tolerance_min: 15,
    });

    await item.getByRole("button", { name: `Hapus jam kerja ${location.name}` }).click();
    await page
      .getByRole("dialog", { name: `Hapus jam kerja ${location.name}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await expect(page.getByText("Jam kerja khusus dihapus.")).toBeVisible();
    const { data: gone } = await adminClient()
      .from("work_schedules")
      .select("id")
      .eq("work_location_id", location.id);
    expect(gone).toEqual([]);
  });

  test("karyawan biasa tidak bisa membuka pengaturan absensi", async ({ browser }) => {
    const context = await browser.newContext({ storageState: storageStateFor("marketing") });
    const page = await context.newPage();
    for (const path of ["/portal/owner/titik-absensi", "/portal/owner/jam-kerja"]) {
      await page.goto(path);
      await expect(page).toHaveURL(path);
      await expect(
        page.getByRole("heading", { level: 1, name: "Halaman tidak ditemukan" }),
      ).toBeVisible();
    }
    await context.close();
  });
});

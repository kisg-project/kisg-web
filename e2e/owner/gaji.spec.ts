import { randomBytes, randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import { createPortalUser, type TestUser } from "../factories/users";
import { adminClient } from "../fixtures/supabase";
import { expectNoA11yViolations, expectNotFound, expectResponsive } from "../fixtures/test";
import { expect, loginViaForm, storageStateFor, test } from "../fixtures/portal";

function wibDate(offsetDays: number): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Jakarta" }).format(
    new Date(Date.now() + offsetDays * 86_400_000),
  );
}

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

async function toastDone(page: Page, message: string) {
  await expect(page.getByText(message)).toBeVisible();
  await expect(page.getByText(message)).toBeHidden();
}

async function choose(page: Page, scope: Locator, label: string, option: string) {
  await scope.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}

async function seedEmployee(user: TestUser) {
  const admin = adminClient();
  const stamp = await admin
    .from("approval_stamps")
    .insert({
      doc_type: "kontrak_kerja",
      doc_id: randomUUID(),
      subject_user_id: user.id,
      decision: "disetujui",
      signer_id: user.id,
      signer_name: user.fullName,
      signer_role: "site_supervisor",
      content_hash: randomBytes(32).toString("hex"),
      verify_code: randomBytes(32).toString("hex"),
    })
    .select("id")
    .single();
  if (stamp.error) throw new Error(stamp.error.message);
  const document = await admin
    .from("employee_documents")
    .insert({
      user_id: user.id,
      kind: "kontrak_kerja",
      path: `${user.id}/kontrak-gaji.pdf`,
      mime_type: "application/pdf",
      size_bytes: 1000,
    })
    .select("id")
    .single();
  if (document.error) throw new Error(document.error.message);
  const contract = await admin.from("employment_contracts").insert({
    number: `PK-2098-${String(Math.floor(Math.random() * 900_000) + 100_000)}`,
    user_id: user.id,
    employment_status: "tetap",
    position_name: "Pengawas Lapangan",
    starts_on: wibDate(-200),
    base_salary: 5_000_000,
    fixed_allowance: 750_000,
    title: "Perjanjian Kerja Waktu Tidak Tertentu",
    clauses: [{ title: "Masa kerja", body: "Berlaku sejak tanggal mulai." }],
    status: "berlaku",
    meterai_serial: "meterai-uji-gaji",
    started_at: new Date().toISOString(),
    employee_stamp_id: stamp.data.id,
    document_id: document.data.id,
  });
  if (contract.error) throw new Error(contract.error.message);
  const bank = await admin.from("employee_sensitive").upsert({
    user_id: user.id,
    bank_name: "BCA",
    bank_account_number: "1234567890",
    bank_account_name: user.fullName,
  });
  if (bank.error) throw new Error(bank.error.message);
}

async function componentId(name: string) {
  const { data, error } = await adminClient()
    .from("payroll_components")
    .select("id")
    .eq("name", name)
    .eq("is_active", true)
    .single();
  if (error) throw new Error(error.message);
  return data.id;
}

async function rowsOf(userId: string, component: string) {
  const { data, error } = await adminClient()
    .from("payroll_employee_components")
    .select("amount, percent, effective_from, effective_to, note")
    .eq("user_id", userId)
    .eq("component_id", component)
    .order("effective_from");
  if (error) throw new Error(error.message);
  return data;
}

async function openEmployee(page: Page, user: TestUser): Promise<Locator> {
  await page.getByLabel("Cari nama atau NIP").fill(user.fullName);
  await page
    .getByRole("listitem", { name: `Gaji ${user.fullName}` })
    .getByRole("button")
    .first()
    .click();
  const detail = page.getByRole("dialog", { name: user.fullName, exact: true });
  await expect(detail).toBeVisible();
  return detail;
}

type Month = {
  year: number;
  month: number;
  startsOn: string;
  endsOn: string;
  key: string;
  title: string;
};

function monthAt(offset: number): Month {
  const [y, m] = wibDate(0).split("-").map(Number);
  const first = new Date(Date.UTC(y ?? 2026, (m ?? 1) - 1 + offset, 1));
  const year = first.getUTCFullYear();
  const month = first.getUTCMonth() + 1;
  const mm = String(month).padStart(2, "0");
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    year,
    month,
    startsOn: `${String(year)}-${mm}-01`,
    endsOn: `${String(year)}-${mm}-${String(last).padStart(2, "0")}`,
    key: `${String(year)}-${mm}`,
    title: new Intl.DateTimeFormat("id-ID", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(first),
  };
}

const rupiah = (value: number) => `Rp ${new Intl.NumberFormat("id-ID").format(value)}`;

async function workdaysOf(from: string, to: string): Promise<string[]> {
  const { data, error } = await adminClient()
    .from("public_holidays")
    .select("holiday_on")
    .gte("holiday_on", from)
    .lte("holiday_on", to);
  if (error) throw new Error(error.message);
  const holidays = new Set(data.map((row) => row.holiday_on));
  const list: string[] = [];
  for (let day = new Date(`${from}T00:00:00Z`); day.toISOString().slice(0, 10) <= to;) {
    const value = day.toISOString().slice(0, 10);
    const weekday = day.getUTCDay();
    if (weekday >= 1 && weekday <= 5 && !holidays.has(value)) list.push(value);
    day = new Date(day.getTime() + 86_400_000);
  }
  return list;
}

function attendanceRow(user: TestUser, day: string, clockIn = "08:00", late = 0) {
  return {
    user_id: user.id,
    work_date: day,
    clock_in_at: `${day}T${clockIn}:00+07:00`,
    clock_in_lat: -6.2,
    clock_in_lng: 107,
    clock_in_photo_path: `${user.id}/${day}/masuk-gaji.webp`,
    clock_out_at: `${day}T16:00:00+07:00`,
    late_minutes: late,
  };
}

async function linesOf(periodStart: string, userId: string) {
  const { data, error } = await adminClient()
    .from("payroll_slips")
    .select(
      "id, net, period:payroll_periods!inner(id, starts_on), lines:payroll_lines(code, kind, label, source, amount, auto_amount, note, taxable)",
    )
    .eq("user_id", userId)
    .eq("period.starts_on", periodStart)
    .maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

async function lineOf(periodStart: string, userId: string, code: string) {
  const slip = await linesOf(periodStart, userId);
  return slip?.lines.find((line) => line.code === code) ?? null;
}

async function openSlip(page: Page, user: TestUser): Promise<Locator> {
  await page.getByLabel("Cari nama atau NIP").fill(user.fullName);
  await page
    .getByRole("listitem", { name: `Slip ${user.fullName}` })
    .getByRole("button")
    .first()
    .click();
  const detail = page.getByRole("dialog", { name: user.fullName, exact: true });
  await expect(detail).toBeVisible();
  return detail;
}

async function createDraft(page: Page, month: Month) {
  await page.getByRole("button", { name: "Buat draf gaji" }).click();
  const dialog = page.getByRole("dialog", { name: "Buat draf gaji" });
  await choose(page, dialog, "Bulan gaji", month.title);
  await expect(dialog.getByRole("status")).toContainText("Gajian");
  await dialog.getByRole("button", { name: "Hitung gaji" }).click();
  await toastDone(page, "Draf gaji dibuat.");
  await expect(page).toHaveURL(new RegExp(`periode=${month.key}`));
  await expect(
    page.getByRole("heading", { name: new RegExp(`^Gaji ${month.title}`) }),
  ).toBeVisible();
}

test.describe("Penggajian", () => {
  test.describe.configure({ mode: "serial" });
  test.use({ storageState: storageStateFor("finance") });

  test("keuangan membuat draf gaji dari absensi, mengubah dan menambah baris, lalu koreksi masuk ke periode berikutnya", async ({
    page,
  }) => {
    test.setTimeout(240_000);
    const first = monthAt(-2);
    const second = monthAt(-1);
    try {
      const employee = await createPortalUser({
        role: "site_supervisor",
        prefix: `draf-${randomUUID().slice(0, 6)}`,
      });
      await seedEmployee(employee);
      const admin = adminClient();
      const schedule = await admin.from("work_schedules").insert({
        scope: "karyawan",
        user_id: employee.id,
        start_time: "08:00",
        end_time: "16:00",
        workdays: [1, 2, 3, 4, 5],
        late_tolerance_min: 15,
      });
      if (schedule.error) throw new Error(schedule.error.message);
      const days = await workdaysOf(first.startsOn, second.endsOn);
      const absent = days[1] ?? "";
      const late = days[2] ?? "";
      const attendance = await admin
        .from("attendance_records")
        .insert(
          days
            .filter((day) => day !== absent)
            .map((day) =>
              day === late
                ? attendanceRow(employee, day, "08:20", 5)
                : attendanceRow(employee, day),
            ),
        );
      if (attendance.error) throw new Error(attendance.error.message);

      await page.goto("/portal/gaji");
      await expect(page.getByRole("heading", { level: 1, name: "Penggajian" })).toBeVisible();
      await createDraft(page, first);

      await expect
        .poll(() => lineOf(first.startsOn, employee.id, "terlambat"))
        .toMatchObject({
          kind: "potongan",
          source: "Terlambat 1 kali, total 20 menit",
        });
      const slip = await linesOf(first.startsOn, employee.id);
      const amountOf = (code: string) =>
        slip?.lines.find((line) => line.code === code)?.amount ?? -1;
      expect(amountOf("gaji_pokok")).toBe(5_000_000);
      expect(amountOf("tunjangan_tetap")).toBe(750_000);
      const absentAmount = amountOf("alpa");
      expect(absentAmount).toBe(
        Math.round(5_750_000 / days.filter((day) => day <= first.endsOn).length),
      );
      expect(slip?.lines.find((line) => line.code === "alpa")?.source).toMatch(
        /^1 hari tanpa absen dan tanpa izin/,
      );

      const detail = await openSlip(page, employee);
      await expect(
        detail.getByRole("listitem", { name: `Gaji pokok ${employee.fullName}` }),
      ).toContainText("Rp 5.000.000");
      await expect(
        detail.getByRole("listitem", { name: `Terlambat ${employee.fullName}` }),
      ).toContainText(rupiah(amountOf("terlambat")));
      const absentRow = detail.getByRole("listitem", { name: `Tidak hadir ${employee.fullName}` });
      await expect(absentRow).toContainText(rupiah(absentAmount));
      await expectNoA11yViolations(page);

      await absentRow.getByRole("button", { name: "Ubah Tidak hadir" }).click();
      const edit = page.getByRole("dialog", { name: "Ubah Tidak hadir" });
      await edit.getByLabel("Nominal").fill("0");
      await edit.getByRole("button", { name: "Simpan" }).click();
      await expect(edit.getByText("Tulis alasan 3 sampai 300 karakter.")).toBeVisible();
      await edit.getByLabel("Alasan perubahan").fill("Dinas luar kota dengan surat tugas");
      await edit.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Baris gaji diubah.");
      await expect
        .poll(() => lineOf(first.startsOn, employee.id, "alpa"))
        .toMatchObject({
          amount: 0,
          auto_amount: absentAmount,
          note: "Dinas luar kota dengan surat tugas",
        });
      await expect(absentRow).toContainText(
        `Diubah dari ${rupiah(absentAmount)}: Dinas luar kota dengan surat tugas`,
      );

      await absentRow.getByRole("button", { name: "Kembalikan Tidak hadir" }).click();
      await page
        .getByRole("dialog", { name: "Kembalikan Tidak hadir?" })
        .getByRole("button", { name: "Kembalikan", exact: true })
        .click();
      await toastDone(page, "Baris gaji dikembalikan.");
      await expect
        .poll(() => lineOf(first.startsOn, employee.id, "alpa"))
        .toMatchObject({
          amount: absentAmount,
          note: null,
        });

      await detail.getByRole("button", { name: "Tambah baris" }).click();
      const add = page.getByRole("dialog", { name: "Tambah baris gaji" });
      await add.getByLabel("Nama baris").fill("Bonus target");
      await add.getByLabel("Nominal").fill("250000");
      await add.getByLabel("Alasan").fill("Target penjualan proyek tercapai");
      await expectNoA11yViolations(page);
      await add.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Baris gaji ditambahkan.");
      const manual = async () =>
        (await linesOf(first.startsOn, employee.id))?.lines
          .filter((line) => line.code.startsWith("manual:"))
          .map(({ kind, label, amount, auto_amount, taxable }) => ({
            kind,
            label,
            amount,
            auto_amount,
            taxable,
          })) ?? [];
      const bonus = {
        kind: "pendapatan",
        label: "Bonus target",
        amount: 250_000,
        auto_amount: null,
        taxable: true,
      };
      await expect.poll(manual).toEqual([bonus]);
      await expect(
        detail.getByRole("listitem", { name: `Bonus target ${employee.fullName}` }),
      ).toContainText("Rp 250.000");
      await detail.getByRole("button", { name: "Tutup" }).click();

      await page.getByRole("button", { name: "Hitung ulang" }).click();
      await page
        .getByRole("dialog", { name: `Hitung ulang gaji ${first.title}?` })
        .getByRole("button", { name: "Hitung ulang" })
        .click();
      await toastDone(page, "Draf gaji dihitung ulang.");
      expect(await manual()).toEqual([bonus]);

      const again = await openSlip(page, employee);
      const bonusRow = again.getByRole("listitem", { name: `Bonus target ${employee.fullName}` });
      await bonusRow.getByRole("button", { name: "Hapus Bonus target" }).click();
      await page
        .getByRole("dialog", { name: "Hapus Bonus target?" })
        .getByRole("button", { name: "Ya, hapus" })
        .click();
      await toastDone(page, "Baris gaji dihapus.");
      await expect.poll(manual).toEqual([]);
      await expect(bonusRow).toHaveCount(0);
      await again.getByRole("button", { name: "Tutup" }).click();

      const correction = await admin
        .from("attendance_records")
        .insert(attendanceRow(employee, absent));
      if (correction.error) throw new Error(correction.error.message);
      await createDraft(page, second);
      const period = await admin
        .from("payroll_periods")
        .select("id")
        .eq("starts_on", first.startsOn)
        .single();
      if (period.error) throw new Error(period.error.message);
      await expect
        .poll(() => lineOf(second.startsOn, employee.id, `penyesuaian:${period.data.id}`))
        .toMatchObject({
          kind: "pendapatan",
          label: `Penyesuaian ${first.title}`,
          amount: absentAmount,
        });
      expect(await lineOf(second.startsOn, employee.id, "alpa")).toBeNull();
      const next = await openSlip(page, employee);
      await expect(
        next.getByRole("listitem", { name: `Penyesuaian ${first.title} ${employee.fullName}` }),
      ).toContainText(rupiah(absentAmount));
      await next.getByRole("button", { name: "Tutup" }).click();

      await page.goto(`/portal/gaji?periode=${first.key}`);
      await expect(
        page.getByText(
          "Periode sesudahnya sudah dibuat. Koreksi absensi masuk ke periode terbaru.",
        ),
      ).toBeVisible();
      await expect(page.getByRole("button", { name: "Hapus draf" })).toHaveCount(0);

      await page.goto(`/portal/gaji?periode=${second.key}`);
      await page.getByRole("button", { name: "Hapus draf" }).click();
      await page
        .getByRole("dialog", { name: `Hapus draf gaji ${second.title}?` })
        .getByRole("button", { name: "Ya, hapus" })
        .click();
      await toastDone(page, "Draf gaji dihapus.");
      await expect
        .poll(async () => {
          const { count } = await admin
            .from("payroll_periods")
            .select("id", { count: "exact", head: true })
            .eq("starts_on", second.startsOn);
          return count;
        })
        .toBe(0);
      await expect(
        page.getByRole("heading", { name: new RegExp(`^Gaji ${first.title}`) }),
      ).toBeVisible();
      await expectResponsive(page);
    } finally {
      await adminClient()
        .from("payroll_periods")
        .delete()
        .in("starts_on", [second.startsOn, first.startsOn]);
    }
  });

  test("keuangan mencatat kasbon, Direktur Utama menyetujui, draf gaji memotong cicilan dan memasukkan komisi", async ({
    page,
    browser,
  }) => {
    test.setTimeout(300_000);
    const month = monthAt(-1);
    const stamp = randomUUID().slice(0, 6);
    const admin = adminClient();
    const employee = await createPortalUser({ role: "site_supervisor", prefix: `kasbon-${stamp}` });
    const marketing = await createPortalUser({ role: "marketing", prefix: `kasbon-mkt-${stamp}` });
    const owner = await createPortalUser({ role: "owner", prefix: `kasbon-owner-${stamp}` });
    try {
      await seedEmployee(employee);
      const days = await workdaysOf(month.startsOn, month.endsOn);
      const attendance = await admin
        .from("attendance_records")
        .insert(days.map((day) => attendanceRow(employee, day)));
      if (attendance.error) throw new Error(attendance.error.message);
      const profile = await admin
        .from("employee_profiles")
        .select("nip")
        .eq("user_id", employee.id)
        .single();
      if (profile.error) throw new Error(profile.error.message);

      const project = await admin
        .from("projects")
        .insert({ slug: `uji-kasbon-${stamp}`, name: `Proyek kasbon ${stamp}`, status: "tersedia" })
        .select("id")
        .single();
      if (project.error) throw new Error(project.error.message);
      const unit = await admin
        .from("units")
        .insert({
          project_id: project.data.id,
          block: "KB",
          number: stamp,
          code: `KB-${stamp}`,
          price: 500_000_000,
          status: "booking",
        })
        .select("id")
        .single();
      if (unit.error) throw new Error(unit.error.message);
      const lead = await admin
        .from("leads")
        .insert({
          full_name: `Pembeli kasbon ${stamp}`,
          phone: `+62813${String(Math.floor(Math.random() * 90_000_000) + 10_000_000)}`,
          source_kind: "manual",
          owner_id: marketing.id,
        })
        .select("id")
        .single();
      if (lead.error) throw new Error(lead.error.message);
      const deal = await admin
        .from("deals")
        .insert({
          lead_id: lead.data.id,
          unit_id: unit.data.id,
          project_id: project.data.id,
          marketing_id: marketing.id,
          list_price: 500_000_000,
          final_price: 500_000_000,
          payment_method: "kpr",
          booking_fee: 5_000_000,
          booking_due_at: new Date(Date.now() + 86_400_000).toISOString(),
        })
        .select("id, code")
        .single();
      if (deal.error) throw new Error(deal.error.message);
      const commission = await admin
        .from("sales_commissions")
        .insert({
          deal_id: deal.data.id,
          role: "manajer",
          user_id: employee.id,
          base_price: 500_000_000,
        })
        .select("id")
        .single();
      if (commission.error) throw new Error(commission.error.message);
      const payout = await admin.from("sales_commission_payouts").insert({
        commission_id: commission.data.id,
        stage: "uang_muka",
        share: 50,
        amount: 2_500_000,
        status: "dibayar",
        paid_on: days[3] ?? month.startsOn,
        paid_at: new Date().toISOString(),
      });
      if (payout.error) throw new Error(payout.error.message);

      await page.goto("/portal/gaji");
      await page.getByRole("button", { name: "Kasbon", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Kasbon karyawan" })).toBeVisible();
      await expectNoA11yViolations(page);

      const record = async (purpose: string) => {
        await page.getByRole("button", { name: "Catat kasbon" }).click();
        const dialog = page.getByRole("dialog", { name: "Catat kasbon" });
        await dialog.getByRole("button", { name: "Kirim untuk persetujuan" }).click();
        await expect(dialog.getByText("Pilih karyawan.")).toBeVisible();
        await choose(page, dialog, "Karyawan", `${employee.fullName}, ${profile.data.nip}`);
        await dialog.getByLabel("Nominal kasbon").fill("1000000");
        await dialog.getByLabel("Cicilan per bulan").fill("1500000");
        await dialog.getByRole("button", { name: "Kirim untuk persetujuan" }).click();
        await expect(
          dialog.getByText("Cicilan per bulan minimal Rp10.000 dan tidak melebihi kasbon."),
        ).toBeVisible();
        await dialog.getByLabel("Cicilan per bulan").fill("400000");
        await choose(page, dialog, "Mulai potong gaji", month.title);
        await expect(dialog.getByRole("status")).toHaveText("Lunas dalam 3 kali potong gaji.");
        await dialog.getByLabel("Keperluan").fill(purpose);
        await expectNoA11yViolations(page);
        await dialog.getByRole("button", { name: "Kirim untuk persetujuan" }).click();
        await toastDone(page, "Kasbon dicatat dan dikirim untuk persetujuan.");
        const { data, error } = await admin
          .from("employee_loans")
          .select("id, number, amount, installment, start_month, status")
          .eq("user_id", employee.id)
          .eq("purpose", purpose)
          .single();
        if (error) throw new Error(error.message);
        expect(data).toMatchObject({
          amount: 1_000_000,
          installment: 400_000,
          start_month: month.startsOn,
          status: "menunggu",
        });
        return data;
      };
      const loan = await record("Biaya sekolah anak");
      const extra = await record("Perbaikan motor");

      const extraCard = page.getByRole("listitem", { name: `Kasbon ${extra.number}` });
      await expect(extraCard).toContainText("Menunggu persetujuan");
      await extraCard.getByRole("button").first().click();
      const extraDetail = page.getByRole("dialog", { name: `Kasbon ${extra.number}`, exact: true });
      await extraDetail.getByRole("button", { name: "Batalkan" }).click();
      const cancel = page.getByRole("dialog", { name: `Batalkan ${extra.number}` });
      await cancel.getByRole("button", { name: "Batalkan kasbon" }).click();
      await expect(cancel.getByText("Tulis alasan 5 sampai 300 karakter.")).toBeVisible();
      await cancel.getByLabel("Alasan").fill("Sudah dibantu koperasi");
      await cancel.getByRole("button", { name: "Batalkan kasbon" }).click();
      await toastDone(page, "Kasbon dibatalkan.");
      await expect
        .poll(async () => {
          const { data } = await admin
            .from("employee_loans")
            .select("status, close_note")
            .eq("id", extra.id)
            .single();
          return data;
        })
        .toEqual({ status: "dibatalkan", close_note: "Sudah dibantu koperasi" });

      const context = await browser.newContext({ storageState: undefined });
      const ownerPage = await context.newPage();
      await fakeCamera(ownerPage);
      await ownerPage.goto("/portal/login");
      await loginViaForm(ownerPage, owner);
      await expect(ownerPage).not.toHaveURL(/\/portal\/login/);
      await ownerPage.goto("/portal/persetujuan");
      const card = ownerPage.getByRole("listitem", { name: `Kasbon ${loan.number}` });
      await expect(card.getByText("Keperluan: Biaya sekolah anak")).toBeVisible();
      await expect(card).toContainText("Cicilan Rp 400.000 per bulan");
      await expect(ownerPage.getByRole("listitem", { name: `Kasbon ${extra.number}` })).toHaveCount(
        0,
      );
      await expectNoA11yViolations(ownerPage);
      await card.getByRole("button", { name: "Setujui" }).click();
      await ownerPage
        .getByRole("dialog", { name: "Setujui pengajuan" })
        .getByRole("button", { name: "Setujui" })
        .click();
      await ownerPage
        .getByRole("dialog", { name: "Kamera tanda tangan wajah" })
        .getByRole("button", { name: "Ambil foto (mode uji)" })
        .click();
      await toastDone(ownerPage, "Pengajuan disetujui.");
      await context.close();
      await expect
        .poll(async () => {
          const { data } = await admin
            .from("employee_loans")
            .select("status, decided_by")
            .eq("id", loan.id)
            .single();
          return data;
        })
        .toEqual({ status: "disetujui", decided_by: owner.id });
      await expect
        .poll(async () => {
          const { count } = await admin
            .from("notifications")
            .select("id", { count: "exact", head: true })
            .eq("user_id", employee.id)
            .eq("kind", "kasbon_diputuskan");
          return count;
        })
        .toBe(1);

      await page.reload();
      await page.getByRole("button", { name: "Draf gaji", exact: true }).click();
      await createDraft(page, month);
      await expect
        .poll(() => lineOf(month.startsOn, employee.id, `kasbon:${loan.id}`))
        .toMatchObject({
          kind: "potongan",
          label: `Kasbon ${loan.number}`,
          amount: 400_000,
          taxable: false,
          source: "Cicilan Rp 400.000, sisa Rp 600.000 setelah bulan ini",
        });
      expect(await lineOf(month.startsOn, employee.id, `kasbon:${extra.id}`)).toBeNull();
      expect(await lineOf(month.startsOn, employee.id, "komisi")).toMatchObject({
        kind: "pendapatan",
        amount: 2_500_000,
        taxable: true,
        source: `1 termin komisi ditransfer periode ini: ${deal.data.code} termin uang muka`,
      });
      expect(await lineOf(month.startsOn, employee.id, "komisi_ditransfer")).toMatchObject({
        kind: "potongan",
        amount: 2_500_000,
        taxable: false,
      });
      const detail = await openSlip(page, employee);
      await expect(
        detail.getByRole("listitem", { name: `Kasbon ${loan.number} ${employee.fullName}` }),
      ).toContainText("Rp 400.000");
      await expect(
        detail.getByRole("listitem", { name: `Komisi penjualan ${employee.fullName}` }),
      ).toContainText("Rp 2.500.000");
      await expect(
        detail.getByRole("listitem", { name: `Komisi sudah ditransfer ${employee.fullName}` }),
      ).toContainText("Rp 2.500.000");
      await detail.getByRole("button", { name: "Tutup" }).click();

      await page.getByRole("button", { name: "Kasbon", exact: true }).click();
      const loanCard = page.getByRole("listitem", { name: `Kasbon ${loan.number}` });
      await expect(loanCard).toContainText("sisa Rp 600.000");
      await expect(loanCard).toContainText("Berjalan");
      await loanCard.getByRole("button").first().click();
      const loanDetail = page.getByRole("dialog", { name: `Kasbon ${loan.number}`, exact: true });
      await expect(loanDetail).toContainText("Potongan gaji");
      await expect(loanDetail).toContainText("Sudah dipotong");
      await expect(loanDetail.getByRole("button", { name: "Batalkan" })).toHaveCount(0);
      await loanDetail.getByRole("button", { name: "Tandai lunas" }).click();
      const settle = page.getByRole("dialog", { name: `Tandai lunas ${loan.number}` });
      await expect(
        settle.getByText("Sisa Rp 600.000 tidak dipotong lagi dari gaji."),
      ).toBeVisible();
      await settle.getByLabel("Keterangan pelunasan").fill("Sisa dibayar tunai ke kasir");
      await settle.getByRole("button", { name: "Tandai lunas" }).click();
      await toastDone(page, "Kasbon ditandai lunas.");
      await expect
        .poll(async () => {
          const { data } = await admin
            .from("employee_loans")
            .select("status, closed_by, close_note")
            .eq("id", loan.id)
            .single();
          return data ? { ...data, closed_by: data.closed_by !== null } : null;
        })
        .toEqual({ status: "lunas", closed_by: true, close_note: "Sisa dibayar tunai ke kasir" });
      await expectResponsive(page);
    } finally {
      await admin.from("payroll_periods").delete().eq("starts_on", month.startsOn);
      await admin.from("employee_loans").delete().eq("user_id", employee.id);
    }
  });

  test("karyawan dan atasan mendapat pengingat setelah terlambat tiga kali dalam satu periode", async () => {
    const stamp = randomUUID().slice(0, 6);
    const admin = adminClient();
    const employee = await createPortalUser({ role: "site_supervisor", prefix: `telat-${stamp}` });
    const manager = await createPortalUser({
      role: "site_manager",
      prefix: `telat-atasan-${stamp}`,
    });
    const link = await admin
      .from("employee_profiles")
      .update({ manager_id: manager.id })
      .eq("user_id", employee.id);
    if (link.error) throw new Error(link.error.message);
    const days = ["2020-02-03", "2020-02-04", "2020-02-05", "2020-02-06"];
    const reminders = async (userId: string) => {
      const { data, error } = await admin
        .from("notifications")
        .select("title, href")
        .eq("user_id", userId)
        .eq("kind", "terlambat_berulang");
      if (error) throw new Error(error.message);
      return data;
    };
    for (const [index, day] of days.entries()) {
      const insert = await admin
        .from("attendance_records")
        .insert(attendanceRow(employee, day, "08:30", 15));
      if (insert.error) throw new Error(insert.error.message);
      if (index === 1) expect(await reminders(employee.id)).toEqual([]);
    }
    expect(await reminders(employee.id)).toEqual([
      { title: "Anda sudah terlambat 3 kali periode ini", href: "/portal/absensi" },
    ]);
    expect(await reminders(manager.id)).toEqual([
      {
        title: `${employee.fullName} terlambat 3 kali periode ini`,
        href: "/portal/notifikasi",
      },
    ]);
  });

  test("keuangan memberi uang makan, menaikkannya mulai besok, lalu mengatur PTKP dan BPJS", async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const employee = await createPortalUser({
      role: "site_supervisor",
      prefix: `gaji-${randomUUID().slice(0, 6)}`,
    });
    await seedEmployee(employee);
    const meal = await componentId("Uang makan");

    await page.goto("/portal/gaji");
    await expect(page.getByRole("heading", { level: 1, name: "Penggajian" })).toBeVisible();
    await page.getByRole("button", { name: "Karyawan", exact: true }).click();
    await expectNoA11yViolations(page);
    const detail = await openEmployee(page, employee);
    await expect(detail.getByText("Rp 5.000.000", { exact: true })).toBeVisible();
    await expect(detail.getByText("Rp 750.000", { exact: true })).toBeVisible();
    await expect(detail.getByText(`BCA 1234567890, ${employee.fullName}`)).toBeVisible();

    await detail.getByRole("button", { name: "Tambah komponen" }).click();
    const add = page.getByRole("dialog", { name: "Tambah komponen" });
    await add.getByRole("button", { name: "Simpan" }).click();
    await expect(add.getByText("Pilih komponen gaji.")).toBeVisible();
    await choose(page, add, "Komponen", "Uang makan, tambahan");
    await add.getByLabel("Nominal per hari hadir").fill("30000");
    await add.getByLabel("Catatan (opsional)").fill("Sesuai kebijakan kantor");
    await expectNoA11yViolations(page);
    await add.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Komponen diberikan ke karyawan.");
    await expect
      .poll(() => rowsOf(employee.id, meal))
      .toEqual([
        {
          amount: 30_000,
          percent: null,
          effective_from: wibDate(0),
          effective_to: null,
          note: "Sesuai kebijakan kantor",
        },
      ]);
    const row = detail.getByRole("listitem", { name: `Uang makan ${employee.fullName}` });
    await expect(row.getByText(/Rp 30\.000 per hari hadir/)).toBeVisible();

    await row.getByRole("button", { name: "Ubah Uang makan" }).click();
    const change = page.getByRole("dialog", { name: "Ubah Uang makan" });
    await change.getByLabel("Nominal per hari hadir").fill("35000");
    await change.getByLabel("Berlaku mulai").fill(wibDate(1));
    await change.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Nilai komponen diubah.");
    await expect
      .poll(async () =>
        (await rowsOf(employee.id, meal)).map((item) => [
          item.amount,
          item.effective_from,
          item.effective_to,
        ]),
      )
      .toEqual([
        [30_000, wibDate(0), wibDate(0)],
        [35_000, wibDate(1), null],
      ]);

    await detail.getByRole("button", { name: "Pajak dan BPJS" }).click();
    const tax = page.getByRole("dialog", { name: "Pajak dan BPJS" });
    await choose(page, tax, "Status PTKP", "K/1");
    await tax.getByRole("checkbox", { name: "Ikut Jaminan Pensiun" }).click();
    await tax.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Pajak dan BPJS karyawan disimpan.");
    await expect
      .poll(async () => {
        const { data } = await adminClient()
          .from("payroll_employee_settings")
          .select("ptkp_status, pph21, bpjs_kesehatan, bpjs_jht, bpjs_jp, bpjs_jkk_jkm")
          .eq("user_id", employee.id)
          .maybeSingle();
        return data;
      })
      .toEqual({
        ptkp_status: "K/1",
        pph21: true,
        bpjs_kesehatan: true,
        bpjs_jht: true,
        bpjs_jp: false,
        bpjs_jkk_jkm: true,
      });
    await expect(detail.getByText("Kesehatan, JHT, JKK dan JKM")).toBeVisible();
    await detail.getByRole("button", { name: "Tutup" }).click();
    await expectResponsive(page);
  });

  test("keuangan menambah komponen potongan persen, menolak nama kembar, lalu menghapusnya", async ({
    page,
  }) => {
    const name = `Koperasi ${randomUUID().slice(0, 6)}`;
    await page.goto("/portal/gaji");
    await page.getByRole("button", { name: "Komponen", exact: true }).click();
    await expect(page.getByRole("listitem", { name: "Komponen Gaji pokok" })).toBeVisible();
    await page.getByRole("button", { name: "Tambah komponen" }).click();
    const dialog = page.getByRole("dialog", { name: "Tambah komponen gaji" });
    await dialog.getByLabel("Nama komponen").fill(name);
    await choose(page, dialog, "Jenis", "Potongan");
    await choose(page, dialog, "Cara hitung", "Persen dari upah");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByText("Isi persen 0,01 sampai 100.")).toBeVisible();
    await dialog.getByLabel("Persen bawaan dari upah").fill("2,5");
    await expect(dialog.getByRole("checkbox", { name: "Ikut dasar iuran BPJS" })).toHaveCount(0);
    await dialog.getByRole("checkbox", { name: "Mengurangi penghasilan kena pajak" }).click();
    await expectNoA11yViolations(page);
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await toastDone(page, "Komponen gaji ditambahkan.");
    const { data } = await adminClient()
      .from("payroll_components")
      .select("kind, calc, default_amount, default_percent, taxable, bpjs_base, is_active")
      .eq("name", name)
      .single();
    expect(data).toEqual({
      kind: "potongan",
      calc: "persen_upah",
      default_amount: 0,
      default_percent: 2.5,
      taxable: false,
      bpjs_base: false,
      is_active: true,
    });

    await page.getByRole("button", { name: "Tambah komponen" }).click();
    await dialog.getByLabel("Nama komponen").fill(name.toUpperCase());
    await dialog.getByLabel("Nominal bawaan per bulan").fill("10000");
    await dialog.getByRole("button", { name: "Simpan" }).click();
    await expect(dialog.getByRole("alert")).toHaveText("Nama komponen sudah dipakai.");
    await dialog.getByRole("button", { name: "Batal" }).click();

    await page
      .getByRole("listitem", { name: `Komponen ${name}` })
      .getByRole("button")
      .first()
      .click();
    const detail = page.getByRole("dialog", { name, exact: true });
    await expect(detail.getByText("2,5% dari upah").first()).toBeVisible();
    await detail.getByRole("button", { name: "Hapus" }).click();
    await page
      .getByRole("dialog", { name: `Hapus ${name}?` })
      .getByRole("button", { name: "Ya, hapus" })
      .click();
    await toastDone(page, "Komponen gaji dihapus.");
    await expect(page.getByRole("listitem", { name: `Komponen ${name}` })).toHaveCount(0);
    const { data: removed } = await adminClient()
      .from("payroll_components")
      .select("is_active")
      .eq("name", name)
      .single();
    expect(removed).toEqual({ is_active: false });
  });

  test("keuangan mengubah aturan potongan terlambat per kejadian", async ({ page }) => {
    try {
      await page.goto("/portal/gaji");
      await page.getByRole("button", { name: "Aturan", exact: true }).click();
      const rules = page.getByRole("region", { name: "Aturan gaji" });
      await expect(rules.getByText("Tanggal 1 sampai akhir bulan")).toBeVisible();
      await expectNoA11yViolations(page);
      await rules.getByRole("button", { name: "Ubah aturan gaji" }).click();
      const dialog = page.getByRole("dialog", { name: "Aturan gaji" });
      await choose(page, dialog, "Cara potong terlambat", "Nominal per kejadian");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await expect(dialog.getByText("Isi potongan per kejadian terlambat.")).toBeVisible();
      await dialog.getByLabel("Potongan per kejadian").fill("25000");
      await choose(page, dialog, "Periode mulai tanggal", "Tanggal 21");
      await expect(dialog.getByRole("status")).toContainText("Periode");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Aturan gaji disimpan.");
      await expect(rules.getByText("Rp 25.000 per kejadian setelah toleransi")).toBeVisible();
      await expect(rules.getByText("Tanggal 21 sampai 20 bulan berikutnya")).toBeVisible();
      const { data } = await adminClient()
        .from("payroll_settings")
        .select("late_mode, late_amount, period_start_day")
        .single();
      expect(data).toEqual({
        late_mode: "per_kejadian",
        late_amount: 25_000,
        period_start_day: 21,
      });
    } finally {
      await adminClient()
        .from("payroll_settings")
        .update({ late_mode: "per_menit", late_amount: 0, period_start_day: 1 })
        .eq("id", true);
    }
  });

  test("keuangan menambah tarif BPJS baru lalu menghapusnya, dan tabel TER menolak lapisan bertumpuk", async ({
    page,
  }) => {
    const from = wibDate(40);
    try {
      await page.goto("/portal/gaji");
      await page.getByRole("button", { name: "Tarif BPJS", exact: true }).click();
      const jkk = page.getByRole("region", { name: "Jaminan Kecelakaan Kerja" });
      await expect(jkk.getByText("Perusahaan 0,24%, karyawan 0%")).toBeVisible();
      await expectNoA11yViolations(page);
      await page.getByRole("button", { name: "Tarif baru" }).click();
      const dialog = page.getByRole("dialog", { name: "Tarif BPJS baru" });
      await choose(page, dialog, "Program", "Jaminan Kecelakaan Kerja");
      await expect(dialog.getByLabel("Iuran perusahaan")).toHaveValue("0,24");
      await dialog.getByLabel("Iuran perusahaan").fill("0,54");
      await dialog.getByLabel("Berlaku mulai").fill(from);
      await dialog.getByLabel("Dasar aturan (opsional)").fill("Kelompok risiko rendah");
      await dialog.getByRole("button", { name: "Simpan" }).click();
      await toastDone(page, "Tarif BPJS disimpan.");
      const { data } = await adminClient()
        .from("bpjs_rates")
        .select("employer_percent, employee_percent, note")
        .eq("program", "jkk")
        .eq("effective_from", from)
        .single();
      expect(data).toEqual({
        employer_percent: 0.54,
        employee_percent: 0,
        note: "Kelompok risiko rendah",
      });
      await expect(jkk.getByText("Perusahaan 0,54%, karyawan 0%")).toBeVisible();
      await jkk
        .getByRole("button", { name: /^Hapus tarif Jaminan Kecelakaan Kerja/ })
        .first()
        .click();
      await page
        .getByRole("dialog", { name: /^Hapus tarif Jaminan Kecelakaan Kerja/ })
        .getByRole("button", { name: "Ya, hapus" })
        .click();
      await toastDone(page, "Tarif BPJS dihapus.");
      await expect(jkk.getByText("Perusahaan 0,54%, karyawan 0%")).toHaveCount(0);

      await page.getByRole("button", { name: "PPh 21", exact: true }).click();
      await expect(page.getByRole("heading", { name: "TER kategori A, 44 lapisan" })).toBeVisible();
      await expect(page.getByRole("listitem", { name: "PTKP K/1" })).toContainText("TER B");
      await page.getByRole("button", { name: "TER kategori C", exact: true }).click();
      await expect(page.getByRole("heading", { name: "TER kategori C, 41 lapisan" })).toBeVisible();
      await page.getByRole("button", { name: "Tambah lapisan" }).click();
      const bracket = page.getByRole("dialog", { name: "Tambah lapisan tarif" });
      await bracket.getByLabel("Penghasilan dari").fill("1000000");
      await bracket.getByLabel("Sampai (opsional)").fill("2000000");
      await bracket.getByLabel("Tarif", { exact: true }).fill("1");
      await bracket.getByRole("button", { name: "Simpan" }).click();
      await expect(bracket.getByRole("alert")).toHaveText(
        "Lapisan bertumpuk dengan lapisan lain di tabel yang sama.",
      );
      await expectNoA11yViolations(page);
    } finally {
      await adminClient()
        .from("bpjs_rates")
        .delete()
        .eq("program", "jkk")
        .eq("effective_from", from);
    }
  });
});

test.describe("Penggajian (akses)", () => {
  test.use({ storageState: storageStateFor("marketing"), allowedConsoleErrors: [/status of 404/] });

  test("marketing tidak bisa membuka penggajian", async ({ page, consoleErrors }) => {
    await page.goto("/portal/gaji");
    await expectNotFound(page, consoleErrors);
  });
});

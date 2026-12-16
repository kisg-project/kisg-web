import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const LOCATION = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const RECORD = "9b2d6c4e-1f3a-4b5c-8d7e-6f5a4b3c2d1e";
const PHOTO = `${USER}/2026-11-21/masuk-1.webp`;

const state = {
  roles: ["marketing"] as string[],
  rpcData: null as unknown,
  rpcError: null as { code?: string; message: string } | null,
  writeError: null as { message: string } | null,
  existingSchedule: null as { id: string } | null,
  faceRequired: false,
  faceSettingsError: null as { message: string } | null,
};
const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
const writes: { table: string; op: string; values?: unknown; filters: [string, unknown][] }[] = [];

vi.mock("@/env", () => ({ env: {} }));
const adminWrites = vi.hoisted(() => [] as { table: string; values: unknown; id: unknown }[]);
interface AdminMock {
  rpc: { data: unknown; error: { code?: string; message: string } | null };
  rpcCalls: { name: string; args: Record<string, unknown> }[];
  request: Record<string, unknown> | null;
  faceCheck: { id: string } | null;
}
const admin = vi.hoisted((): AdminMock => ({
  rpc: { data: null, error: null },
  rpcCalls: [],
  request: null,
  faceCheck: null,
}));
const face = vi.hoisted(() => ({
  verifyFace: vi.fn(),
  enrollFace: vi.fn(),
  forgetFace: vi.fn(() => Promise.resolve()),
}));
vi.mock("../server", () => face);
const cache = vi.hoisted(() => ({ updateTag: vi.fn() }));
vi.mock("next/cache", () => cache);
vi.mock("next/server", () => ({
  after: (task: () => Promise<void>) => task(),
}));
vi.mock("@/lib/geo/reverse-geocode", () => ({
  areaName: () => Promise.resolve("Harapan Baru, Bekasi Utara, Kota Bekasi"),
}));
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    rpc: (name: string, args: Record<string, unknown>) => {
      admin.rpcCalls.push({ name, args });
      return Promise.resolve(admin.rpc);
    },
    from: (table: string) => ({
      select: () => {
        const chain = {
          eq: () => chain,
          limit: () => chain,
          maybeSingle: () =>
            Promise.resolve({
              data: table === "face_checks" ? admin.faceCheck : admin.request,
              error: null,
            }),
        };
        return chain;
      },
      update: (values: unknown) => ({
        eq: (_column: string, id: unknown) => {
          adminWrites.push({ table, values, id });
          return Promise.resolve({ error: null });
        },
      }),
    }),
  }),
}));

const notifications = vi.hoisted(() => ({
  notify: vi.fn(() => Promise.resolve()),
}));
vi.mock("@/features/notifications/server", () => notifications);
const approvals = vi.hoisted(() => ({
  openApprovalAssignees: vi.fn(() => Promise.resolve(["atasan-1"])),
  confirmSignature: vi.fn(() => Promise.resolve({ method: "cadangan", credentialId: null })),
  signerUserAgent: vi.fn(),
}));
vi.mock("@/features/approvals/server", () => approvals);

function from(table: string) {
  const write: { table: string; op: string; values?: unknown; filters: [string, unknown][] } = {
    table,
    op: "select",
    filters: [],
  };
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      write.filters.push([column, value]);
      return query;
    },
    neq: (column: string, value: unknown) => {
      write.filters.push([`!${column}`, value]);
      return query;
    },
    is: () => query,
    insert: (values: unknown) => {
      Object.assign(write, { op: "insert", values });
      writes.push(write);
      return query;
    },
    update: (values: unknown) => {
      Object.assign(write, { op: "update", values });
      writes.push(write);
      return query;
    },
    upsert: (values: unknown, options: unknown) => {
      Object.assign(write, { op: "upsert", values, options });
      writes.push(write);
      return query;
    },
    delete: () => {
      write.op = "delete";
      writes.push(write);
      return query;
    },
    single: () =>
      Promise.resolve(
        state.writeError
          ? { data: null, error: state.writeError }
          : { data: { id: LOCATION }, error: null },
      ),
    maybeSingle: () => {
      if (table === "profiles") {
        return Promise.resolve({
          data: {
            email: "uji@kis.test",
            full_name: "Karyawan Uji",
            phone: "+6281234567890",
            avatar_path: "a.webp",
            activated_at: "2026-11-20T00:00:00Z",
            needs_password: false,
            is_active: true,
            deleted_at: null,
          },
          error: null,
        });
      }
      if (table === "face_settings") {
        return Promise.resolve({
          data: state.faceSettingsError ? null : { required: state.faceRequired },
          error: state.faceSettingsError,
        });
      }
      if (table === "work_locations") {
        return Promise.resolve({ data: { name: "Kantor Bekasi" }, error: null });
      }
      return Promise.resolve({ data: state.existingSchedule, error: null });
    },
    then: (resolve: (value: unknown) => void) => {
      if (table === "user_roles") {
        resolve({
          data: state.roles.map((role, index) => ({ role, is_primary: index === 0 })),
          error: null,
        });
        return;
      }
      resolve({ error: state.writeError });
    },
  };
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () =>
    Promise.resolve({
      auth: { getClaims: () => Promise.resolve({ data: { claims: { sub: USER } } }) },
      from,
      rpc: (name: string, args: Record<string, unknown>) => {
        if (name === "my_inherited_duties") return Promise.resolve({ data: [], error: null });
        rpcCalls.push({ name, args });
        return Promise.resolve({ data: state.rpcData, error: state.rpcError });
      },
    }),
}));

const {
  clockAction,
  decideExceptionAction,
  deleteScheduleAction,
  enrollFaceAction,
  resetFaceAction,
  requestCorrectionAction,
  requestExceptionAction,
  saveScheduleAction,
  saveWorkLocationAction,
  setFlexibleLocationAction,
} = await import("./attendance");

const clockInput = {
  kind: "masuk" as const,
  lat: -6.2,
  lng: 106.8,
  accuracy: 12.345,
  photoPath: PHOTO,
  clientId: "5d3f1c2b-8a7e-4f6d-9c0b-1a2b3c4d5e6f",
  capturedAt: "2026-11-21T01:59:00.000Z",
  liveness: "warna" as const,
};

const okResult = {
  status: "ok",
  record_id: RECORD,
  location_id: LOCATION,
  distance_m: 12,
  late_minutes: 5,
  early_minutes: 0,
  clock_at: "2026-11-21T01:59:00.000Z",
  delayed: false,
  flexible: false,
};

beforeEach(() => {
  state.roles = ["marketing"];
  state.rpcData = null;
  state.rpcError = null;
  state.writeError = null;
  state.existingSchedule = null;
  state.faceRequired = false;
  state.faceSettingsError = null;
  admin.faceCheck = null;
  face.verifyFace.mockReset();
  face.enrollFace.mockReset();
  face.forgetFace.mockClear();
  rpcCalls.length = 0;
  writes.length = 0;
  adminWrites.length = 0;
  admin.rpc = { data: null, error: null };
  admin.rpcCalls.length = 0;
  admin.request = null;
  notifications.notify.mockClear();
  approvals.openApprovalAssignees.mockClear();
});

describe("clockAction", () => {
  it("mengirim lokasi ke database dan menambahkan nama titik", async () => {
    state.rpcData = okResult;
    const result = await clockAction(clockInput);
    expect(rpcCalls[0]).toEqual({
      name: "clock_attendance",
      args: {
        p_kind: "masuk",
        p_lat: -6.2,
        p_lng: 106.8,
        p_accuracy: 12.3,
        p_photo_path: PHOTO,
        p_client_id: clockInput.clientId,
        p_captured_at: clockInput.capturedAt,
        p_liveness: "warna",
      },
    });
    expect(result.data).toMatchObject({
      status: "ok",
      late_minutes: 5,
      locationName: "Kantor Bekasi",
    });
    expect(adminWrites).toHaveLength(0);
  });

  it("lokasi fleksibel tanpa titik, nama daerah disimpan setelah respons", async () => {
    state.rpcData = { ...okResult, location_id: null, flexible: true };
    const result = await clockAction(clockInput);
    expect(result.data).toMatchObject({ status: "ok", flexible: true, locationName: null });
    expect(adminWrites).toEqual([
      {
        table: "attendance_records",
        values: { clock_in_area: "Harapan Baru, Bekasi Utara, Kota Bekasi" },
        id: RECORD,
      },
    ]);
  });

  it("jam foto dan kode absen wajib", async () => {
    const result = await clockAction({ ...clockInput, capturedAt: "kemarin" });
    expect(result.validationErrors).toBeDefined();
    expect(rpcCalls).toHaveLength(0);
  });

  it("di luar radius dikembalikan dengan titik terdekat", async () => {
    state.rpcData = {
      status: "di_luar_radius",
      nearest_location_id: LOCATION,
      distance_m: 1200,
      radius_m: 100,
    };
    const result = await clockAction(clockInput);
    expect(result.data).toMatchObject({
      status: "di_luar_radius",
      distance_m: 1200,
      locationName: "Kantor Bekasi",
    });
  });

  it("pesan database untuk karyawan ditampilkan apa adanya", async () => {
    state.rpcError = { code: "22023", message: "Anda sudah clock in hari ini." };
    expect((await clockAction(clockInput)).serverError).toBe("Anda sudah clock in hari ini.");
  });

  it("akun yang tidak wajib absen mendapat pesan jelas", async () => {
    state.rpcError = { code: "42501", message: "permission denied" };
    expect((await clockAction(clockInput)).serverError).toBe("Akun ini tidak memakai absensi.");
  });

  it("respons tidak dikenal tidak dianggap berhasil", async () => {
    state.rpcData = { status: "aneh" };
    expect((await clockAction(clockInput)).serverError).toBeDefined();
    expect((await clockAction(clockInput)).data).toBeUndefined();
  });

  it("foto di luar folder yang sah ditolak sebelum ke database", async () => {
    const result = await clockAction({ ...clockInput, photoPath: "../rahasia.webp" });
    expect(result.validationErrors).toBeDefined();
    expect(rpcCalls).toHaveLength(0);
  });
});

describe("requestExceptionAction", () => {
  it("alasan dikirim bersama lokasi dan foto", async () => {
    state.rpcData = RECORD;
    const result = await requestExceptionAction({
      ...clockInput,
      reason: "  Survei lahan calon pembeli.  ",
    });
    expect(result.data).toEqual({ id: RECORD });
    expect(rpcCalls[0]?.name).toBe("request_attendance_exception");
    expect(rpcCalls[0]?.args.p_reason).toBe("Survei lahan calon pembeli.");
    expect(approvals.openApprovalAssignees).toHaveBeenCalledWith("absen_luar_lokasi", RECORD);
    expect(notifications.notify).toHaveBeenCalledWith(
      ["atasan-1"],
      expect.objectContaining({
        kind: "absen_luar_lokasi_diajukan",
        title: "Karyawan Uji mengajukan absen masuk di luar lokasi",
        href: "/portal/persetujuan",
        dedupeKey: `absen-luar:${RECORD}:diajukan`,
        email: true,
      }),
    );
  });

  it("alasan terlalu pendek ditolak", async () => {
    const result = await requestExceptionAction({ ...clockInput, reason: "Survei" });
    expect(result.validationErrors?.reason?._errors?.[0]).toMatch(/minimal 10 karakter/);
  });
});

describe("pengaturan absensi (owner)", () => {
  const location = {
    name: "Kantor Bekasi",
    kind: "kantor" as const,
    projectId: null,
    lat: -6.2234567,
    lng: 106.9876543,
    radiusM: 100,
    isActive: true,
  };

  it("karyawan biasa tidak bisa menambah titik absensi", async () => {
    const result = await saveWorkLocationAction(location);
    expect(result.serverError).toBeDefined();
    expect(writes).toHaveLength(0);
  });

  it("owner menambah titik, koordinat dibulatkan 6 desimal", async () => {
    state.roles = ["owner"];
    const result = await saveWorkLocationAction(location);
    expect(result.data).toEqual({ id: LOCATION });
    expect(writes[0]).toMatchObject({
      table: "work_locations",
      op: "insert",
      values: { lat: -6.223457, lng: 106.987654, project_id: null, created_by: USER },
    });
  });

  it("titik jenis proyek wajib memilih proyek", async () => {
    state.roles = ["owner"];
    const result = await saveWorkLocationAction({ ...location, kind: "proyek" });
    expect(result.validationErrors?.projectId?._errors?.[0]).toMatch(/Pilih proyek/);
  });

  it("owner mengubah titik yang sudah ada", async () => {
    state.roles = ["owner"];
    await saveWorkLocationAction({ ...location, id: LOCATION });
    expect(writes[0]).toMatchObject({ op: "update", filters: [["id", LOCATION]] });
  });

  it("gagal menyimpan titik dilaporkan", async () => {
    state.roles = ["owner"];
    state.writeError = { message: "gagal" };
    expect((await saveWorkLocationAction(location)).serverError).toBeDefined();
  });

  const schedule = {
    scope: "lokasi" as const,
    targetId: LOCATION,
    startTime: "07:30",
    endTime: "16:30",
    workdays: [3, 1, 1, 2],
    lateToleranceMin: 10,
  };

  it("jam kerja per titik baru disimpan dengan hari kerja urut tanpa duplikat", async () => {
    state.roles = ["owner"];
    expect((await saveScheduleAction(schedule)).data).toEqual({ ok: true });
    expect(writes[0]).toMatchObject({
      table: "work_schedules",
      op: "insert",
      values: { work_location_id: LOCATION, user_id: null, workdays: [1, 2, 3], created_by: USER },
    });
  });

  it("jam kerja yang sudah ada diperbarui, bukan ditambah", async () => {
    state.roles = ["owner"];
    state.existingSchedule = { id: RECORD };
    await saveScheduleAction({ ...schedule, scope: "karyawan", targetId: USER });
    expect(writes[0]).toMatchObject({
      op: "update",
      values: { user_id: USER, work_location_id: null },
      filters: [["id", RECORD]],
    });
  });

  it("jam pulang harus setelah jam masuk dan target wajib dipilih", async () => {
    state.roles = ["owner"];
    const result = await saveScheduleAction({ ...schedule, endTime: "07:00", targetId: null });
    expect(result.validationErrors?.endTime?._errors?.[0]).toMatch(/setelah jam masuk/);
    expect(result.validationErrors?.targetId?._errors?.[0]).toMatch(/Pilih titik/);
  });

  it("gagal menyimpan jam kerja dilaporkan", async () => {
    state.roles = ["owner"];
    state.writeError = { message: "gagal" };
    expect((await saveScheduleAction(schedule)).serverError).toBeDefined();
  });

  it("hapus jam kerja tidak pernah menyentuh jam perusahaan", async () => {
    state.roles = ["owner"];
    expect((await deleteScheduleAction({ id: RECORD })).data).toEqual({ ok: true });
    expect(writes[0]).toMatchObject({
      op: "delete",
      filters: [
        ["id", RECORD],
        ["!scope", "perusahaan"],
      ],
    });
  });

  it("gagal menghapus jam kerja dilaporkan", async () => {
    state.roles = ["owner"];
    state.writeError = { message: "gagal" };
    expect((await deleteScheduleAction({ id: RECORD })).serverError).toBeDefined();
  });
});

describe("lokasi fleksibel", () => {
  it("karyawan biasa tidak bisa mengubah", async () => {
    const result = await setFlexibleLocationAction({ userId: RECORD, flexible: true });
    expect(result.serverError).toBeDefined();
    expect(writes).toHaveLength(0);
  });

  it("owner menyalakan untuk satu akun, pengubah tercatat", async () => {
    state.roles = ["owner"];
    const result = await setFlexibleLocationAction({ userId: RECORD, flexible: true });
    expect(result.data).toEqual({ flexible: true });
    expect(writes[0]).toMatchObject({
      table: "attendance_user_settings",
      op: "upsert",
      values: { user_id: RECORD, flexible_location: true, updated_by: USER },
      options: { onConflict: "user_id" },
    });
  });

  it("gagal menyimpan dilaporkan", async () => {
    state.roles = ["owner"];
    state.writeError = { message: "gagal" };
    expect(
      (await setFlexibleLocationAction({ userId: RECORD, flexible: false })).serverError,
    ).toBeDefined();
  });

  it("kode akun wajib UUID", async () => {
    state.roles = ["owner"];
    const result = await setFlexibleLocationAction({ userId: "bukan", flexible: true });
    expect(result.validationErrors).toBeDefined();
  });
});

describe("koreksi jam pulang", () => {
  const correction = {
    recordId: RECORD,
    workDate: "2026-12-03",
    clockOutTime: "17:10",
    reason: "  Lupa clock out karena buru-buru ke proyek.  ",
  };

  it("jam pulang dikirim dalam WIB dan penyetuju diberi tahu", async () => {
    state.rpcData = LOCATION;
    const result = await requestCorrectionAction(correction);
    expect(result.data).toEqual({ id: LOCATION });
    expect(rpcCalls[0]).toEqual({
      name: "request_clock_out_correction",
      args: {
        p_record: RECORD,
        p_clock_out_at: "2026-12-03T17:10:00+07:00",
        p_reason: "Lupa clock out karena buru-buru ke proyek.",
      },
    });
    expect(approvals.openApprovalAssignees).toHaveBeenCalledWith("koreksi_absen", LOCATION);
    expect(notifications.notify).toHaveBeenCalledWith(
      ["atasan-1"],
      expect.objectContaining({
        kind: "koreksi_absen_diajukan",
        title: "Karyawan Uji mengajukan koreksi jam pulang",
        dedupeKey: `koreksi-absen:${LOCATION}:diajukan`,
      }),
    );
  });

  it("jam pulang kosong dan alasan pendek ditolak sebelum ke database", async () => {
    const result = await requestCorrectionAction({
      ...correction,
      clockOutTime: "",
      reason: "Lupa",
    });
    expect(result.validationErrors?.clockOutTime?._errors?.[0]).toBe("Isi jam pulang.");
    expect(result.validationErrors?.reason?._errors?.[0]).toMatch(/minimal 10 karakter/);
    expect(rpcCalls).toHaveLength(0);
  });

  it("pesan database untuk karyawan ditampilkan apa adanya", async () => {
    state.rpcError = { code: "22023", message: "Jam pulang harus setelah jam masuk." };
    expect((await requestCorrectionAction(correction)).serverError).toBe(
      "Jam pulang harus setelah jam masuk.",
    );
  });
});

describe("keputusan persetujuan absensi", () => {
  const decision = {
    id: RECORD,
    decision: "disetujui" as const,
    method: "cadangan" as const,
    password: "RahasiaUji123",
  };

  it("koreksi disetujui memakai fungsi koreksi dan memberi tahu karyawan", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { user_id: USER, work_date: "2026-12-03" };
    const result = await decideExceptionAction({ ...decision, docType: "koreksi_absen" });
    expect(result.data).toEqual({ verifyCode: "abc123def456ghi", final: true });
    expect(admin.rpcCalls[0]?.name).toBe("decide_attendance_correction");
    expect(admin.rpcCalls[0]?.args).toMatchObject({
      p_actor: USER,
      p_id: RECORD,
      p_method: "cadangan",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "koreksi_absen_diputuskan",
        title: "Koreksi jam pulang disetujui",
        dedupeKey: `koreksi-absen:${RECORD}:diputuskan`,
      }),
    );
  });

  it("langkah belum final diteruskan ke penyetuju berikutnya", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: false }, error: null };
    const result = await decideExceptionAction({ ...decision, docType: "koreksi_absen" });
    expect(result.data).toEqual({ verifyCode: "abc123def456ghi", final: false });
    expect(approvals.openApprovalAssignees).toHaveBeenCalledWith("koreksi_absen", RECORD);
    expect(notifications.notify).toHaveBeenCalledWith(
      ["atasan-1"],
      expect.objectContaining({
        kind: "persetujuan_baru",
        title: "Koreksi jam pulang menunggu persetujuan Anda",
      }),
    );
  });

  it("absen di luar lokasi tetap memakai fungsinya sendiri", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi" }, error: null };
    admin.request = { user_id: USER, kind: "masuk", work_date: "2026-12-03" };
    const result = await decideExceptionAction({
      ...decision,
      decision: "ditolak",
      note: "Tidak sesuai jadwal survei.",
    });
    expect(result.data?.final).toBe(true);
    expect(admin.rpcCalls[0]?.name).toBe("decide_attendance_exception");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "absen_luar_lokasi_diputuskan",
        title: "Absen masuk di luar lokasi ditolak",
        body: "Tidak sesuai jadwal survei.",
      }),
    );
  });

  it.each(["spr", "ppjb"] as const)(
    "%s disetujui memberi tahu pengaju dengan langkah berikutnya",
    async (docType) => {
      admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
      admin.request = { requested_by: USER, deal: { code: "BK-202612-0001" } };
      const result = await decideExceptionAction({ ...decision, docType });
      expect(result.data).toEqual({ verifyCode: "abc123def456ghi", final: true });
      expect(admin.rpcCalls[0]?.name).toBe(`decide_${docType}`);
      expect(notifications.notify).toHaveBeenCalledWith(
        [USER],
        expect.objectContaining({
          kind: `${docType}_diputuskan`,
          title: `${docType.toUpperCase()} BK-202612-0001 disetujui`,
          body: expect.stringMatching(/^Cetak /) as unknown as string,
          dedupeKey: `${docType}:${RECORD}:diputuskan`,
        }),
      );
    },
  );

  it.each(["spr", "ppjb"] as const)("%s ditolak memakai catatan penyetuju", async (docType) => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, deal: { code: "BK-202612-0002" } };
    const result = await decideExceptionAction({
      ...decision,
      docType,
      decision: "ditolak",
      note: "Data pembeli belum lengkap.",
    });
    expect(result.data?.final).toBe(true);
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: `${docType.toUpperCase()} BK-202612-0002 ditolak`,
        body: "Data pembeli belum lengkap.",
      }),
    );
  });

  it.each(["spr", "ppjb"] as const)(
    "%s tanpa data pengajuan tidak mengirim notifikasi",
    async (docType) => {
      admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
      admin.request = null;
      const result = await decideExceptionAction({ ...decision, docType });
      expect(result.data?.final).toBe(true);
      expect(notifications.notify).not.toHaveBeenCalled();
    },
  );

  it("pembatalan disetujui dan ditolak memberi tahu pengaju", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, deal: { code: "BK-202612-0003" } };
    await decideExceptionAction({ ...decision, docType: "pembatalan" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_cancellation");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "pembatalan_diputuskan",
        title: "Pembatalan BK-202612-0003 disetujui",
        body: "Unit kembali tersedia. Keuangan memproses refund.",
      }),
    );
    notifications.notify.mockClear();
    await decideExceptionAction({
      ...decision,
      docType: "pembatalan",
      decision: "ditolak",
      note: "Konsumen batal membatalkan.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Pembatalan BK-202612-0003 ditolak",
        body: "Konsumen batal membatalkan.",
      }),
    );
    notifications.notify.mockClear();
    admin.request = null;
    await decideExceptionAction({ ...decision, docType: "pembatalan" });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("pindah unit disetujui mengarahkan ke booking baru", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = {
      requested_by: USER,
      new_deal_id: "booking-baru",
      deal: { code: "BK-202612-0005" },
    };
    await decideExceptionAction({ ...decision, docType: "pindah_unit" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_unit_transfer");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "pindah_unit_diputuskan",
        title: "Pindah unit BK-202612-0005 disetujui",
        href: "/portal/crm/booking/booking-baru",
      }),
    );
    notifications.notify.mockClear();
    admin.request = { requested_by: USER, new_deal_id: null, deal: { code: "BK-202612-0005" } };
    await decideExceptionAction({
      ...decision,
      docType: "pindah_unit",
      decision: "ditolak",
      note: "Unit tujuan dipesan konsumen lain.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Pindah unit BK-202612-0005 ditolak",
        body: "Unit tujuan dipesan konsumen lain.",
        href: "/portal/crm/booking",
      }),
    );
    notifications.notify.mockClear();
    admin.request = null;
    await decideExceptionAction({ ...decision, docType: "pindah_unit" });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("diskon disetujui dan ditolak memberi tahu pengaju", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, deal_id: "booking-1", deal: { code: "BK-202612-0006" } };
    await decideExceptionAction({ ...decision, docType: "diskon" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_discount");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "diskon_diputuskan",
        title: "Diskon BK-202612-0006 disetujui",
        body: "Harga jual sudah diperbarui.",
        href: "/portal/crm/booking/booking-1",
      }),
    );
    notifications.notify.mockClear();
    await decideExceptionAction({
      ...decision,
      docType: "diskon",
      decision: "ditolak",
      note: "Diskon terlalu besar.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Diskon BK-202612-0006 ditolak",
        body: "Diskon terlalu besar.",
      }),
    );
    notifications.notify.mockClear();
    admin.request = null;
    await decideExceptionAction({ ...decision, docType: "diskon" });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("alih nama disetujui dan ditolak memberi tahu pengaju", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, deal_id: "booking-2", deal: { code: "BK-202612-0007" } };
    await decideExceptionAction({ ...decision, docType: "alih_nama" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_buyer_transfer");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "alih_nama_diputuskan",
        title: "Alih nama BK-202612-0007 disetujui",
        body: "Ajukan SPR baru atas nama pembeli baru.",
        href: "/portal/crm/booking/booking-2",
      }),
    );
    notifications.notify.mockClear();
    await decideExceptionAction({
      ...decision,
      docType: "alih_nama",
      decision: "ditolak",
      note: "Bukti biaya belum masuk.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Alih nama BK-202612-0007 ditolak",
        body: "Bukti biaya belum masuk.",
      }),
    );
    notifications.notify.mockClear();
    admin.request = null;
    await decideExceptionAction({ ...decision, docType: "alih_nama" });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("daftar harga yang diputuskan memberi tahu pengaju dan menyegarkan website", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { submitted_by: USER, name: "Harga Januari", version: 3, status: "berlaku" };
    await decideExceptionAction({ ...decision, docType: "daftar_harga" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_price_list");
    expect(cache.updateTag).toHaveBeenCalledWith("projects");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "daftar_harga_diputuskan",
        title: "Daftar harga versi 3 disetujui",
        body: "Harga unit tersedia sudah diperbarui.",
        href: "/portal/crm/daftar-harga",
      }),
    );
    notifications.notify.mockClear();
    cache.updateTag.mockClear();
    admin.request = { submitted_by: USER, name: "Harga Maret", version: 4, status: "disetujui" };
    await decideExceptionAction({ ...decision, docType: "daftar_harga" });
    expect(cache.updateTag).not.toHaveBeenCalled();
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({ body: "Harga baru berlaku sesuai tanggal mulai." }),
    );
    notifications.notify.mockClear();
    admin.request = { submitted_by: USER, name: "Harga Maret", version: 4, status: "ditolak" };
    await decideExceptionAction({
      ...decision,
      docType: "daftar_harga",
      decision: "ditolak",
      note: "Harga tipe 36 terlalu tinggi.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Daftar harga versi 4 ditolak",
        body: "Harga tipe 36 terlalu tinggi.",
      }),
    );
  });

  it("analisa konsumen disetujui dan ditolak memberi tahu pengaju", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, lead_id: "lead-9", number: "AK/KIS/2026/12/0001" };
    await decideExceptionAction({ ...decision, docType: "analisa_konsumen" });
    expect(admin.rpcCalls[0]?.name).toBe("decide_consumer_analysis");
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        kind: "analisa_konsumen_diputuskan",
        title: "Analisa konsumen AK/KIS/2026/12/0001 disetujui",
        body: "Lanjutkan penawaran sesuai skema.",
        href: "/portal/crm/lead-9",
      }),
    );
    notifications.notify.mockClear();
    await decideExceptionAction({
      ...decision,
      docType: "analisa_konsumen",
      decision: "ditolak",
      note: "Slip gaji belum dilampirkan.",
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      [USER],
      expect.objectContaining({
        title: "Analisa konsumen AK/KIS/2026/12/0001 ditolak",
        body: "Slip gaji belum dilampirkan.",
      }),
    );
    notifications.notify.mockClear();
    admin.request = null;
    await decideExceptionAction({ ...decision, docType: "analisa_konsumen" });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("pembatalan tanpa catatan ditolak memakai pesan bawaan", async () => {
    admin.rpc = { data: { verify_code: "abc123def456ghi", final: true }, error: null };
    admin.request = { requested_by: USER, deal: { code: "BK-202612-0004" } };
    const result = await decideExceptionAction({
      ...decision,
      docType: "pembatalan",
      decision: "ditolak",
      note: "Tidak disetujui.",
    });
    expect(result.data?.final).toBe(true);
  });

  it("menyetujui pengajuan sendiri ditolak dengan pesan dari database", async () => {
    admin.rpc = {
      data: null,
      error: { code: "42501", message: "Pengajuan sendiri tidak bisa diputuskan sendiri." },
    };
    const result = await decideExceptionAction({ ...decision, docType: "koreksi_absen" });
    expect(result.serverError).toBe("Pengajuan sendiri tidak bisa diputuskan sendiri.");
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("respons tidak dikenal tidak dianggap berhasil", async () => {
    admin.rpc = { data: { aneh: true }, error: null };
    const result = await decideExceptionAction({ ...decision, docType: "koreksi_absen" });
    expect(result.data).toBeUndefined();
    expect(result.serverError).toBeDefined();
  });
});

describe("pengenal wajah", () => {
  it("pengaturan wajah gagal dibaca tidak meloloskan absen tanpa cek wajah", async () => {
    state.faceSettingsError = { message: "permission denied for table face_settings" };
    expect((await clockAction(clockInput)).serverError).toBeDefined();
    expect(face.verifyFace).not.toHaveBeenCalled();
    expect(rpcCalls).toHaveLength(0);
  });
  it("absen pertama tanpa wajah terdaftar langsung mendaftarkan wajah lalu absen", async () => {
    state.faceRequired = true;
    face.verifyFace
      .mockResolvedValueOnce({ kind: "perlu_daftar" })
      .mockResolvedValueOnce({ kind: "cocok", score: 1 });
    face.enrollFace.mockResolvedValueOnce({ kind: "ok" });
    await clockAction(clockInput);
    expect(face.enrollFace).toHaveBeenCalledWith(USER, PHOTO);
    expect(face.verifyFace).toHaveBeenCalledTimes(2);
    expect(rpcCalls.length).toBeGreaterThan(0);
  });

  it("absen pertama dengan wajah milik akun lain ditolak tanpa absen", async () => {
    state.faceRequired = true;
    face.verifyFace.mockResolvedValueOnce({ kind: "perlu_daftar" });
    face.enrollFace.mockResolvedValueOnce({ kind: "wajah_terdaftar" });
    expect((await clockAction(clockInput)).data).toEqual({
      status: "wajah_tidak_cocok",
      reason: "wajah_terdaftar",
    });
    expect(rpcCalls).toHaveLength(0);
  });

  it("wajah tidak cocok ditolak dengan sebabnya", async () => {
    state.faceRequired = true;
    face.verifyFace.mockResolvedValue({ kind: "tidak_cocok", score: 0.1 });
    expect((await clockAction(clockInput)).data).toEqual({
      status: "wajah_tidak_cocok",
      reason: "tidak_cocok",
    });
    expect(rpcCalls).toHaveLength(0);
  });

  it("wajah cocok lanjut dicatat", async () => {
    state.faceRequired = true;
    state.rpcData = okResult;
    face.verifyFace.mockResolvedValue({ kind: "cocok", score: 0.8 });
    expect((await clockAction(clockInput)).data).toMatchObject({ status: "ok" });
    expect(rpcCalls[0]?.name).toBe("clock_attendance");
  });

  it("pendaftaran wajah berhasil dan pesan gagal mudah dipahami", async () => {
    const photoPath = `${USER}/wajah/daftar-1.webp`;
    face.enrollFace.mockResolvedValueOnce({ kind: "ok" });
    expect((await enrollFaceAction({ photoPath, consent: true })).data).toEqual({ enrolled: true });
    expect(face.enrollFace).toHaveBeenCalledWith(USER, photoPath);
    face.enrollFace.mockResolvedValueOnce({ kind: "tidak_ada_wajah" });
    expect((await enrollFaceAction({ photoPath, consent: true })).serverError).toMatch(
      /tidak terlihat jelas/,
    );
    face.enrollFace.mockResolvedValueOnce({ kind: "banyak_wajah" });
    expect((await enrollFaceAction({ photoPath, consent: true })).serverError).toMatch(
      /lebih dari satu wajah/,
    );
    face.enrollFace.mockResolvedValueOnce({ kind: "wajah_terdaftar" });
    expect((await enrollFaceAction({ photoPath, consent: true })).serverError).toMatch(/akun lain/);
  });

  it("pendaftaran wajib persetujuan dan foto dari folder wajah", async () => {
    const result = await enrollFaceAction({
      photoPath: `${USER}/2026-12-04/masuk-1.webp`,
      consent: false as unknown as true,
    });
    expect(result.validationErrors?.consent?._errors?.[0]).toMatch(/Setujui/);
    expect(result.validationErrors?.photoPath?._errors?.[0]).toMatch(/tidak valid/);
    expect(face.enrollFace).not.toHaveBeenCalled();
  });

  it("hanya owner yang bisa mereset wajah", async () => {
    expect((await resetFaceAction({ userId: RECORD })).serverError).toBeDefined();
    expect(face.forgetFace).not.toHaveBeenCalled();
    state.roles = ["owner"];
    expect((await resetFaceAction({ userId: RECORD })).data).toEqual({ reset: true });
    expect(face.forgetFace).toHaveBeenCalledWith(RECORD);
  });

  it("pengajuan wajah tidak cocok ditandai kalau ada cek wajah yang gagal", async () => {
    state.rpcData = RECORD;
    admin.faceCheck = { id: LOCATION };
    await requestExceptionAction({
      ...clockInput,
      reason: "Wajah tidak terbaca karena cahaya.",
      cause: "wajah_tidak_cocok",
    });
    expect(adminWrites).toContainEqual({
      table: "attendance_exceptions",
      values: { cause: "wajah_tidak_cocok" },
      id: RECORD,
    });
    expect(notifications.notify).toHaveBeenCalledWith(
      ["atasan-1"],
      expect.objectContaining({ title: expect.stringContaining("wajah tidak cocok") as string }),
    );
  });

  it("tanda wajah tidak cocok tidak dipasang tanpa bukti cek wajah", async () => {
    state.rpcData = RECORD;
    await requestExceptionAction({
      ...clockInput,
      reason: "Wajah tidak terbaca karena cahaya.",
      cause: "wajah_tidak_cocok",
    });
    expect(adminWrites).toHaveLength(0);
  });
});

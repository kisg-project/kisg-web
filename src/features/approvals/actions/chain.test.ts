import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OTHER = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const POSITION = "9b2d6c4e-1f3a-4b5c-8d7e-6f5a4b3c2d1e";
const AWAY = "1b4e28ba-2fa1-41d2-883f-0016d3cca427";

const state = {
  roles: ["owner"] as string[],
  rpcError: null as { code?: string; message: string } | null,
  writeError: null as { message: string } | null,
  overlap: [] as { id: string }[],
  delegate: { is_active: true, deleted_at: null as string | null },
  delegateRoles: [{ role: "marketing" }] as { role: string }[],
};
const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];
const writes: { op: string; values?: unknown; filters: [string, unknown][] }[] = [];

vi.mock("@/lib/auth/account-roles", () => ({
  loadAccountRoles: () =>
    Promise.resolve({
      roles: state.roles,
      ownRoles: state.roles,
      duties: [],
      profile: { email: "uji@kis.test" },
    }),
}));

function serverFrom() {
  const write: { op: string; values?: unknown; filters: [string, unknown][] } = {
    op: "select",
    filters: [],
  };
  const query = {
    select: () => query,
    eq: (column: string, value: unknown) => {
      write.filters.push([column, value]);
      return query;
    },
    lte: () => query,
    gte: () => query,
    limit: () => Promise.resolve({ data: state.overlap, error: null }),
    insert: (values: unknown) => {
      Object.assign(write, { op: "insert", values });
      writes.push(write);
      return Promise.resolve({ error: state.writeError });
    },
    delete: () => {
      write.op = "delete";
      writes.push(write);
      return query;
    },
    then: (resolve: (value: unknown) => void) => {
      resolve({ error: state.writeError });
    },
  };
  return query;
}

vi.mock("@/lib/supabase/server", () => ({
  createSupabaseServerClient: () =>
    Promise.resolve({
      auth: { getClaims: () => Promise.resolve({ data: { claims: { sub: USER } } }) },
      from: serverFrom,
      rpc: (name: string, args: Record<string, unknown>) => {
        rpcCalls.push({ name, args });
        return Promise.resolve({ data: null, error: state.rpcError });
      },
    }),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => (table === "user_roles" ? Promise.resolve({ data: state.delegateRoles }) : query),
        maybeSingle: () => Promise.resolve({ data: state.delegate }),
      };
      return query;
    },
  }),
}));

const { addAwayAction, removeAwayAction, saveFlowAction } = await import("./chain");

const flow = {
  docType: "absen_luar_lokasi" as const,
  escalateHours: 24,
  reminderHours: 12,
  steps: [
    { kind: "atasan" as const, positionId: POSITION, label: "", minAmount: null },
    { kind: "jabatan" as const, positionId: POSITION, label: " Manajer ", minAmount: 1_000_000 },
  ],
};

const future = (days: number) =>
  new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);

beforeEach(() => {
  state.roles = ["owner"];
  state.rpcError = null;
  state.writeError = null;
  state.overlap = [];
  state.delegate = { is_active: true, deleted_at: null };
  state.delegateRoles = [{ role: "marketing" }];
  rpcCalls.length = 0;
  writes.length = 0;
});

describe("saveFlowAction", () => {
  it("mengirim langkah berurutan, jabatan hanya untuk langkah jabatan", async () => {
    expect((await saveFlowAction(flow)).data).toEqual({ ok: true });
    expect(rpcCalls[0]).toEqual({
      name: "save_approval_flow",
      args: {
        p_doc_type: "absen_luar_lokasi",
        p_escalate_hours: 24,
        p_reminder_hours: 12,
        p_steps: [
          { kind: "atasan", position_id: null, label: "", min_amount: null },
          { kind: "jabatan", position_id: POSITION, label: "Manajer", min_amount: 1_000_000 },
        ],
      },
    });
  });

  it("selain Direktur Utama ditolak sebelum ke database", async () => {
    state.roles = ["marketing_manager"];
    expect((await saveFlowAction(flow)).serverError).toBe("Anda tidak punya akses untuk aksi ini.");
    expect(rpcCalls).toHaveLength(0);
  });

  it("pesan validasi database diteruskan, error lain disamarkan", async () => {
    state.rpcError = { code: "22023", message: "Pilih jabatan untuk langkah 2." };
    expect((await saveFlowAction(flow)).serverError).toBe("Pilih jabatan untuk langkah 2.");
    state.rpcError = { code: "XX000", message: "rusak" };
    expect((await saveFlowAction(flow)).serverError).not.toContain("rusak");
  });

  it("pengingat setelah batas waktu ditolak", async () => {
    const result = await saveFlowAction({ ...flow, reminderHours: 30 });
    expect(result.validationErrors?.reminderHours?._errors?.[0]).toBe(
      "Pengingat harus sebelum batas waktu.",
    );
  });
});

describe("addAwayAction", () => {
  const away = { startsOn: future(1), endsOn: future(3), delegateId: OTHER };

  it("menyimpan jadwal dengan pengganti", async () => {
    expect((await addAwayAction(away)).data).toEqual({ ok: true });
    expect(writes[0]).toMatchObject({
      op: "insert",
      values: { user_id: USER, delegate_id: OTHER, starts_on: away.startsOn, ends_on: away.endsOn },
    });
  });

  it("tanpa pengganti disimpan kosong", async () => {
    await addAwayAction({ ...away, delegateId: "tanpa" });
    expect(writes[0]).toMatchObject({ values: { delegate_id: null } });
  });

  it("pengganti tidak boleh diri sendiri atau akun nonaktif", async () => {
    expect((await addAwayAction({ ...away, delegateId: USER })).serverError).toBe(
      "Pilih orang lain sebagai pengganti.",
    );
    state.delegate = { is_active: false, deleted_at: null };
    expect((await addAwayAction(away)).serverError).toBe(
      "Pengganti ini tidak aktif. Pilih karyawan lain.",
    );
    state.delegate = { is_active: true, deleted_at: null };
    state.delegateRoles = [{ role: "cms" }];
    expect((await addAwayAction(away)).serverError).toBe(
      "Pengganti ini tidak aktif. Pilih karyawan lain.",
    );
    expect(writes).toHaveLength(0);
  });

  it("tanggal yang bertabrakan atau sudah lewat ditolak", async () => {
    state.overlap = [{ id: AWAY }];
    expect((await addAwayAction(away)).serverError).toBe(
      "Sudah ada jadwal tidak di kantor di tanggal itu.",
    );
    state.overlap = [];
    expect(
      (await addAwayAction({ ...away, startsOn: future(-5), endsOn: future(-3) })).serverError,
    ).toBe("Tanggal selesai sudah lewat.");
  });

  it("tanggal selesai sebelum mulai dan rentang terlalu panjang ditolak", async () => {
    const reversed = await addAwayAction({ ...away, startsOn: future(3), endsOn: future(1) });
    expect(reversed.validationErrors?.endsOn?._errors?.[0]).toMatch(/sebelum tanggal mulai/);
    const long = await addAwayAction({ ...away, startsOn: future(1), endsOn: future(120) });
    expect(long.validationErrors?.endsOn?._errors?.[0]).toMatch(/Maksimal 90 hari/);
  });

  it("gagal menyimpan dilaporkan", async () => {
    state.writeError = { message: "gagal" };
    expect((await addAwayAction(away)).serverError).toBeDefined();
  });
});

describe("removeAwayAction", () => {
  it("hanya menghapus jadwal milik sendiri", async () => {
    expect((await removeAwayAction({ id: AWAY })).data).toEqual({ ok: true });
    expect(writes[0]).toMatchObject({
      op: "delete",
      filters: [
        ["id", AWAY],
        ["user_id", USER],
      ],
    });
  });

  it("gagal menghapus dilaporkan", async () => {
    state.writeError = { message: "gagal" };
    expect((await removeAwayAction({ id: AWAY })).serverError).toBeDefined();
  });
});

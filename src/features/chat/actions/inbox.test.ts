import { beforeEach, describe, expect, it, vi } from "vitest";

const USER = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const OTHER = "7c9e6679-7425-40de-944b-e07fc1f90ae7";
const SESSION = "9b2d6c4e-1f3a-4b5c-8d7e-6f5a4b3c2d1e";
const CLIENT = "5d3f1c2b-8a7e-4f6d-9c0b-1a2b3c4d5e6f";

const state = {
  roles: ["marketing"] as string[],
  rpcData: null as unknown,
  rpcError: null as { code?: string; message: string } | null,
  fullName: "Rina Marketing Sejahtera" as string | null,
};
const rpcCalls: { name: string; args: Record<string, unknown> }[] = [];

vi.mock("@/env", () => ({ env: {} }));
vi.mock("next/server", () => ({ after: (task: () => Promise<void>) => task() }));
const realtime = vi.hoisted(() => ({
  broadcastChatReply: vi.fn(() => Promise.resolve()),
  broadcastChatStatus: vi.fn(() => Promise.resolve()),
}));
vi.mock("../server/realtime", () => realtime);
const notifications = vi.hoisted(() => ({ notify: vi.fn(() => Promise.resolve()) }));
vi.mock("@/features/notifications/server", () => notifications);
vi.mock("@/lib/supabase/admin", () => ({
  createSupabaseAdminClient: () => ({
    from: () => {
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: () =>
          Promise.resolve({
            data: state.fullName === null ? null : { full_name: state.fullName },
            error: null,
          }),
      };
      return chain;
    },
  }),
}));

function from(table: string) {
  const query = {
    select: () => query,
    eq: () => query,
    is: () => query,
    maybeSingle: () =>
      Promise.resolve({
        data:
          table === "profiles"
            ? {
                email: "uji@kis.test",
                full_name: "Karyawan Uji",
                phone: "+6281234567890",
                avatar_path: "a.webp",
                activated_at: "2026-11-20T00:00:00Z",
                needs_password: false,
                is_active: true,
                deleted_at: null,
              }
            : null,
        error: null,
      }),
    then: (resolve: (value: unknown) => void) => {
      resolve({
        data: state.roles.map((role, index) => ({ role, is_primary: index === 0 })),
        error: null,
      });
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

const { releaseChatAction, replyChatAction, takeChatAction, transferChatAction } =
  await import("./inbox");

beforeEach(() => {
  state.roles = ["marketing"];
  state.rpcData = null;
  state.rpcError = null;
  state.fullName = "Rina Marketing Sejahtera";
  rpcCalls.length = 0;
  realtime.broadcastChatReply.mockClear();
  realtime.broadcastChatStatus.mockClear();
  notifications.notify.mockClear();
});

describe("takeChatAction", () => {
  it("mengambil alih lalu memberi tahu pengunjung dengan dua kata nama", async () => {
    const result = await takeChatAction({ sessionId: SESSION });
    expect(result.data).toEqual({ ok: true });
    expect(rpcCalls).toEqual([{ name: "take_chat", args: { p_session: SESSION } }]);
    expect(realtime.broadcastChatStatus).toHaveBeenCalledWith(SESSION, {
      status: "dipegang",
      agentName: "Rina Marketing",
    });
  });

  it("pesan database yang ramah diteruskan apa adanya", async () => {
    state.rpcError = { code: "42501", message: "Clock in dulu untuk mengambil alih chat." };
    const result = await takeChatAction({ sessionId: SESSION });
    expect(result.serverError).toBe("Clock in dulu untuk mengambil alih chat.");
    expect(realtime.broadcastChatStatus).not.toHaveBeenCalled();
  });

  it("role di luar marketing ditolak", async () => {
    state.roles = ["site_supervisor"];
    const result = await takeChatAction({ sessionId: SESSION });
    expect(result.serverError).toBe("Anda tidak punya akses untuk aksi ini.");
    expect(rpcCalls).toEqual([]);
  });

  it("nama kosong memakai label marketing", async () => {
    state.fullName = null;
    await takeChatAction({ sessionId: SESSION });
    expect(realtime.broadcastChatStatus).toHaveBeenCalledWith(SESSION, {
      status: "dipegang",
      agentName: "Marketing KIS",
    });
  });
});

describe("replyChatAction", () => {
  it("menyimpan balasan dengan kunci idempoten lalu menyiarkannya", async () => {
    state.rpcData = [{ message_id: "m-1", sent_at: "2026-12-16T03:00:00Z" }];
    const result = await replyChatAction({
      sessionId: SESSION,
      clientId: CLIENT,
      content: "  Unit masih ada.  ",
    });
    expect(result.data).toEqual({ ok: true });
    expect(rpcCalls).toEqual([
      {
        name: "send_chat_reply",
        args: { p_session: SESSION, p_content: "Unit masih ada.", p_client_id: CLIENT },
      },
    ]);
    expect(realtime.broadcastChatReply).toHaveBeenCalledWith(SESSION, {
      id: "m-1",
      content: "Unit masih ada.",
      agentName: "Rina Marketing",
      createdAt: "2026-12-16T03:00:00Z",
    });
  });

  it("balasan kosong ditolak sebelum ke database", async () => {
    const result = await replyChatAction({ sessionId: SESSION, clientId: CLIENT, content: "  " });
    expect(result.validationErrors?.content?._errors).toEqual(["Tulis balasan dulu."]);
    expect(rpcCalls).toEqual([]);
  });

  it("galat database lain tidak disiarkan", async () => {
    state.rpcError = { message: "koneksi putus" };
    const result = await replyChatAction({ sessionId: SESSION, clientId: CLIENT, content: "Halo" });
    expect(result.serverError).toBeDefined();
    expect(realtime.broadcastChatReply).not.toHaveBeenCalled();
  });

  it("tanpa baris kembali dianggap gagal", async () => {
    state.rpcData = [];
    const result = await replyChatAction({ sessionId: SESSION, clientId: CLIENT, content: "Halo" });
    expect(result.serverError).toBeDefined();
    expect(realtime.broadcastChatReply).not.toHaveBeenCalled();
  });
});

describe("releaseChatAction", () => {
  it("mengembalikan ke Jaka", async () => {
    const result = await releaseChatAction({ sessionId: SESSION });
    expect(result.data).toEqual({ ok: true });
    expect(realtime.broadcastChatStatus).toHaveBeenCalledWith(SESSION, {
      status: "aktif",
      agentName: null,
    });
  });

  it("chat milik orang lain ditolak", async () => {
    state.rpcError = { code: "22023", message: "Percakapan ini tidak sedang Anda pegang." };
    const result = await releaseChatAction({ sessionId: SESSION });
    expect(result.serverError).toBe("Percakapan ini tidak sedang Anda pegang.");
  });
});

describe("transferChatAction", () => {
  it("hanya manajer", async () => {
    const result = await transferChatAction({ sessionId: SESSION, agentId: OTHER });
    expect(result.serverError).toBe("Anda tidak punya akses untuk aksi ini.");
  });

  it("memindahkan dan memberi tahu marketing tujuan", async () => {
    state.roles = ["marketing_manager"];
    const result = await transferChatAction({ sessionId: SESSION, agentId: OTHER });
    expect(result.data).toEqual({ ok: true });
    expect(rpcCalls).toEqual([
      { name: "transfer_chat", args: { p_session: SESSION, p_agent: OTHER } },
    ]);
    expect(notifications.notify).toHaveBeenCalledWith(
      [OTHER],
      expect.objectContaining({
        kind: "chat_menunggu",
        href: `/portal/crm/inbox?chat=${SESSION}`,
      }),
    );
  });

  it("memindahkan ke diri sendiri tanpa notifikasi", async () => {
    state.roles = ["marketing_manager"];
    await transferChatAction({ sessionId: SESSION, agentId: USER });
    expect(notifications.notify).not.toHaveBeenCalled();
  });

  it("galat pindah diteruskan", async () => {
    state.roles = ["owner"];
    state.rpcError = { code: "22023", message: "Pilih marketing yang aktif." };
    const result = await transferChatAction({ sessionId: SESSION, agentId: OTHER });
    expect(result.serverError).toBe("Pilih marketing yang aktif.");
    expect(notifications.notify).not.toHaveBeenCalled();
  });
});

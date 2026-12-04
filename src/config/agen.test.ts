import { describe, expect, it } from "vitest";
import { agentAccess, safeAgentPath } from "./agen";

describe("agentAccess", () => {
  it("halaman masuk, lupa password, konfirmasi email, dan ditolak terbuka", () => {
    expect(agentAccess("/agen/login", [], false)).toBe("public");
    expect(agentAccess("/agen/lupa-password", [], false)).toBe("public");
    expect(agentAccess("/agen/auth/confirm", [], false)).toBe("public");
    expect(agentAccess("/agen/ditolak", ["marketing"], true)).toBe("public");
  });

  it("belum masuk diarahkan ke halaman masuk agen", () => {
    expect(agentAccess("/agen", [], false)).toBe("login");
  });

  it("hanya akun agen yang boleh, owner dan karyawan ditolak", () => {
    expect(agentAccess("/agen", ["agen"], true)).toBe("allowed");
    expect(agentAccess("/agen", ["owner"], true)).toBe("denied");
    expect(agentAccess("/agen/profil", ["marketing", "cms"], true)).toBe("denied");
  });
});

describe("safeAgentPath", () => {
  it("hanya path agen internal yang diterima", () => {
    expect(safeAgentPath("/agen/profil")).toBe("/agen/profil");
    expect(safeAgentPath("/agen/login")).toBe("/agen");
    expect(safeAgentPath("/portal/owner")).toBe("/agen");
    expect(safeAgentPath("https://contoh.com")).toBe("/agen");
    expect(safeAgentPath(null)).toBe("/agen");
  });
});

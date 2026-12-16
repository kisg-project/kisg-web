import { describe, expect, it } from "vitest";
import { buildMetaEvent } from "./event";
import { fbcFromClickId, normalizeEmail, normalizePhone, sha256 } from "./hash";

describe("normalisasi data Meta", () => {
  it("email huruf kecil tanpa spasi, nomor HP angka saja berawalan 62", () => {
    expect(normalizeEmail("  Budi@Contoh.ID ")).toBe("budi@contoh.id");
    expect(normalizeEmail("bukan-email")).toBeNull();
    expect(normalizeEmail(undefined)).toBeNull();
    expect(normalizePhone("+62 812-3456-7890")).toBe("6281234567890");
    expect(normalizePhone("0812 3456 7890")).toBe("6281234567890");
    expect(normalizePhone("12345")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
  });

  it("fbc dibentuk dari fbclid dan waktu klik", () => {
    expect(fbcFromClickId(" abc ", new Date(1_700_000_000_123))).toBe("fb.1.1700000000123.abc");
    expect(fbcFromClickId("", new Date())).toBeNull();
  });
});

describe("buildMetaEvent", () => {
  const time = new Date("2026-12-16T03:00:00.000Z");

  it("data pribadi di-hash SHA-256 setelah dinormalisasi, data browser dibawa apa adanya", () => {
    const event = buildMetaEvent({
      name: "Lead",
      eventId: "evt-1",
      time,
      source: "website",
      url: "https://kisgroup.co.id/proyek/sgv",
      visitor: {
        ip: "203.0.113.5",
        userAgent: "Mozilla/5.0",
        fbp: "fb.1.1.2",
        fbc: null,
        fbclid: "klik",
      },
      email: "Budi@Contoh.id",
      phone: "+6281234567890",
      externalId: "lead-1",
      customData: { content_name: "Form minat website" },
    });
    expect(event).toEqual({
      event_name: "Lead",
      event_time: 1_797_390_000,
      event_id: "evt-1",
      action_source: "website",
      event_source_url: "https://kisgroup.co.id/proyek/sgv",
      user_data: {
        em: [sha256("budi@contoh.id")],
        ph: [sha256("6281234567890")],
        external_id: [sha256("lead-1")],
        client_ip_address: "203.0.113.5",
        client_user_agent: "Mozilla/5.0",
        fbp: "fb.1.1.2",
        fbc: `fb.1.${String(time.getTime())}.klik`,
      },
      custom_data: { content_name: "Form minat website" },
    });
  });

  it("event CRM tanpa browser memakai lead_id Meta dan tanpa custom data kosong", () => {
    const event = buildMetaEvent({
      name: "Closing",
      eventId: "crm-1",
      time,
      source: "system_generated",
      metaLeadId: "1234567890123456",
      customData: {},
    });
    expect(event.user_data).toEqual({ lead_id: 1_234_567_890_123_456 });
    expect(event.custom_data).toBeUndefined();
    expect(event.event_source_url).toBeUndefined();
    const big = buildMetaEvent({
      ...{ name: "Closing", eventId: "crm-2", time, source: "system_generated" },
      metaLeadId: "99999999999999999999",
    });
    expect(big.user_data).toEqual({ lead_id: "99999999999999999999" });
  });
});

import { createHmac } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  leadPlatformSource,
  mapLeadFields,
  parseLeadgenWebhook,
  validSignature,
} from "./leadgen-parse";

const SECRET = "rahasia-aplikasi-uji";
const sign = (body: string, secret = SECRET) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

describe("validSignature", () => {
  const body = '{"object":"page","entry":[]}';
  const raw = Buffer.from(body);

  it("menerima tanda tangan HMAC yang cocok", () => {
    expect(validSignature(raw, sign(body), SECRET)).toBe(true);
    expect(validSignature(raw, sign(body).toUpperCase().replace("SHA256", "sha256"), SECRET)).toBe(
      true,
    );
  });

  it("menolak tanda tangan salah, kosong, atau format lain", () => {
    expect(validSignature(raw, sign(body, "kunci-lain-yang-salah"), SECRET)).toBe(false);
    expect(validSignature(raw, sign(`${body} `), SECRET)).toBe(false);
    expect(validSignature(raw, null, SECRET)).toBe(false);
    expect(validSignature(raw, "sha1=abc", SECRET)).toBe(false);
    expect(validSignature(raw, "sha256=zz", SECRET)).toBe(false);
  });
});

describe("parseLeadgenWebhook", () => {
  it("mengambil perubahan leadgen saja dan menormalkan id angka", () => {
    expect(
      parseLeadgenWebhook({
        object: "page",
        entry: [
          {
            id: "930000000000001",
            time: 1765843200,
            changes: [
              {
                field: "leadgen",
                value: {
                  leadgen_id: 910000000000001,
                  form_id: "920000000000001",
                  page_id: "930000000000001",
                  ad_id: "940000000000001",
                  created_time: 1765843200,
                  adgroup_id: "1",
                },
              },
              { field: "feed", value: { leadgen_id: "1" } },
              { field: "leadgen", value: { leadgen_id: "bukan-angka" } },
            ],
          },
          { id: "2" },
        ],
      }),
    ).toEqual([
      {
        leadgen_id: "910000000000001",
        form_id: "920000000000001",
        page_id: "930000000000001",
        ad_id: "940000000000001",
        created_time: 1765843200,
      },
    ]);
  });

  it("menolak objek selain halaman", () => {
    expect(parseLeadgenWebhook({ object: "user", entry: [] })).toBeNull();
    expect(parseLeadgenWebhook(null)).toBeNull();
  });
});

describe("mapLeadFields", () => {
  it("memetakan pertanyaan standar dan menyimpan jawaban lain sebagai catatan", () => {
    expect(
      mapLeadFields([
        { name: "full_name", values: [" Budi Santoso "] },
        { name: "phone_number", values: ["+62 812-9900-1234"] },
        { name: "EMAIL", values: ["Budi@Contoh.ID"] },
        { name: "kapan_rencana_beli", values: ["3 bulan lagi"] },
        { name: "tipe-rumah", values: ["36", "45"] },
        { name: "kosong", values: [] },
      ]),
    ).toEqual({
      fullName: "Budi Santoso",
      phone: "+6281299001234",
      rawPhone: "+62 812-9900-1234",
      email: "budi@contoh.id",
      note: "Kapan rencana beli: 3 bulan lagi. Tipe rumah: 36, 45",
    });
  });

  it("menggabung nama depan dan belakang, membuang email dan nomor yang tidak valid", () => {
    expect(
      mapLeadFields([
        { name: "first_name", values: ["Siti"] },
        { name: "last_name", values: ["Aminah"] },
        { name: "nomor_whatsapp", values: ["12345"] },
        { name: "email", values: ["bukan email"] },
      ]),
    ).toEqual({ fullName: "Siti Aminah", phone: null, rawPhone: "12345", email: null, note: null });
    expect(mapLeadFields([])).toEqual({
      fullName: null,
      phone: null,
      rawPhone: null,
      email: null,
      note: null,
    });
  });

  it("memotong catatan yang terlalu panjang", () => {
    expect(mapLeadFields([{ name: "catatan", values: ["a".repeat(2000)] }]).note).toHaveLength(
      1000,
    );
  });
});

describe("leadPlatformSource", () => {
  it("membedakan Instagram dan Facebook", () => {
    expect(leadPlatformSource("ig")).toBe("instagram");
    expect(leadPlatformSource("fb")).toBe("facebook");
    expect(leadPlatformSource(undefined)).toBe("facebook");
  });
});

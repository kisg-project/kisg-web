import { describe, expect, it } from "vitest";
import {
  abBucket,
  AB_BUCKETS,
  isAbSeed,
  newAbSeed,
  parseAbBucket,
  pickWeighted,
  weightShares,
} from "./ab-test";

describe("seed pengunjung", () => {
  it("membuat seed heksadesimal 32 karakter yang valid", () => {
    const seed = newAbSeed();
    expect(seed).toMatch(/^[a-f0-9]{32}$/);
    expect(isAbSeed(seed)).toBe(true);
  });

  it("menolak seed kosong atau berisi karakter lain", () => {
    expect(isAbSeed(undefined)).toBe(false);
    expect(isAbSeed("")).toBe(false);
    expect(isAbSeed("zz".repeat(10))).toBe(false);
    expect(isAbSeed("ab12")).toBe(false);
  });
});

describe("abBucket", () => {
  it("selalu sama untuk pengunjung dan halaman yang sama", () => {
    const seed = "0123456789abcdef0123456789abcdef";
    expect(abBucket(seed, "promo")).toBe(abBucket(seed, "promo"));
  });

  it("berada di rentang ember dan tersebar cukup rata", () => {
    const counts = new Array<number>(4).fill(0);
    for (let index = 0; index < 4000; index += 1) {
      const bucket = abBucket(index.toString(16).padStart(16, "0"), "promo");
      expect(bucket).toBeGreaterThanOrEqual(0);
      expect(bucket).toBeLessThan(AB_BUCKETS);
      counts[Math.floor(bucket / 25)] = (counts[Math.floor(bucket / 25)] ?? 0) + 1;
    }
    for (const count of counts) expect(count).toBeGreaterThan(800);
  });
});

describe("parseAbBucket", () => {
  it("menerima 0 sampai 99 saja", () => {
    expect(parseAbBucket("0")).toBe(0);
    expect(parseAbBucket("99")).toBe(99);
    expect(parseAbBucket("100")).toBeNull();
    expect(parseAbBucket("-1")).toBeNull();
    expect(parseAbBucket("abc")).toBeNull();
  });
});

describe("pickWeighted", () => {
  const items = [
    { key: "a", weight: 50 },
    { key: "b", weight: 50 },
  ];

  it("membagi ember sesuai bobot", () => {
    expect(pickWeighted(items, 0)?.key).toBe("a");
    expect(pickWeighted(items, 49)?.key).toBe("a");
    expect(pickWeighted(items, 50)?.key).toBe("b");
    expect(pickWeighted(items, 99)?.key).toBe("b");
  });

  it("melewati varian berbobot nol", () => {
    const list = [
      { key: "a", weight: 0 },
      { key: "b", weight: 30 },
    ];
    for (const bucket of [0, 50, 99]) expect(pickWeighted(list, bucket)?.key).toBe("b");
  });

  it("kembali ke item pertama kalau semua bobot nol", () => {
    expect(
      pickWeighted(
        [
          { key: "a", weight: 0 },
          { key: "b", weight: 0 },
        ],
        70,
      )?.key,
    ).toBe("a");
    expect(pickWeighted<{ weight: number }>([], 10)).toBeUndefined();
  });
});

describe("weightShares", () => {
  it("menghitung persen dari total bobot", () => {
    expect(weightShares([{ weight: 100 }, { weight: 50 }, { weight: 50 }])).toEqual([50, 25, 25]);
  });

  it("memberi 100 persen ke item pertama kalau semua nol", () => {
    expect(weightShares([{ weight: 0 }, { weight: 0 }])).toEqual([100, 0]);
  });
});

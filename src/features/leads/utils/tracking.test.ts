import { describe, expect, it } from "vitest";
import { shouldReplace, trackingFromUrl } from "./tracking";

describe("trackingFromUrl", () => {
  it("mengambil UTM, fbclid, halaman, dan referrer luar", () => {
    const url = new URL(
      "https://kisgroup.co.id/proyek/sgv?utm_source=facebook&utm_medium=cpc&utm_campaign=des&fbclid=abc",
    );
    expect(trackingFromUrl(url, "https://www.facebook.com/")).toEqual({
      landingPath: "/proyek/sgv",
      utmSource: "facebook",
      utmMedium: "cpc",
      utmCampaign: "des",
      fbclid: "abc",
      referrer: "https://www.facebook.com/",
    });
  });

  it("referrer dari situs sendiri tidak dicatat", () => {
    const url = new URL("https://kisgroup.co.id/kontak");
    expect(trackingFromUrl(url, "https://kisgroup.co.id/")).toEqual({ landingPath: "/kontak" });
  });
});

describe("kode referral", () => {
  it("mengambil kode referral yang valid dari tautan", () => {
    const url = new URL("https://kisgroup.co.id/?ref=kis7q2ma");
    expect(trackingFromUrl(url, "")).toEqual({ landingPath: "/", referralCode: "KIS7Q2MA" });
    expect(trackingFromUrl(new URL("https://kisgroup.co.id/?ref=bukan"), "")).toEqual({
      landingPath: "/",
    });
  });

  it("kunjungan dari tautan referral menimpa jejak lama", () => {
    expect(shouldReplace({ referralCode: "KIS7Q2MA" }, { utmSource: "facebook" })).toBe(true);
  });
});

describe("shouldReplace", () => {
  it("jejak pertama selalu disimpan", () => {
    expect(shouldReplace({ landingPath: "/" }, null)).toBe(true);
  });

  it("kunjungan internal tidak menimpa jejak iklan", () => {
    expect(shouldReplace({ landingPath: "/kontak" }, { utmSource: "facebook" })).toBe(false);
    expect(shouldReplace({ utmSource: "google" }, { utmSource: "facebook" })).toBe(true);
  });
});

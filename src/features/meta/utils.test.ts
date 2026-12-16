import { describe, expect, it } from "vitest";
import { metaEventLabel, metaEventStatus, metaLeadgenStatus } from "./utils";

describe("metaEventLabel", () => {
  it("memberi nama yang mudah dibaca untuk tahap CRM dan event website", () => {
    expect(metaEventLabel("booking_fee")).toBe("Tahap CRM: Booking fee");
    expect(metaEventLabel("Lead")).toBe("Isi form");
    expect(metaEventLabel("Purchase")).toBe("Purchase");
  });
});

describe("status", () => {
  it("menerima status yang dikenal dan menganggap selain itu menunggu", () => {
    expect(metaEventStatus("gagal")).toBe("gagal");
    expect(metaEventStatus("aneh")).toBe("menunggu");
    expect(metaLeadgenStatus("selesai")).toBe("selesai");
    expect(metaLeadgenStatus("aneh")).toBe("menunggu");
  });
});

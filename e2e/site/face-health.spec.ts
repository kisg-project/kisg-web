import { expect, test } from "../fixtures/test";

test.describe("Cek mesin wajah", () => {
  test("model wajah termuat di build production dan mengenali foto contoh", async ({ request }) => {
    const response = await request.get("/api/health/face");
    expect(response.status()).toBe(200);
    expect(await response.json()).toEqual({ ok: true });
    expect(response.headers()["cache-control"]).toContain("no-store");
  });
});

import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";
import { clientIp, hitRateLimit } from "@/lib/security/rate-limit";

export async function GET() {
  if (!(await hitRateLimit("cek-mesin-wajah", await clientIp(), 60 * 60, 10))) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }
  try {
    const { faceEmbedding } = await import("@/lib/face/engine");
    const result = await faceEmbedding(
      await readFile(join(process.cwd(), "models", "face", "health.webp")),
    );
    if (result.kind !== "ok")
      console.error("Mesin wajah tidak mengenali foto contoh:", result.kind);
    return NextResponse.json(
      { ok: result.kind === "ok" },
      { status: result.kind === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    console.error("Mesin wajah gagal:", error);
    return NextResponse.json(
      { ok: false },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}

import { randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  ajbScanUrl,
  bastSignedUrl,
  bookingProofUrl,
  buyerTransferFileUrl,
  paymentProofUrl,
  ppjbSignedUrl,
  refundProofUrl,
  sprSignedUrl,
  salesCommissionProofUrl,
} from "@/features/sales/server";
import { loadAccountRoles } from "@/lib/auth/account-roles";
import { hitRateLimit } from "@/lib/security/rate-limit";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const TYPES = { "application/pdf": "pdf", "image/webp": "webp", "image/jpeg": "jpg" } as const;
const UUID = /^[0-9a-f-]{36}$/;
const MAX_BYTES = 5 * 1024 * 1024;
const DOCUMENT_KINDS = [
  "spr",
  "ppjb",
  "bayar",
  "ajb",
  "bast",
  "refund",
  "alih_nama",
  "komisi",
] as const;
const PDF_ONLY = new Set<string>(["spr", "ppjb", "ajb", "bast"]);

function fail(message: string, status = 400) {
  return NextResponse.json({ ok: false, message }, { status });
}

function isAllowed(type: string): type is keyof typeof TYPES {
  return type in TYPES;
}

function looksValid(bytes: Uint8Array, type: keyof typeof TYPES): boolean {
  const ascii = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
  if (type === "application/pdf") return ascii(0, 5) === "%PDF-";
  if (type === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8;
  return ascii(0, 4) === "RIFF" && ascii(8, 12) === "WEBP";
}

export async function POST(request: NextRequest) {
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims.sub;
  if (!userId) return fail("Sesi berakhir. Silakan masuk lagi.", 401);
  const { roles } = await loadAccountRoles(supabase, userId);
  if (
    !roles.some((role) =>
      ["owner", "admin", "marketing_manager", "marketing", "finance"].includes(role),
    )
  ) {
    return fail("Hanya tim penjualan yang bisa mengunggah bukti booking.", 403);
  }
  if (!(await hitRateLimit("bukti-booking", userId, 60 * 60, 60))) {
    return fail("Terlalu banyak unggahan. Coba lagi dalam 1 jam.", 429);
  }
  const form = await request.formData().catch(() => null);
  const dealId = form?.get("booking");
  const file = form?.get("file");
  const requested = form?.get("jenis");
  const kind = DOCUMENT_KINDS.find((item) => item === requested) ?? "booking";
  if (kind === "komisi" && !roles.some((role) => role === "owner" || role === "finance")) {
    return fail("Hanya owner atau keuangan yang bisa mengunggah bukti komisi.", 403);
  }
  if (typeof dealId !== "string" || !UUID.test(dealId)) return fail("Booking tidak dikenal.");
  if (!(file instanceof File) || file.size === 0) return fail("Pilih bukti transfer.");
  if (!isAllowed(file.type)) return fail("Bukti harus foto atau PDF.");
  if (PDF_ONLY.has(kind) && file.type !== "application/pdf")
    return fail(`${kind.toUpperCase()} bertanda tangan harus PDF.`);
  if (file.size > MAX_BYTES) return fail("Ukuran bukti maksimal 5 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!looksValid(bytes, file.type)) return fail("File bukti tidak valid.");
  const { data: deal } = await supabase.from("deals").select("id").eq("id", dealId).maybeSingle();
  if (!deal) return fail("Booking tidak ditemukan.", 404);
  const path = `${dealId}/${kind}-${randomUUID()}.${TYPES[file.type]}`;
  const upload = await supabase.storage
    .from("sales-documents")
    .upload(path, bytes, { contentType: file.type, upsert: false });
  if (upload.error) return fail("Bukti gagal diunggah. Coba lagi.", 403);
  return NextResponse.json({ ok: true, path });
}

export async function GET(request: NextRequest) {
  const dealId = request.nextUrl.searchParams.get("booking") ?? "";
  if (!UUID.test(dealId)) return fail("Booking tidak dikenal.");
  const kind = request.nextUrl.searchParams.get("jenis");
  const payment = request.nextUrl.searchParams.get("pembayaran") ?? "";
  const cancellation = request.nextUrl.searchParams.get("pembatalan") ?? "";
  const transfer = request.nextUrl.searchParams.get("pengalihan") ?? "";
  const payout = request.nextUrl.searchParams.get("termin") ?? "";
  const transferFile =
    kind === "alih_nama"
      ? "biaya"
      : kind === "spr_lama"
        ? "spr"
        : kind === "ppjb_lama"
          ? "ppjb"
          : null;
  const url =
    kind === "komisi" && UUID.test(payout)
      ? await salesCommissionProofUrl(payout)
      : transferFile && UUID.test(transfer)
        ? await buyerTransferFileUrl(transfer, transferFile)
        : kind === "spr"
          ? await sprSignedUrl(dealId)
          : kind === "ppjb"
            ? await ppjbSignedUrl(dealId)
            : kind === "ajb"
              ? await ajbScanUrl(dealId)
              : kind === "bast"
                ? await bastSignedUrl(dealId)
                : kind === "refund" && UUID.test(cancellation)
                  ? await refundProofUrl(cancellation)
                  : kind === "bayar" && UUID.test(payment)
                    ? await paymentProofUrl(payment)
                    : await bookingProofUrl(dealId);
  if (!url) return fail("Bukti belum tersedia.", 404);
  return NextResponse.redirect(url);
}

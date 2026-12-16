function isEnabled(): boolean {
  return process.env.NODE_ENV === "development" || process.env.ENABLE_DEV_UI === "1";
}

export async function POST(request: Request) {
  if (!isEnabled()) return new Response(null, { status: 404 });
  const body = (await request.json().catch(() => null)) as {
    data?: unknown[];
    access_token?: string;
  } | null;
  const events = body?.data ?? [];
  if (!body?.access_token) {
    return Response.json({ error: { message: "Token akses tidak ada." } }, { status: 400 });
  }

  return Response.json({ events_received: events.length, messages: [], fbtrace_id: "uji" });
}

const MOCK_FORM_ID = "920000000000777";

export async function GET(request: Request, { params }: RouteContext<"/dev/meta-graph/[...path]">) {
  if (!isEnabled()) return new Response(null, { status: 404 });
  if (!/^Bearer \S+$/.test(request.headers.get("authorization") ?? "")) {
    return Response.json(
      { error: { message: "Token akses tidak ada.", code: 190 } },
      { status: 400 },
    );
  }
  const segments = (await params).path;
  if (segments.at(-1) === "insights") {
    return Response.json({
      data: [
        {
          campaign_id: "960000000000001",
          campaign_name: "Kampanye Uji Green Village",
          spend: "1500000",
          impressions: "120000",
          clicks: "3400",
          actions: [{ action_type: "lead", value: "25" }],
        },
        {
          campaign_id: "960000000000002",
          campaign_name: "Kampanye Uji Brosur",
          spend: "750000.50",
          impressions: "64000",
          clicks: "1200",
        },
      ],
    });
  }
  if (segments.at(-1)?.startsWith("act_"))
    return Response.json({ id: segments.at(-1), currency: "IDR" });
  const id = segments.at(-1) ?? "";
  const fields = new URL(request.url).searchParams.get("fields") ?? "";
  if (id === MOCK_FORM_ID) return Response.json({ id, name: "Form Uji Green Village" });
  if (!fields.includes("field_data") || id.endsWith("404")) {
    return Response.json(
      { error: { message: "Lead tidak ditemukan.", code: 100 } },
      { status: 400 },
    );
  }
  const tail = id.slice(-9).padStart(9, "0");
  return Response.json({
    id,
    created_time: "2026-12-16T03:00:00+0000",
    form_id: MOCK_FORM_ID,
    ad_id: "940000000000001",
    adset_id: "950000000000001",
    campaign_id: "960000000000001",
    platform: "ig",
    is_organic: false,
    field_data: [
      { name: "full_name", values: [`Uji Lead Iklan ${tail.slice(-4)}`] },
      { name: "phone_number", values: [id.endsWith("000") ? "12345" : `+62 81${tail}`] },
      { name: "email", values: [`lead${tail}@contoh.id`] },
      { name: "kapan_rencana_beli", values: ["3 bulan lagi"] },
    ],
  });
}

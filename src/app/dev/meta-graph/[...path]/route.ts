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

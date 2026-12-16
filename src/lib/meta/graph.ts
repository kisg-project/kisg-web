import "server-only";
import { env } from "@/env";

export class GraphError extends Error {
  constructor(
    message: string,
    readonly permanent: boolean,
  ) {
    super(message);
  }
}

export function graphUrl(path: string, params: Record<string, string> = {}): URL {
  const url = new URL(
    `${env.META_GRAPH_URL.replace(/\/$/, "")}/${env.META_GRAPH_VERSION}/${path.split("/").map(encodeURIComponent).join("/")}`,
  );
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return url;
}

export async function graphFetch(url: URL, token: string): Promise<unknown> {
  let response: Response;
  try {
    response = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(15_000),
      cache: "no-store",
    });
  } catch (error) {
    throw new GraphError(error instanceof Error ? error.message : "Jaringan ke Meta gagal.", false);
  }
  const json = (await response.json().catch(() => null)) as {
    error?: { message?: unknown; code?: unknown };
  } | null;
  if (!response.ok) {
    const message =
      typeof json?.error?.message === "string"
        ? json.error.message
        : `Meta menjawab status ${String(response.status)}.`;
    throw new GraphError(message.slice(0, 500), json?.error?.code === 100);
  }
  return json;
}

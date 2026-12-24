const MISSING_SCHEMA_CODES = new Set(["PGRST200", "PGRST204", "PGRST205", "42P01", "42703"]);
const TRANSIENT_CODES = new Set(["40P01", "40001"]);

interface QueryError {
  code?: string;
  message: string;
}

export function handleContentError<T>(what: string, error: QueryError, fallback: T): T {
  const isPreview = process.env.VERCEL_ENV === "preview";
  if (isPreview && error.code && MISSING_SCHEMA_CODES.has(error.code)) {
    console.warn(`Preview: ${what} kosong karena migrasi PR ini belum ada di production (${error.code}).`);
    return fallback;
  }
  throw new Error(`Gagal memuat ${what}: ${error.message}`);
}

export async function retryTransient<T extends { error: QueryError | null }>(
  run: () => PromiseLike<T>,
  attempts = 3,
): Promise<T> {
  let result = await run();
  for (let attempt = 1; attempt < attempts; attempt += 1) {
    const code = result.error?.code;
    if (!code || !TRANSIENT_CODES.has(code)) return result;
    await new Promise((resolve) => setTimeout(resolve, 50 * 2 ** attempt + Math.random() * 50));
    result = await run();
  }
  return result;
}

export const PUBLIC_API_CACHE_CONTROL = "public, s-maxage=3600, stale-while-revalidate=86400";
export const MAX_PUBLIC_POST_BODY_BYTES = 16_384;

export function hasOnlyAllowedQueryParams(params: URLSearchParams, allowed: ReadonlySet<string>): boolean {
  return [...params.keys()].every((key) => allowed.has(key));
}

export function parseJsonSafely(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    console.error("Invalid JSON request", error);
    return null;
  }
}

export type BoundedBodyResult = { ok: true; bytes: Uint8Array; text: string } | { ok: false; status: 413 };

function exceedsDeclaredContentLength(request: Request, maxBytes: number): boolean {
  const raw = request.headers.get("content-length");
  if (!raw) return false;
  const declared = Number(raw);
  return Number.isFinite(declared) && declared > maxBytes;
}

async function readChunksWithinLimit(
  reader: ReadableStreamDefaultReader<Uint8Array>,
  maxBytes: number,
  chunks: readonly Uint8Array[],
  total: number
): Promise<readonly Uint8Array[] | null> {
  const { done, value } = await reader.read();
  if (done) return chunks;
  const nextTotal = total + value.byteLength;
  if (nextTotal > maxBytes) {
    await reader.cancel().catch((error: unknown) => {
      console.error("Failed to cancel oversized request stream", error);
    });
    return null;
  }
  return readChunksWithinLimit(reader, maxBytes, [...chunks, value], nextTotal);
}

function concatUint8Arrays(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.byteLength, 0);
  const bytes = new Uint8Array(total);
  chunks.reduce((offset, chunk) => {
    bytes.set(chunk, offset);
    return offset + chunk.byteLength;
  }, 0);
  return bytes;
}

export async function readBoundedBody(request: Request, maxBytes: number = MAX_PUBLIC_POST_BODY_BYTES): Promise<BoundedBodyResult> {
  if (exceedsDeclaredContentLength(request, maxBytes)) {
    return { ok: false, status: 413 };
  }
  if (!request.body) {
    const text = await request.text();
    const bytes = new TextEncoder().encode(text);
    if (bytes.byteLength > maxBytes) return { ok: false, status: 413 };
    return { ok: true, bytes, text };
  }

  const reader = request.body.getReader();
  try {
    const chunks = await readChunksWithinLimit(reader, maxBytes, [], 0);
    if (!chunks) return { ok: false, status: 413 };
    const bytes = concatUint8Arrays(chunks);
    return { ok: true, bytes, text: new TextDecoder().decode(bytes) };
  } finally {
    reader.releaseLock();
  }
}

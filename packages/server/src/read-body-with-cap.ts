/**
 * Streaming body reader with a hard byte cap (code-review High 8).
 *
 * Reads chunk by chunk with a running counter and cancels the stream the
 * moment the cap is crossed, so a hostile or broken upstream can never
 * stream gigabytes into RAM before a size check runs. Every server-side
 * body read (upstream fetch, request bodies) goes through here.
 */

export class PayloadTooLargeError extends Error {
  readonly maxBytes: number;
  constructor(maxBytes: number, message?: string) {
    super(message ?? `Body exceeds ${Math.round(maxBytes / 1024 / 1024)} MB limit`);
    this.name = 'PayloadTooLargeError';
    this.maxBytes = maxBytes;
  }
}

export async function readBodyWithCap(
  stream: ReadableStream<Uint8Array> | null,
  maxBytes: number,
): Promise<Uint8Array> {
  if (!stream) return new Uint8Array(0);
  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        // Stop the producer before throwing: the rest of the body is
        // never pulled into memory.
        await reader.cancel().catch(() => undefined);
        throw new PayloadTooLargeError(maxBytes);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  if (chunks.length === 1) return chunks[0] as Uint8Array;
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

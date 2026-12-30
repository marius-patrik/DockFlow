import { mapNetworkError } from '@dockflow/client/lib/map-network-error';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { TRPCError } from '@trpc/server';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { sanitizeHeaders } from './sanitize-headers';

/** Fetch text with SSRF guard on every redirect hop, capped. */
export async function fetchGuardedText(
  rawUrl: string,
  headers: Record<string, string>,
  capBytes: number,
): Promise<{ text: string; contentType: string; finalUrl: string; status: number }> {
  let current = rawUrl;
  for (let hop = 0; hop <= 5; hop++) {
    const url = await assertStreamUrlAllowed(current);
    const response = await fetch(url, {
      headers: { 'user-agent': 'Dockflow/1.0', ...sanitizeHeaders(headers) },
      redirect: 'manual',
      signal: AbortSignal.timeout(20_000),
    }).catch((cause: unknown) => {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
      });
    });
    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get('location');
      if (!location) break;
      current = new URL(location, url).toString();
      continue;
    }
    if (!response.ok) {
      throw new TRPCError({
        code: 'BAD_GATEWAY',
        message: mapNetworkError(`HTTP ${response.status}`).message,
      });
    }
    const reader = response.body?.getReader();
    if (!reader) return { text: '', contentType: '', finalUrl: current, status: response.status };
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > capBytes) {
        await reader.cancel().catch((error: unknown) => {
          ignoreCaughtError(
            'fetch guarded text in video network',
            error,
            'best-effort teardown; the primary outcome is already decided',
          );
        });
        throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Response too large' });
      }
      chunks.push(value);
    }
    return {
      text: Buffer.concat(chunks).toString('utf8'),
      contentType: response.headers.get('content-type') ?? '',
      finalUrl: current,
      status: response.status,
    };
  }
  throw new TRPCError({ code: 'BAD_GATEWAY', message: 'Too many redirects' });
}

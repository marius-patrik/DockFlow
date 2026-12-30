import { mapNetworkError } from '@dockflow/client/lib/map-network-error';
import { TRPCError } from '@trpc/server';
import { assertStreamUrlAllowed } from './assert-stream-url-allowed';
import { fetchUpstream } from './fetch-upstream';
import { PayloadTooLargeError } from './read-body-with-cap';
import { sanitizeHeaders } from './sanitize-headers';

/**
 * Fetch text with SSRF guard on every redirect hop, capped.
 * Delegates to the one upstream fetch (`fetchUpstream`), which
 * re-guards every hop, strips credentials across origins and
 * enforces the body cap; host-gated LAN/loopback stream sources
 * stay reachable, metadata/link-local never are.
 */
export async function fetchGuardedText(
  rawUrl: string,
  headers: Record<string, string>,
  capBytes: number,
): Promise<{ text: string; contentType: string; finalUrl: string; status: number }> {
  await assertStreamUrlAllowed(rawUrl);
  const response = await fetchUpstream(rawUrl, {
    headers: Object.entries({ 'user-agent': 'Dockflow/1.0', ...sanitizeHeaders(headers) }),
    maxBytes: capBytes,
    maxRedirects: 5,
    timeoutMs: 20_000,
    policy: { allowPrivateNetwork: true, allowLoopback: true },
  }).catch((cause: unknown) => {
    if (cause instanceof PayloadTooLargeError) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Response too large' });
    }
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: mapNetworkError(cause instanceof Error ? cause.message : String(cause)).message,
    });
  });
  if (response.status < 200 || response.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: mapNetworkError(`HTTP ${response.status}`).message,
    });
  }
  return {
    text: Buffer.from(response.body).toString('utf8'),
    contentType: response.headers.find(([name]) => name === 'content-type')?.[1] ?? '',
    finalUrl: response.finalUrl,
    status: response.status,
  };
}

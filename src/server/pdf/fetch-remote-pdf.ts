import { TRPCError } from '@trpc/server';
import { fetchUpstream } from '../fetch-upstream';
import { PayloadTooLargeError } from '../read-body-with-cap';
import { assertPdfMagic } from './assert-pdf-magic';
import { MAX_PDF_BYTES } from './pdf-constants';

/**
 * Fetch a remote PDF with per-hop SSRF validation: redirects are
 * followed manually and every hop passes the shared upstream guard
 * (DNS-resolved addresses checked; loopback/link-local/metadata always
 * blocked, LAN/tailnet allowed — the point of the handoff).
 * Audit 2026-12-27, security #4.
 */
export async function fetchRemotePdf(raw: string): Promise<Buffer> {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new TRPCError({ code: 'BAD_REQUEST', message: 'Invalid URL' });
  }
  if (url.username || url.password) {
    throw new TRPCError({
      code: 'BAD_REQUEST',
      message: 'URLs with embedded credentials cannot be proxied',
    });
  }
  let result: Awaited<ReturnType<typeof fetchUpstream>>;
  try {
    // Shared fetcher: per-hop SSRF validation (LAN/tailnet allowed,
    // loopback/link-local/metadata always blocked), credentials never
    // forwarded cross-origin, body read with a streaming cap.
    result = await fetchUpstream(url.href, {
      headers: [
        ['accept', 'application/pdf,*/*'],
        ['user-agent', 'Dockflow'],
      ],
      policy: { allowPrivateNetwork: true },
      maxBytes: MAX_PDF_BYTES,
      maxRedirects: 5,
      timeoutMs: 30_000,
    });
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      throw new TRPCError({ code: 'PAYLOAD_TOO_LARGE', message: 'Remote PDF larger than 64 MB' });
    }
    const message = error instanceof Error ? error.message : 'network error';
    const blocked = /Blocked|disabled|metadata/i.test(message);
    throw new TRPCError({
      code: blocked ? 'FORBIDDEN' : 'BAD_GATEWAY',
      message: blocked ? message : `Could not fetch PDF: ${message}`,
    });
  }
  if (result.status < 200 || result.status >= 300) {
    throw new TRPCError({
      code: 'BAD_GATEWAY',
      message: `Remote server returned ${result.status}`,
    });
  }
  const bytes = Buffer.from(result.body);
  assertPdfMagic(bytes);
  return bytes;
}

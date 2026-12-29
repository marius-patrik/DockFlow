import type { UpstreamFetchResult } from './upstream-fetch';

/**
 * Frame an upstream fetch result for the browser transport:
 * `[uint32 BE metadata length][metadata JSON][body bytes]`.
 *
 * The metadata (status, statusText, finalUrl, response headers) used
 * to ride in `x-dockflow-*` response headers, base64-encoded. Sites
 * with large header sets — YouTube's CSP + reporting endpoints +
 * seven set-cookie headers JSON-encode to ~12 KB, ~16 KB in base64 —
 * push the response header block past the 16 KB limit Node's HTTP
 * parser enforces, so the dev-server proxy (and any Node-based hop)
 * fails the whole fetch with a header-overflow 500/502 even though
 * the upstream fetch succeeded. Body framing has no such ceiling.
 * The transport (packages/client/assets/scramjet/transport.js) parses this frame and
 * still understands the legacy headers for mixed-version deploys.
 */
export function frameFetchResult(result: UpstreamFetchResult): Uint8Array<ArrayBuffer> {
  const metadata = new TextEncoder().encode(
    JSON.stringify({
      status: result.status,
      statusText: result.statusText,
      finalUrl: result.finalUrl,
      headers: result.headers,
    }),
  );
  const body = new Uint8Array(result.body);
  const framed = new Uint8Array(4 + metadata.length + body.length);
  new DataView(framed.buffer).setUint32(0, metadata.length, false);
  framed.set(metadata, 4);
  framed.set(body, 4 + metadata.length);
  return framed;
}

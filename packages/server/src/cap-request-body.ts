import { omitUndefined } from '@dockflow/client/lib/omit-undefined';
import { PayloadTooLargeError, readBodyWithCap } from './read-body-with-cap';

/**
 * Cap an incoming request body before any handler parses it
 * (code-review High 8): declared `content-length` over the cap is a 413
 * without reading; otherwise the body is read with a streaming cap and
 * the request is rebuilt over the capped bytes. Returns the (possibly
 * rebuilt) request, or a 413 Response.
 */
export async function capRequestBody(
  request: Request,
  maxBytes: number,
): Promise<Request | Response> {
  if (request.method === 'GET' || request.method === 'HEAD' || !request.body) {
    return request;
  }
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (declared > maxBytes) {
    return Response.json({ error: 'payload too large' }, { status: 413 });
  }
  let bytes: Uint8Array;
  try {
    bytes = await readBodyWithCap(request.body, maxBytes);
  } catch (error) {
    if (error instanceof PayloadTooLargeError) {
      return Response.json({ error: 'payload too large' }, { status: 413 });
    }
    throw error;
  }
  const headers = new Headers(request.headers);
  headers.delete('content-length');
  headers.delete('transfer-encoding');
  return new Request(
    request.url,
    omitUndefined({
      method: request.method,
      headers,
      // BodyInit needs an ArrayBuffer-backed view; readBodyWithCap's
      // Uint8Array is ArrayBufferLike, so copy into a fresh buffer.
      body: bytes.byteLength > 0 ? new Uint8Array(bytes) : undefined,
      signal: request.signal,
    }),
  );
}

import { PayloadTooLargeError } from '../read-body-with-cap';

/**
 * HTTP status for a failed proxied fetch, so the transport/SW can
 * render a graceful error instead of a blanket 500/502:
 * - caller aborted (tab navigated away / subresource cancelled):
 *   499, the de-facto client-closed-request status — not an error
 *   anyone needs to see in the console as a proxy failure;
 * - upstream timed out: 504;
 * - body over the streaming cap: 413;
 * - anything else (DNS, TLS, SSRF refusal, upstream reset): 502.
 */
export function fetchErrorStatus(error: unknown, requestAborted: boolean): number {
  if (requestAborted) return 499;
  if (error instanceof PayloadTooLargeError) return 413;
  const name = error instanceof Error ? error.name : '';
  if (name === 'AbortError') return 499;
  if (name === 'TimeoutError') return 504;
  return 502;
}

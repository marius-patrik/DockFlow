/**
 * One-line server log for a failed tRPC procedure. Internal errors
 * must never be silent: without this, a 500 reaches the client as an
 * unnamed "Failed to load resource" console error and the API log
 * stays empty, so neither side can identify the endpoint that broke
 * (CI headless e2e, 2026-12-29). Expected client errors (auth,
 * validation, not-found) are the caller's answer, not server faults,
 * and stay out of the error log.
 */
export function trpcErrorLogLine(error: {
  code: string;
  message: string;
  path: string | undefined;
  type: string;
  /** Resolved at the HTTP boundary (`request-id.ts`, database.md §21). */
  requestId?: string;
}): string | undefined {
  if (error.code !== 'INTERNAL_SERVER_ERROR') return undefined;
  const message = error.message.replace(/\s+/g, ' ').trim().slice(0, 300);
  const requestId = error.requestId?.replace(/\s+/g, '');
  const suffix = requestId ? ` request_id=${requestId}` : '';
  return `tRPC ${error.type} ${error.path ?? '<unknown>'} failed: ${message}${suffix}`;
}

/**
 * Request correlation id (database.md §21): `request_id` propagated
 * into audit/outbox rows and log lines. Resolved once at each HTTP
 * boundary (tRPC in `index.ts`, MCP in `mcp/http.ts`) and carried on
 * the procedure context, so one id names one request everywhere.
 *
 * A caller-supplied `x-request-id` is kept only when it is a plain
 * token: the header is attacker-controlled, and the value lands in
 * log lines and database rows, so whitespace/control characters
 * (log injection), separators and unbounded length are refused by
 * minting a fresh id instead of echoing the header.
 */
const REQUEST_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function resolveRequestId(
  headerValue: string | null | undefined,
  mint: () => string = () => crypto.randomUUID(),
): string {
  const candidate = headerValue?.trim();
  if (candidate && REQUEST_ID_RE.test(candidate)) return candidate;
  return mint();
}

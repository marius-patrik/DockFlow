/**
 * tRPC error payload inside an HTTP 200 (batch array or single):
 * `{ error: { message, code } }` / `{ result: { error } }` shapes.
 * Returns the error detail, or null when the payload is clean.
 * Non-JSON bodies are not tRPC payloads and return null.
 */
export function trpcErrorFromPayload(body: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(body);
  } catch {
    return null;
  }
  const entries = Array.isArray(parsed) ? parsed : [parsed];
  for (const entry of entries) {
    if (!entry || typeof entry !== 'object') continue;
    const record = entry as Record<string, unknown>;
    const result =
      record.result && typeof record.result === 'object'
        ? (record.result as Record<string, unknown>)
        : null;
    const error = record.error ?? result?.error;
    if (!error) continue;
    if (typeof error === 'string') return error;
    if (typeof error === 'object') {
      const e = error as Record<string, unknown>;
      const message = typeof e.message === 'string' ? e.message : 'tRPC error';
      // Honest unavailable state, not a defect: the CAD kernel is an
      // optional server install; procedures that need it refuse with
      // PRECONDITION_FAILED naming it. Smoke servers have no OCCT.
      if (/CAD kernel \(OCCT\) is not installed/.test(message)) continue;
      const code = typeof e.code === 'number' || typeof e.code === 'string' ? ` (${e.code})` : '';
      return `${message}${code}`;
    }
    return 'tRPC error';
  }
  return null;
}

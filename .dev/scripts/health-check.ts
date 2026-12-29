/**
 * Supervisor health probe (`.dev/ops/host/dockflow-host.{ps1,sh}`):
 * exit 0 only when the health endpoint proves the whole stack is
 * up — HTTP 2xx, `ok: true`, and `database: 'connected'`.
 *
 * Checking all three keeps every supervisor/server pairing honest
 * across updates and rollbacks: the current server answers
 * 503/`ok: false` when its database is unreachable, and a
 * rolled-back server still answering 200/`ok: true` is caught by
 * the `database` field it has always reported. A boolean
 * `database: true` (the shape remote probes accept) also passes.
 *
 * Usage: bun run .dev/scripts/health-check.ts [health-url]
 * Prints the verdict body either way so supervisor logs name the
 * failing state instead of a bare "down".
 */
export function isHealthyHealth(status: number, body: unknown): boolean {
  if (status < 200 || status >= 300) return false;
  if (!body || typeof body !== 'object') return false;
  const record = body as Record<string, unknown>;
  if (record.ok !== true) return false;
  return record.database === 'connected' || record.database === true;
}

if (import.meta.main) {
  const url = process.argv[2] ?? 'http://127.0.0.1:5173/api/health';
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const body: unknown = await response.json().catch(() => null);
    console.log(JSON.stringify({ status: response.status, body }));
    process.exit(isHealthyHealth(response.status, body) ? 0 : 1);
  } catch (error) {
    console.log(
      JSON.stringify({
        status: null,
        body: null,
        error: error instanceof Error ? error.message : String(error),
      }),
    );
    process.exit(1);
  }
}

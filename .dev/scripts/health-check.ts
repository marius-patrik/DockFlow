/**
 * Supervisor health probe (`.dev/ops/host/dockflow-host.{ps1,sh}`):
 * exit 0 only when the health endpoint proves the whole stack is
 * up — HTTP 2xx, `ok: true`, and `database: 'connected'` — and the
 * served client entry bundle actually parses.
 *
 * Checking all three keeps every supervisor/server pairing honest
 * across updates and rollbacks: the current server answers
 * 503/`ok: false` when its database is unreachable, and a
 * rolled-back server still answering 200/`ok: true` is caught by
 * the `database` field it has always reported. A boolean
 * `database: true` (the shape remote probes accept) also passes.
 *
 * The bundle parse catches a client that cannot render while the
 * API stays healthy: an HMR/build-cache artefact once served an
 * entry bundle with a duplicate `const labels` declaration
 * (SyntaxError, blank page) under a green health endpoint, so the
 * watchdog never restarted anything. Parsing the entry script the
 * root HTML actually references makes that state unhealthy, and
 * the supervisor restart (with the rspack cache cleared) heals it.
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

/** True when the bundle is syntactically valid JavaScript. */
export function isParseableBundle(code: string): boolean {
  try {
    new Bun.Transpiler({ loader: 'js' }).transformSync(code);
    return true;
  } catch {
    return false;
  }
}

/**
 * Entry script URLs referenced by the root HTML: same-origin
 * scripts whose basename starts with `index` (dev serves
 * `/static/js/index.js`, production a hashed `index-*.js`).
 * Vendor chunks are not the app entry and are skipped.
 */
export function entryScriptUrls(html: string, origin: string): string[] {
  const urls: string[] = [];
  for (const match of html.matchAll(/<script[^>]+src="([^"]+)"/g)) {
    const src = match[1];
    if (!src) continue;
    let url: URL;
    try {
      url = new URL(src, origin);
    } catch {
      continue;
    }
    if (url.origin !== origin) continue;
    const base = url.pathname.split('/').pop() ?? '';
    if (base.startsWith('index') && base.endsWith('.js')) urls.push(url.href);
  }
  return urls;
}

async function clientBundleError(healthUrl: string): Promise<string | null> {
  const origin = new URL(healthUrl).origin;
  const root = await fetch(`${origin}/`, { signal: AbortSignal.timeout(10_000) });
  if (!root.ok) return `client root HTTP ${root.status}`;
  const entries = entryScriptUrls(await root.text(), origin);
  if (!entries.length) return 'client root references no index entry script';
  for (const entry of entries) {
    const bundle = await fetch(entry, { signal: AbortSignal.timeout(30_000) });
    if (!bundle.ok) return `client bundle ${entry} HTTP ${bundle.status}`;
    if (!isParseableBundle(await bundle.text())) {
      return `client bundle ${entry} does not parse (SyntaxError)`;
    }
  }
  return null;
}

if (import.meta.main) {
  const url = process.argv[2] ?? 'http://127.0.0.1:5173/api/health';
  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(5000) });
    const body: unknown = await response.json().catch(() => null);
    const healthy = isHealthyHealth(response.status, body);
    const bundleError = healthy ? await clientBundleError(url) : null;
    console.log(
      JSON.stringify({
        status: response.status,
        body,
        ...(bundleError ? { error: bundleError } : {}),
      }),
    );
    process.exit(healthy && !bundleError ? 0 : 1);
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

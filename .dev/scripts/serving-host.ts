/**
 * Serving-host pure logic + probe CLI.
 *
 * Two operator concerns share this module so they stay unit-testable
 * without a live host:
 *
 * 1. Reaching the serving host from the agent VM. The VM reaches the
 *    tailnet through a proxy on port 3130 of the egress-proxy host:
 *    `DOCKFLOW_TAILNET_PROXY` wins when set, otherwise the proxy is
 *    derived from the `HTTPS_PROXY` host with the port replaced by
 *    3130. `probe` runs `curl -x <proxy:3130> <url>` through it.
 * 2. The e2e seed guard (`.dev/scripts/ci-seed-e2e.ts`): seeding a
 *    known-password, host-access account is an explicit operator
 *    action. It requires `--apply`, a non-localhost (live) target
 *    also requires `--confirm-live-host`, and unknown flags refuse.
 *    Nothing in the serving path seeds automatically.
 *
 * Usage:
 *   bun .dev/scripts/serving-host.ts proxy
 *   bun .dev/scripts/serving-host.ts probe [url]
 */

export const TAILNET_PROXY_PORT = 3130;

export type ServingEnv = Record<string, string | undefined>;

function normalizeProxy(raw: string, source: string): string {
  const value = raw.trim();
  if (!value) throw new Error(`serving-host: ${source} is empty`);
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `http://${value}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    throw new Error(`serving-host: ${source} is not a valid proxy URL: ${raw}`);
  }
  if (!url.hostname) throw new Error(`serving-host: ${source} has no host: ${raw}`);
  return url.toString().replace(/\/$/, '');
}

/**
 * The tailnet proxy URL for reaching the serving host, or null when
 * the environment names no route. An explicit `DOCKFLOW_TAILNET_PROXY`
 * is used as given (scheme defaults to http); otherwise the
 * `HTTPS_PROXY`/`https_proxy` host is reused on port 3130.
 */
export function deriveTailnetProxy(env: ServingEnv): string | null {
  const explicit = env.DOCKFLOW_TAILNET_PROXY?.trim();
  if (explicit) return normalizeProxy(explicit, 'DOCKFLOW_TAILNET_PROXY');
  const httpsProxy = (env.HTTPS_PROXY ?? env.https_proxy)?.trim();
  if (!httpsProxy) return null;
  const parsed = new URL(normalizeProxy(httpsProxy, 'HTTPS_PROXY'));
  const host = parsed.hostname.includes(':') ? `[${parsed.hostname}]` : parsed.hostname;
  return `http://${host}:${TAILNET_PROXY_PORT}`;
}

/** curl arguments probing `url` through the tailnet proxy. */
export function probeCurlArgs(proxy: string, url: string): string[] {
  return ['-fsS', '--max-time', '10', '-x', proxy, url];
}

export function isLocalHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  return (
    host === 'localhost' ||
    host.endsWith('.localhost') ||
    host === '127.0.0.1' ||
    host.startsWith('127.') ||
    host === '::1' ||
    host === '0.0.0.0'
  );
}

function targetHost(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim()).hostname || null;
  } catch {
    return null;
  }
}

export interface SeedE2eGuard {
  apply: true;
  confirmLiveHost: boolean;
  live: boolean;
  hosts: string[];
}

export const SEED_E2E_USAGE =
  'usage: ci-seed-e2e.ts --apply [--confirm-live-host] ' +
  '(seeding is explicit; a non-localhost target also needs --confirm-live-host)';

/**
 * Parse + enforce the e2e seed flags against the target named by
 * `DOCKFLOW_URL` (default http://127.0.0.1:5173) and `DATABASE_URL`.
 * Throws with the usage line on any refusal; returns the approved
 * guard on success.
 */
export function parseSeedE2eArgs(args: string[], env: ServingEnv): SeedE2eGuard {
  let apply = false;
  let confirmLiveHost = false;
  for (const arg of args) {
    if (arg === '--apply') apply = true;
    else if (arg === '--confirm-live-host') confirmLiveHost = true;
    else throw new Error(`ci-seed-e2e: unknown flag ${arg}\n${SEED_E2E_USAGE}`);
  }
  if (!apply) throw new Error(`ci-seed-e2e: refusing to seed without --apply\n${SEED_E2E_USAGE}`);
  const hosts = [
    targetHost(env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173'),
    targetHost(env.DATABASE_URL),
  ].filter((host): host is string => host !== null);
  const live = hosts.some((host) => !isLocalHost(host));
  if (live && !confirmLiveHost) {
    throw new Error(
      `ci-seed-e2e: target host(s) ${hosts.join(', ')} are non-localhost (live); ` +
        `pass --confirm-live-host to seed a live host\n${SEED_E2E_USAGE}`,
    );
  }
  return { apply: true, confirmLiveHost, live, hosts };
}

if (import.meta.main) {
  const [command, urlArg, ...extra] = process.argv.slice(2);
  if (command === 'proxy' && !urlArg) {
    const proxy = deriveTailnetProxy(process.env);
    if (!proxy) {
      console.error(
        'serving-host: no tailnet proxy route — set DOCKFLOW_TAILNET_PROXY, ' +
          'or HTTPS_PROXY so its host can be reused on port 3130',
      );
      process.exit(2);
    }
    console.log(proxy);
  } else if (command === 'probe' && extra.length === 0) {
    const proxy = deriveTailnetProxy(process.env);
    if (!proxy) {
      console.error(
        'serving-host: no tailnet proxy route — set DOCKFLOW_TAILNET_PROXY, ' +
          'or HTTPS_PROXY so its host can be reused on port 3130',
      );
      process.exit(2);
    }
    const url = urlArg ?? process.env.DOCKFLOW_SERVING_URL;
    if (!url) {
      console.error('serving-host: probe needs a URL argument or DOCKFLOW_SERVING_URL');
      process.exit(2);
    }
    const proc = Bun.spawn(['curl', ...probeCurlArgs(proxy, url)], {
      stdout: 'inherit',
      stderr: 'inherit',
    });
    process.exit(await proc.exited);
  } else {
    console.error('usage: serving-host.ts <proxy|probe [url]>');
    process.exit(2);
  }
}

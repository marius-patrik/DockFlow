import { type ServingEnv, TAILNET_PROXY_PORT } from './serving-host';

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

/**
 * Server origin/config (.agents/plans/remote-server-login.md, slice 2B):
 * one pure resolver for how this Dockflow server binds and how clients
 * reach it, so a remote deployment is configuration, never code.
 *
 * Env contract (legacy names keep working):
 * - HOST (fallback API_HOST), default 127.0.0.1 — bind address.
 * - PORT (fallback API_PORT), default 3001 — bind port.
 * - PUBLIC_URL (fallback BETTER_AUTH_URL) — origin clients use; in
 *   production it derives from HOST/PORT when unset, in dev it stays
 *   the Rsbuild dev origin so the existing proxy flow is unchanged.
 * - TRUSTED_ORIGINS (fallback BETTER_AUTH_TRUSTED_ORIGINS), comma
 *   separated extra origins; the public + loopback origins are always
 *   derived, never hardcoded per deployment. This list is also the
 *   exact-origin CORS/CSRF allowlist (cors.ts): a remote client
 *   origin must be listed here to call this server credentialed.
 *   Wildcards are refused — credentialed CORS is never `*`.
 * - DOCKFLOW_COOKIE_SAMESITE: lax | none | strict override for the
 *   session cookie. Default derives: `none` (with Secure) when a
 *   trusted client origin differs from PUBLIC_URL and PUBLIC_URL is
 *   https, so cross-site remote clients keep their session; `lax`
 *   otherwise. Misconfigurations that would silently drop the
 *   cookie surface as startup `warnings` or fail fast.
 * - BETTER_AUTH_SECRET — required (fail fast) in production or when
 *   binding a non-loopback address; placeholder/short values refused.
 * - DOCKFLOW_SIGNUP: bootstrap (default) | closed | open.
 * - DOCKFLOW_OWNER_EMAIL (fallback PERCY_BRIDGE_EMAIL): when set,
 *   bootstrap sign-up is limited to this email.
 * - CLIENT_DIST: built client directory the API server serves
 *   (default `dist` next to the working directory).
 */

export type SignupMode = 'bootstrap' | 'closed' | 'open';
export type CookieSameSite = 'lax' | 'none' | 'strict';

export interface ServerConfig {
  host: string;
  port: number;
  publicUrl: string;
  trustedOrigins: string[];
  authSecret: string | undefined;
  signupMode: SignupMode;
  ownerEmail: string | null;
  clientDist: string;
  production: boolean;
  cookieSameSite: CookieSameSite;
  cookieSecure: boolean;
  /** Non-fatal misconfigurations to log at startup, never silently. */
  warnings: string[];
}

type Env = Record<string, string | undefined>;

export const DEFAULT_SERVER_PORT = 3001;
export const DEV_CLIENT_PORT = 5173;
const DEV_CLIENT_ORIGIN = `http://127.0.0.1:${DEV_CLIENT_PORT}`;
// Exact native-shell origins (Tauri serves the bundle from
// tauri.localhost on Windows; https variant on other webviews).
// Without these the paired native client is refused credentialed
// mutations/WebSockets by the CORS/CSRF gate.
const NATIVE_SHELL_ORIGINS = ['http://tauri.localhost', 'https://tauri.localhost'];
const PLACEHOLDER_SECRETS = new Set(['replace-with-a-long-random-secret', 'secret', 'changeme']);

function firstSet(env: Env, names: string[]): string | undefined {
  for (const name of names) {
    const value = env[name]?.trim();
    if (value) return value;
  }
  return undefined;
}

function isLoopbackHost(host: string): boolean {
  const bare = host.replace(/^\[|\]$/g, '').toLowerCase();
  return bare === '127.0.0.1' || bare === 'localhost' || bare === '::1' || bare.startsWith('127.');
}

function originOf(value: string, envName: string): string {
  if (value.includes('*')) {
    throw new Error(
      `${envName} must list exact origins, not wildcards: credentialed CORS/CSRF is never *`,
    );
  }
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${envName} must be a valid URL, got: ${value}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${envName} must be http(s), got: ${value}`);
  }
  if (url.username || url.password) {
    throw new Error(`${envName} must not contain credentials`);
  }
  return url.origin;
}

function parsePort(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_SERVER_PORT;
  const port = Number(raw);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error(`PORT must be an integer between 1 and 65535, got: ${raw}`);
  }
  return port;
}

function parseSignupMode(raw: string | undefined): SignupMode {
  if (raw === undefined) return 'bootstrap';
  if (raw === 'bootstrap' || raw === 'closed' || raw === 'open') return raw;
  throw new Error(`DOCKFLOW_SIGNUP must be bootstrap, closed or open, got: ${raw}`);
}

function assertAuthSecret(
  secret: string | undefined,
  production: boolean,
  host: string,
): string | undefined {
  const exposed = production || !isLoopbackHost(host);
  if (!secret || PLACEHOLDER_SECRETS.has(secret) || secret.length < 32) {
    if (exposed) {
      throw new Error(
        'BETTER_AUTH_SECRET must be set to a random value of at least 32 characters ' +
          'in production or when HOST is not loopback (generate: openssl rand -hex 32)',
      );
    }
    return undefined;
  }
  return secret;
}

function resolveCookiePolicy(
  env: Env,
  publicUrl: string,
  extraOrigins: string[],
): { cookieSameSite: CookieSameSite; cookieSecure: boolean; warnings: string[] } {
  const warnings: string[] = [];
  const publicHttps = publicUrl.startsWith('https://');
  const crossOriginClient = extraOrigins.some((origin) => origin !== publicUrl);
  for (const origin of extraOrigins) {
    const { hostname, protocol } = new URL(origin);
    if (protocol === 'http:' && !isLoopbackHost(hostname)) {
      warnings.push(
        `TRUSTED_ORIGINS entry ${origin} is plaintext http: credentialed requests ` +
          'from it cross the network unencrypted; prefer https',
      );
    }
  }
  const raw = firstSet(env, ['DOCKFLOW_COOKIE_SAMESITE'])?.toLowerCase();
  if (raw !== undefined && raw !== 'lax' && raw !== 'none' && raw !== 'strict') {
    throw new Error(`DOCKFLOW_COOKIE_SAMESITE must be lax, none or strict, got: ${raw}`);
  }
  const cookieSameSite: CookieSameSite =
    (raw as CookieSameSite | undefined) ?? (crossOriginClient && publicHttps ? 'none' : 'lax');
  if (cookieSameSite === 'none' && !publicHttps) {
    // Browsers reject SameSite=None without Secure; failing fast beats
    // a login that appears to succeed and then has no session.
    throw new Error(
      'DOCKFLOW_COOKIE_SAMESITE=none requires an https PUBLIC_URL (SameSite=None cookies must be Secure)',
    );
  }
  if (crossOriginClient && cookieSameSite !== 'none') {
    warnings.push(
      'TRUSTED_ORIGINS lists a client origin different from PUBLIC_URL but the session ' +
        `cookie is SameSite=${cookieSameSite}: cross-site remote clients will not keep ` +
        'their session. Serve PUBLIC_URL over https (derives SameSite=None) or keep the ' +
        'client same-site with the server',
    );
  }
  return { cookieSameSite, cookieSecure: publicHttps, warnings };
}

/**
 * The only reader of PORT/API_PORT in server code: PORT wins over the
 * legacy API_PORT, default DEFAULT_SERVER_PORT. Callers that need just
 * the bind port (assistant/ACP MCP URLs) use this instead of restating
 * `Number(process.env.API_PORT ?? 3001)`, which ignored PORT.
 */
export function resolveServerPort(env: Env): number {
  return parsePort(firstSet(env, ['PORT', 'API_PORT']));
}

/**
 * Tailscale serve target port: an explicit target wins, then PORT (the
 * bind port a production deployment serves on), else the dev client
 * port. Distinct from resolveServerPort, whose default is the API
 * port; reading PORT here keeps that precedence in one module.
 */
export function resolveServeTargetPort(env: Env, explicitPort?: number): number {
  if (explicitPort !== undefined) return explicitPort;
  const raw = firstSet(env, ['PORT']);
  return raw === undefined ? DEV_CLIENT_PORT : parsePort(raw);
}

/** Pure env → config resolution; throws on invalid/unsafe config. */
export function resolveServerConfig(env: Env): ServerConfig {
  const production = env.NODE_ENV === 'production';
  const host = firstSet(env, ['HOST', 'API_HOST']) ?? '127.0.0.1';
  const port = resolveServerPort(env);

  const configuredPublicUrl = firstSet(env, ['PUBLIC_URL', 'BETTER_AUTH_URL']);
  const publicUrl = configuredPublicUrl
    ? originOf(configuredPublicUrl, 'PUBLIC_URL')
    : production
      ? `http://${host === '0.0.0.0' || host === '::' ? '127.0.0.1' : host}:${port}`
      : DEV_CLIENT_ORIGIN;

  const extraOrigins = (firstSet(env, ['TRUSTED_ORIGINS', 'BETTER_AUTH_TRUSTED_ORIGINS']) ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean)
    .map((origin) => originOf(origin, 'TRUSTED_ORIGINS'));
  const trustedOrigins = [
    ...new Set([
      publicUrl,
      `http://127.0.0.1:${port}`,
      `http://localhost:${port}`,
      ...NATIVE_SHELL_ORIGINS,
      ...(production ? [] : [DEV_CLIENT_ORIGIN, `http://localhost:${DEV_CLIENT_PORT}`]),
      ...extraOrigins,
    ]),
  ];

  const cookiePolicy = resolveCookiePolicy(env, publicUrl, extraOrigins);

  const ownerEmail =
    firstSet(env, ['DOCKFLOW_OWNER_EMAIL', 'PERCY_BRIDGE_EMAIL'])?.toLowerCase() ?? null;

  return {
    host,
    port,
    publicUrl,
    trustedOrigins,
    authSecret: assertAuthSecret(env.BETTER_AUTH_SECRET?.trim(), production, host),
    signupMode: parseSignupMode(firstSet(env, ['DOCKFLOW_SIGNUP'])),
    ownerEmail,
    clientDist: firstSet(env, ['CLIENT_DIST']) ?? 'dist',
    production,
    ...cookiePolicy,
  };
}

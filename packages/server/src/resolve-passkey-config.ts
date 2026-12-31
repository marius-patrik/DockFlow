/**
 * Passkey (WebAuthn) RP config (TODO row 150, .agents/requirements/passkeys.md).
 *
 * Explicit PASSKEY_RP_ID + PASSKEY_ORIGIN always win and are validated
 * fail-closed: setting only one, a non-https (non-localhost) origin, or
 * an origin whose host is not the RP ID / a subdomain of it throws at
 * startup instead of silently disabling or breaking the ceremony.
 *
 * With neither set, the config derives from origins the deployment
 * already trusts (resolve-server-config): https trusted origins grouped
 * by hostname — the PUBLIC_URL hostname when it is https, otherwise a
 * single unambiguous https hostname (e.g. one Tailscale Serve origin in
 * TRUSTED_ORIGINS, which is how the desktop deployment enables passkeys
 * with zero extra env). Ambiguous multi-host https trust stays off:
 * passkeys bind to one RP ID, so guessing would enrol credentials
 * against the wrong domain. A localhost PUBLIC_URL derives the
 * localhost RP ID WebAuthn allows for development.
 */

export interface PasskeyConfig {
  rpId: string;
  origins: string[];
  source: 'env' | 'derived';
}

type Env = Record<string, string | undefined>;

function isLocalhost(hostname: string): boolean {
  return hostname === 'localhost' || hostname.endsWith('.localhost');
}

function parseOrigin(value: string, envName: string): URL {
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${envName} must be a valid origin URL, got: ${value}`);
  }
  if (url.username || url.password) {
    throw new Error(`${envName} must not contain credentials`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLocalhost(url.hostname))) {
    throw new Error(
      `${envName} origin ${url.origin} is not usable for WebAuthn: https required (http only for localhost)`,
    );
  }
  return url;
}

function hostMatchesRpId(hostname: string, rpId: string): boolean {
  return hostname === rpId || hostname.endsWith(`.${rpId}`);
}

function explicitConfig(env: Env): PasskeyConfig | undefined {
  const rpId = env.PASSKEY_RP_ID?.trim().toLowerCase();
  const rawOrigins = env.PASSKEY_ORIGIN?.split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
  if (!rpId && !rawOrigins?.length) return undefined;
  if (!rpId || !rawOrigins?.length) {
    throw new Error(
      'PASSKEY_RP_ID and PASSKEY_ORIGIN must be set together (or both left unset to derive from trusted origins)',
    );
  }
  if (rpId.includes('/') || rpId.includes(':') || rpId.includes('*')) {
    throw new Error(`PASSKEY_RP_ID must be a bare hostname, got: ${rpId}`);
  }
  const origins = rawOrigins.map((origin) => {
    const url = parseOrigin(origin, 'PASSKEY_ORIGIN');
    if (!hostMatchesRpId(url.hostname, rpId)) {
      throw new Error(
        `PASSKEY_ORIGIN ${url.origin} host does not match PASSKEY_RP_ID ${rpId}: the ceremony would fail in the browser`,
      );
    }
    return url.origin;
  });
  return { rpId, origins: [...new Set(origins)], source: 'env' };
}

function derivedConfig(publicUrl: string, trustedOrigins: string[]): PasskeyConfig | undefined {
  const httpsByHost = new Map<string, string[]>();
  for (const origin of trustedOrigins) {
    const url = new URL(origin);
    if (url.protocol !== 'https:') continue;
    // Native-shell origins (https://tauri.localhost, always trusted for
    // the paired client) are not a deployment RP: counting one made it
    // the sole https host on a localhost deployment (rp.id
    // tauri.localhost, ceremony SecurityError on the localhost page)
    // and a second ambiguous host beside a real https deployment.
    if (isLocalhost(url.hostname)) continue;
    httpsByHost.set(url.hostname, [...(httpsByHost.get(url.hostname) ?? []), url.origin]);
  }
  const publicHost = new URL(publicUrl).hostname;
  const chosenHost = httpsByHost.has(publicHost)
    ? publicHost
    : httpsByHost.size === 1
      ? [...httpsByHost.keys()][0]
      : undefined;
  if (chosenHost) {
    return { rpId: chosenHost, origins: httpsByHost.get(chosenHost) ?? [], source: 'derived' };
  }
  if (httpsByHost.size > 0) return undefined; // ambiguous: explicit env decides
  const publicOrigin = new URL(publicUrl);
  if (publicOrigin.protocol === 'http:' && isLocalhost(publicOrigin.hostname)) {
    const origins = trustedOrigins.filter((origin) => {
      const url = new URL(origin);
      // Exact localhost only: *.localhost here is the native shell
      // (tauri.localhost), not this deployment's ceremony origin.
      return url.protocol === 'http:' && url.hostname === 'localhost';
    });
    return { rpId: 'localhost', origins: [...new Set(origins)], source: 'derived' };
  }
  return undefined;
}

/** Pure env + server-config → passkey config; undefined means off. */
export function resolvePasskeyConfig(
  env: Env,
  server: { publicUrl: string; trustedOrigins: string[] },
): PasskeyConfig | undefined {
  return explicitConfig(env) ?? derivedConfig(server.publicUrl, server.trustedOrigins);
}

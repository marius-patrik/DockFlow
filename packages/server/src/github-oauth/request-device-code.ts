import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { githubWebOrigin } from '@dockflow/plugin-forge/functions/github-enterprise';
import type { OauthHttpPost } from './oauth-http';

/**
 * Step 1 of the own-OAuth-app device flow: ask the host for a
 * one-time user code with only the public client_id
 * (`POST /login/device/code`). The returned `deviceCode` is the
 * polling credential and stays server-only; the client receives
 * `userCode` + `verificationUri` exactly like the `gh` flow.
 * Throws with an honest, setup-pointing message on any refusal —
 * most commonly device flow not enabled on the OAuth app, or a
 * client_id registered on a different host.
 */
export interface OauthDeviceCode {
  deviceCode: string;
  userCode: string;
  verificationUri: string;
  /** Seconds until the user code expires (GitHub: 900). */
  expiresInSeconds: number;
  /** Minimum seconds between token polls (GitHub: 5). */
  intervalSeconds: number;
}

export async function requestDeviceCode(
  post: OauthHttpPost,
  input: { hostname: string; clientId: string; scopes: string[] },
): Promise<OauthDeviceCode> {
  const response = await post(`${githubWebOrigin(input.hostname)}/login/device/code`, {
    client_id: input.clientId,
    scope: input.scopes.join(' '),
  });
  const json = response.json ?? {};
  const deviceCode =
    typeof json.device_code === 'string' && json.device_code.trim() ? json.device_code : null;
  const userCode =
    typeof json.user_code === 'string' && json.user_code.trim() ? json.user_code : null;
  if (response.status < 200 || response.status >= 300 || !deviceCode || !userCode) {
    const detail =
      typeof json.error_description === 'string'
        ? json.error_description
        : typeof json.error === 'string'
          ? json.error
          : `HTTP ${response.status}`;
    throw new Error(
      `${input.hostname} refused the OAuth device-code request (${detail}). ` +
        'Check the OAuth app exists on this host, has device flow enabled, ' +
        'and that its public client ID is configured on this Dockflow install.',
    );
  }
  // The verification page is opened in the user's browser, so it
  // must be on the host being connected to — a reply pointing
  // anywhere else (compromised/misconfigured GHES, MITM) falls back
  // to the host's own device page. The complete URI (code prefilled)
  // wins when it passes the same check.
  const origin = githubWebOrigin(input.hostname);
  const sameOrigin = (value: unknown): string | null => {
    if (typeof value !== 'string') return null;
    try {
      return new URL(value).origin === origin ? value : null;
    } catch (error) {
      ignoreCaughtError(
        'same origin in request device code',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return null;
    }
  };
  return {
    deviceCode,
    userCode,
    verificationUri:
      sameOrigin(json.verification_uri_complete) ??
      sameOrigin(json.verification_uri) ??
      `${origin}/login/device`,
    // Clamp to sane bounds: a hostile/buggy host must not park the
    // flow for hours or make polling hammer/freeze.
    expiresInSeconds:
      typeof json.expires_in === 'number' && json.expires_in > 0
        ? Math.min(json.expires_in, 3_600)
        : 900,
    intervalSeconds:
      typeof json.interval === 'number' && json.interval > 0
        ? Math.min(Math.max(json.interval, 1), 60)
        : 5,
  };
}

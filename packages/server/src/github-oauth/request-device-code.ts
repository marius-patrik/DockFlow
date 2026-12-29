import { githubWebOrigin } from '@dockflow/client/lib/github-enterprise';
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
  const deviceCode = typeof json.device_code === 'string' ? json.device_code : null;
  const userCode = typeof json.user_code === 'string' ? json.user_code : null;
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
  return {
    deviceCode,
    userCode,
    verificationUri:
      typeof json.verification_uri === 'string'
        ? json.verification_uri
        : `${githubWebOrigin(input.hostname)}/login/device`,
    expiresInSeconds:
      typeof json.expires_in === 'number' && json.expires_in > 0 ? json.expires_in : 900,
    intervalSeconds: typeof json.interval === 'number' && json.interval > 0 ? json.interval : 5,
  };
}

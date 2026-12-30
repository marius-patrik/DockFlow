import { githubWebOrigin } from '@dockflow/plugin-forge/functions/github-enterprise';
import type { OauthHttpPost } from './oauth-http';

/**
 * One poll of step 2 of the own-OAuth-app device flow
 * (`POST /login/oauth/access_token`, public client_id only, no
 * secret). GitHub answers 200 with an `error` field while the
 * user has not authorised yet; every documented error maps to a
 * distinct outcome so the caller can honour `slow_down`, stop on
 * expiry/denial, and never persist a half-connected row.
 */
export type OauthPollOutcome =
  | { kind: 'token'; accessToken: string; scopes: string | null }
  | { kind: 'pending' }
  | { kind: 'slow-down'; intervalSeconds: number | null }
  | { kind: 'expired' }
  | { kind: 'denied' }
  | { kind: 'error'; message: string };

export async function pollAccessToken(
  post: OauthHttpPost,
  input: { hostname: string; clientId: string; deviceCode: string },
): Promise<OauthPollOutcome> {
  const response = await post(`${githubWebOrigin(input.hostname)}/login/oauth/access_token`, {
    client_id: input.clientId,
    device_code: input.deviceCode,
    grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
  });
  const json = response.json ?? {};
  if (
    response.status >= 200 &&
    response.status < 300 &&
    typeof json.access_token === 'string' &&
    json.access_token
  ) {
    return {
      kind: 'token',
      accessToken: json.access_token,
      scopes:
        typeof json.scope === 'string' && json.scope
          ? json.scope
              .split(/[\s,]+/)
              .filter(Boolean)
              .join(', ')
          : null,
    };
  }
  switch (json.error) {
    case 'authorization_pending':
      return { kind: 'pending' };
    case 'slow_down':
      return {
        kind: 'slow-down',
        intervalSeconds:
          typeof json.interval === 'number' && json.interval > 0 ? json.interval : null,
      };
    case 'expired_token':
      return { kind: 'expired' };
    case 'access_denied':
      return { kind: 'denied' };
    default: {
      const detail =
        typeof json.error_description === 'string'
          ? json.error_description
          : typeof json.error === 'string'
            ? json.error
            : `HTTP ${response.status}`;
      return { kind: 'error', message: `${input.hostname} OAuth polling failed (${detail}).` };
    }
  }
}

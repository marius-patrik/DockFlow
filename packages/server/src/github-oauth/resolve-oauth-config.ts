/**
 * Host configuration for the OAuth-app GitHub sign-in option
 * (the only GitHub login implementation). The device flow is a public-client
 * flow, so no client secret exists in Dockflow, in the client, or
 * in transit — only a public client_id:
 *
 * - The repo ships a default public client_id for the Dockflow
 *   OAuth app registered on github.com (`default-client-id.ts`), so
 *   the option is configured out of the box and bound to
 *   github.com.
 * - `DOCKFLOW_GITHUB_OAUTH_CLIENT_ID` overrides the default with
 *   this install's own OAuth app client_id; unset falls back to
 *   `GITHUB_CLIENT_ID` (the social sign-in app) so one registered
 *   app can serve both, then to the repo default.
 * - `DOCKFLOW_GITHUB_OAUTH=off` disables the option even when a
 *   client_id is present.
 * - `DOCKFLOW_GITHUB_OAUTH_HOSTNAME` binds the app to the host it
 *   was registered on (github.com or a GHES hostname); starting the
 *   OAuth option against any other host then fails closed naming
 *   the registered host, instead of a refused device-code request.
 *   A GHES hostname with no env client_id is not configured (the
 *   repo default only authorises on github.com) and status reports
 *   `oauthConfigured: false` with setup guidance.
 * - `DOCKFLOW_GITHUB_OAUTH_SCOPES` replaces the requested scopes
 *   (comma-separated; default: repo, read:org, gist, workflow,
 *   read:user, user:email, project).
 * - `GITHUB_DEFAULT_HOSTNAME` sets the connect dialog's starting
 *   host (GHES).
 *
 * The OAuth app is registered on one host (github.com or a GHES
 * hostname); the device endpoints are host-relative, so the same
 * client_id only authorises against the host it was registered on.
 * Invalid values throw with the offending variable named; callers
 * surface that as the flow's error state (fail-closed).
 */
import { normalizeGithubHostname } from '@dockflow/client/lib/github-enterprise';
import { DEFAULT_GITHUB_OAUTH_CLIENT_ID, DEFAULT_GITHUB_OAUTH_HOSTNAME } from './default-client-id';

export interface GithubOauthConfig {
  /** Public client_id, or null when the option is not configured. */
  clientId: string | null;
  /** What supplied the client_id (for honest status). */
  clientIdSource: 'DOCKFLOW_GITHUB_OAUTH_CLIENT_ID' | 'GITHUB_CLIENT_ID' | 'default' | null;
  enabled: boolean;
  /** Host the OAuth app is registered on, or null for any host. */
  hostname: string | null;
  scopes: string[];
  /** Connect dialog starting host (GITHUB_DEFAULT_HOSTNAME). */
  defaultHostname: string;
}

const DEFAULT_OAUTH_SCOPES = [
  'repo',
  'read:org',
  'gist',
  'workflow',
  'read:user',
  'user:email',
  'project',
];

/** GitHub client_ids are opaque public identifiers (hex or prefixed). */
const CLIENT_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{7,63}$/;
const SCOPE = /^[A-Za-z0-9][A-Za-z0-9:_-]*$/;

export function resolveOauthConfig(
  env: Record<string, string | undefined> = process.env,
): GithubOauthConfig {
  const toggle = (env.DOCKFLOW_GITHUB_OAUTH ?? '').trim().toLowerCase();
  let enabled: boolean;
  if (toggle === '' || toggle === 'on' || toggle === 'true' || toggle === '1' || toggle === 'yes') {
    enabled = true;
  } else if (toggle === 'off' || toggle === 'false' || toggle === '0' || toggle === 'no') {
    enabled = false;
  } else {
    throw new Error(`DOCKFLOW_GITHUB_OAUTH must be on or off, got "${env.DOCKFLOW_GITHUB_OAUTH}"`);
  }

  let hostname: string | null = null;
  const hostnameRaw = env.DOCKFLOW_GITHUB_OAUTH_HOSTNAME?.trim();
  if (hostnameRaw) {
    try {
      hostname = normalizeGithubHostname(hostnameRaw);
    } catch {
      throw new Error(
        `DOCKFLOW_GITHUB_OAUTH_HOSTNAME is not a valid GitHub hostname: "${hostnameRaw}"`,
      );
    }
  }

  const own = env.DOCKFLOW_GITHUB_OAUTH_CLIENT_ID?.trim();
  const social = env.GITHUB_CLIENT_ID?.trim();
  // Repo default is lowest precedence and only authorises on the
  // host its app is registered on: an explicit GHES hostname with
  // no env client_id stays unconfigured instead of sending the
  // github.com client_id to the wrong host.
  const useDefault =
    !own && !social && (hostname === null || hostname === DEFAULT_GITHUB_OAUTH_HOSTNAME);
  const clientId = own || social || (useDefault ? DEFAULT_GITHUB_OAUTH_CLIENT_ID : null);
  const clientIdSource = own
    ? 'DOCKFLOW_GITHUB_OAUTH_CLIENT_ID'
    : social
      ? 'GITHUB_CLIENT_ID'
      : useDefault
        ? 'default'
        : null;
  if (clientId && !CLIENT_ID.test(clientId)) {
    throw new Error(
      `${clientIdSource} is not a valid GitHub OAuth client_id (expected the public client ID from the OAuth app settings, no secret)`,
    );
  }
  // The default app is registered on github.com, so bind to it:
  // starting against a GHES host fails closed naming github.com.
  if (useDefault) hostname = DEFAULT_GITHUB_OAUTH_HOSTNAME;

  const scopesRaw = (env.DOCKFLOW_GITHUB_OAUTH_SCOPES ?? '').trim();
  const scopes = scopesRaw
    ? [
        ...new Set(
          scopesRaw
            .split(',')
            .map((scope) => scope.trim())
            .filter(Boolean),
        ),
      ]
    : [...DEFAULT_OAUTH_SCOPES];
  if (scopes.length === 0) {
    throw new Error('DOCKFLOW_GITHUB_OAUTH_SCOPES must name at least one scope');
  }
  for (const scope of scopes) {
    if (!SCOPE.test(scope)) {
      throw new Error(`DOCKFLOW_GITHUB_OAUTH_SCOPES contains an invalid scope "${scope}"`);
    }
  }

  return {
    clientId,
    clientIdSource,
    enabled,
    hostname,
    scopes,
    defaultHostname: defaultHostname(env),
  };
}

function defaultHostname(env: Record<string, string | undefined>): string {
  try {
    return normalizeGithubHostname(env.GITHUB_DEFAULT_HOSTNAME);
  } catch (error) {
    throw new Error(
      `GITHUB_DEFAULT_HOSTNAME is invalid: ${error instanceof Error ? error.message : error}`,
    );
  }
}

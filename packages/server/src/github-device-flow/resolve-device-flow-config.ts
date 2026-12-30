import { normalizeGithubHostname } from '@dockflow/plugin-forge/functions/github-enterprise';

/**
 * Host configuration for the GitHub `gh` CLI device-flow sign-in
 * option (one of the supported GitHub sign-in options alongside a
 * personal access token and an own OAuth app; the device flow is
 * kept, not replaced). Everything is host-configurable through the
 * server environment, with the shipped behaviour as the default:
 *
 * - `DOCKFLOW_GITHUB_DEVICE_FLOW=off` disables the option on this
 *   host (for example a server without `gh`, where the other
 *   options carry sign-in); `on` (default) keeps it.
 * - `GH_BIN` overrides the `gh` binary path (default `/usr/bin/gh`).
 * - `GITHUB_DEVICE_SCOPES` replaces the extra scopes requested
 *   beyond gh's defaults (comma-separated; default
 *   `workflow,read:user,user:email,project` — Actions/workflow
 *   files, viewer, identity email and ProjectV2 GraphQL).
 * - `GITHUB_DEFAULT_HOSTNAME` sets the host the connect dialog
 *   starts from (default `github.com`; a GHES hostname for
 *   enterprise self-hosters). Users can still type another host.
 *
 * Invalid values throw with the offending variable named; callers
 * surface that as the flow's error state instead of spawning `gh`
 * with a configuration the host did not intend (fail-closed).
 */
export interface GithubDeviceFlowConfig {
  enabled: boolean;
  bin: string;
  extraScopes: string[];
  defaultHostname: string;
}

const DEFAULT_DEVICE_FLOW_SCOPES = ['workflow', 'read:user', 'user:email', 'project'];

const SCOPE = /^[A-Za-z0-9][A-Za-z0-9:_-]*$/;

export function resolveDeviceFlowConfig(
  env: Record<string, string | undefined> = process.env,
): GithubDeviceFlowConfig {
  const toggle = (env.DOCKFLOW_GITHUB_DEVICE_FLOW ?? '').trim().toLowerCase();
  let enabled: boolean;
  if (toggle === '' || toggle === 'on' || toggle === 'true' || toggle === '1' || toggle === 'yes') {
    enabled = true;
  } else if (toggle === 'off' || toggle === 'false' || toggle === '0' || toggle === 'no') {
    enabled = false;
  } else {
    throw new Error(
      `DOCKFLOW_GITHUB_DEVICE_FLOW must be on or off, got "${env.DOCKFLOW_GITHUB_DEVICE_FLOW}"`,
    );
  }

  const scopesRaw = (env.GITHUB_DEVICE_SCOPES ?? '').trim();
  const extraScopes = scopesRaw
    ? [
        ...new Set(
          scopesRaw
            .split(',')
            .map((scope) => scope.trim())
            .filter(Boolean),
        ),
      ]
    : [...DEFAULT_DEVICE_FLOW_SCOPES];
  for (const scope of extraScopes) {
    if (!SCOPE.test(scope)) {
      throw new Error(`GITHUB_DEVICE_SCOPES contains an invalid scope "${scope}"`);
    }
  }

  let defaultHostname: string;
  try {
    defaultHostname = normalizeGithubHostname(env.GITHUB_DEFAULT_HOSTNAME);
  } catch (error) {
    throw new Error(
      `GITHUB_DEFAULT_HOSTNAME is invalid: ${error instanceof Error ? error.message : error}`,
    );
  }

  return {
    enabled,
    bin: env.GH_BIN?.trim() || '/usr/bin/gh',
    extraScopes,
    defaultHostname,
  };
}

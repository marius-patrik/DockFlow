/**
 * GitHub Enterprise Server hostname engine (Repository parity slice 25).
 *
 * One connection targets one host: `github.com` (default) or a GHES
 * hostname such as `github.example.com` (optional `:port`). Every URL
 * the app derives from the host goes through here so the device flow,
 * identity check, Octokit base URL, clone/wiki URLs and web links all
 * agree. Pure — no I/O; the server validates reachability separately.
 */

export const GITHUB_DOTCOM = 'github.com';

const LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;

/** Private/loopback literal IPs are never a GHES host (SSRF guard). */
function isPrivateIpLiteral(host: string): boolean {
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      (a === 169 && b === 254) ||
      a >= 224
    );
  }
  return host.includes(':') && (host === '::1' || /^(fe80|fc|fd)/.test(host));
}

/**
 * Normalise user input ("https://GitHub.Example.com/", "github.corp:8443")
 * to a bare lowercase hostname[:port]. Empty input means github.com.
 * Throws with a plain message on anything that is not a hostname.
 */
export function normalizeGithubHostname(input: string | null | undefined): string {
  let value = (input ?? '').trim().toLowerCase();
  if (!value) return GITHUB_DOTCOM;
  value = value.replace(/^https?:\/\//, '');
  value = value.split(/[/?#]/)[0] ?? '';
  if (value.includes('@')) throw new Error('Enter a hostname only, without credentials.');
  if (value.endsWith('.')) value = value.slice(0, -1);
  if (!value) return GITHUB_DOTCOM;

  let host = value;
  let port: number | null = null;
  const portMatch = value.match(/^(.*):(\d{1,5})$/);
  if (portMatch) {
    host = portMatch[1] ?? '';
    port = Number(portMatch[2]);
    if (port < 1 || port > 65_535) throw new Error(`Invalid port in hostname "${input}".`);
    if (port === 443) port = null;
  } else if (value.includes(':')) {
    throw new Error(`"${input}" is not a valid hostname.`);
  }

  if (host === 'localhost' || host.endsWith('.localhost') || isPrivateIpLiteral(host)) {
    throw new Error('GitHub Enterprise hostname must not be a loopback or private address.');
  }
  const labels = host.split('.');
  if (labels.length < 2 || labels.some((label) => !LABEL.test(label)) || host.length > 253) {
    throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
  }
  // api.github.com is the API host, not a web host to connect to.
  if (host === 'api.github.com') return GITHUB_DOTCOM;
  return port ? `${host}:${port}` : host;
}

export function isEnterpriseHostname(hostname: string): boolean {
  return normalizeGithubHostname(hostname) !== GITHUB_DOTCOM;
}

/** Web origin: https://github.com or https://github.example.com[:port]. */
export function githubWebOrigin(hostname: string): string {
  return `https://${normalizeGithubHostname(hostname)}`;
}

/**
 * REST API base for Octokit: api.github.com for dotcom,
 * https://HOST/api/v3 for GHES (GitHub's documented GHES layout).
 */
export function githubApiBaseUrl(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'https://api.github.com' : `https://${host}/api/v3`;
}

/** GraphQL endpoint (Octokit derives it from baseUrl; kept for docs/tests). */
export function githubGraphqlUrl(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'https://api.github.com/graphql' : `https://${host}/api/graphql`;
}

/** Device-flow page the user opens to enter the one-time code. */
export function githubDeviceUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/login/device`;
}

/** Signed-in sessions page; GitHub exposes no user-token API for it. */
export function githubSessionsUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/settings/sessions`;
}

/** Account security log page; likewise web-only, no user-token API. */
export function githubSecurityLogUrl(hostname: string): string {
  return `${githubWebOrigin(hostname)}/settings/security-log`;
}

export interface GithubSessionsLinks {
  apiAvailable: false;
  hostname: string;
  sessionsUrl: string;
  securityLogUrl: string;
}

/**
 * Sessions/security-log links for the connected host. A linked
 * provider token is github.com only; a stored device-flow/PAT
 * connection carries its own (possibly GHES) hostname. Neither
 * present — or a stored hostname that does not normalise — refuses
 * instead of defaulting to github.com links for an unknown host.
 */
export function resolveGithubSessionsLinks(input: {
  hasProviderToken: boolean;
  storedHostname: string | null | undefined;
}): GithubSessionsLinks {
  if (!input.hasProviderToken && !input.storedHostname?.trim()) {
    throw new Error('GitHub is not connected; no sessions page to link to.');
  }
  const hostname = normalizeGithubHostname(
    input.hasProviderToken ? GITHUB_DOTCOM : input.storedHostname,
  );
  return {
    apiAvailable: false,
    hostname,
    sessionsUrl: githubSessionsUrl(hostname),
    securityLogUrl: githubSecurityLogUrl(hostname),
  };
}

/** HTTPS clone URL for owner/repo on the connected host. */
export function githubCloneUrl(hostname: string, owner: string, repo: string): string {
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.git`;
}

/** Wiki clone URL (<repo>.wiki.git) on the connected host. */
export function githubWikiCloneUrl(hostname: string, owner: string, repo: string): string {
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.wiki.git`;
}

/** Human label for UI: "github.com" or "GitHub Enterprise (host)". */
export function githubHostLabel(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'github.com' : `GitHub Enterprise (${host})`;
}

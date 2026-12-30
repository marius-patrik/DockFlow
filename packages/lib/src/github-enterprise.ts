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

/** IETF special-use TLDs that can never be a GHES host (see below). */
const RESERVED_TLDS = new Set(['test', 'example', 'invalid', 'local', 'onion', 'alt']);

/** Private/loopback/reserved literal IPs are never a GHES host (SSRF guard). */
function isPrivateIpLiteral(host: string): boolean {
  const v4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (v4) {
    const [a, b, c] = [Number(v4[1]), Number(v4[2]), Number(v4[3])];
    return (
      a === 0 ||
      a === 10 ||
      a === 127 ||
      (a === 100 && b >= 64 && b <= 127) || // CGNAT shared address space
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && (b === 0 || b === 168)) || // 192.0.0.0/16 special + TEST-NET-1
      (a === 169 && b === 254) ||
      (a === 198 && (b === 18 || b === 19)) || // benchmarking
      (a === 198 && b === 51 && c === 100) || // TEST-NET-2
      (a === 203 && b === 0 && c === 113) || // TEST-NET-3
      a >= 224
    );
  }
  return host.includes(':') && (host === '::1' || /^(fe80|fc|fd)/.test(host));
}

/**
 * True for an all-numeric host that is not a canonical dotted quad.
 * URL parsers read shorthand/octal/hex forms as IPv4 (`127.1`,
 * `0177.0.0.1` and `0x7f.1` are all 127.0.0.1), so accepting them as
 * DNS names would walk straight past the private-IP guard above and
 * point the sessions/security-log handoff at loopback.
 */
function isNonCanonicalNumericHost(labels: string[]): boolean {
  if (!labels.every((label) => /^(?:0x[0-9a-f]+|\d+)$/.test(label))) return false;
  return !(
    labels.length === 4 &&
    labels.every((label) => /^(?:0|[1-9]\d*)$/.test(label) && Number(label) <= 255)
  );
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
  // Non-blank input with no authority ("//host", "/path", "?q", "#f",
  // "https://", ".") is junk, not a request for github.com: refusing
  // keeps a mistyped/stored enterprise host from silently resolving to
  // dotcom sessions/security pages. Only blank input defaults (above).
  if (!value) {
    throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
  }

  let host = value;
  let port: number | null = null;
  const portMatch = value.match(/^(.*):(\d{1,5})$/);
  if (portMatch) {
    host = portMatch[1] ?? '';
    port = Number(portMatch[2]);
    if (port < 1 || port > 65_535) throw new Error(`Invalid port in hostname "${input}".`);
    if (port === 443) port = null;
    // Every URL derived from the host is https, so port 80 (the http
    // default, typically pasted from an http:// link) can never be
    // right: keeping it would point the sessions/security-log
    // handoff, device flow and API base at https://host:80, a TLS
    // handshake against a plain-HTTP port. Refuse it by name instead
    // of silently stripping it to a different endpoint than entered.
    if (port === 80) {
      throw new Error(
        `GitHub hostname "${input}" uses port 80 (http); GitHub connections are https — ` +
          'enter the hostname without :80, or with its https port.',
      );
    }
  } else if (value.includes(':')) {
    throw new Error(`"${input}" is not a valid hostname.`);
  }
  // FQDN root dot before a port ("github.example.com.:8443") is the
  // same host as without it; the value-level strip above only sees
  // the dot when no port follows. One dot only — ".." stays invalid.
  if (host.endsWith('.')) host = host.slice(0, -1);
  // IDN: unicode dot separators are label separators, and a unicode
  // hostname canonicalises to its punycode form (the host DNS/TLS
  // use) so every derived URL agrees. URL syntax smuggled in the
  // unicode form (backslash, percent, underscore, spaces) refuses.
  const unicodeRootDot = /[\u3002\uff0e\uff61]$/.test(host);
  host = host.replace(/[\u3002\uff0e\uff61]/g, '.');
  if (unicodeRootDot && host.endsWith('.')) host = host.slice(0, -1);
  if ([...host].some((char) => (char.codePointAt(0) ?? 0) > 0x7f)) {
    if (/[\\%_\s]/.test(host)) {
      throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
    }
    try {
      host = new URL(`https://${host}`).hostname;
    } catch {
      throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
    }
    if (host.endsWith('.')) host = host.slice(0, -1);
  }
  const labels = host.split('.');
  if (host === 'localhost' || host.endsWith('.localhost') || isPrivateIpLiteral(host)) {
    throw new Error('GitHub Enterprise hostname must not be a loopback or private address.');
  }
  const labels = host.split('.');
  const tld = labels[labels.length - 1] ?? '';
  if (RESERVED_TLDS.has(tld)) {
    throw new Error(
      `"${input}" uses the reserved ".${tld}" domain, which can never be a GitHub Enterprise host.`,
    );
  }
  if (
    labels.length < 2 ||
    labels.some((label) => !LABEL.test(label)) ||
    host.length > 253 ||
    isNonCanonicalNumericHost(labels)
  ) {
    throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
  }
  if (isNonCanonicalNumericHost(labels)) {
    throw new Error(
      `"${input}" is not a valid hostname: shorthand/octal/hex numeric hosts are refused.`,
    );
  }
  const tld = labels[labels.length - 1] ?? '';
  const allNumeric = labels.every((label) => /^(?:0x[0-9a-f]+|\d+)$/.test(label));
  if (!allNumeric && /^(?:0x[0-9a-f]*|\d+)$/.test(tld)) {
    throw new Error(`"${input}" has a numeric top-level domain, which is not a valid hostname.`);
  }
  if (RESERVED_TLDS.has(tld)) {
    throw new Error(
      `"${input}" uses the reserved ".${tld}" domain, which can never be a GitHub host.`,
    );
  }
  // github.com (and its API host) serve only the default https port:
  // a custom port there is not a GHES instance, and deriving GHES
  // /api/v3 or sessions URLs on it would hand off to a wrong origin.
  // Refuse rather than silently dropping or honouring the port.
  if ((host === GITHUB_DOTCOM || host === 'api.github.com') && port) {
    throw new Error(
      `${host} does not use a custom port; remove ":${port}" or enter your GitHub Enterprise hostname.`,
    );
  }
  // GitHub-owned dotcom service subdomains (api/www/gist/raw/
  // codeload/uploads/docs) are surfaces of github.com, not account
  // hosts with their own sessions page or /api/v3; canonicalise so
  // the handoff hostname, enterprise check and API base agree it is
  // dotcom, not GHES. Other *.github.com hosts stay as entered, and
  // a non-default port is a distinct endpoint — kept as-is.
  const DotcomServiceHosts = new Set([
    'api.github.com',
    'www.github.com',
    'gist.github.com',
    'raw.github.com',
    'codeload.github.com',
    'uploads.github.com',
    'docs.github.com',
  ]);
  if (!port && DotcomServiceHosts.has(host)) return GITHUB_DOTCOM;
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

/**
 * Owner/repo must be single path segments: junk (empty, slashes,
 * backslashes, dot segments, whitespace/control) refuses instead of
 * producing a clone URL pointing somewhere else.
 */
function assertCloneSegments(owner: string, repo: string): void {
  for (const [name, segment] of [
    ['owner', owner],
    ['repo', repo],
  ] as const) {
    if (
      !segment ||
      segment !== segment.trim() ||
      segment === '.' ||
      segment === '..' ||
      /[/\\\s]/.test(segment) ||
      [...segment].some((char) => {
        const code = char.codePointAt(0) ?? 0;
        return code <= 0x1f || code === 0x7f;
      })
    ) {
      throw new Error(`Invalid GitHub ${name} "${segment}".`);
    }
  }
}

function clonePath(owner: string, repo: string): string {
  return `${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`;
}

/** HTTPS clone URL for owner/repo on the connected host. */
export function githubCloneUrl(hostname: string, owner: string, repo: string): string {
  assertCloneSegments(owner, repo);
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.git`;
}

/** Wiki clone URL (<repo>.wiki.git) on the connected host. */
export function githubWikiCloneUrl(hostname: string, owner: string, repo: string): string {
  assertCloneSegments(owner, repo);
  return `${githubWebOrigin(hostname)}/${owner}/${repo}.wiki.git`;
}

/** Human label for UI: "github.com" or "GitHub Enterprise (host)". */
export function githubHostLabel(hostname: string): string {
  const host = normalizeGithubHostname(hostname);
  return host === GITHUB_DOTCOM ? 'github.com' : `GitHub Enterprise (${host})`;
}

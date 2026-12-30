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
  // Non-empty input that strips to nothing ("https://", "/",
  // "//github.example.com", ".") is junk, not an empty field:
  // refuse it instead of silently defaulting the sessions/
  // security-log handoff (and every other derived URL) to
  // github.com, which could be the wrong account's host.
  if (!value) throw new Error(`"${input}" is not a valid hostname.`);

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
  // same host; strip it here so the loopback/private checks below
  // see the real host ("localhost.:8443", "127.0.0.1.:8443").
  if (host.endsWith('.')) host = host.slice(0, -1);

  // IDN hostnames pasted in Unicode ("github.münchen.example") are
  // the same host as their punycode form: canonicalise through the
  // URL parser's IDNA mapping so the sessions/security-log handoff,
  // device flow and API base all carry the ASCII host DNS/TLS use,
  // instead of refusing a valid GHES hostname. Conversion runs
  // before the loopback/private checks below because IDNA also maps
  // fullwidth digits and dots — "１２７.0.0.1" and "127。0。0。1"
  // become 127.0.0.1 and must hit the SSRF guard, not slip past it.
  // Only letters/marks/numbers, hyphens and dot variants may reach
  // the parser, so URL syntax (backslash, percent, spaces) in a
  // Unicode host is refused rather than silently reinterpreted.
  if (/[^\u0020-\u007e]/.test(host)) {
    if (!/^[\p{L}\p{M}\p{N}.。．｡-]+$/u.test(host)) {
      throw new Error(`"${input}" is not a valid hostname.`);
    }
    try {
      host = new URL(`https://${host}`).hostname;
    } catch {
      throw new Error(`"${input}" is not a valid hostname.`);
    }
    if (host.endsWith('.')) host = host.slice(0, -1);
  }

  if (host === 'localhost' || host.endsWith('.localhost') || isPrivateIpLiteral(host)) {
  throw new Error('GitHub Enterprise hostname must not be a loopback or private address.');
}
  if (labels.length < 2 || labels.some((label) => !LABEL.test(label)) || host.length > 253) {
    throw new Error(`"${input}" is not a valid hostname (expected e.g. github.example.com).`);
  }
  // IETF special-use TLDs can never host a GHES instance: test/example/
  // invalid (RFC 6761), local mDNS (RFC 6762), onion (RFC 7686) and alt
  // (RFC 9476). Refuse rather than hand off sessions/security-log links
  // (or API calls) to a name that cannot resolve to the connected host.
  // Private-use naming such as .internal stays allowed for intranet GHES.
  const tld = labels[labels.length - 1] ?? '';
  if (RESERVED_TLDS.has(tld)) {
    throw new Error(`GitHub Enterprise hostname must not use the reserved ".${tld}" domain.`);
  }
  // A DNS name whose last label is numeric/hex ("github.123",
  // "github.0x7f") is not a usable host: WHATWG URL parsers treat an
  // ends-in-a-number host as an IPv4 literal and reject the whole
  // URL, so every derived sessions/security-log/API link would be
  // dead. Refuse it by name instead of emitting an invalid handoff.
  // All-numeric hosts (canonical dotted quads and their shorthand
  // forms) are a separate case and are not decided here.
  const lastLabel = labels[labels.length - 1] ?? '';
  const numericLabel = /^(?:\d+|0x[0-9a-f]*)$/;
  if (numericLabel.test(lastLabel) && !labels.every((label) => numericLabel.test(label))) {
    throw new Error(
      `GitHub Enterprise hostname "${input}" has a numeric top-level domain; ` +
        'use a DNS hostname (expected e.g. github.example.com).',
    );
  }
  // api.github.com is the API host, not a web host to connect to.
  if (!port && host.endsWith('.github.com')) return GITHUB_DOTCOM;
  // www.github.com is the same dotcom web host (sessions/security-log
  // links are often pasted with it); canonicalise so the handoff
  // hostname, enterprise check and API base agree it is dotcom, not
  // GHES. A non-default port is a distinct endpoint — keep it as-is.
  if (host === 'www.github.com' && !port) return GITHUB_DOTCOM;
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

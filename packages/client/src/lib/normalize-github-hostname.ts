import { GITHUB_DOTCOM, LABEL } from '@dockflow/plugin-forge/functions/github-enterprise';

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

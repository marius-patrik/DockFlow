import dns from 'node:dns/promises';
import net from 'node:net';
import { isAlwaysBlockedIp } from './is-always-blocked-ip';
import { isLoopbackIp } from './is-loopback-ip';
import { isPrivateIp } from './is-private-ip';
import { METADATA_HOSTNAMES, type UpstreamPolicy } from './upstream-url';
import { ipv4Octets } from './upstream-url-ipv4-octets';

/**
 * Validate one upstream URL (one redirect hop). Resolves DNS and checks
 * every returned address; a single bad address blocks the hop.
 */
export async function assertUpstreamUrlAllowed(
  url: URL,
  options: UpstreamPolicy = {},
): Promise<void> {
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`Blocked scheme ${url.protocol}`);
  }
  const host = url.hostname
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/\.$/, ''); // trailing-dot FQDN is the same host
  if (METADATA_HOSTNAMES.has(host)) {
    throw new Error('Blocked metadata endpoint');
  }
  const isLocalName =
    host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local');
  if (isLocalName && !options.allowLoopback) {
    throw new Error('Local network destinations are disabled (browser.allowLocalNetwork)');
  }
  if (host.endsWith('.internal') && !options.allowPrivateNetwork) {
    throw new Error('Local network destinations are disabled (browser.allowLocalNetwork)');
  }
  const addresses = net.isIP(host)
    ? [host]
    : (
        await dns.lookup(host, { all: true }).catch(() => {
          throw new Error(`DNS lookup failed for ${host}`);
        })
      ).map((entry) => entry.address);
  if (addresses.length === 0) throw new Error(`DNS lookup failed for ${host}`);
  // Egress-proxy fake-IP DNS: on Muse's VM every public hostname
  // resolves locally to 198.18.0.0/15 (benchmarking range) and fetch()
  // goes through HTTPS_PROXY, which does the real resolution — the fake
  // address is never connected to directly. Blocking it here breaks the
  // browser tab for every site. Exempt only that exact shape: a
  // hostname (never an IP literal) resolving solely to 198.18/15 while
  // an egress proxy is configured.
  const egressProxy = process.env.HTTPS_PROXY ?? process.env.https_proxy;
  const isFakeIp = (address: string) => {
    const octets = ipv4Octets(address);
    return octets !== null && octets[0] === 198 && (octets[1] === 18 || octets[1] === 19);
  };
  if (!net.isIP(host) && egressProxy && addresses.every(isFakeIp)) return;
  for (const address of addresses) {
    if (isAlwaysBlockedIp(address)) {
      // Loopback is the one always-blocked class the explicit local
      // opt-in may reach (dev servers on 127.0.0.1); link-local /
      // metadata / multicast never are.
      const loopback = isLoopbackIp(address);
      if (!(options.allowLoopback && loopback)) {
        throw new Error('Blocked loopback/link-local/metadata destination');
      }
    } else if (!options.allowPrivateNetwork && isPrivateIp(address)) {
      throw new Error('Private/loopback destinations are disabled (browser.allowLocalNetwork)');
    }
  }
}

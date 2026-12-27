import dns from 'node:dns/promises';
import net from 'node:net';

/**
 * SSRF guard shared by the browser transport and the PDF proxy
 * (audit 2026-12-27, security #4/#5).
 *
 * Policy:
 * - http(s) only; cloud-metadata hostnames/IPs always blocked.
 * - `allowLocalNetwork: false` (browser default): any private, loopback,
 *   link-local, CGNAT, documentation, multicast or unspecified address
 *   is blocked, whether given as a literal or resolved via DNS.
 * - `allowLocalNetwork: true` (browser opt-in / PDF proxy, where LAN and
 *   tailnet hosts are the point): private LAN addresses are allowed, but
 *   loopback, link-local (incl. 169.254.169.254 metadata), multicast and
 *   unspecified stay blocked — including when a public hostname resolves
 *   or redirects to them.
 *
 * Residual risk: DNS is checked here and re-resolved by fetch(), so a
 * rebinding TOCTOU window remains. Closing it needs IP pinning with
 * SNI/Host preservation, which Bun fetch does not expose cleanly behind
 * the egress proxy; documented in AGENTS.md.
 */

function ipv4Octets(ip: string): number[] | null {
  if (!net.isIPv4(ip)) return null;
  return ip.split('.').map(Number);
}

/** Loopback / link-local / metadata / multicast / unspecified IPv4. */
function isAlwaysBlockedIpv4(ip: string): boolean {
  const octets = ipv4Octets(ip);
  if (!octets) return false;
  const [a, b] = octets as [number, number, number, number];
  return (
    a === 0 || // "this network" / unspecified
    a === 127 || // loopback
    (a === 169 && b === 254) || // link-local incl. cloud metadata
    a >= 224 // multicast + reserved + broadcast
  );
}

/** Private / CGNAT / documentation / benchmarking IPv4 (LAN-class). */
function isPrivateIpv4(ip: string): boolean {
  const octets = ipv4Octets(ip);
  if (!octets) return false;
  const [a, b, c] = octets as [number, number, number, number];
  return (
    a === 10 ||
    (a === 172 && b >= 16 && b <= 31) ||
    (a === 192 && b === 168) ||
    (a === 100 && b >= 64 && b <= 127) || // CGNAT (tailnet)
    (a === 192 && b === 0 && c === 0) || // IETF special registry
    (a === 192 && b === 0 && c === 2) || // TEST-NET-1
    (a === 198 && b === 51 && c === 100) || // TEST-NET-2
    (a === 203 && b === 0 && c === 113) || // TEST-NET-3
    (a === 198 && (b === 18 || b === 19)) // benchmarking
  );
}

/** Expand an IPv6 literal to 8 hextets, or null when unparseable. */
function ipv6Hextets(ip: string): number[] | null {
  if (!net.isIPv6(ip)) return null;
  let rest = ip.toLowerCase();
  // Embedded IPv4 tail (::ffff:127.0.0.1) -> two hextets.
  const v4 = /(\d+\.\d+\.\d+\.\d+)$/.exec(rest);
  if (v4) {
    const octets = ipv4Octets(v4[1] as string);
    if (!octets) return null;
    const hi = ((octets[0] as number) << 8) | (octets[1] as number);
    const lo = ((octets[2] as number) << 8) | (octets[3] as number);
    rest = `${rest.slice(0, v4.index)}${hi.toString(16)}:${lo.toString(16)}`;
  }
  const [head, tail] = rest.split('::') as [string, string | undefined];
  const headParts = head ? head.split(':').filter(Boolean) : [];
  const tailParts = tail ? tail.split(':').filter(Boolean) : [];
  if (tail === undefined && headParts.length !== 8) return null;
  const missing = 8 - headParts.length - tailParts.length;
  if (missing < 0) return null;
  const parts = [...headParts, ...Array<string>(missing).fill('0'), ...tailParts];
  if (parts.length !== 8) return null;
  const hextets = parts.map((part) => Number.parseInt(part, 16));
  return hextets.some((value) => Number.isNaN(value)) ? null : hextets;
}

function embeddedIpv4(hextets: number[]): string {
  const hi = hextets[6] as number;
  const lo = hextets[7] as number;
  return `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`;
}

/**
 * Every IPv4 address embedded in an IPv6 literal, across all transition
 * forms. Each inherits the IPv4 policy, so `::127.0.0.1`,
 * `2002:7f00:1::` (6to4) and friends classify exactly like 127.0.0.1.
 */
function embeddedIpv4Addresses(h: number[]): string[] {
  const [a, b] = h as [number, number, ...number[]];
  const tail = embeddedIpv4(h);
  // IPv4-mapped ::ffff:a.b.c.d and IPv4-compatible ::a.b.c.d
  // (excluding :: and ::1, handled as unspecified/loopback directly).
  if (h.slice(0, 5).every((value) => value === 0) && (h[5] === 0xffff || h[5] === 0)) {
    return [tail];
  }
  // NAT64 well-known 64:ff9b::/96 and local-use 64:ff9b:1::/48
  // (RFC 6052 embedding: v4 in the last 32 bits for /96; for the /48
  // local prefix the v4 sits in hextets 3-4 with the u-octet at bits
  // 64-71 — check both positions, either may be the routed target).
  if (a === 0x64 && b === 0xff9b) {
    if (h.slice(2, 6).every((value) => value === 0)) return [tail];
    if (h[2] === 1) {
      const hi = h[3] as number;
      const lo = h[4] as number;
      return [tail, `${hi >> 8}.${hi & 0xff}.${lo >> 8}.${lo & 0xff}`];
    }
  }
  // 6to4 2002::/16 embeds an IPv4 in hextets 1-2.
  if (a === 0x2002) {
    return [`${b >> 8}.${b & 0xff}.${(h[2] as number) >> 8}.${(h[2] as number) & 0xff}`];
  }
  // Teredo 2001:0000::/32: server IPv4 in hextets 2-3, client IPv4
  // XORed with 0xffffffff in hextets 6-7.
  if (a === 0x2001 && b === 0) {
    const serverHi = h[2] as number;
    const serverLo = h[3] as number;
    const clientHi = (h[6] as number) ^ 0xffff;
    const clientLo = (h[7] as number) ^ 0xffff;
    return [
      `${serverHi >> 8}.${serverHi & 0xff}.${serverLo >> 8}.${serverLo & 0xff}`,
      `${clientHi >> 8}.${clientHi & 0xff}.${clientLo >> 8}.${clientLo & 0xff}`,
    ];
  }
  return [];
}

function isAlwaysBlockedIpv6(ip: string): boolean {
  const h = ipv6Hextets(ip);
  if (!h) return true; // unparseable literal: refuse
  const [a] = h as [number, ...number[]];
  if (h.every((value) => value === 0)) return true; // :: unspecified
  if (h.slice(0, 7).every((value) => value === 0) && h[7] === 1) return true; // ::1
  if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((a & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  return embeddedIpv4Addresses(h).some((embedded) => isAlwaysBlockedIpv4(embedded));
}

function isPrivateIpv6(ip: string): boolean {
  const h = ipv6Hextets(ip);
  if (!h) return true;
  const [a, b] = h as [number, number, ...number[]];
  if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if (a === 0x2001 && b === 0x0db8) return true; // documentation
  if (a === 0x0100 && (b & 0xffc0) === 0) return true; // 100::/64 discard
  return embeddedIpv4Addresses(h).some(
    (embedded) => isPrivateIpv4(embedded) || isAlwaysBlockedIpv4(embedded),
  );
}

/** Loopback in either family, including embedded-IPv4 forms. */
export function isLoopbackIp(ip: string): boolean {
  if (net.isIPv4(ip)) return (ipv4Octets(ip)?.[0] ?? -1) === 127;
  const h = ipv6Hextets(ip);
  if (!h) return false;
  if (h.slice(0, 7).every((value) => value === 0) && h[7] === 1) return true;
  return embeddedIpv4Addresses(h).some((embedded) => (ipv4Octets(embedded)?.[0] ?? -1) === 127);
}

/** Loopback/link-local/metadata/multicast/unspecified, either family. */
export function isAlwaysBlockedIp(ip: string): boolean {
  return net.isIPv4(ip) ? isAlwaysBlockedIpv4(ip) : isAlwaysBlockedIpv6(ip);
}

/** Private/LAN-class address, either family (excludes always-blocked). */
export function isPrivateIp(ip: string): boolean {
  return net.isIPv4(ip) ? isPrivateIpv4(ip) : isPrivateIpv6(ip);
}

const METADATA_HOSTNAMES = new Set(['metadata.google.internal', 'metadata.goog']);

export interface UpstreamPolicy {
  /** Private LAN / tailnet destinations allowed (browser opt-in, PDF proxy). */
  allowPrivateNetwork?: boolean | undefined;
  /** Loopback allowed (browser opt-in only; never the PDF proxy). */
  allowLoopback?: boolean | undefined;
}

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

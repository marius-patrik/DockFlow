import net from 'node:net';
import { embeddedIpv4Addresses } from './upstream-url-embedded-ipv4-addresses';
import { ipv6Hextets } from './upstream-url-ipv6-hextets';
import { isAlwaysBlockedIpv4 } from './upstream-url-is-always-blocked-ipv4';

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

/** Loopback/link-local/metadata/multicast/unspecified, either family. */
export function isAlwaysBlockedIp(ip: string): boolean {
  return net.isIPv4(ip) ? isAlwaysBlockedIpv4(ip) : isAlwaysBlockedIpv6(ip);
}

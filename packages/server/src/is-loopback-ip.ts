import net from 'node:net';
import { embeddedIpv4Addresses } from './upstream-url-embedded-ipv4-addresses';
import { ipv4Octets } from './upstream-url-ipv4-octets';
import { ipv6Hextets } from './upstream-url-ipv6-hextets';

/** Loopback in either family, including embedded-IPv4 forms. */
export function isLoopbackIp(ip: string): boolean {
  if (net.isIPv4(ip)) return (ipv4Octets(ip)?.[0] ?? -1) === 127;
  const h = ipv6Hextets(ip);
  if (!h) return false;
  if (h.slice(0, 7).every((value) => value === 0) && h[7] === 1) return true;
  return embeddedIpv4Addresses(h).some((embedded) => (ipv4Octets(embedded)?.[0] ?? -1) === 127);
}

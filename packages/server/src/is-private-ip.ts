import net from 'node:net';
import { embeddedIpv4Addresses } from './upstream-url-embedded-ipv4-addresses';
import { ipv6Hextets } from './upstream-url-ipv6-hextets';
import { isAlwaysBlockedIpv4 } from './upstream-url-is-always-blocked-ipv4';
import { isPrivateIpv4 } from './upstream-url-is-private-ipv4';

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

/** Private/LAN-class address, either family (excludes always-blocked). */
export function isPrivateIp(ip: string): boolean {
  return net.isIPv4(ip) ? isPrivateIpv4(ip) : isPrivateIpv6(ip);
}

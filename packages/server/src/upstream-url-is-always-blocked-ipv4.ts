import { ipv4Octets } from './upstream-url-ipv4-octets';

/** Loopback / link-local / metadata / multicast / unspecified IPv4. */
export function isAlwaysBlockedIpv4(ip: string): boolean {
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

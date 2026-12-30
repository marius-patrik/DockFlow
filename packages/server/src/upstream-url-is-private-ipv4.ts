import { ipv4Octets } from './upstream-url-ipv4-octets';

/** Private / CGNAT / documentation / benchmarking IPv4 (LAN-class). */
export function isPrivateIpv4(ip: string): boolean {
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

import net from 'node:net';
import { ipv4Octets } from './upstream-url-ipv4-octets';

/** Expand an IPv6 literal to 8 hextets, or null when unparseable. */
export function ipv6Hextets(ip: string): number[] | null {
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

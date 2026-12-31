import net from 'node:net';

export function ipv4Octets(ip: string): number[] | null {
  if (!net.isIPv4(ip)) return null;
  return ip.split('.').map(Number);
}

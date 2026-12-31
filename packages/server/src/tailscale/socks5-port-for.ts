/** Deterministic per-account SOCKS5 outbound port (tailnet egress for
 * server-side fetches/browser proxy without kernel TUN). */
export function socks5PortFor(userId: string): number {
  let hash = 0;
  for (const ch of userId) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return 21000 + (hash % 4000);
}

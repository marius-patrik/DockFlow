/**
 * Per-server local forward port derived from the adjustable base
 * port: stable for one server, distinct across servers (hash spread
 * over 1000 ports), so two servers' tunnels can coexist during a
 * switch and a failed switch leaves the old tunnel untouched.
 */
export function deriveLocalForwardPort(serverId: string, basePort: number): number {
  let hash = 0;
  for (const ch of serverId) hash = (hash * 31 + (ch.codePointAt(0) ?? 0)) >>> 0;
  const port = basePort + (hash % 1000);
  return port <= 65535 ? port : basePort;
}

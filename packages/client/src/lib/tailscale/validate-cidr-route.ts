/**
 * Validate one subnet-route CIDR for `tailscale set --advertise-routes`.
 * IPv4 a.b.c.d/0-32 and IPv6 (compressed allowed)/0-128; host bits may
 * be set (tailscale normalises), shape may not. Returns the trimmed
 * route or null — callers refuse the whole set on any null, never a
 * silent partial apply.
 */
export function validateCidrRoute(raw: string): string | null {
  const route = raw.trim();
  const slash = route.lastIndexOf('/');
  if (slash <= 0) return null;
  const address = route.slice(0, slash);
  const prefixText = route.slice(slash + 1);
  if (!/^\d{1,3}$/.test(prefixText)) return null;
  const prefix = Number(prefixText);
  if (address.includes(':')) {
    if (prefix > 128) return null;
    // Loose IPv6 shape: hex groups + colons, at most one '::'.
    if (!/^[0-9a-fA-F:]+$/.test(address)) return null;
    if ((address.match(/::/g) ?? []).length > 1) return null;
    const groups = address.split(':').filter(Boolean);
    if (groups.length > 8 || groups.some((g) => g.length > 4)) return null;
    return route;
  }
  if (prefix > 32) return null;
  const octets = address.split('.');
  if (octets.length !== 4) return null;
  if (octets.some((o) => !/^\d{1,3}$/.test(o) || Number(o) > 255)) return null;
  return route;
}

/** Parse a comma/space separated route list; null if any entry is bad. */
export function parseCidrRouteList(text: string): string[] | null {
  const entries = text.split(/[\s,]+/).filter(Boolean);
  const routes: string[] = [];
  for (const entry of entries) {
    const route = validateCidrRoute(entry);
    if (!route) return null;
    if (!routes.includes(route)) routes.push(route);
  }
  return routes;
}

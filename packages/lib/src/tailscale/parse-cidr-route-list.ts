import { validateCidrRoute } from './validate-cidr-route';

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

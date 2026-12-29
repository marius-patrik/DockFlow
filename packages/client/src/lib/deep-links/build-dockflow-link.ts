import { DEEP_LINK_SECRET_PREFIXES } from './deep-link';

/** Build the canonical `dockflow://action/<path>` spelling of a link. */
export function buildDockflowLink(path: string, input: Record<string, unknown> = {}): string {
  if (DEEP_LINK_SECRET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    throw new Error(`"${path}" is never linkable`);
  }
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(input)) {
    if (value === undefined) continue;
    if (value !== null && typeof value === 'object') {
      const encoded = btoa(JSON.stringify({ [key]: value }))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '');
      params.set('input', encoded);
    } else {
      params.set(key, String(value));
    }
  }
  const query = params.toString();
  return `dockflow://action/${path}${query ? `?${query}` : ''}`;
}

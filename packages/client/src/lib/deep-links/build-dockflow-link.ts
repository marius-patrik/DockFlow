import { encodeDeepLinkQuery } from './encode-deep-link-query';

/** Build the canonical `dockflow://action/<path>` spelling of a link. */
export function buildDockflowLink(path: string, input: Record<string, unknown> = {}): string {
  const query = encodeDeepLinkQuery(path, input);
  return `dockflow://action/${path}${query ? `?${query}` : ''}`;
}

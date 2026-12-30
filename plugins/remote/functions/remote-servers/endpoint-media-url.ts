import { endpointUrl } from '@dockflow/lib/remote-servers/active-endpoint';

/**
 * URL for server-returned media (artwork, streams): the server hands
 * back relative `/api/...` paths, which only resolve on the serving
 * origin. A paired/native client must re-point those at the active
 * server; absolute, data: and blob: URLs pass through untouched.
 * Nullish/empty stays undefined so `<img src>` never gets "".
 */
export function endpointMediaUrl(url: string | null | undefined): string | undefined {
  if (!url) return undefined;
  return url.startsWith('/api/') ? endpointUrl(url) : url;
}

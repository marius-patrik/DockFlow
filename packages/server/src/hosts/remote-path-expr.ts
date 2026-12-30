import type { HostInfo } from '@dockflow/client/lib/host-types';
import { shellQuote } from './shell-quote';

/** Shell expression for root/rel on the remote (tilde expands). */
export function remotePathExpr(host: HostInfo, rel: string): string {
  const root = host.defaultPath?.trim() || '.';
  const joined = rel ? (root === '.' ? rel : `${root.replace(/\/$/, '')}/${rel}`) : root;
  if (joined === '~') return '"$HOME"';
  if (joined.startsWith('~/')) return `"$HOME"/${shellQuote(joined.slice(2))}`;
  return shellQuote(joined);
}

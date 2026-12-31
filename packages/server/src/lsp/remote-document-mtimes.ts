import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remoteExec } from '../hosts/remote-exec';
import { remotePathExpr } from '../hosts/remote-path-expr';
import { shellQuote } from '../hosts/shell-quote';

/** mtimes (epoch seconds) for watched-file polling; missing = null. */
export async function remoteDocumentMtimes(
  host: HostInfo,
  relPaths: string[],
): Promise<Map<string, number | null>> {
  const result = new Map<string, number | null>();
  if (relPaths.length === 0) return result;
  const parts = relPaths.map((rel) => {
    const file = remotePathExpr(host, rel);
    return (
      `printf '%s\\t' ${shellQuote(rel)}; ` +
      `stat -c %Y ${file} 2>/dev/null || stat -f %m ${file} 2>/dev/null || echo missing`
    );
  });
  const out = await remoteExec(host, parts.join('; '), { timeoutMs: 20_000 });
  for (const line of out.split('\n')) {
    const [rel, value] = line.split('\t');
    if (rel) result.set(rel, value && value !== 'missing' ? Number(value) : null);
  }
  return result;
}

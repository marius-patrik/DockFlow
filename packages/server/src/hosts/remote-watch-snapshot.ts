import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remotePathExpr } from './remote-path-expr';
import { CAP, type WatchSnapshot } from './remote-watch';
import { runOnHost } from './run-on-host';

export async function remoteWatchSnapshot(host: HostInfo): Promise<WatchSnapshot> {
  const root = remotePathExpr(host, '');
  const result = await runOnHost(
    host,
    `cd ${root} 2>/dev/null || exit 0; find . \\( -name node_modules -o -name .git -o -name .postgres-data -o -name dist -o -name .venv-litellm -o -name data \\) -prune -o -type f -exec sh -c 'for f; do ` +
      `m=$(stat -c %Y -- "$f" 2>/dev/null || stat -f %m "$f" 2>/dev/null || echo 0); ` +
      `s=$(stat -c %s -- "$f" 2>/dev/null || stat -f %z "$f" 2>/dev/null || echo 0); ` +
      `printf "%s\\t%s:%s\\n" "\${f#./}" "$m" "$s"; done' sh {} + 2>/dev/null`,
    { timeoutMs: 30_000 },
  );
  const snapshot: WatchSnapshot = new Map();
  for (const line of result.stdout.split('\n')) {
    const tab = line.indexOf('\t');
    if (tab <= 0) continue;
    const rel = line.slice(0, tab);
    const base = rel.split('/').at(-1) ?? '';
    if ((base === '.env' || base.startsWith('.env.')) && base !== '.env.example') continue;
    if (snapshot.size < CAP) snapshot.set(rel, line.slice(tab + 1));
  }
  return snapshot;
}

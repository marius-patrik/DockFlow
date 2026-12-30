import type { HostInfo } from '@dockflow/client/lib/host-types';
import { isEnvFile } from '../workspace-path';
import { remoteExec } from './remote-exec';
import { IGNORED } from './remote-files';
import { remoteGuard } from './remote-guard';
import { remotePathExpr } from './remote-path-expr';
import { validateRemoteRel } from './validate-remote-rel';

export async function remoteList(host: HostInfo, inputPath: string) {
  const rel = validateRemoteRel(inputPath);
  const dir = remotePathExpr(host, rel);
  const out = await remoteExec(
    host,
    `${remoteGuard(host, rel)}; cd ${dir} || exit 1; for f in .* *; do ` +
      `[ "$f" = . ] || [ "$f" = .. ] && continue; [ -e "$f" ] || [ -L "$f" ] || continue; ` +
      `if [ -d "$f" ]; then t=directory; else t=file; fi; ` +
      `s=$(stat -c %s -- "$f" 2>/dev/null || stat -f %z "$f" 2>/dev/null || echo 0); ` +
      `m=$(stat -c %Y -- "$f" 2>/dev/null || stat -f %m "$f" 2>/dev/null || echo 0); ` +
      `if [ -L "$f" ]; then l=1; else l=0; fi; ` +
      `printf '%s\\t%s\\t%s\\t%s\\t%s\\0' "$t" "$s" "$m" "$l" "$f"; done`,
  );
  const entries = out
    .split('\0')
    .filter(Boolean)
    .map((record) => {
      const [type, size, mtime, link, ...rest] = record.split('\t');
      const name = rest.join('\t');
      return {
        name,
        path: rel ? `${rel}/${name}` : name,
        type: type === 'directory' ? ('directory' as const) : ('file' as const),
        size: type === 'directory' ? 0 : Number(size) || 0,
        symlink: link === '1',
        modifiedAt: new Date((Number(mtime) || 0) * 1000).toISOString(),
      };
    })
    .filter((e) => !IGNORED.has(e.name) && !e.name.startsWith('.venv') && !isEnvFile(e.name));
  entries.sort((a, b) =>
    a.type !== b.type ? (a.type === 'directory' ? -1 : 1) : a.name.localeCompare(b.name),
  );
  return { path: rel, entries };
}

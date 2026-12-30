import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remotePathExpr } from './remote-path-expr';

/** Guard script fragment: refuse final symlink, require containment. */
export function remoteGuard(host: HostInfo, rel: string): string {
  const target = remotePathExpr(host, rel);
  const root = remotePathExpr(host, '');
  return [
    `__root=$(cd ${root} 2>/dev/null && pwd -P) || { echo "Remote root not found" >&2; exit 1; }`,
    `__target=${target}`,
    `[ -L "$__target" ] && { echo "Symlink refused: ${rel}" >&2; exit 1; }`,
    `if [ -d "$__target" ]; then __dir=$(cd "$__target" 2>/dev/null && pwd -P); else __dir=$(cd "$(dirname "$__target")" 2>/dev/null && pwd -P); fi || __dir=""`,
    `case "$__dir" in "$__root"|"$__root"/*) ;; *) [ -n "$__dir" ] && { echo "Path escapes remote root" >&2; exit 1; } ;; esac`,
  ].join('; ');
}

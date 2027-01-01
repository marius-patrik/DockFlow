import type { HostInfo } from '@dockflow/client/lib/host-types';
import { TRPCError } from '@trpc/server';
import { isEnvFile } from '../workspace-path';
import { runOnHost } from './run-on-host';
import { shellQuote } from './shell-quote';

/**
 * Remote workspace routing (SSH slice 2, .agents/requirements/ssh-hosts.md):
 * Explorer files, git and search execute on the selected SSH host
 * through runOnHost. The remote root is the host's defaultPath, or the
 * login home when unset. Client paths stay root-relative POSIX; the
 * same .env / internal-dir guards as Local apply. POSIX remotes
 * (macOS/Linux); final-component symlinks are refused on read/write so
 * a link cannot escape the root or reach an env file.
 */

export function validateRemoteRel(input: string): string {
  const rel = input.replace(/^\.\//, '').replace(/\/$/, '');
  if (
    rel.includes('\0') ||
    rel.startsWith('/') ||
    /^[a-zA-Z]:[\\/]/.test(rel) ||
    rel.split('/').includes('..')
  ) {
    throw new TRPCError({ code: 'BAD_REQUEST', message: `Invalid path: ${input}` });
  }
  if (rel && isEnvFile(rel)) {
    throw new TRPCError({ code: 'FORBIDDEN', message: 'Environment files are not accessible' });
  }
  const first = rel.split('/')[0];
  if (first === '.git' || first === '.postgres-data') {
    throw new TRPCError({
      code: 'FORBIDDEN',
      message: 'App-internal directories are not accessible',
    });
  }
  return rel === '.' ? '' : rel;
}

/** Shell expression for root/rel on the remote (tilde expands). */
export function remotePathExpr(host: HostInfo, rel: string): string {
  const root = host.defaultPath?.trim() || '.';
  const joined = rel ? (root === '.' ? rel : `${root.replace(/\/$/, '')}/${rel}`) : root;
  if (joined === '~') return '"$HOME"';
  if (joined.startsWith('~/')) return `"$HOME"/${shellQuote(joined.slice(2))}`;
  return shellQuote(joined);
}

export async function remoteExec(
  host: HostInfo,
  command: string,
  options: { stdin?: string; timeoutMs?: number } = {},
): Promise<string> {
  const result = await runOnHost(host, command, { timeoutMs: 60_000, ...options });
  if (result.exitCode !== 0) {
    const message = result.stderr.trim() || result.stdout.trim() || `exit ${result.exitCode}`;
    const code = /no such file|not found|cannot access/i.test(message)
      ? 'NOT_FOUND'
      : /permission denied/i.test(message)
        ? 'FORBIDDEN'
        : /file exists/i.test(message)
          ? 'CONFLICT'
          : 'BAD_REQUEST';
    throw new TRPCError({ code, message: message.slice(0, 500) });
  }
  return result.stdout;
}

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

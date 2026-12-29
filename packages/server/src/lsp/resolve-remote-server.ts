import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remotePathExpr } from '../hosts/remote-workspace';
import { runOnHost } from '../hosts/run-on-host';
import type { LanguageServerDefinition } from './registry';
import type { ResolvedServerCommand } from './resolve-server-command';

/**
 * Remote workspace + server resolution (.agents/notes/plans/lsp.md slice 4).
 * One SSH probe resolves the absolute workspace root (defaultPath may
 * be relative or `~/…`) and what can serve it on that host: the
 * project's own TypeScript >= 7 via node/bun (`tsc --lsp`), else a
 * `typescript-language-server` on PATH. No silent installs — when
 * neither exists the session fails with the probe facts; managed
 * remote installs ride slice 3's registry work.
 */
export interface RemoteProbe {
  workspaceRoot: string;
  resolved: ResolvedServerCommand | null;
  detail: string;
}

const probeCache = new Map<string, { at: number; probe: RemoteProbe }>();
const PROBE_TTL_MS = 30_000;

export function parseRemoteProbe(stdout: string): RemoteProbe {
  const fields = new Map<string, string>();
  for (const line of stdout.split('\n')) {
    const eq = line.indexOf('=');
    if (eq > 0) fields.set(line.slice(0, eq), line.slice(eq + 1).trim());
  }
  const workspaceRoot = fields.get('root') ?? '';
  const runtime = fields.get('node') || fields.get('bun') || '';
  const version = fields.get('tsversion') || null;
  const major = version ? Number.parseInt(version, 10) : 0;
  if (workspaceRoot && runtime && fields.get('tsc') === 'yes' && major >= 7) {
    return {
      workspaceRoot,
      resolved: {
        command: [runtime, `${workspaceRoot}/node_modules/typescript/bin/tsc`, '--lsp', '--stdio'],
        source: 'project typescript (ssh)',
        version,
      },
      detail: `project typescript ${version} via ${runtime}`,
    };
  }
  const tls = fields.get('tls');
  if (workspaceRoot && tls) {
    return {
      workspaceRoot,
      resolved: { command: [tls, '--stdio'], source: 'typescript-language-server (ssh)', version },
      detail: `typescript-language-server at ${tls}`,
    };
  }
  return {
    workspaceRoot,
    resolved: null,
    detail:
      `no TypeScript server on host (project typescript ${version ?? 'absent'}, ` +
      `node ${fields.get('node') || 'absent'}, bun ${fields.get('bun') || 'absent'}, ` +
      `typescript-language-server ${tls || 'absent'})`,
  };
}

export async function probeRemoteServer(
  host: HostInfo,
  definition: LanguageServerDefinition,
): Promise<RemoteProbe> {
  const key = `${host.id}\n${host.defaultPath ?? ''}\n${definition.id}`;
  const cached = probeCache.get(key);
  if (cached && Date.now() - cached.at < PROBE_TTL_MS) return cached.probe;
  if (definition.id !== 'typescript') {
    throw new Error(`No ${definition.label} server resolution for SSH hosts yet`);
  }
  const root = remotePathExpr(host, '');
  const script = [
    `cd ${root} 2>/dev/null || { echo "root="; exit 0; }`,
    'printf "root=%s\\n" "$(pwd -P)"',
    // Non-login SSH PATH often misses /usr/local/bin + Homebrew (macOS),
    // so probe the standard install locations too; spawn uses the
    // absolute runtime path, so no login shell is needed afterwards.
    'printf "node=%s\\n" "$(command -v node || for p in /usr/local/bin/node /opt/homebrew/bin/node $HOME/.local/bin/node; do [ -x $p ] && echo $p && break; done)"',
    'printf "bun=%s\\n" "$(command -v bun || for p in $HOME/.bun/bin/bun /usr/local/bin/bun /opt/homebrew/bin/bun; do [ -x $p ] && echo $p && break; done)"',
    'printf "tls=%s\\n" "$(command -v typescript-language-server || for p in /usr/local/bin/typescript-language-server /opt/homebrew/bin/typescript-language-server $HOME/.local/bin/typescript-language-server; do [ -x $p ] && echo $p && break; done)"',
    '[ -f node_modules/typescript/bin/tsc ] && echo "tsc=yes" || echo "tsc=no"',
    'printf "tsversion=%s\\n" "$(sed -n \'s/.*"version"[[:space:]]*:[[:space:]]*"\\([^"]*\\)".*/\\1/p\' node_modules/typescript/package.json 2>/dev/null | head -1)"',
  ].join('; ');
  const result = await runOnHost(host, script, { timeoutMs: 20_000 });
  if (result.exitCode !== 0) {
    throw new Error(`SSH probe failed on ${host.name}: ${result.stderr.trim() || result.exitCode}`);
  }
  const probe = parseRemoteProbe(result.stdout);
  if (!probe.workspaceRoot) {
    throw new Error(`Workspace root not found on ${host.name}: ${host.defaultPath ?? '~'}`);
  }
  probeCache.set(key, { at: Date.now(), probe });
  return probe;
}

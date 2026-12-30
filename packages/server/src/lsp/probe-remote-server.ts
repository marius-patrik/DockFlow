import type { HostInfo } from '@dockflow/client/lib/host-types';
import { remotePathExpr } from '../hosts/remote-path-expr';
import { runOnHost } from '../hosts/run-on-host';
import { parseRemoteProbe } from './parse-remote-probe';
import type { LanguageServerDefinition } from './registry';
import { PROBE_TTL_MS, probeCache, type RemoteProbe } from './resolve-remote-server';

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

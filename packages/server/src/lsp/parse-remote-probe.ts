import type { RemoteProbe } from './resolve-remote-server';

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

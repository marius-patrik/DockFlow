import path from 'node:path';
import { WORKSPACE_ROOT } from '../workspace-path';

/**
 * Managed language-server installs (.agents/notes/plans/lsp.md): pinned npm
 * packages under data/language-servers/local/<serverId>/, created
 * only by the explicit lsp.install action. DOCKFLOW_LSP_DATA
 * overrides the root (tests, alternate data volumes).
 */
export function managedServersRoot(): string {
  return (
    process.env.DOCKFLOW_LSP_DATA ?? path.join(WORKSPACE_ROOT, 'data', 'language-servers', 'local')
  );
}

export function managedServerDir(serverId: string): string {
  return path.join(managedServersRoot(), serverId);
}

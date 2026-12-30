import { connectedServers } from '@dockflow/plugin-code/functions/lsp-client';

/** Whether a language server socket is currently open. */
export function isLspConnected(serverId: string): boolean {
  return connectedServers.has(serverId);
}

import { clients, connectedServers, sockets } from '@dockflow/plugin-code/functions/lsp-client';
import { monaco } from '@dockflow/plugin-code/functions/monaco';
import { endpointWsUrl } from '@dockflow/plugin-remote/functions/remote-servers/endpoint-ws-url';
import { getActiveRemoteServerId } from '@dockflow/plugin-remote/functions/remote-servers/get-active-remote-server-id';
import { openFileInEditor } from '@/lib/layout';
import { requestLineReveal } from '@/lib/request-line-reveal';
import { retireBuiltInTypeScript } from './lsp-client-retire-built-in-type-script';

let openerRoot: string | null = null;

async function connect(serverId: string, key: string): Promise<boolean> {
  const socket = new WebSocket(endpointWsUrl(`/api/lsp/ws?server=${encodeURIComponent(serverId)}`));
  await new Promise<void>((resolve, reject) => {
    socket.onopen = () => resolve();
    socket.onerror = () => reject(new Error('LSP WebSocket failed'));
    setTimeout(() => reject(new Error('LSP WebSocket timed out')), 10_000);
  });
  sockets.set(key, socket);
  connectedServers.add(serverId);
  socket.onclose = () => {
    connectedServers.delete(serverId);
    clients.delete(key);
    sockets.delete(key);
  };
  const transport = monaco.lsp.WebSocketTransport.fromWebSocket(socket);
  // Registers completion/hover/definition/references/rename/code
  // actions/formatting/symbols/semantic tokens/inlay hints/diagnostics
  // providers against the host session.
  new monaco.lsp.MonacoLspClient(transport, { allowedLocalCommands: [] });
  retireBuiltInTypeScript(serverId);
  return true;
}

/**
 * Cross-file go-to-definition/references: Monaco asks the opener for
 * file:// resources; map them back to Dockflow editor tabs + reveal.
 */
function registerFileOpener(workspaceRoot: string): void {
  if (openerRoot === workspaceRoot) return;
  openerRoot = workspaceRoot;
  monaco.editor.registerEditorOpener({
    openCodeEditor(_source, resource, selectionOrPosition) {
      if (resource.scheme !== 'file') return false;
      const prefix = `${workspaceRoot}/`;
      if (!resource.path.startsWith(prefix)) return false;
      const relPath = decodeURIComponent(resource.path.slice(prefix.length));
      openFileInEditor(relPath);
      const line =
        selectionOrPosition && 'startLineNumber' in selectionOrPosition
          ? selectionOrPosition.startLineNumber
          : selectionOrPosition?.lineNumber;
      if (line) requestLineReveal(relPath, line);
      return true;
    },
  });
}

/**
 * Connect the native Monaco LSP client for a server (once). Resolves
 * false when the socket fails (no host access / server unavailable) —
 * Monaco's built-in workers then remain the fallback.
 */
export function ensureLspClient(serverId: string, workspaceRoot?: string): Promise<boolean> {
  if (workspaceRoot) registerFileOpener(workspaceRoot);
  // Keyed by workspace root: a host/repo switch reconnects to the new
  // session instead of reusing the old host's client.
  const key = `${getActiveRemoteServerId() ?? 'same-origin'}\n${serverId}\n${workspaceRoot ?? ''}`;
  for (const [otherKey, socket] of sockets) {
    if (otherKey !== key && otherKey.startsWith(`${serverId}\n`)) {
      socket.close();
      sockets.delete(otherKey);
      clients.delete(otherKey);
    }
  }
  let pending = clients.get(key);
  if (!pending) {
    pending = connect(serverId, key).catch(() => {
      clients.delete(key);
      return false;
    });
    clients.set(key, pending);
  }
  return pending;
}

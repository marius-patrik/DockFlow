import { openFileInEditor } from '@/lib/layout';
import { monaco } from '@/lib/monaco';
import { requestLineReveal } from '@/lib/outline';
import { endpointWsUrl } from '@/lib/remote-servers/endpoint-ws-url';
import { getActiveRemoteServerId } from '@/lib/remote-servers/get-active-remote-server-id';
import { onEndpointTeardown } from '@/lib/remote-servers/on-endpoint-teardown';

/**
 * Editor side of LSP (.agents/notes/plans/lsp.md): Monaco's native LSP client
 * over a WebSocket to the server-side host (/api/lsp/ws). One client
 * per language server, shared by every Monaco surface; models attach
 * by file:// URI. The host owns initialize/documents/diagnostics.
 */

// Primary registry server per Monaco languageId (slice 3 tier-1).
// When that server is not installed the socket fails and Monaco's
// built-in workers remain the fallback; lsp.install adds it.
const LSP_LANGUAGES: Record<string, string> = {
  typescript: 'typescript',
  typescriptreact: 'typescript',
  javascript: 'typescript',
  javascriptreact: 'typescript',
  json: 'json',
  jsonc: 'json',
  html: 'html',
  css: 'css',
  scss: 'css',
  less: 'css',
  python: 'pyright',
  rust: 'rust-analyzer',
  go: 'gopls',
  c: 'clangd',
  cpp: 'clangd',
  yaml: 'yaml',
  toml: 'taplo',
  shellscript: 'bash',
  markdown: 'marksman',
};

const clients = new Map<string, Promise<boolean>>();
const sockets = new Map<string, WebSocket>();
const connectedServers = new Set<string>();

/** Whether a language server socket is currently open. */
export function isLspConnected(serverId: string): boolean {
  return connectedServers.has(serverId);
}

// A server switch closes every LSP socket: language servers belong
// to the old server's filesystem and must never answer for the new one.
onEndpointTeardown(() => {
  for (const socket of sockets.values()) socket.close();
  sockets.clear();
  clients.clear();
  connectedServers.clear();
});

/** Registry server id serving a Monaco languageId, or null. */
export function lspServerForLanguage(languageId: string): string | null {
  return LSP_LANGUAGES[languageId] ?? null;
}

/** file:// URI for a workspace-relative path (model identity). */
export function workspaceFileUri(workspaceRoot: string, relPath: string): string {
  const encoded = relPath.split('/').map(encodeURIComponent).join('/');
  return `file://${workspaceRoot}/${encoded}`;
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
 * Monaco's built-in TS/JS worker retires where the real server is
 * active, so completions/diagnostics never compete or duplicate.
 */
function retireBuiltInTypeScript(serverId: string): void {
  if (serverId !== 'typescript') return;
  const mode = {
    completionItems: false,
    hovers: false,
    definitions: false,
    references: false,
    documentSymbols: false,
    rename: false,
    signatureHelp: false,
    documentHighlights: false,
    codeActions: false,
    diagnostics: false,
    inlayHints: false,
  };
  monaco.typescript.typescriptDefaults.setModeConfiguration(mode);
  monaco.typescript.javascriptDefaults.setModeConfiguration(mode);
  const diagnostics = { noSemanticValidation: true, noSyntaxValidation: true };
  monaco.typescript.typescriptDefaults.setDiagnosticsOptions(diagnostics);
  monaco.typescript.javascriptDefaults.setDiagnosticsOptions(diagnostics);
}

let openerRoot: string | null = null;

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

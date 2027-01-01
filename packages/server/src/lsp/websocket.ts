import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { JsonRpcMessage } from './connection';
import { languageServerById } from './language-server-by-id';
import { normalizeDiagnosticResult } from './normalize-diagnostic-result';
import type { LspSession } from './session';
import { sessionById } from './session-by-id';

/**
 * Editor WebSocket proxy (/api/lsp/ws?server=typescript): raw JSON-RPC
 * between Monaco's native LSP client and the shared host session.
 * The host already performed initialize once, so the editor's
 * initialize is answered from cache; didOpen/didChange/didClose feed
 * the document registry (filtered to documents this server owns);
 * every other request forwards to the server process.
 */
export interface LspSocketData {
  kind: 'lsp';
  userId: string;
  serverId: string;
  session?: LspSession;
  owner: string;
  sink?: { send(message: unknown): void };
}

let editorCounter = 0;

/** Server binary not installed/resolved, or the process exited
 * before/during initialize (e.g. a rustup shim whose component is
 * not installed): graceful empty LSP, never an initialize error
 * (Monaco surfaces that as an uncaught rejection). The failed state
 * and lastError still show in Settings/language-server status. */
function isUnavailable(error: unknown): boolean {
  return (
    error instanceof Error &&
    /server (available|on |exited)|connection closed|not running/.test(error.message)
  );
}

export async function lspSocketData(userId: string, serverId: string): Promise<LspSocketData> {
  const definition = languageServerById(serverId);
  if (!definition) throw new Error(`Unknown language server: ${serverId}`);
  const { session } = await sessionById(userId, serverId);
  return {
    kind: 'lsp',
    userId,
    serverId,
    session,
    owner: `editor:${++editorCounter}`,
  };
}

interface SocketLike {
  data: LspSocketData;
  send(data: string): void;
}

export const lspWebSocketHandlers = {
  open(ws: SocketLike): void {
    const session = ws.data.session;
    if (!session) return;
    ws.data.sink = { send: (message) => ws.send(JSON.stringify(message)) };
    session.attachEditor(ws.data.sink);
    void session.ensureStarted().catch((error: unknown) => {
      if (isUnavailable(error)) return;
      ws.send(
        JSON.stringify({
          jsonrpc: '2.0',
          method: 'window/showMessage',
          params: {
            type: 1,
            message: `Language server failed: ${error instanceof Error ? error.message : String(error)}`,
          },
        }),
      );
    });
  },

  async message(ws: SocketLike, raw: string | Buffer): Promise<void> {
    const session = ws.data.session;
    if (!session) return;
    let message: JsonRpcMessage;
    try {
      message = JSON.parse(typeof raw === 'string' ? raw : raw.toString('utf8')) as JsonRpcMessage;
    } catch (error) {
      ignoreCaughtError(
        'message in websocket',
        error,
        'malformed or absent input is an expected validation outcome',
      );
      return;
    }
    // Responses to host->editor requests (workspace/applyEdit).
    if (!message.method && session.handleEditorResponse(message)) return;
    const reply = (result: unknown) =>
      ws.send(JSON.stringify({ jsonrpc: '2.0', id: message.id, result }));
    const replyError = (error: unknown) =>
      ws.send(
        JSON.stringify({
          jsonrpc: '2.0',
          id: message.id,
          error: {
            code: -32603,
            message: error instanceof Error ? error.message : 'LSP request failed',
          },
        }),
      );
    try {
      switch (message.method) {
        case 'initialize':
          try {
            await session.ensureStarted();
          } catch (error) {
            if (!isUnavailable(error)) throw error;
            reply({ capabilities: {} });
            return;
          }
          reply(session.initializeResult);
          return;
        case 'initialized':
        case 'exit':
          return;
        case 'shutdown':
          // One editor closing never stops the shared server.
          reply(null);
          return;
        case 'textDocument/didOpen': {
          const doc = (
            message.params as {
              textDocument: { uri: string; languageId: string; version: number; text: string };
            }
          ).textDocument;
          await session.openDocument(doc.uri, doc.languageId, doc.version, doc.text, ws.data.owner);
          return;
        }
        case 'textDocument/didChange': {
          const params = message.params as {
            textDocument: { uri: string; version: number };
            contentChanges: unknown[];
          };
          session.changeDocument(
            params.textDocument.uri,
            params.textDocument.version,
            params.contentChanges,
            ws.data.owner,
          );
          return;
        }
        case 'textDocument/didClose': {
          const params = message.params as { textDocument: { uri: string } };
          session.closeDocument(params.textDocument.uri, ws.data.owner);
          return;
        }
        case 'textDocument/didSave':
        case 'workspace/didChangeConfiguration':
        case 'workspace/didChangeWatchedFiles':
          return;
        default:
          break;
      }
      if (message.id !== undefined && message.method) {
        // Requests for documents this server does not own (Monaco
        // providers fire for every model) answer empty, not error.
        // Diagnostic pulls answer an unchanged report, never null:
        // Monaco dereferences report.kind unguarded and logs
        // "Error requesting diagnostics" per model on null.
        const params = message.params as
          | { textDocument?: { uri?: string }; previousResultId?: unknown }
          | undefined;
        const uri = params?.textDocument?.uri;
        if (uri && !session.documentFor(uri)) {
          reply(normalizeDiagnosticResult(message.method, null, params?.previousResultId));
          return;
        }
        reply(
          normalizeDiagnosticResult(
            message.method,
            await session.request(message.method, message.params),
            params?.previousResultId,
          ),
        );
        return;
      }
      if (message.method) {
        // Other notifications (cancel etc.) forward best-effort.
        await session.ensureStarted().catch(() => undefined);
      }
    } catch (error) {
      if (message.id !== undefined) {
        // Diagnostic pulls degrade to an unchanged report on any
        // failure (unavailable server, capability mismatch): an
        // error or null answer is a console error in Monaco, and
        // push diagnostics remain the fallback.
        if (
          isUnavailable(error) ||
          message.method === 'textDocument/diagnostic' ||
          message.method === 'workspace/diagnostic'
        ) {
          const params = message.params as { previousResultId?: unknown } | undefined;
          reply(normalizeDiagnosticResult(message.method ?? '', null, params?.previousResultId));
        } else replyError(error);
      }
    }
  },

  close(ws: SocketLike): void {
    const session = ws.data.session;
    if (!session) return;
    if (ws.data.sink) session.detachEditor(ws.data.sink, ws.data.owner);
  },
};

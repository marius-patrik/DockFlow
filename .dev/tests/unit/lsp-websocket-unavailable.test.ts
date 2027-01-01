import { describe, expect, test } from 'bun:test';
import { lspWebSocketHandlers } from '@dockflow/server/lsp/websocket';

function fakeSocket(error = new Error('No YAML server available')) {
  const sent: string[] = [];
  const session = {
    attachEditor: () => undefined,
    detachEditor: () => undefined,
    ensureStarted: async () => {
      throw error;
    },
    handleEditorResponse: () => false,
    documentFor: () => ({ uri: 'file:///x/settings.yaml' }),
    request: async () => {
      throw error;
    },
  };
  return {
    sent,
    ws: {
      data: { kind: 'lsp', userId: 'u', serverId: 'yaml', session, owner: 'editor:1' },
      send: (data: string) => sent.push(data),
    } as never,
  };
}

describe('LSP websocket unavailable server', () => {
  test('initialize answers empty capabilities instead of erroring Monaco', async () => {
    const { sent, ws } = fakeSocket();
    lspWebSocketHandlers.open(ws);
    await lspWebSocketHandlers.message(
      ws,
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    );
    const messages = sent.map((entry) => JSON.parse(entry) as Record<string, unknown>);
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 1, result: { capabilities: {} } }]);
  });

  test('requests answer null, no showMessage error', async () => {
    const { sent, ws } = fakeSocket();
    await lspWebSocketHandlers.message(
      ws,
      JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/hover',
        params: { textDocument: { uri: 'file:///x/settings.yaml' } },
      }),
    );
    expect(sent.map((entry) => JSON.parse(entry))).toEqual([
      { jsonrpc: '2.0', id: 2, result: null },
    ]);
  });

  test('server process exited during initialize answers empty capabilities', async () => {
    const { sent, ws } = fakeSocket(new Error('rust-analyzer server exited (1)'));
    lspWebSocketHandlers.open(ws);
    await lspWebSocketHandlers.message(
      ws,
      JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'initialize', params: {} }),
    );
    await lspWebSocketHandlers.message(
      ws,
      JSON.stringify({
        jsonrpc: '2.0',
        id: 2,
        method: 'textDocument/hover',
        params: { textDocument: { uri: 'file:///x/settings.yaml' } },
      }),
    );
    expect(sent.map((entry) => JSON.parse(entry))).toEqual([
      { jsonrpc: '2.0', id: 1, result: { capabilities: {} } },
      { jsonrpc: '2.0', id: 2, result: null },
    ]);
  });
});

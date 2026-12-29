import { describe, expect, test } from 'bun:test';
import { lspWebSocketHandlers } from '@dockflow/server/lsp/websocket';

function fakeSocket() {
  const sent: string[] = [];
  const session = {
    attachEditor: () => undefined,
    detachEditor: () => undefined,
    ensureStarted: async () => {
      throw new Error('No YAML server available');
    },
    handleEditorResponse: () => false,
    documentFor: () => undefined,
    request: async () => {
      throw new Error('No YAML server available');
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
    // documentFor undefined -> empty reply before request; either way null, no error
    expect(sent.map((entry) => JSON.parse(entry))).toEqual([
      { jsonrpc: '2.0', id: 2, result: null },
    ]);
  });
});

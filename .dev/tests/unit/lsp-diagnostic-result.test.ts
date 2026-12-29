import { describe, expect, test } from 'bun:test';
import { normalizeDiagnosticResult } from '@dockflow/server/lsp/normalize-diagnostic-result';
import { lspWebSocketHandlers } from '@dockflow/server/lsp/websocket';

/**
 * Monaco's ModelDiagnosticProvider dereferences report.kind unguarded;
 * a null diagnostic result (unowned model, unavailable server, server
 * answering null) logged "Error requesting diagnostics: Cannot read
 * properties of null (reading 'kind')" once per open model.
 */

function fakeSocket(session: Record<string, unknown>) {
  const sent: string[] = [];
  return {
    sent,
    ws: {
      data: { kind: 'lsp', userId: 'u', serverId: 'typescript', session, owner: 'editor:1' },
      send: (data: string) => sent.push(data),
    } as never,
  };
}

function baseSession(overrides: Record<string, unknown>) {
  return {
    attachEditor: () => undefined,
    detachEditor: () => undefined,
    ensureStarted: async () => undefined,
    handleEditorResponse: () => false,
    documentFor: () => ({ uri: 'file:///x/a.ts' }),
    request: async () => null,
    ...overrides,
  };
}

async function pullDiagnostics(session: Record<string, unknown>, params: unknown) {
  const { sent, ws } = fakeSocket(session);
  await lspWebSocketHandlers.message(
    ws,
    JSON.stringify({ jsonrpc: '2.0', id: 7, method: 'textDocument/diagnostic', params }),
  );
  return sent.map((entry) => JSON.parse(entry) as Record<string, unknown>);
}

describe('normalizeDiagnosticResult', () => {
  test('null report becomes unchanged, echoing the previous result id', () => {
    expect(normalizeDiagnosticResult('textDocument/diagnostic', null, 'r1')).toEqual({
      kind: 'unchanged',
      resultId: 'r1',
    });
    expect(normalizeDiagnosticResult('textDocument/diagnostic', undefined)).toEqual({
      kind: 'unchanged',
    });
    expect(normalizeDiagnosticResult('textDocument/diagnostic', { nope: true })).toEqual({
      kind: 'unchanged',
    });
  });

  test('full report keeps items and defaults a missing items array', () => {
    const items = [{ message: 'boom' }];
    expect(normalizeDiagnosticResult('textDocument/diagnostic', { kind: 'full', items })).toEqual({
      kind: 'full',
      items,
    });
    expect(normalizeDiagnosticResult('textDocument/diagnostic', { kind: 'full' })).toEqual({
      kind: 'full',
      items: [],
    });
  });

  test('malformed related reports are dropped, full related items defaulted', () => {
    expect(
      normalizeDiagnosticResult('textDocument/diagnostic', {
        kind: 'full',
        items: [],
        relatedDocuments: {
          'file:///x/b.ts': null,
          'file:///x/c.ts': { kind: 'full' },
          'file:///x/d.ts': { kind: 'unchanged', resultId: 'r2' },
        },
      }),
    ).toEqual({
      kind: 'full',
      items: [],
      relatedDocuments: {
        'file:///x/c.ts': { kind: 'full', items: [] },
        'file:///x/d.ts': { kind: 'unchanged', resultId: 'r2' },
      },
    });
  });

  test('workspace diagnostic null becomes an empty report', () => {
    expect(normalizeDiagnosticResult('workspace/diagnostic', null)).toEqual({ items: [] });
  });

  test('non-diagnostic results pass through, null included', () => {
    expect(normalizeDiagnosticResult('textDocument/hover', null)).toBeNull();
    expect(normalizeDiagnosticResult('textDocument/hover', { contents: 'x' })).toEqual({
      contents: 'x',
    });
  });
});

describe('LSP websocket diagnostic pulls', () => {
  test('unowned document answers unchanged, never null', async () => {
    const messages = await pullDiagnostics(baseSession({ documentFor: () => null }), {
      textDocument: { uri: 'file:///x/style.css' },
      previousResultId: 'r9',
    });
    expect(messages).toEqual([
      { jsonrpc: '2.0', id: 7, result: { kind: 'unchanged', resultId: 'r9' } },
    ]);
  });

  test('server answering null answers unchanged', async () => {
    const messages = await pullDiagnostics(baseSession({}), {
      textDocument: { uri: 'file:///x/a.ts' },
    });
    expect(messages).toEqual([{ jsonrpc: '2.0', id: 7, result: { kind: 'unchanged' } }]);
  });

  test('unavailable or failing server answers unchanged, not an error', async () => {
    for (const message of ['No TypeScript server available', 'method not found']) {
      const messages = await pullDiagnostics(
        baseSession({
          request: async () => {
            throw new Error(message);
          },
        }),
        { textDocument: { uri: 'file:///x/a.ts' } },
      );
      expect(messages).toEqual([{ jsonrpc: '2.0', id: 7, result: { kind: 'unchanged' } }]);
    }
  });

  test('real full report passes through with its items', async () => {
    const items = [{ message: 'boom', severity: 1 }];
    const messages = await pullDiagnostics(
      baseSession({ request: async () => ({ kind: 'full', resultId: 'r3', items }) }),
      { textDocument: { uri: 'file:///x/a.ts' } },
    );
    expect(messages).toEqual([
      { jsonrpc: '2.0', id: 7, result: { kind: 'full', resultId: 'r3', items } },
    ]);
  });
});

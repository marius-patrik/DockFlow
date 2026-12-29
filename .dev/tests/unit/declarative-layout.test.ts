import { describe, expect, test } from 'bun:test';
import { collectLayoutDiagnostics } from '../../../packages/client/src/lib/declarative-layout/collect-layout-diagnostics';
import { layoutDocumentFromShellLayout } from '../../../packages/client/src/lib/declarative-layout/layout-document-from-shell-layout';
import { parseLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/parse-layout-document';
import { defaultShellLayout, SHELL_ELEMENTS } from '../../../packages/client/src/lib/shell-layout';

describe('declarative layout document (row 134 slice 1)', () => {
  test('parses a tree, preserves unknown keys and elements', () => {
    const doc = parseLayoutDocument({
      kind: 'layout',
      version: 1,
      label: 'Test',
      futureTop: { x: 1 },
      root: {
        container: 'column',
        id: 'root',
        children: [
          { element: 'omnibar', id: 'omni', props: { wide: true }, futureProp: 'kept' },
          { element: 'not-a-real-element' },
          { windowArea: true, id: 'window-area' },
        ],
      },
    });
    expect(doc.extra).toEqual({ futureTop: { x: 1 } });
    const root = doc.root;
    if (!('children' in root)) throw new Error('root container');
    const first = root.children[0];
    if (!first || !('element' in first)) throw new Error('element node');
    expect(first.extra).toEqual({ futureProp: 'kept' });
    const diagnostics = collectLayoutDiagnostics(doc, new Set(['omnibar']));
    expect(diagnostics).toEqual([
      { kind: 'unknown-element', path: '$.root.children[1]', detail: 'not-a-real-element' },
    ]);
  });

  test('fail-closed on malformed documents, naming the path', () => {
    expect(() => parseLayoutDocument({ kind: 'layout', version: 2, root: {} })).toThrow(
      '$.version',
    );
    expect(() =>
      parseLayoutDocument({
        kind: 'layout',
        version: 1,
        root: { container: 'diagonal', children: [] },
      }),
    ).toThrow('$.root.container');
    expect(() =>
      parseLayoutDocument({
        kind: 'layout',
        version: 1,
        root: { element: 'x', container: 'row', children: [] },
      }),
    ).toThrow('exactly one');
    expect(() =>
      parseLayoutDocument({
        kind: 'layout',
        version: 1,
        root: { element: 'x', size: { grow: -1 } },
      }),
    ).toThrow('$.root.size.grow');
  });

  test('duplicate ids and missing window-area are diagnostics', () => {
    const doc = parseLayoutDocument({
      kind: 'layout',
      version: 1,
      root: {
        container: 'row',
        children: [
          { element: 'a', id: 'same' },
          { element: 'a', id: 'same' },
        ],
      },
    });
    expect(collectLayoutDiagnostics(doc, new Set(['a'])).map((d) => d.kind)).toEqual([
      'duplicate-id',
      'missing-window-area',
    ]);
  });

  test('v8 shell config seeds a tree; hidden regions detach losslessly', () => {
    const config = defaultShellLayout();
    const doc = layoutDocumentFromShellLayout({ ...config, hiddenRegions: ['statusbar'] });
    // Round-trips through the parser unchanged in structure.
    const parsed = parseLayoutDocument(JSON.parse(JSON.stringify(doc)));
    expect(parsed.detached?.[0]).toMatchObject({ container: 'row', id: 'statusbar' });
    const known = new Set(SHELL_ELEMENTS.map((element) => element.id));
    expect(collectLayoutDiagnostics(parsed, known)).toEqual([]);
    const placed = JSON.stringify(parsed);
    for (const region of ['titlebar', 'sidebar', 'statusbar'] as const) {
      for (const instance of config.regions[region]) {
        expect(placed).toContain(instance.instanceId);
        expect(placed).toContain(instance.elementId);
      }
    }
  });
});

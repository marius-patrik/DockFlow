import { describe, expect, test } from 'bun:test';
import { layoutDocumentFromShellLayout } from '../../../packages/client/src/lib/declarative-layout/layout-document-from-shell-layout';
import { parseLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/parse-layout-document';
import {
  WHOLE_SHELL_ELEMENT_IDS,
  wholeShellLayoutDocument,
} from '../../../packages/client/src/lib/declarative-layout/whole-shell-layout-document';
import { defaultShellLayout, SHELL_ELEMENTS } from '../../../packages/client/src/lib/shell-layout';
import { collectLayoutDiagnostics } from '../../../plugins/layout/functions/declarative-layout/collect-layout-diagnostics';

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

describe('whole-shell declarative tree (slice 2)', () => {
  const known = () => new Set([...SHELL_ELEMENTS.map((e) => e.id), ...WHOLE_SHELL_ELEMENT_IDS]);
  const ids = (doc: unknown) => JSON.stringify(doc);

  test('default seeds: sidebar split, secondary areas, overlays, inset bars', () => {
    const doc = wholeShellLayoutDocument(defaultShellLayout(), {
      sidebarPosition: 'right',
      sidebarWidth: 300,
      secondarySidebarSide: 'left',
      secondaryPanelLocation: 'bottom',
      pinnedPlacement: 'sidebar',
      tabBarPosition: 'top',
    });
    const parsed = parseLayoutDocument(JSON.parse(JSON.stringify(doc)));
    expect(collectLayoutDiagnostics(parsed, known())).toEqual([]);
    const text = ids(parsed);
    for (const id of [
      'main-split',
      'window-split',
      'secondary-sidebar',
      'secondary-panel',
      'overlay-layer',
      'notifications',
      'dialog-host',
      'coach-marks',
      'centre-column',
    ])
      expect(text).toContain(`"id":"${id}"`);
    expect(text).toContain('"basis":"300px"');
    expect(parsed.settings).toMatchObject({
      'appearance.sidebarPosition': 'right',
      'appearance.sidebarWidth': 300,
    });
    // Sidebar (right) is the last main-split pane; secondary sidebar
    // first; the (empty) activity bar pane stays in the tree as an
    // edit-mode drop target (#1897).
    const root = parsed.root as { children: { children: unknown[] }[] };
    const shell = root.children[0]!;
    const main = shell.children.find(
      (n): n is { id: string; panes: { node: { id?: string } }[] } =>
        typeof n === 'object' && n !== null && (n as { id?: string }).id === 'main-split',
    )!;
    expect(main.panes.map((p) => p.node.id)).toEqual([
      'secondary-sidebar',
      'activitybar',
      'centre-column',
      'sidebar',
    ]);
  });

  test('full-width bars span the shell; activity bar and dock are nodes', () => {
    const doc = wholeShellLayoutDocument(defaultShellLayout(), {
      sidebarPosition: 'left',
      titlebarPlacement: 'full',
      statusbarPlacement: 'full',
      pinnedPlacement: 'activity-bar-bottom',
      omnibarLocation: 'floating',
      secondarySidebarEnabled: false,
      secondaryPanelEnabled: false,
    });
    const parsed = parseLayoutDocument(JSON.parse(JSON.stringify(doc)));
    expect(collectLayoutDiagnostics(parsed, known())).toEqual([]);
    const root = parsed.root as { children: { id: string; children: { id?: string }[] }[] };
    expect(root.children[0]!.children.map((n) => n.id)).toEqual([
      'titlebar',
      'toolbar',
      'main-split',
      'activity-bar',
      'statusbar',
    ]);
    expect(ids(parsed)).toContain('"id":"omnibar-floating"');
  });

  test('hidden sidebar and hidden pinned detach losslessly', () => {
    const config = defaultShellLayout();
    const doc = wholeShellLayoutDocument(config, {
      sidebarVisible: false,
      pinnedPlacement: 'hidden',
    });
    const parsed = parseLayoutDocument(JSON.parse(JSON.stringify(doc)));
    expect(collectLayoutDiagnostics(parsed, known())).toEqual([]);
    const detachedIds = (parsed.detached ?? []).map((n) => n.id);
    expect(detachedIds).toContain('sidebar');
    expect(detachedIds).toContain('pinned-list');
    for (const instance of config.regions.sidebar)
      expect(ids(parsed.detached)).toContain(instance.instanceId);
  });

  test('activity bar seed records its window/content edge losslessly', () => {
    const doc = wholeShellLayoutDocument(defaultShellLayout(), {
      sidebarPosition: 'right',
      pinnedPlacement: 'activity-bar',
      activityBarSide: 'right',
    });
    const parsed = parseLayoutDocument(JSON.parse(JSON.stringify(doc)));
    expect(collectLayoutDiagnostics(parsed, known())).toEqual([]);
    expect(parsed.settings).toMatchObject({ 'general.activityBarSide': 'right' });
    expect(ids(parsed)).toContain('"activityBarSide":"right"');
  });

  test('floating dock joins overlay with its configured edge', () => {
    const doc = wholeShellLayoutDocument(defaultShellLayout(), {
      pinnedPlacement: 'dock-floating',
      pinnedDockPosition: 'left',
    });
    expect(ids(doc)).toContain('"id":"floating-dock"');
    expect(ids(doc)).toContain('"dockPosition":"left"');
  });
});

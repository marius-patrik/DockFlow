import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import { DeclarativeShell } from '../../../packages/client/src/components/declarative-layout/DeclarativeShell';
import { parseLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/parse-layout-document';
import { wholeShellLayoutDocument } from '../../../packages/client/src/lib/declarative-layout/whole-shell-layout-document';
import { addShellBar, defaultShellLayout } from '../../../packages/client/src/lib/shell-layout';
import { resolveDeclarativeShell } from '../../../packages/lib/src/declarative-layout/resolve-declarative-shell';
import { shellSurfaceTokens } from '../../../packages/lib/src/declarative-layout/shell-surface-tokens';

const derived = (seeds = {}) => wholeShellLayoutDocument(defaultShellLayout(), seeds);
const storedJson = (seeds = {}) => JSON.parse(JSON.stringify(derived(seeds))) as unknown;

describe('declarative shell resolution (PLAN 27 slice 3)', () => {
  test('auto renders the stored tree when placement matches, derived when it diverges', () => {
    const seeds = { sidebarPosition: 'left', titlebarPlacement: 'full' };
    const match = resolveDeclarativeShell({
      mode: 'auto',
      stored: storedJson(seeds),
      derived: derived(seeds),
    });
    expect(match.source).toBe('stored-tree');
    const diverged = resolveDeclarativeShell({
      mode: 'auto',
      stored: storedJson(seeds),
      derived: derived({ ...seeds, sidebarPosition: 'right' }),
    });
    expect(diverged.source).toBe('derived-tree');
    expect(diverged.reason).toContain('diverged');
  });

  test('tree mode lets the stored tree win; legacy renders no tree', () => {
    const tree = resolveDeclarativeShell({
      mode: 'tree',
      stored: storedJson({ sidebarPosition: 'left' }),
      derived: derived({ sidebarPosition: 'right' }),
    });
    expect(tree.source).toBe('stored-tree');
    const legacy = resolveDeclarativeShell({
      mode: 'legacy',
      stored: storedJson(),
      derived: derived(),
    });
    expect(legacy).toMatchObject({ source: 'legacy', document: null });
  });

  test('absent, malformed and window-less stored trees fall back to derived', () => {
    for (const stored of [
      null,
      undefined,
      { kind: 'layout', version: 1, root: { element: 'omnibar', id: 'only' } },
      { kind: 'nope' },
      'junk',
    ]) {
      const resolved = resolveDeclarativeShell({ mode: 'tree', stored, derived: derived() });
      expect(resolved.source).toBe('derived-tree');
      expect(resolved.document).not.toBeNull();
    }
  });

  test('surface tokens capture placement: inset vs full bars, sidebar side, dock', () => {
    const inset = shellSurfaceTokens(
      derived({ sidebarPosition: 'right', titlebarPlacement: 'inset' }).root,
    );
    expect(inset).toContain('titlebar@centre-column');
    expect(inset.indexOf('sidebar@main-split')).toBeGreaterThan(
      inset.indexOf('window@window-split'),
    );
    const full = shellSurfaceTokens(
      derived({
        sidebarPosition: 'left',
        titlebarPlacement: 'full',
        statusbarPlacement: 'full',
        pinnedPlacement: 'dock-floating',
        omnibarLocation: 'floating',
      }).root,
    );
    expect(full).toContain('titlebar@shell');
    expect(full).toContain('statusbar@shell');
    expect(full).toContain('pinned:dock-floating@overlay-layer');
    expect(full).toContain('omnibar-floating@overlay-layer');
    expect(full.indexOf('sidebar@main-split')).toBeLessThan(full.indexOf('window@window-split'));
    // Legacy seed spelling resolves to the same canonical token.
    expect(shellSurfaceTokens(derived({ pinnedPlacement: 'floating-dock' }).root)).toContain(
      'pinned:dock-floating@overlay-layer',
    );
  });
});

describe('DeclarativeShell renderer (PLAN 27 slice 3)', () => {
  const surfaces = {
    titlebar: createElement('span', null, 'TITLEBAR'),
    sidebar: createElement('span', null, 'SIDEBAR'),
    statusbar: createElement('span', null, 'STATUSBAR'),
    main: createElement('span', null, 'MAIN'),
    pinnedTop: createElement('span', null, 'PINNED-TOP'),
    pinned: createElement('span', null, 'PINNED'),
  };
  const render = (document = derived(), chromeHidden = false) =>
    renderToString(
      createElement(DeclarativeShell, {
        document,
        surfaces,
        chromeHidden,
        renderGenericElement: (node) => createElement('span', null, `EL:${node.element}`),
      }),
    );

  test('renders each surface once, in tree order, markers empty', () => {
    const html = render(
      derived({
        sidebarPosition: 'left',
        titlebarPlacement: 'full',
        statusbarPlacement: 'full',
        pinnedPlacement: 'activity-bar-bottom',
      }),
    );
    for (const label of ['TITLEBAR', 'SIDEBAR', 'MAIN', 'PINNED', 'STATUSBAR']) {
      expect(html.split(label)).toHaveLength(2);
    }
    expect(html.indexOf('TITLEBAR')).toBeLessThan(html.indexOf('SIDEBAR'));
    expect(html.indexOf('SIDEBAR')).toBeLessThan(html.indexOf('MAIN'));
    expect(html.indexOf('MAIN')).toBeLessThan(html.indexOf('PINNED'));
    expect(html.indexOf('PINNED')).toBeLessThan(html.indexOf('STATUSBAR'));
    expect(html).toContain('data-layout-node="root"');
    expect(html).toContain('data-layout-surface="main"');
  });

  test('activity-bar pane claims the sidebar surface; sidebar node does not double it', () => {
    const html = render(derived({ sidebarPosition: 'left', pinnedPlacement: 'activity-bar' }));
    expect(html.split('SIDEBAR')).toHaveLength(2);
    expect(
      ['TITLEBAR', 'SIDEBAR', 'MAIN', 'PINNED', 'STATUSBAR'].filter((label) =>
        html.includes(label),
      ),
    ).toEqual(['TITLEBAR', 'SIDEBAR', 'MAIN', 'STATUSBAR']);
  });

  test('active user bar missing from stored tree diverges to derived (#1897)', () => {
    const config = addShellBar(defaultShellLayout(), 'top');
    config.regions['bar-1'] = [
      {
        instanceId: 'clock@bar-1',
        elementId: 'clock',
        flexGrow: 0,
        flexShrink: 1,
        flexBasis: 'auto',
        align: 'auto',
      },
    ];
    const resolved = resolveDeclarativeShell({
      mode: 'auto',
      stored: storedJson(),
      derived: wholeShellLayoutDocument(config),
      barContainerIds: ['toolbar', 'activitybar', 'bar-1'],
    });
    expect(resolved.source).toBe('derived-tree');
    // Without the active-bar parity input the same pair matches, so
    // shipped profile trees keep rendering when no bar is active.
    const inactive = resolveDeclarativeShell({
      mode: 'auto',
      stored: storedJson(),
      derived: derived(),
    });
    expect(inactive.source).toBe('stored-tree');
  });

  test('bar containers claim their bar surface once, never generic children', () => {
    const html = renderToString(
      createElement(DeclarativeShell, {
        document: derived(),
        surfaces,
        isShellBar: (id: string) => ['toolbar', 'activitybar'].includes(id),
        renderShellBar: (id: string) => createElement('span', null, `BAR:${id}`),
        renderGenericElement: (node) => createElement('span', null, `EL:${node.element}`),
      }),
    );
    expect(html.split('BAR:toolbar')).toHaveLength(2);
    expect(html.split('BAR:activitybar')).toHaveLength(2);
    // The global toolbar renders through its bar surface only.
    expect(html.split('EL:toolbar-actions')).toHaveLength(1);
  });

  test('zen collapses chrome, window area remains', () => {
    const html = render(derived(), true);
    expect(
      ['TITLEBAR', 'SIDEBAR', 'MAIN', 'PINNED', 'STATUSBAR'].filter((label) =>
        html.includes(label),
      ),
    ).toEqual(['MAIN']);
  });

  test('generic elements render through the registry; panels are labelled', () => {
    const document = parseLayoutDocument({
      kind: 'layout',
      version: 1,
      root: {
        container: 'column',
        id: 'root',
        children: [
          { element: 'clock', id: 'clock' },
          { element: 'panel:terminal', id: 'term' },
          { windowArea: true, id: 'window-area' },
        ],
      },
    });
    const html = render(document);
    expect(html).toContain('EL:clock');
    expect(html).toContain('data-layout-panel-element="terminal"');
    expect(html).toContain('MAIN');
  });

  test('overlay wrappers never shield the shell; overlay elements stay clickable', () => {
    const document = parseLayoutDocument({
      kind: 'layout',
      version: 1,
      root: {
        container: 'stack',
        id: 'root',
        children: [
          { element: 'clock', id: 'shell-clock' },
          {
            container: 'overlay',
            id: 'overlay-layer',
            children: [
              { element: 'notifications', id: 'notifications' },
              { element: 'clock', id: 'clock' },
            ],
          },
        ],
      },
    });
    const html = render(document);
    // Marker wrappers are full-size and empty: pointer-events-none, or
    // the topmost one intercepts every click meant for the shell. The
    // exact wrapper class sequence: only the shell stack layer and
    // the clickable elements keep pointer events; the overlay stack
    // wrapper and its marker wrappers are pointer-events-none.
    expect([...html.matchAll(/class="([^"]*)"/g)].map((match) => match[1])).toEqual([
      'relative min-h-0 min-w-0 flex-1 w-full ',
      'relative min-h-0 min-w-0 ',
      'pointer-events-auto relative flex min-w-0 items-center',
      'relative min-h-0 min-w-0 pointer-events-none',
      'relative min-h-0 min-w-0 flex-1 h-full pointer-events-none',
      'relative min-h-0 min-w-0 pointer-events-none',
      'relative min-h-0 min-w-0 pointer-events-none',
      'pointer-events-auto relative flex min-w-0 items-center',
    ]);
    expect(html).toContain('pointer-events-auto relative flex min-w-0 items-center');
    expect(html).toContain('EL:clock');
  });
});

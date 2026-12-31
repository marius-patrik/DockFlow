import { describe, expect, test } from 'bun:test';
import { ctxAttrs } from '@/lib/ctx-attrs';
import { resolveContextTarget } from '@/lib/resolve-context-target';

/** Minimal element stub: closest() matches exact selector strings. */
class El {
  dataset: Record<string, string> = {};
  attributes: { name: string; value: string }[] = [];
  textContent = '';
  constructor(
    private matches: string[],
    private parent: El | null = null,
    dataset: Record<string, string> = {},
    attrs: Record<string, string> = {},
  ) {
    this.dataset = dataset;
    this.attributes = Object.entries(attrs).map(([name, value]) => ({ name, value }));
  }
  closest(selector: string): El | null {
    if (this.matches.includes(selector)) return this;
    return this.parent?.closest(selector) ?? null;
  }
  querySelector(): El | null {
    return null;
  }
}

const asEl = (el: El) => el as unknown as HTMLElement;

describe('context target panel scope', () => {
  test('sidebar file row does not inherit the active panel', () => {
    const sidebar = new El(['[data-shell-region]'], null, { shellRegion: 'sidebar' });
    const row = new El(
      ['[data-ctx-type]'],
      sidebar,
      { ctxType: 'file' },
      { 'data-ctx-type': 'file', 'data-ctx-path': 'a.ts', 'data-ctx-label': 'a.ts' },
    );
    const target = resolveContextTarget(asEl(row));
    expect(target.type).toBe('file');
    expect(target.panelId).toBeUndefined();
    expect(target.inPanelContent).toBe(false);
  });

  test('panel content resolves its own panel, not the active one', () => {
    const panel = new El(['[data-panel-id]'], null, { panelId: 'diagram' });
    const canvas = new El([], panel);
    const target = resolveContextTarget(asEl(canvas));
    expect(target.panelId).toBe('diagram');
    expect(target.inPanelContent).toBe(true);
  });

  test('declared target inside a panel inherits that panel', () => {
    const panel = new El(['[data-panel-id]'], null, { panelId: 'files' });
    const row = new El(
      ['[data-ctx-type]'],
      panel,
      { ctxType: 'file' },
      { 'data-ctx-type': 'file', 'data-ctx-path': 'b.ts' },
    );
    const target = resolveContextTarget(asEl(row));
    expect(target.panelId).toBe('files');
    expect(target.inPanelContent).toBe(true);
  });

  test('pinned-app icon naming a panel is not panel content', () => {
    const sidebar = new El(['[data-shell-region]'], null, { shellRegion: 'sidebar' });
    const icon = new El(
      ['[data-ctx-type]'],
      sidebar,
      { ctxType: 'pinned-app' },
      { 'data-ctx-type': 'pinned-app', 'data-ctx-panel-id': 'diagram' },
    );
    const target = resolveContextTarget(asEl(icon));
    expect(target.panelId).toBe('diagram');
    expect(target.inPanelContent).toBe(false);
  });

  test('shell chrome has no panel scope', () => {
    const bar = new El(['[data-shell-region]'], null, { shellRegion: 'titlebar' });
    const target = resolveContextTarget(asEl(bar));
    expect(target.type).toBe('chrome');
    expect(target.panelId).toBeUndefined();
    expect(target.inPanelContent).toBe(false);
  });
});

describe('ctxAttrs attribute names', () => {
  test('camelCase payload keys become lowercase kebab-case data attributes', () => {
    const attrs = ctxAttrs('kicad-symbol', { label: 'Device:R', libId: 'Device:R' });
    expect(attrs).toEqual({
      'data-ctx-type': 'kicad-symbol',
      'data-ctx-label': 'Device:R',
      'data-ctx-lib-id': 'Device:R',
    });
    for (const name of Object.keys(attrs)) expect(name).toBe(name.toLowerCase());
  });

  test('already kebab-case keys and undefined values pass through unchanged', () => {
    expect(ctxAttrs('pinned-app', { 'panel-id': 'diagram', label: undefined })).toEqual({
      'data-ctx-type': 'pinned-app',
      'data-ctx-panel-id': 'diagram',
    });
  });
});

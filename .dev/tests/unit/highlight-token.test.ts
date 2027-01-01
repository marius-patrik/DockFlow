import { describe, expect, test } from 'bun:test';
import { THEME_VARIABLES } from '@/lib/theme-registry';

/**
 * One highlight token (PLAN row 2): the sets below are DERIVED from
 * the registry by name shape, so a new surface-specific active
 * background/foreground/hover variable cannot slip past a hand list
 * (the previous list missed --segmented-active-foreground and every
 * hover variable). Each derived variable either chains to the one
 * highlight token in both modes or is a named exception with its
 * exact value pinned — a new exception fails until it is justified
 * here, and a stale exception fails too.
 */
const HOVER_MIX = 'color-mix(in oklch, var(--highlight-color) 10%, transparent)';

const EXCEPTIONS: Record<string, string> = {
  // Input option chips paint a stronger tint than list selection.
  '--input-option-active-background':
    'color-mix(in oklch, var(--highlight-color) 25%, transparent)',
  // Panel title follows the tab foreground chain, which itself
  // chains to --highlight-foreground (asserted below).
  '--panel-title-active-foreground': 'var(--tab-active-foreground)',
  // Breadcrumb current segment is text emphasis, not a filled surface.
  '--breadcrumb-active-foreground': 'var(--foreground)',
  // Button hover is the primary-action hover, not selection hover.
  '--button-hover-background': 'color-mix(in oklch, var(--primary) 80%, transparent)',
  '--activitybar-start-hover-background': 'var(--activitybar-hover-background)',
  '--panel-sidebar-handle-hover-background': 'var(--ring)',
  '--dock-button-hover-background': 'var(--accent)',
  '--setup-row-hover-background': 'var(--accent)',
  '--breadcrumb-hover-background': 'var(--accent)',
  '--menubar-item-hover-background': 'var(--muted)',
  '--window-control-button-hover-background': 'transparent',
  '--window-control-close-hover-background': 'transparent',
  '--window-control-minimize-hover-background': 'var(--window-control-button-hover-background)',
  '--window-control-maximize-hover-background': 'var(--window-control-button-hover-background)',
  '--group-control-close-hover-background': 'var(--destructive)',
  // VS Code colour-key surfaces (chat/notebook/settings) carry their
  // own Dark Modern defaults, not the shell selection hover.
  '--chat-request-bubble-hover-background': 'var(--selection-background)',
  '--notebook-cell-hover-background': 'transparent',
  '--notebook-cell-statusbar-item-hover-background': 'var(--accent)',
  '--notebook-scrollbar-slider-hover-background': 'var(--scrollbar-thumb-hover)',
  '--settings-row-hover-background': 'color-mix(in srgb, var(--accent) 30%, transparent)',
};

function derived(suffix: string): { name: string; dark: string; light: string }[] {
  return THEME_VARIABLES.filter((v) => v.name.endsWith(suffix));
}

function expectChains(
  variables: { name: string; dark: string; light: string }[],
  token: string,
): void {
  for (const variable of variables) {
    const expected = EXCEPTIONS[variable.name] ?? token;
    expect({ name: variable.name, dark: variable.dark, light: variable.light }).toEqual({
      name: variable.name,
      dark: expected,
      light: expected,
    });
  }
}

describe('highlight token', () => {
  test('every derived active/selection/focus background chains to --highlight-fill', () => {
    const backgrounds = [
      ...derived('-active-background'),
      ...derived('-selection-background'),
      ...derived('-focus-background'),
    ].filter(
      (v) =>
        // Text-selection and editor paints are not selected surfaces:
        // --selection-background/--editor-*/--diff-* have their own
        // tokens; inactive selection is the 10% hover-strength mix.
        !v.name.startsWith('--editor-') &&
        !v.name.startsWith('--diff-') &&
        // Peek-view result paint and scrollbar thumbs are editor
        // paints with VS Code colour-key defaults, not surfaces.
        !v.name.startsWith('--peek-view-') &&
        !v.name.startsWith('--notebook-scrollbar-') &&
        v.name !== '--selection-background' &&
        !v.name.includes('-inactive-'),
    );
    expect(backgrounds.map((v) => v.name).sort()).toEqual([
      '--activitybar-active-background',
      '--group-control-active-background',
      '--input-option-active-background',
      '--list-active-selection-background',
      '--list-focus-background',
      '--menu-selection-background',
      '--panel-menu-active-background',
      '--quick-input-list-focus-background',
      '--segmented-active-background',
      '--statusbar-item-active-background',
      '--tab-active-background',
      '--tab-pill-active-background',
    ]);
    expectChains(backgrounds, 'var(--highlight-fill)');
  });

  test('every derived active/selection foreground chains to --highlight-foreground', () => {
    const foregrounds = [
      ...derived('-active-foreground'),
      ...derived('-selection-foreground'),
    ].filter(
      (v) =>
        !v.name.includes('-inactive-') &&
        // Peek-view paint and link text are not selected surfaces.
        !v.name.startsWith('--peek-view-') &&
        !v.name.startsWith('--text-'),
    );
    expect(foregrounds.map((v) => v.name).sort()).toEqual([
      '--breadcrumb-active-foreground',
      '--list-active-selection-foreground',
      '--panel-menu-active-foreground',
      '--panel-title-active-foreground',
      '--segmented-active-foreground',
      '--tab-active-foreground',
      '--tab-pill-active-foreground',
    ]);
    expectChains(foregrounds, 'var(--highlight-foreground)');
  });

  test('every derived hover background is the 10% highlight mix or a named exception', () => {
    const hovers = derived('-hover-background');
    expect(hovers.map((v) => v.name).sort()).toEqual([
      '--activitybar-hover-background',
      '--activitybar-start-hover-background',
      '--breadcrumb-hover-background',
      '--button-hover-background',
      '--chat-request-bubble-hover-background',
      '--dock-button-hover-background',
      '--group-control-close-hover-background',
      '--group-control-hover-background',
      '--menubar-item-hover-background',
      '--notebook-cell-hover-background',
      '--notebook-cell-statusbar-item-hover-background',
      '--notebook-scrollbar-slider-hover-background',
      '--omnibar-hover-background',
      '--panel-menu-hover-background',
      '--panel-sidebar-handle-hover-background',
      '--settings-row-hover-background',
      '--setup-row-hover-background',
      '--statusbar-item-hover-background',
      '--tab-close-hover-background',
      '--tab-hover-background',
      '--window-control-button-hover-background',
      '--window-control-close-hover-background',
      '--window-control-maximize-hover-background',
      '--window-control-minimize-hover-background',
    ]);
    expectChains(hovers, HOVER_MIX);
  });

  test('exception map has no stale entries', () => {
    const names = new Set(THEME_VARIABLES.map((v) => v.name));
    expect(Object.keys(EXCEPTIONS).filter((name) => !names.has(name))).toEqual([]);
  });
});

describe('everything configurable: highlight/button/shadow', () => {
  test('button and shadow styles are registry variables the editor exposes', () => {
    const names = new Set(THEME_VARIABLES.map((v) => v.name));
    for (const name of [
      '--button-radius',
      '--input-radius',
      '--shadow-xs',
      '--shadow-sm',
      '--shadow-md',
      '--shadow-lg',
      '--scroll-shadow-size',
      '--scroll-shadow-color',
      '--highlight-fill',
      '--highlight-color',
      // The one search-match highlight mechanism (global `mark` rule)
      // is driven by these configurable tokens on every surface.
      '--search-match-background',
      '--search-match-border',
      '--search-match-foreground',
    ]) {
      expect(names.has(name)).toBe(true);
    }
  });
});

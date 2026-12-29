import { describe, expect, test } from 'bun:test';
import { THEME_VARIABLES } from '@/lib/theme-registry';

/** Every active/selected surface defaults to the one highlight token. */
const ACTIVE_BACKGROUNDS = [
  '--list-active-selection-background',
  '--list-focus-background',
  '--menu-selection-background',
  '--quick-input-list-focus-background',
  '--activitybar-active-background',
  '--panel-menu-active-background',
  '--tab-active-background',
  '--tab-pill-active-background',
  '--group-control-active-background',
  '--statusbar-item-active-background',
  '--segmented-active-background',
];

describe('highlight token', () => {
  test('active backgrounds chain to --highlight-fill in both modes', () => {
    const byName = new Map(THEME_VARIABLES.map((v) => [v.name, v]));
    for (const name of ACTIVE_BACKGROUNDS) {
      const variable = byName.get(name);
      expect(variable?.dark).toBe('var(--highlight-fill)');
      expect(variable?.light).toBe('var(--highlight-fill)');
    }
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

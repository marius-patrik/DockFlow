import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Regression pin for #1852: the document status bar (Print layout /
 * Read mode / …) was `flex h-7 flex-wrap` with `size="default"`
 * (min-h-8) buttons, so it wrapped to a second row inside a fixed
 * height and painted over / clipped against the shell status bar
 * below, covering the search field and its Ctrl+K chip.
 *
 * Contract: one token-height row that never wraps; the item strip
 * scrolls horizontally inside min-w-0 with nowrap/shrink-0 items;
 * the zoom group is pinned outside the strip; every dimension comes
 * from the --statusbar-* tokens the shell bar already uses.
 */
const source = readFileSync(
  join(import.meta.dir, '../../../plugins/document/components/document/WysiwygEditorPage.tsx'),
  'utf8',
);
const bar = source.slice(source.indexOf('data-document-statusbar'));

describe('document status bar does not wrap or clip (#1852)', () => {
  test('bar height and type come from the status-bar tokens', () => {
    expect(bar).toContain('h-(--statusbar-height-px)');
    expect(bar).toContain('bg-(--statusbar-background)');
    expect(bar).toContain('border-(--statusbar-border)');
    expect(bar).toContain('text-(length:--statusbar-font-size,0.75rem)');
    expect(bar).toContain('gap-(--statusbar-item-gap)');
  });

  test('bar is a single nowrap row of element-height items', () => {
    // The exact bar class list: token height, shrink-0, centred row.
    expect(bar).toContain(
      'flex h-(--statusbar-height-px) shrink-0 items-center gap-(--statusbar-item-gap)',
    );
    // Every button in the bar is size="none" + the element-height
    // class; none carries a taller fixed size.
    const buttons = bar.match(/<Button/g) ?? [];
    const noneButtons = bar.match(/size="none"/g) ?? [];
    expect(noneButtons.length).toBe(buttons.length);
    expect(buttons.length).toBeGreaterThanOrEqual(8);
  });

  test('item strip scrolls horizontally instead of wrapping', () => {
    expect(bar).toContain('min-w-0 flex-1');
    expect(bar).toContain('overflow-x-auto overflow-y-hidden');
    // Every item is nowrap + shrink-0 at the element height, so a
    // label is never truncated mid-word or clipped vertically.
    const items = bar.match(/h-\(--statusbar-element-height\) shrink-0/g) ?? [];
    expect(items.length).toBeGreaterThanOrEqual(8);
    expect(bar).toContain('whitespace-nowrap');
  });

  test('zoom group is pinned outside the scrolling strip', () => {
    const stripEnd = bar.indexOf('overflow-x-auto');
    const zoom = bar.indexOf('setZoom((v) => clampZoom(v - 10))');
    expect(zoom).toBeGreaterThan(stripEnd);
    expect(bar).toContain('flex shrink-0 items-center gap-(--statusbar-item-gap)');
  });
});

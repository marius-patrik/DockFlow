import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { tsStructure } from '../../scripts/ts-structure';

/**
 * Regression guard for #1852: the document status bar (Print layout /
 * Read mode / …) was a fixed-height wrapping row with taller buttons,
 * so it wrapped inside its height and painted over / clipped against
 * the shell status bar below, covering search and its Ctrl+K chip.
 * Parsed JSX structure (not source snippets): one token-height row
 * that never wraps, the item strip scrolls horizontally inside
 * min-w-0, zoom is pinned outside the strip, and every dimension
 * comes from the --statusbar-* tokens the shell bar already uses.
 */
const usages = tsStructure(
  readFileSync('plugins/document/components/document/WysiwygEditorPage.tsx', 'utf8'),
).jsxUsages;
const barIndex = usages.findIndex((u) => u.includes('data-document-statusbar'));
const bar = usages[barIndex] ?? '';
const strip = usages[barIndex + 1] ?? '';
const barButtons = usages
  .slice(barIndex)
  .filter((u) => u.startsWith('Button ') && u.includes('--statusbar-element-height'));

describe('document status bar does not wrap or clip (#1852)', () => {
  test('bar height, surface and type come from the status-bar tokens', () => {
    expect(barIndex).toBeGreaterThanOrEqual(0);
    for (const token of [
      'h-(--statusbar-height-px)',
      'bg-(--statusbar-background)',
      'border-(--statusbar-border)',
      'text-(length:--statusbar-font-size,0.75rem)',
      'gap-(--statusbar-item-gap)',
      'shrink-0',
    ]) {
      expect(bar).toContain(token);
    }
    expect(bar.includes('flex-wrap')).toBe(false);
    expect(bar.includes('h-7')).toBe(false);
  });

  test('item strip scrolls horizontally inside min-w-0 instead of wrapping', () => {
    expect(strip).toContain('min-w-0 flex-1');
    expect(strip).toContain('overflow-x-auto overflow-y-hidden');
    expect(strip.includes('flex-wrap')).toBe(false);
  });

  test('every bar item is element-height, nowrap and shrink-0', () => {
    // Exact bar item set size: a dropped or duplicated item fails,
    // where a floor would pass both.
    expect(barButtons.length).toBe(7);
    for (const button of barButtons) {
      expect(button).toContain('size="none"');
      expect(button).toContain('h-(--statusbar-element-height) shrink-0');
      expect(button).toContain('whitespace-nowrap');
    }
  });

  test('zoom group is pinned after the scrolling strip', () => {
    const zoomOut = usages.findIndex((u) => u.includes('document.zoomOut'));
    expect(zoomOut).toBeGreaterThan(barIndex + 1);
    expect(usages[zoomOut - 1]).toContain('flex shrink-0 items-center gap-(--statusbar-item-gap)');
  });
});

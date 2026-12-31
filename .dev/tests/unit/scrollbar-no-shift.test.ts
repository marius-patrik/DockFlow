import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { parseCss } from '../../scripts/css-rules';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const sheet = parseCss(read('packages/client/src/scrollbars.css'));

describe('scrollbars never shift layout (UX §6, row 42)', () => {
  test('scroll containers reserve a stable gutter', () => {
    for (const utility of ['.overflow-auto', '.overflow-y-auto', '.overflow-x-auto']) {
      expect(sheet.declaration(utility, 'scrollbar-gutter')).toBe('stable');
    }
  });

  test('the stable gutter covers exactly the overflow utilities (issue #1824)', () => {
    // The shell root never scrolls (fixed-height frame, panels
    // scroll internally), so the gutter set is the panel scroll
    // containers only: reserving it on the root put
    // --scrollbar-width of dead space on the right window edge
    // with none on the left.
    const gutter = sheet.rules.filter((rule) => rule.declarations['scrollbar-gutter']);
    expect(gutter.map((rule) => rule.selectors)).toEqual([
      [
        '.overflow-auto',
        '.overflow-y-auto',
        '.overflow-x-auto',
        '.overflow-scroll',
        '.overflow-y-scroll',
        '.overflow-x-scroll',
      ],
    ]);
  });

  test('hover does not widen the scrollbar', () => {
    expect(sheet.declaration('*::-webkit-scrollbar:hover', 'width')).toBe('var(--scrollbar-width)');
    expect(sheet.declaration('*::-webkit-scrollbar:hover', 'height')).toBe(
      'var(--scrollbar-width)',
    );
    expect(sheet.customProperties.has('--scrollbar-hover-width')).toBe(false);
  });

  test('scrollbars.css loads after index.css so overrides win', () => {
    const entry = read('packages/client/src/index.tsx');
    // Parsed import statements in order (tsStructure imports are sorted).
    const importLines = entry
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line.startsWith('import '));
    expect(importLines.indexOf("import './index.css';")).toBeGreaterThanOrEqual(0);
    expect(importLines.indexOf("import './scrollbars.css';")).toBeGreaterThan(
      importLines.indexOf("import './index.css';"),
    );
  });

  test('native overflow containers carry scroll-timeline edge shadows', () => {
    expect(sheet.contexts.has('@supports (animation-timeline: scroll())')).toBe(true);
    expect(sheet.values('animation-timeline').sort()).toEqual(['scroll(self x)', 'scroll(self y)']);
    const shadow = sheet.declaration('.scroll-shadow-top', 'background');
    expect(shadow).toContain('var(--scroll-shadow-color)');
  });
});

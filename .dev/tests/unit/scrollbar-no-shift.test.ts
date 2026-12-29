import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

describe('scrollbars never shift layout (UX §6, row 42)', () => {
  test('scroll containers reserve a stable gutter', () => {
    const css = read('packages/client/src/scrollbars.css');
    expect(css).toContain('scrollbar-gutter: stable');
    for (const utility of ['.overflow-auto', '.overflow-y-auto', '.overflow-x-auto']) {
      expect(css).toContain(utility);
    }
  });

  test('hover does not widen the scrollbar', () => {
    const css = read('packages/client/src/scrollbars.css');
    expect(css).toMatch(
      /\*::-webkit-scrollbar:hover \{\s*width: var\(--scrollbar-width\);\s*height: var\(--scrollbar-width\);/,
    );
    expect(
      css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .match(/--scrollbar-[\w-]+/g)
        ?.filter((v) => v === '--scrollbar-hover-width'),
    ).toEqual([]);
  });

  test('scrollbars.css loads after index.css so overrides win', () => {
    const entry = read('packages/client/src/index.tsx');
    expect(entry.indexOf("import './scrollbars.css'")).toBeGreaterThan(
      entry.indexOf("import './index.css'"),
    );
  });
  test('native overflow containers carry scroll-timeline edge shadows', () => {
    const css = read('packages/client/src/scrollbars.css');
    expect(css).toContain('@supports (animation-timeline: scroll())');
    expect(css).toContain('animation-timeline: scroll(self y)');
    expect(css).toContain('animation-timeline: scroll(self x)');
    expect(css).toContain('var(--scroll-shadow-color)');
  });
});

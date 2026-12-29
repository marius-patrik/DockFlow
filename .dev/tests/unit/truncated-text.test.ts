import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('truncation + hyphenation (UX §5)', () => {
  test('TruncatedText tooltips only when clipped, via Tip never title=', () => {
    const src = read('packages/client/src/components/TruncatedText.tsx');
    expect(src).toContain('ResizeObserver');
    expect(src).toContain('scrollWidth > el.clientWidth');
    expect(src).toContain('<Tip content={text}');
    expect(src).not.toContain('title={');
    expect(src).toContain("'truncate'");
    expect(src).toContain("'line-clamp-2'");
  });

  test('prose hyphenates, headings balance, css wired in entry', () => {
    const css = read('packages/client/src/text-flow.css');
    expect(css).toContain('hyphens: auto');
    expect(css).toContain('overflow-wrap: break-word');
    expect(css).toContain('text-wrap: balance');
    expect(read('packages/client/src/index.tsx')).toContain("import './text-flow.css';");
  });

  test('adopted on tab labels and MRU switcher rows', () => {
    // Whitespace-tolerant: Biome may wrap the JSX props across lines.
    expect(read('packages/client/src/components/DockviewTab.tsx')).toMatch(
      /<TruncatedText\s+text=\{label\}/,
    );
    // Switcher rows label panels and closed entities through the same
    // TruncatedText (entry-conditional text since recents joined).
    expect(read('packages/client/src/components/MruSwitcher.tsx')).toMatch(
      /<TruncatedText[\s\S]*?text=\{entry\.type === 'panel' \? panelTitle\(id\) : entry\.entity\.label\}/,
    );
  });
});

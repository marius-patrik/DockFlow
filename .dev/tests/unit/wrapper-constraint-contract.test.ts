import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');

/**
 * #1867 foundation: canonical wrappers carry the layout-constraint
 * contract themselves (min-w-0/min-h-0 so they shrink as flex/grid
 * children), and the shared ScrollArea is the same scrollbar system
 * as native containers — one --scrollbar-* token set, not a second
 * hardcoded geometry.
 */
describe('wrapper constraint contract', () => {
  test('ScrollArea root and viewport can shrink on both axes', () => {
    const source = read('packages/client/src/components/ui/scroll-area.tsx');
    expect(source).toContain("cn('relative min-w-0 min-h-0', className)");
    expect(source).toContain('size-full min-w-0 min-h-0 rounded-[inherit]');
  });

  test('ScrollArea scrollbar derives from the canonical --scrollbar-* tokens', () => {
    const source = read('packages/client/src/components/ui/scroll-area.tsx');
    expect(source).toContain('data-horizontal:h-(--scrollbar-width)');
    expect(source).toContain('data-vertical:w-(--scrollbar-width)');
    expect(source).toContain(
      'rounded-(--scrollbar-thumb-radius) bg-(--scrollbar-thumb) hover:bg-(--scrollbar-thumb-hover) active:bg-(--scrollbar-thumb-active)',
    );
    // The tokens it derives from exist in the generated defaults,
    // the same values native scrollbars consume.
    const defaults = read('packages/client/src/theme-defaults.generated.css');
    for (const token of [
      '--scrollbar-width:',
      '--scrollbar-thumb:',
      '--scrollbar-thumb-hover:',
      '--scrollbar-thumb-active:',
      '--scrollbar-thumb-radius:',
    ]) {
      expect(defaults).toContain(token);
    }
  });

  test('Tabs root, list and content carry the shrink contract', () => {
    const source = read('packages/client/src/components/ui/tabs.tsx');
    expect(source).toContain("'group/tabs flex min-w-0 min-h-0 gap-2 data-horizontal:flex-col'");
    expect(source).toContain('w-fit max-w-full min-w-0');
    expect(source).toContain('overflow-x-auto');
    expect(source).toContain('min-w-max flex-1');
    expect(source).toContain("'min-w-0 min-h-0 flex-1 text-sm outline-none'");
  });

  test('SelectValue and item text truncate instead of widening', () => {
    const source = read('packages/lib/src/components/ui/select.tsx');
    expect(source).toContain("'flex min-w-0 flex-1 truncate text-start'");
    expect(source).toContain('className="flex min-w-0 flex-1 gap-2 truncate"');
  });
});

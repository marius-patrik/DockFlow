import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { buttonVariants } from '../../../src/components/ui/button';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('tree/list row density and alignment', () => {
  test('row variant is left-aligned full-width with no button-card chrome size', () => {
    const classes = buttonVariants({ variant: 'row', size: 'none' });
    expect(classes).toContain('justify-start');
    expect(classes).toContain('w-full');
    expect(classes).toContain('text-left');
  });

  test('explorer file and folder rows both use the row system', () => {
    expect(read('src/components/FileTree.tsx')).toContain('variant="row"');
    expect(read('src/components/FileTreeNodes.tsx')).toContain('variant="row"');
    expect(read('src/components/SidebarSection.tsx')).toContain('data-sidebar-section-header');
  });

  test('tree geometry stays configurable via theme tokens and density', () => {
    const css = read('src/index.css');
    expect(css).toContain('height: var(--tree-row-height)');
    expect(css).toContain('justify-content: flex-start');
    expect(read('src/lib/theme-registry/part-02.ts')).toContain("'tree-row-height'");
  });
});

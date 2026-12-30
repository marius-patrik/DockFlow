import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

/**
 * Region padding lives on the chrome wrapper (header/footer/sidebar
 * column), not the inner ShellRegion container. The geometry probe must
 * measure the wrapper or every region inset reads 0 and fails against
 * the 1x --shell-spacing contract (measured live 2026-12-28: 5 fails).
 */
describe('geometry probe measures the padding-owning chrome wrapper', () => {
  test('chrome wrappers carry their exact data-shell-region-chrome set', () => {
    const regions = new Set<string>();
    for (const file of [
      'packages/client/src/components/TitleBar.tsx',
      'packages/client/src/components/AppFooter.tsx',
      'packages/client/src/components/AppSidebar.tsx',
    ]) {
      for (const match of read(file).matchAll(/data-shell-region-chrome="([\w-]+)"/g)) {
        if (match[1]) regions.add(match[1]);
      }
    }
    expect([...regions].sort()).toEqual(['sidebar', 'statusbar', 'titlebar']);
  });

  test('overlay and headless probe prefer the chrome wrapper', () => {
    const offenders: string[] = [];
    for (const file of [
      'packages/client/src/components/GeometryProbeOverlay.tsx',
      '.dev/scripts/geometry-probe-headless-collect-input-in-page.ts',
    ]) {
      if (!read(file).includes('data-shell-region-chrome=')) offenders.push(file);
    }
    expect(offenders).toEqual([]);
  });
});

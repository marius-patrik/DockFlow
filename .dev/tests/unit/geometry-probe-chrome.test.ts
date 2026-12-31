import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { SHELL_BARS } from '../../../packages/client/src/lib/shell-layout';

const read = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

/**
 * Region padding lives on the chrome wrapper (header/footer/sidebar
 * column), not the inner ShellRegion container. The geometry probe must
 * measure the wrapper or every region inset reads 0 and fails against
 * the 1x --shell-spacing contract (measured live 2026-12-28: 5 fails).
 */
describe('geometry probe measures the padding-owning chrome wrapper', () => {
  test('chrome wrappers carry their exact data-shell-region-chrome set', () => {
    // Every bar instance renders through the one ShellBar container,
    // which stamps data-shell-region-chrome with the bar id; the
    // sidebar column stamps its own. The exact set is the canonical
    // bar definition plus any user bar id at runtime.
    const shellBar = read('packages/client/src/components/shell-bar.tsx');
    expect(shellBar.match(/data-shell-region-chrome=\{bar\.id\}/g)).toHaveLength(1);
    const sidebar = read('packages/client/src/components/AppSidebar.tsx');
    expect([...sidebar.matchAll(/data-shell-region-chrome="([\w-]+)"/g)].map((m) => m[1])).toEqual([
      'sidebar',
    ]);
    expect(SHELL_BARS.map((bar) => bar.id).sort()).toEqual([
      'activitybar',
      'sidebar',
      'statusbar',
      'titlebar',
      'toolbar',
    ]);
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

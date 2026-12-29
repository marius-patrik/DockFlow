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
  test('chrome wrappers carry data-shell-region-chrome', () => {
    expect(read('packages/client/src/components/TitleBar.tsx')).toContain(
      'data-shell-region-chrome="titlebar"',
    );
    expect(read('packages/client/src/components/AppFooter.tsx')).toContain(
      'data-shell-region-chrome="statusbar"',
    );
    expect(read('packages/client/src/components/AppSidebar.tsx')).toContain(
      'data-shell-region-chrome="sidebar"',
    );
  });

  test('overlay and headless probe prefer the chrome wrapper', () => {
    expect(read('packages/client/src/components/GeometryProbeOverlay.tsx')).toContain(
      'data-shell-region-chrome="${def.id}"',
    );
    expect(read('.dev/scripts/geometry-probe-headless.ts')).toContain(
      'data-shell-region-chrome="${id}"',
    );
  });

  test('verify runs the headless geometry probe', () => {
    expect(read('.dev/scripts/verify.ts')).toContain('.dev/scripts/geometry-probe-headless.ts');
  });
});

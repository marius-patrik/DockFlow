import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { instanceStyle } from '@/components/ShellLayout-instance-style';
import { defaultShellLayout, parseShellLayout, SHELL_ELEMENT_MAP } from '@/lib/shell-layout';

/**
 * Issue #1825: the top-bar menubar (File/Edit/View/Window/Help) wrapped
 * into fragments and overlapped neighbouring titlebar elements under
 * width pressure. Root cause: every bar element defaulted to
 * flexShrink 1 with min-width 0 (instanceStyle), so the menubar wrapper
 * allocated less than its triggers' natural width and the triggers
 * overflowed the visible-overflow wrapper over the repo selector /
 * omnibar. The menubar is fixed chrome: catalogue defaultFlexShrink 0,
 * enforced in parse (saved layouts persisted the old shrink=1 default)
 * and in instanceStyle (max-content floor); the omnibar stays the
 * flexible neighbour that absorbs width pressure. The Menubar component
 * itself never wraps: flex-nowrap + shrink-0, triggers shrink-0 +
 * whitespace-nowrap.
 */
describe('menubar never wraps or overlaps (#1825)', () => {
  test('catalogue declares the menubar fixed chrome, omnibar flexible', () => {
    expect(SHELL_ELEMENT_MAP.get('menubar')?.defaultFlexShrink).toBe(0);
    const titlebar = defaultShellLayout().regions.titlebar;
    const menubar = titlebar.find((instance) => instance.elementId === 'menubar');
    const omnibar = titlebar.find((instance) => instance.elementId === 'omnibar');
    expect(menubar?.flexShrink).toBe(0);
    expect(omnibar?.flexGrow).toBe(1);
    expect(omnibar?.flexShrink).toBe(1);
  });

  test('saved layout with persisted shrink=1 parses back to fixed menubar', () => {
    const saved = defaultShellLayout();
    const parsed = parseShellLayout({
      ...saved,
      regions: {
        ...saved.regions,
        titlebar: saved.regions.titlebar.map((instance) =>
          instance.elementId === 'menubar' ? { ...instance, flexShrink: 1 } : instance,
        ),
      },
    });
    const menubar = parsed.regions.titlebar.find((instance) => instance.elementId === 'menubar');
    expect(menubar?.flexShrink).toBe(0);
    const omnibar = parsed.regions.titlebar.find((instance) => instance.elementId === 'omnibar');
    expect(omnibar?.flexShrink).toBe(1);
  });

  test('instanceStyle floors the menubar wrapper at max-content even if shrink=1 slips through', () => {
    const menubar = instanceStyle(
      { instanceId: 'menubar@titlebar', elementId: 'menubar', flexShrink: 1 },
      'titlebar',
    );
    expect(menubar.flexShrink).toBe(0);
    expect(menubar.minWidth).toBe('max-content');
    const omnibar = instanceStyle(
      { instanceId: 'omnibar@titlebar', elementId: 'omnibar', flexGrow: 1, flexShrink: 1 },
      'titlebar',
    );
    expect(omnibar.flexShrink).toBe(1);
    expect(omnibar.minWidth).toBe(0);
  });

  test('Menubar component is nowrap and triggers cannot shrink or wrap', () => {
    const source = readFileSync(
      new URL('../../../packages/client/src/components/ui/menubar.tsx', import.meta.url),
      'utf8',
    );
    expect(source).toContain('shrink-0 flex-nowrap');
    expect(source).toContain('shrink-0 items-center');
    expect(source).toContain('whitespace-nowrap');
  });
});

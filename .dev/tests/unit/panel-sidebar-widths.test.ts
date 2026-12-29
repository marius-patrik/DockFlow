import { describe, expect, test } from 'bun:test';
import { resolvePanelSidebarWidths } from '../../../packages/client/src/lib/panel-sidebar/resolve-panel-sidebar-widths';

const props = { defaultWidth: 256, minWidth: 160, maxWidth: 560 };
const unset = { defaultWidth: 0, minWidth: 0, maxWidth: 0 };

describe('resolvePanelSidebarWidths', () => {
  test('stock zero vars leave the panel props in charge', () => {
    expect(resolvePanelSidebarWidths(props, unset)).toEqual(props);
  });

  test('a pinned default width wins over the panel prop', () => {
    expect(resolvePanelSidebarWidths(props, { ...unset, defaultWidth: 320 }).defaultWidth).toBe(
      320,
    );
  });

  test('pinned bounds win and clamp the default into range', () => {
    expect(
      resolvePanelSidebarWidths(props, { defaultWidth: 900, minWidth: 200, maxWidth: 400 }),
    ).toEqual({ defaultWidth: 400, minWidth: 200, maxWidth: 400 });
    expect(
      resolvePanelSidebarWidths(props, { defaultWidth: 100, minWidth: 200, maxWidth: 0 }),
    ).toEqual({ defaultWidth: 200, minWidth: 200, maxWidth: 560 });
  });

  test('max below min is treated as min; junk vars are unset', () => {
    expect(
      resolvePanelSidebarWidths(props, { defaultWidth: Number.NaN, minWidth: 300, maxWidth: 200 }),
    ).toEqual({ defaultWidth: 300, minWidth: 300, maxWidth: 300 });
  });
});

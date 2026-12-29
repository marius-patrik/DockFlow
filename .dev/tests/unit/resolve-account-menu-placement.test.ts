import { describe, expect, test } from 'bun:test';
import { resolveAccountMenuPlacement } from '../../../packages/client/src/lib/account-menu/resolve-account-menu-placement';

describe('resolveAccountMenuPlacement', () => {
  test('sidebar menu opens away from its window edge', () => {
    expect(resolveAccountMenuPlacement({ variant: 'sidebar', sidebarPosition: 'right' })).toEqual({
      side: 'left',
      align: 'end',
    });
    expect(resolveAccountMenuPlacement({ variant: 'sidebar', sidebarPosition: 'left' })).toEqual({
      side: 'right',
      align: 'end',
    });
    expect(
      resolveAccountMenuPlacement({ variant: 'sidebar', sidebarPosition: 'right', isMobile: true }),
    ).toEqual({ side: 'bottom', align: 'end' });
  });

  test('bar menu opens into the window from titlebar and statusbar', () => {
    expect(resolveAccountMenuPlacement({ variant: 'bar', region: 'titlebar' })).toEqual({
      side: 'bottom',
      align: 'end',
    });
    expect(resolveAccountMenuPlacement({ variant: 'bar', region: 'statusbar' })).toEqual({
      side: 'top',
      align: 'end',
    });
  });

  test('activity menu opens away from the rail edge', () => {
    expect(resolveAccountMenuPlacement({ variant: 'activity', railSide: 'left' })).toEqual({
      side: 'right',
      align: 'end',
    });
    expect(resolveAccountMenuPlacement({ variant: 'activity', railSide: 'right' })).toEqual({
      side: 'left',
      align: 'end',
    });
    expect(resolveAccountMenuPlacement({ variant: 'activity', railSide: 'bottom' })).toEqual({
      side: 'top',
      align: 'end',
    });
    expect(resolveAccountMenuPlacement({ variant: 'activity', railSide: 'top' })).toEqual({
      side: 'bottom',
      align: 'end',
    });
  });
});

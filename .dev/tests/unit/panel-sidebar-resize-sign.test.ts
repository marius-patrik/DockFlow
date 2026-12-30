import { describe, expect, test } from 'bun:test';
import { panelSidebarResizeSign } from '../../../packages/client/src/lib/panel-sidebar/panel-sidebar-resize-sign';

describe('panelSidebarResizeSign', () => {
  test('moving the handle physically right widens an inline-start sidebar in ltr', () => {
    expect(panelSidebarResizeSign('left', 'ltr')).toBe(1);
    expect(panelSidebarResizeSign('left', null)).toBe(1);
    expect(panelSidebarResizeSign('left', undefined)).toBe(1);
  });

  test('the sign flips under rtl, where the handle mirrors to the other physical edge', () => {
    expect(panelSidebarResizeSign('left', 'rtl')).toBe(-1);
    expect(panelSidebarResizeSign('right', 'rtl')).toBe(1);
  });

  test('an inline-end sidebar narrows when its handle moves physically right in ltr', () => {
    expect(panelSidebarResizeSign('right', 'ltr')).toBe(-1);
  });

  test('flipping direction always flips the sign, for either side', () => {
    for (const side of ['left', 'right'] as const) {
      expect(panelSidebarResizeSign(side, 'rtl') + panelSidebarResizeSign(side, 'ltr')).toBe(0);
    }
  });
});

import { describe, expect, test } from 'bun:test';
import { panelConstraints } from '../../../packages/client/src/lib/layout/panel-constraints';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

const tokens = { minWidth: 240, minHeight: 160, edgeMinSize: 96 };

describe('panelConstraints (#1842 panel narrow strip)', () => {
  test('grid, floating and popout panels get both panel minima', () => {
    for (const type of ['grid', 'floating', 'popout'] as const) {
      expect(panelConstraints({ type }, tokens)).toEqual({
        minimumWidth: 240,
        minimumHeight: 160,
      });
    }
  });

  test('edge areas keep the secondary min size on the resized axis only', () => {
    expect(panelConstraints({ type: 'edge', position: 'left' }, tokens)).toEqual({
      minimumWidth: 96,
      minimumHeight: 0,
    });
    expect(panelConstraints({ type: 'edge', position: 'right' }, tokens)).toEqual({
      minimumWidth: 96,
      minimumHeight: 0,
    });
    expect(panelConstraints({ type: 'edge', position: 'bottom' }, tokens)).toEqual({
      minimumWidth: 0,
      minimumHeight: 96,
    });
    expect(panelConstraints({ type: 'edge', position: 'top' }, tokens)).toEqual({
      minimumWidth: 0,
      minimumHeight: 96,
    });
  });

  test('zero tokens opt out', () => {
    expect(panelConstraints({ type: 'grid' }, { ...tokens, minWidth: 0, minHeight: 0 })).toEqual({
      minimumWidth: 0,
      minimumHeight: 0,
    });
  });

  test('tokens are registered adjustable theme vars with stock defaults', () => {
    const byName = new Map(THEME_VARIABLES.map((variable) => [variable.name, variable]));
    expect(byName.get('--panel-min-width')).toMatchObject({
      group: 'Shell',
      type: 'length',
      dark: '240px',
      light: '240px',
      min: 0,
      max: 640,
    });
    expect(byName.get('--panel-min-height')).toMatchObject({
      group: 'Shell',
      type: 'length',
      dark: '160px',
      light: '160px',
      min: 0,
      max: 480,
    });
  });
});

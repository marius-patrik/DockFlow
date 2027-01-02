import { describe, expect, test } from 'bun:test';
import { applyPanelConstraints } from '../../../packages/client/src/lib/layout/apply-panel-constraints';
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

  test('constraints land on the group api Dockview enforces, with the token values', () => {
    // Regression (#1842 reopened): the landed fix called
    // panel.api.setConstraints, which dockview 8.11.1 never listens
    // to, so a panel still collapsed to Dockview's 100px group
    // minimum. The fake panel deliberately has no setConstraints of
    // its own: only the group target can satisfy this.
    const applied: unknown[] = [];
    const panel = {
      location: { type: 'grid' } as const,
      group: {
        id: 'group-1',
        api: { setConstraints: (constraints: unknown) => applied.push(constraints) },
      },
    };
    const result = applyPanelConstraints(panel, tokens);
    expect(result).toEqual({ minimumWidth: 240, minimumHeight: 160 });
    expect(applied).toEqual([{ minimumWidth: 240, minimumHeight: 160 }]);
  });

  test('edge panel constraints land on its group with the edge axis only', () => {
    const applied: unknown[] = [];
    const panel = {
      location: { type: 'edge', position: 'bottom' } as const,
      group: {
        id: 'group-2',
        api: { setConstraints: (constraints: unknown) => applied.push(constraints) },
      },
    };
    applyPanelConstraints(panel, tokens);
    expect(applied).toEqual([{ minimumWidth: 0, minimumHeight: 96 }]);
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

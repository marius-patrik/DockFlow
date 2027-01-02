import { describe, expect, test } from 'bun:test';
import { applyPanelConstraints } from '../../../packages/client/src/lib/layout/apply-panel-constraints';
import { floatingPanelMinClamp } from '../../../packages/client/src/lib/layout/floating-panel-min-clamp';
import {
  type PanelLocation,
  panelConstraints,
} from '../../../packages/client/src/lib/layout/panel-constraints';
import { THEME_VARIABLES } from '../../../packages/lib/src/theme-registry';

const tokens = { minWidth: 240, minHeight: 160, edgeMinSize: 96 };

function fakePanel(location: PanelLocation, size?: { width: number; height: number }) {
  const applied: unknown[] = [];
  const resized: unknown[] = [];
  const panel = {
    location,
    group: {
      id: 'group-fake',
      api: {
        setConstraints: (constraints: unknown) => applied.push(constraints),
        boundingBox: size,
        setSize: (next: unknown) => resized.push(next),
      },
    },
  };
  return { panel, applied, resized };
}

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
    const { panel, applied, resized } = fakePanel({ type: 'grid' }, { width: 100, height: 80 });
    const result = applyPanelConstraints(panel, tokens);
    expect(result).toEqual({ minimumWidth: 240, minimumHeight: 160 });
    expect(applied).toEqual([{ minimumWidth: 240, minimumHeight: 160 }]);
    // Grid groups re-clamp through their constraints; no size forcing.
    expect(resized).toEqual([]);
  });

  test('edge panel constraints land on its group with the edge axis only', () => {
    const { panel, applied, resized } = fakePanel(
      { type: 'edge', position: 'bottom' },
      { width: 800, height: 80 },
    );
    applyPanelConstraints(panel, tokens);
    expect(applied).toEqual([{ minimumWidth: 0, minimumHeight: 96 }]);
    expect(resized).toEqual([]);
  });

  test('floating panel restored below the minima is size-corrected to the tokens', () => {
    // Regression (#1842 floating): the overlay ignores group
    // constraints (hardcoded 20px resize floor), so a floating panel
    // restored at 100x80 stayed a strip after constraints applied.
    const { panel, applied, resized } = fakePanel({ type: 'floating' }, { width: 100, height: 80 });
    applyPanelConstraints(panel, tokens);
    expect(applied).toEqual([{ minimumWidth: 240, minimumHeight: 160 }]);
    expect(resized).toEqual([{ width: 240, height: 160 }]);
  });

  test('floating panel below one minimum keeps the other axis size', () => {
    const { panel, resized } = fakePanel({ type: 'floating' }, { width: 600, height: 80 });
    applyPanelConstraints(panel, tokens);
    expect(resized).toEqual([{ width: 600, height: 160 }]);
  });

  test('floating panel at or above the minima is left at its size', () => {
    const { panel, resized } = fakePanel({ type: 'floating' }, { width: 240, height: 400 });
    applyPanelConstraints(panel, tokens);
    expect(resized).toEqual([]);
  });

  test('floating clamp ignores unlaid-out and zero-token cases', () => {
    const constraints = { minimumWidth: 240, minimumHeight: 160 };
    expect(floatingPanelMinClamp({ type: 'floating' }, undefined, constraints)).toBeNull();
    expect(
      floatingPanelMinClamp({ type: 'floating' }, { width: 0, height: 0 }, constraints),
    ).toBeNull();
    expect(
      floatingPanelMinClamp(
        { type: 'floating' },
        { width: 100, height: 80 },
        { minimumWidth: 0, minimumHeight: 0 },
      ),
    ).toBeNull();
    expect(
      floatingPanelMinClamp({ type: 'grid' }, { width: 100, height: 80 }, constraints),
    ).toBeNull();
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

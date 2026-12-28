import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { measureGeometry } from '@/lib/geometry-probe/measure-geometry';
import type { ProbeInput, ProbeRect } from '@/lib/geometry-probe/probe-types';
import { parseYaml } from '@/lib/parse-yaml';
import { THEME_VARIABLES } from '@/lib/theme-registry';

const read = (path: string) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const yamlDoc = (path: string) => parseYaml(read(path));

const rect = (id: string, left: number, top: number, right: number, bottom: number): ProbeRect => ({
  id,
  label: id,
  left,
  top,
  right,
  bottom,
});

function input(minTargetSize?: number): ProbeInput {
  return {
    spacing: 4,
    mainGap: 4,
    viewport: { width: 1200, height: 800 },
    regions: [
      {
        id: 'titlebar',
        label: 'Titlebar',
        axis: 'x',
        rect: rect('titlebar', 0, 0, 1200, 35),
        // 27px tall element passes 24; 22px status-style element fails 24.
        elements: [rect('menubar', 4, 4, 104, 31), rect('status-item', 108, 9, 208, 31)],
      },
      {
        id: 'sidebar',
        label: 'Sidebar',
        axis: 'y',
        rect: rect('sidebar', 0, 35, 300, 778),
        elements: [rect('tree', 0, 39, 296, 774)],
      },
    ],
    pinned: {
      kind: 'activity-bar-left',
      rect: rect('pinned', 0, 35, 48, 400),
      buttons: [rect('big', 4, 39, 44, 79), rect('small', 14, 83, 34, 103)],
    },
    minTargetSize,
  };
}

describe('minimum target size var (STYLING-ENGINE §J)', () => {
  test('registered in Density with stock 24px default in index.css', () => {
    const css = read('src/index.css');
    const variable = THEME_VARIABLES.find((entry) => entry.name === '--min-target-size');
    expect(variable?.group).toBe('Density');
    expect(variable?.dark).toBe('24px');
    expect(variable?.light).toBe('24px');
    expect(css).toContain('--min-target-size: 24px;');
  });

  test('every former hard-coded 24px floor consumes the token', () => {
    const css = read('src/index.css');
    expect(css).toContain('var(--min-target-size),\n    round(var(--chrome-control-height');
    expect(css).toContain(
      '--collapsed-rail-button-size: max(var(--chrome-element-height), var(--min-target-size));',
    );
    expect(css).toContain('min-height: var(--min-target-size);');
    expect(css).toContain('min-width: var(--min-target-size);');
    expect(css).not.toContain('--chrome-element-height: max(24px');
    const rail = THEME_VARIABLES.find((entry) => entry.name === '--collapsed-rail-button-size');
    expect(rail?.dark).toBe('max(var(--chrome-element-height), var(--min-target-size))');
  });

  test('VS Code ships its 22px floor as data in both modes', () => {
    const color = yamlDoc('profiles/vscode/color.yaml');
    for (const mode of ['dark', 'light'] as const) {
      expect(color.settings['appearance.themeVars'][mode]['--min-target-size']).toBe('22px');
    }
  });

  test('probe enforces the floor on bar elements and pinned buttons', () => {
    const targets = measureGeometry(input(24)).filter((m) => m.kind === 'target-size');
    // Sidebar (y-axis) sections are not targets; 2 bar + 2 pinned.
    expect(targets.map((m) => [m.id, m.value, m.status])).toEqual([
      ['titlebar:target:menubar', 27, 'pass'],
      ['titlebar:target:status-item', 22, 'fail'],
      ['pinned:target:big', 40, 'pass'],
      ['pinned:target:small', 20, 'fail'],
    ]);
    expect(targets.every((m) => m.expected === 24)).toBe(true);
  });

  test('a 22px floor passes the VS Code status item; absent token skips checks', () => {
    const at22 = measureGeometry(input(22)).filter((m) => m.kind === 'target-size');
    expect(at22.find((m) => m.id === 'titlebar:target:status-item')?.status).toBe('pass');
    expect(measureGeometry(input()).some((m) => m.kind === 'target-size')).toBe(false);
    expect(measureGeometry(input(0)).some((m) => m.kind === 'target-size')).toBe(false);
  });
});
const json = (path: string) => JSON.parse(read(path));
    expect(css).toContain('var(--min-target-size),\n    round(var(--density-control-height-sm');
    const color = json('.data/resourcepacks/vscode/themes/vscode.json');
      'var(--min-target-size),\n    round(var(--chrome-control-height, 1.75rem)',
    const color = json('profiles/vscode/color.json');

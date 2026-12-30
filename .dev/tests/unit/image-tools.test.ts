import { describe, expect, test } from 'bun:test';
import {
  brushDab,
  floodMask,
  gradientRamp,
  marqueeMask,
  penOp,
  polygonMask,
  probeFixture,
  rulerMeasure,
  sampleAverage,
  searchTools,
  shapeMask,
  TOOL_INVENTORY,
  toolbarOp,
  toolInventorySummary,
  verifyTool,
  verifyToolInventory,
  viewTransform,
} from '@dockflow/plugin-image/functions/image-tools';

const count = (m: Uint8Array) => m.reduce((n, v) => n + (v ? 1 : 0), 0);

describe('tool inventory (§33)', () => {
  test('covers every §33 group with unique ids', () => {
    const ids = TOOL_INVENTORY.map((t) => t.id);
    expect(new Set(ids).size).toBe(ids.length);
    const toolInventoryIds = TOOL_INVENTORY.map((entry) => entry.id);
    expect(new Set(toolInventoryIds).size).toBe(toolInventoryIds.length);
    expect([...toolInventoryIds].sort()).toEqual([
      '3d-material-drop',
      '3d-material-eyedropper',
      'add-anchor',
      'art-history-brush',
      'artboard',
      'background-eraser',
      'blur',
      'brush',
      'burn',
      'clone-stamp',
      'col-marquee',
      'colour-replacement',
      'colour-sampler',
      'content-aware-move',
      'convert-point',
      'count',
      'crop',
      'curvature-pen',
      'delete-anchor',
      'direct-selection',
      'dodge',
      'ellipse-marquee',
      'eraser',
      'eyedropper',
      'fg-bg',
      'frame',
      'freeform-pen',
      'gradient',
      'hand',
      'healing-brush',
      'history-brush',
      'lasso',
      'magic-eraser',
      'magic-wand',
      'magnetic-lasso',
      'mixer-brush',
      'move',
      'note',
      'object-selection',
      'paint-bucket',
      'patch',
      'path-selection',
      'pattern-stamp',
      'pen',
      'pencil',
      'perspective-crop',
      'poly-lasso',
      'quick-mask',
      'quick-selection',
      'rect-marquee',
      'red-eye',
      'remove',
      'rotate-view',
      'row-marquee',
      'ruler',
      'screen-mode',
      'shape-custom',
      'shape-ellipse',
      'shape-line',
      'shape-polygon',
      'shape-rectangle',
      'shape-rounded',
      'sharpen',
      'slice',
      'slice-select',
      'smudge',
      'sponge',
      'spot-healing',
      'type-horizontal',
      'type-mask-horizontal',
      'type-mask-vertical',
      'type-vertical',
      'zoom',
    ]);
    const summary = toolInventorySummary();
    expect(summary.groups).toBe(21);
    expect(summary.bySurface.status).toBe(2); // 3D material eyedropper + drop
    expect(summary.withProcedures).toBe(summary.tools - 2);
  });

  test('every tool probe passes with evidence', () => {
    const report = verifyToolInventory();
    expect(report.failed).toBe(0);
    expect(report.passed).toBe(TOOL_INVENTORY.length);
    for (const r of report.results) expect(r.evidence.length).toBeGreaterThan(0);
    for (const g of report.groups) expect(g.passed).toBe(g.tools);
  });

  test('search by name, group, shortcut and procedure', () => {
    expect(searchTools('magic').map((t) => t.id)).toContain('magic-wand');
    expect(searchTools('Marquee')).toHaveLength(4);
    expect(searchTools('B').map((t) => t.id)).toContain('brush');
    expect(searchTools('brushStroke').map((t) => t.id)).toEqual([
      'brush',
      'pencil',
      'colour-replacement',
      'mixer-brush',
      'eraser',
      'background-eraser',
      'magic-eraser',
    ]);
    expect(searchTools('')).toHaveLength(TOOL_INVENTORY.length);
  });

  test('unknown tool probe throws plainly', () => {
    expect(() => verifyTool('nope')).toThrow('Unknown tool nope');
  });
});

describe('probe engines', () => {
  const img = probeFixture();

  test('marquee masks', () => {
    expect(count(marqueeMask('rect', 16, 16, 2, 3, 5, 6))).toBe(16);
    expect(count(marqueeMask('row', 16, 16, 0, 5, 15, 5))).toBe(16);
    expect(count(marqueeMask('col', 16, 16, 5, 0, 5, 15))).toBe(16);
    const ellipse = count(marqueeMask('ellipse', 16, 16, 2, 2, 13, 13));
    expect(ellipse).toBeGreaterThan(80);
    expect(ellipse).toBeLessThan(144);
  });

  test('lasso polygon + wand flood', () => {
    expect(
      count(
        polygonMask(16, 16, [
          [2, 2],
          [13, 2],
          [13, 13],
          [2, 13],
        ]),
      ),
    ).toBeGreaterThan(100);
    expect(count(floodMask(img, 2, 2, 40))).toBe(120); // red half minus green overlap
    expect(count(floodMask(img, 7, 7, 40))).toBe(16); // green object
    expect(count(floodMask(img, 7, 7, 40, false))).toBe(16);
  });

  test('brush falloff vs pencil hard edge', () => {
    const soft = brushDab(img, 3, 3, 4, [255, 255, 255, 255], 0);
    expect(soft.data[(3 * 16 + 3) * 4 + 1]).toBeGreaterThan(soft.data[(6 * 16 + 3) * 4 + 1]!);
    const hard = brushDab(img, 3, 3, 3, [255, 255, 255, 255], 100);
    expect(hard.data[(5 * 16 + 3) * 4 + 1]).toBe(255);
    expect(hard.data[(7 * 16 + 3) * 4 + 1]).toBe(0);
  });

  test('gradient, sample, ruler', () => {
    const g = gradientRamp(16, 4, [0, 0, 0], [255, 255, 255]);
    expect(g.data[0]).toBe(0);
    expect(g.data[15 * 4]).toBe(255);
    expect(sampleAverage(img, 12, 2, 1)).toEqual([0, 0, 255]);
    expect(rulerMeasure(0, 0, 3, 4).distance).toBe(5);
  });

  test('shapes and pen ops', () => {
    expect(count(shapeMask('rect', 16, 16))).toBe(144);
    expect(count(shapeMask('rounded', 16, 16))).toBe(140);
    expect(count(shapeMask('line', 16, 16))).toBe(14);
    const anchors = [
      { x: 1, y: 1, hx: 1, hy: 1, smooth: false },
      { x: 8, y: 4, hx: 8, hy: 4, smooth: false },
    ];
    expect(penOp(anchors, 'add', 1, [4, 2])).toHaveLength(3);
    expect(penOp(anchors, 'delete', 0)).toHaveLength(1);
    expect(penOp(anchors, 'curve').every((a) => a.smooth)).toBe(true);
  });

  test('view transform + toolbar state', () => {
    expect(viewTransform([4, 0], { panX: 0, panY: 0, rotateDeg: 0, zoom: 2.5 })).toEqual([10, 0]);
    const s = { fg: '#f00', bg: '#00f', quickMask: false, screenMode: 'standard' as const };
    expect(toolbarOp(s, 'swap').fg).toBe('#00f');
    expect(toolbarOp(s, 'default').fg).toBe('#000000');
    expect(toolbarOp(s, 'quick-mask').quickMask).toBe(true);
    expect(toolbarOp(s, 'screen-mode').screenMode).toBe('full-screen-with-menus');
  });
});

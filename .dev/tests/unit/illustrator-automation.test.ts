import { describe, expect, test } from 'bun:test';
import { applyDataSet } from '@dockflow/plugin-vector/functions/illustrator/apply-data-set';
import { attachToPlane } from '@dockflow/plugin-vector/functions/illustrator/attach-to-plane';
import { captureDataSet } from '@dockflow/plugin-vector/functions/illustrator/capture-data-set';
import { createGraph } from '@dockflow/plugin-vector/functions/illustrator/create-graph';
import { defaultTraceOptions } from '@dockflow/plugin-vector/functions/illustrator/default-trace-options';
import { dimensionArtwork } from '@dockflow/plugin-vector/functions/illustrator/dimension-artwork';
import { effectivePpi } from '@dockflow/plugin-vector/functions/illustrator/effective-ppi';
import { exportActionSet } from '@dockflow/plugin-vector/functions/illustrator/export-action-set';
import { exportVariablesXml } from '@dockflow/plugin-vector/functions/illustrator/export-variables-xml';
import { importActionSet } from '@dockflow/plugin-vector/functions/illustrator/import-action-set';
import { importVariablesXml } from '@dockflow/plugin-vector/functions/illustrator/import-variables-xml';
import { maskBoundaryRings } from '@dockflow/plugin-vector/functions/illustrator/mask-boundary-rings';
import { measurePoints } from '@dockflow/plugin-vector/functions/illustrator/measure-points';
import {
  createDocument,
  fillItem,
  normalizeDocument,
  solidPaint,
  type VectorNode,
} from '@dockflow/plugin-vector/functions/illustrator/model';
import { parseGraphData } from '@dockflow/plugin-vector/functions/illustrator/parse-graph-data';
import { perspectiveGridLines } from '@dockflow/plugin-vector/functions/illustrator/perspective-grid-lines';
import { planePoint } from '@dockflow/plugin-vector/functions/illustrator/plane-point';
import { planeQuad } from '@dockflow/plugin-vector/functions/illustrator/plane-quad';
import { playAction } from '@dockflow/plugin-vector/functions/illustrator/play-action';
import { quantizePalette } from '@dockflow/plugin-vector/functions/illustrator/quantize-palette';
import { runScript } from '@dockflow/plugin-vector/functions/illustrator/run-script';
import { tracePixels } from '@dockflow/plugin-vector/functions/illustrator/trace-pixels';
import { transposeGraphData } from '@dockflow/plugin-vector/functions/illustrator/transpose-graph-data';

function pixels(
  width: number,
  height: number,
  paint: (x: number, y: number) => [number, number, number],
) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const [r, g, b] = paint(x, y);
      const o = (y * width + x) * 4;
      data[o] = r;
      data[o + 1] = g;
      data[o + 2] = b;
      data[o + 3] = 255;
    }
  return data;
}

describe('image trace', () => {
  test('quantize + abutting trace finds colour regions deterministically', () => {
    const data = pixels(20, 20, (x, y) =>
      x < 10 ? [220, 30, 30] : y < 10 ? [30, 60, 220] : [250, 250, 250],
    );
    const options = { ...defaultTraceOptions(), colors: 3, noise: 2 };
    const a = tracePixels(data, 20, 20, { x: 0, y: 0, width: 200, height: 200 }, options);
    const b = tracePixels(data, 20, 20, { x: 0, y: 0, width: 200, height: 200 }, options);
    expect(a.palette.length).toBe(3);
    expect(a.nodes.length).toBe(3);
    expect(JSON.stringify(a.nodes.map((n) => n.name))).toBe(
      JSON.stringify(b.nodes.map((n) => n.name)),
    );
    expect(a.anchorCount).toBeGreaterThanOrEqual(12);
  });

  test('ignore white + black-white + overlapping regions', () => {
    const data = pixels(16, 16, (x, y) =>
      (x - 8) ** 2 + (y - 8) ** 2 < 16 ? [10, 10, 10] : [255, 255, 255],
    );
    const result = tracePixels(
      data,
      16,
      16,
      { x: 0, y: 0, width: 160, height: 160 },
      {
        ...defaultTraceOptions(),
        mode: 'black-white',
        ignoreWhite: true,
        method: 'overlapping',
        noise: 2,
      },
    );
    expect(result.nodes.length).toBe(1);
    expect(result.regionCount).toBe(1);
  });

  test('mask boundary of a rectangle is one ring; palette + ppi maths', () => {
    const mask = new Uint8Array(100);
    for (let y = 2; y < 6; y++) for (let x = 3; x < 8; x++) mask[y * 10 + x] = 1;
    const rings = maskBoundaryRings(mask, 10, 10);
    expect(rings.length).toBe(1);
    expect(
      quantizePalette(
        [
          [0, 0, 0],
          [255, 255, 255],
        ],
        2,
      ).length,
    ).toBe(2);
    expect(effectivePpi(720, 72)).toBe(720);
    expect(effectivePpi(72, 72)).toBe(72);
  });
});

describe('perspective + measure + dimensions', () => {
  test('plane quad + grid lines + attach re-projects geometry', () => {
    const doc = createDocument('P');
    const grid = { ...doc.perspective, visible: true };
    const quad = planeQuad(grid, 'left', doc.artboards[0]!);
    expect(planePoint(quad, 0, 0)).toEqual(quad[0]);
    expect(planePoint(quad, 1, 1)).toEqual(quad[2]);
    expect(perspectiveGridLines(grid, doc.artboards[0]!).length).toBe(103);
    const rect: VectorNode = {
      kind: 'shape',
      id: 'r',
      name: 'Rect',
      shape: 'rect',
      x: 100,
      y: 100,
      width: 100,
      height: 80,
      appearance: { items: [fillItem(solidPaint('#1971c2'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    const attached = attachToPlane(rect, grid, 'left', doc.artboards[0]!);
    expect(attached.kind).toBe('path');
    if (attached.kind === 'path') expect(attached.subpaths[0]!.anchors.length).toBe(4);
  });

  test('measure + dimension artwork labels', () => {
    const m = measurePoints({ x: 0, y: 0 }, { x: 3, y: 4 });
    expect(m.distance).toBe(5);
    const linear = dimensionArtwork({
      id: 'd',
      nodeId: 'dn',
      kind: 'linear',
      p1: { x: 0, y: 0 },
      p2: { x: 72, y: 0 },
      offset: 20,
      precision: 1,
      units: 'in',
    });
    expect(linear.kind).toBe('group');
    if (linear.kind === 'group')
      expect(linear.children.some((c) => c.kind === 'text' && c.text === '1.0 in')).toBe(true);
    const angular = dimensionArtwork({
      id: 'd2',
      nodeId: 'dn2',
      kind: 'angular',
      p1: { x: 100, y: 0 },
      p2: { x: 0, y: -100 },
      center: { x: 0, y: 0 },
      offset: 50,
      precision: 0,
      units: 'pt',
    });
    if (angular.kind === 'group')
      expect(angular.children.some((c) => c.kind === 'text' && c.text === '90°')).toBe(true);
  });
});

describe('variables, graphs, actions, script', () => {
  function fixture() {
    const doc = createDocument('Data');
    const text: VectorNode = {
      kind: 'text',
      id: 'headline',
      name: 'Headline',
      text: 'Hello',
      x: 60,
      y: 80,
      fontSize: 32,
      appearance: { items: [fillItem(solidPaint('#1c1c1e'))], opacity: 1 },
      visible: true,
      locked: false,
    };
    doc.nodes = [text];
    doc.variables = [
      { id: 'v-text', name: 'Headline', kind: 'text', nodeId: 'headline' },
      { id: 'v-vis', name: 'ShowHeadline', kind: 'visibility', nodeId: 'headline' },
    ];
    return doc;
  }

  test('capture + apply data set + XML round-trip', () => {
    const doc = fixture();
    const set = captureDataSet(doc, 'EN');
    expect(set.values['v-text']).toBe('Hello');
    const changed = applyDataSet(
      { ...doc, dataSets: [set] },
      { ...set, values: { 'v-text': 'Ahoj', 'v-vis': false } },
    );
    const node = changed.nodes[0]!;
    expect(node.kind === 'text' && node.text).toBe('Ahoj');
    expect(node.visible).toBe(false);
    const xml = exportVariablesXml({ ...doc, dataSets: [set] });
    const back = importVariablesXml(doc, xml);
    expect(back.variables).toBe(2);
    expect(back.dataSets).toBe(1);
    expect(back.document.dataSets[0]!.values['v-text']).toBe('Hello');
  });

  test('graph data parse, create all types, transpose', () => {
    const parsed = parseGraphData('Category\tA\tB\nQ1\t10\t4\nQ2\t20\t8');
    expect(parsed.seriesNames).toEqual(['A', 'B']);
    expect(parsed.data).toEqual([
      [10, 4],
      [20, 8],
    ]);
    const doc = createDocument('G');
    const expectedChildren = {
      column: 21,
      'stacked-column': 21,
      bar: 21,
      'stacked-bar': 21,
      line: 23,
      area: 25,
      scatter: 21,
      pie: 8,
      radar: 12,
    } as const;
    for (const type of [
      'column',
      'stacked-column',
      'bar',
      'stacked-bar',
      'line',
      'area',
      'scatter',
      'pie',
      'radar',
    ] as const) {
      const result = createGraph(doc, type, parsed.data, parsed.categories, parsed.seriesNames);
      expect(result.document.graphs.length).toBe(1);
      const group = result.document.nodes[0]!;
      expect(group.kind === 'group' && group.children.length).toBe(expectedChildren[type]);
    }
    const transposed = transposeGraphData({
      id: 'g',
      nodeId: 'n',
      type: 'column',
      data: parsed.data,
      categories: parsed.categories,
      seriesNames: parsed.seriesNames,
      legend: 'right',
      valueAxisTitle: '',
      categoryAxisTitle: '',
      design: 'flat',
    });
    expect(transposed.data).toEqual([
      [10, 20],
      [4, 8],
    ]);
  });

  test('actions play, stop, conditional, set round-trip', () => {
    const doc = fixture();
    const action = {
      id: 'a',
      name: 'Shift',
      set: 'Default',
      steps: [
        { type: 'op' as const, op: 'select-all' },
        {
          type: 'conditional' as const,
          op: 'move',
          condition: 'has-selection' as const,
          params: { dx: 5, dy: 0 },
        },
        { type: 'stop' as const, message: 'Check' },
        { type: 'op' as const, op: 'delete' },
      ],
    };
    const result = playAction(doc, action);
    expect(result.stopped).toBe('Check');
    expect(result.document.nodes.length).toBe(1);
    const node = result.document.nodes[0]!;
    expect(node.kind === 'text' && node.x).toBe(65);
    const imported = importActionSet(exportActionSet([action], 'Default'));
    expect(imported.length).toBe(1);
    expect(imported[0]!.steps.length).toBe(4);
  });

  test('script API sandbox: add, repeat, errors named', () => {
    const doc = createDocument('S');
    const result = runScript(
      doc,
      'addRect(10, 10, 50, 40, "#e03131")\nrepeat 2\nmove(5, 0)\nduplicate(20, 0)\nend\nbogus(1)\nlog("hi")',
    );
    expect(result.document.nodes.length).toBe(3);
    expect(result.errors[0]).toContain('bogus');
    expect(result.log).toContain('hi');
  });

  test('normalize keeps slice-8 collections, defaults older docs', () => {
    const doc = fixture();
    const round = normalizeDocument(JSON.parse(JSON.stringify(doc)));
    expect(round.variables.length).toBe(2);
    expect(round.perspective.type).toBe('two-point');
    const old = normalizeDocument({ name: 'Old', nodes: [] });
    expect(old.actions).toEqual([]);
    expect(old.viewPrefs.gridSpacing).toBe(36);
  });
});

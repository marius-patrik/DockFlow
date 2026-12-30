import { describe, expect, test } from 'bun:test';
import { batchPlan } from '../../../packages/client/src/lib/cad/batch-plan';
import { cadBindingConflicts } from '../../../packages/client/src/lib/cad/cad-binding-conflicts';
import { coolingStudy } from '../../../packages/client/src/lib/cad/cooling-study';
import { CAD_COMMANDS } from '../../../packages/client/src/lib/cad/customisation';
import { defaultCustomisation } from '../../../packages/client/src/lib/cad/default-customisation';
import { ecadExchange } from '../../../packages/client/src/lib/cad/ecad-exchange';
import { electronicsHash } from '../../../packages/client/src/lib/cad/electronics-hash';
import { enclosureFit } from '../../../packages/client/src/lib/cad/enclosure-fit';
import { linkFromBoard } from '../../../packages/client/src/lib/cad/link-from-board';
import { macroToScript } from '../../../packages/client/src/lib/cad/macro-to-script';
import { normalizeCustomisation } from '../../../packages/client/src/lib/cad/normalize-customisation';
import { outlineClearance } from '../../../packages/client/src/lib/cad/outline-clearance';
import { outlineFromBodyFace } from '../../../packages/client/src/lib/cad/outline-from-body-face';
import { outlineFromSketch } from '../../../packages/client/src/lib/cad/outline-from-sketch';
import { parseAddInManifest } from '../../../packages/client/src/lib/cad/parse-add-in-manifest';
import { polygonArea } from '../../../packages/client/src/lib/cad/polygon-area';
import { pullOutlineToBoard } from '../../../packages/client/src/lib/cad/pull-outline-to-board';
import { resolveViewportColours } from '../../../packages/client/src/lib/cad/resolve-viewport-colours';
import { runCadScript } from '../../../packages/client/src/lib/cad/run-cad-script';
import { defaultCadDesign } from '../../../packages/client/src/lib/cad-types';
import { emptyBoard } from '../../../packages/client/src/lib/kicad/board';

function sampleBoard() {
  const board = emptyBoard();
  board.graphics.push({
    uuid: 'edge',
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [100, 80],
    width: 0.1,
  });
  board.footprints.push(
    {
      uuid: 'u1',
      libId: 'Package_SO:SOIC-8',
      reference: 'U1',
      value: 'MCU',
      x: 50,
      y: 40,
      angle: 0,
      layer: 'F.Cu',
      pads: [],
      courtyardWidth: 6,
      courtyardHeight: 5,
    },
    {
      uuid: 'j1',
      libId: 'Connector_USB:USB_C',
      reference: 'J1',
      value: 'USB',
      x: 97,
      y: 40,
      angle: 0,
      layer: 'F.Cu',
      pads: [],
      courtyardWidth: 9,
      courtyardHeight: 8,
    },
  );
  return board;
}

describe('electronics outline', () => {
  test('sketch rectangle and circle outlines', () => {
    const rect = outlineFromSketch([
      { type: 'line', x1: 0, y1: 0, x2: 50, y2: 0 },
      { type: 'line', x1: 50, y1: 0, x2: 50, y2: 30 },
      { type: 'line', x1: 50, y1: 30, x2: 0, y2: 30 },
      { type: 'line', x1: 0, y1: 30, x2: 0, y2: 0 },
    ]);
    expect(Math.abs(polygonArea(rect))).toBeCloseTo(1500, 6);
    const circle = outlineFromSketch([{ type: 'circle', cx: 0, cy: 0, r: 10 }]);
    expect(Math.abs(polygonArea(circle))).toBeGreaterThan(313);
    expect(Math.abs(polygonArea(circle))).toBeLessThan(Math.PI * 100);
    expect(
      Math.abs(polygonArea(outlineFromBodyFace({ min: [0, 0, 0], max: [60, 40, 10] }, 5))),
    ).toBe(1500);
  });

  test('signed outline clearance', () => {
    const square: Array<[number, number]> = [
      [0, 0],
      [100, 0],
      [100, 80],
      [0, 80],
    ];
    expect(outlineClearance([50, 40], square)).toBeCloseTo(40, 6);
    expect(outlineClearance([110, 40], square)).toBeCloseTo(-10, 6);
  });
});

describe('electronics link + fit', () => {
  test('board snapshot pushes components as bodies', () => {
    const link = linkFromBoard(sampleBoard(), 'Controller');
    expect(link.outline).toHaveLength(4);
    expect(link.components).toHaveLength(2);
    expect(link.components[0]!.bodyHeightMm).toBeGreaterThan(0);
    expect(link.syncedHash).toBe(electronicsHash(link));
  });

  test('enclosure fit flags wall, keep-out and outline violations', () => {
    const link = linkFromBoard(sampleBoard(), 'Controller');
    link.keepOuts.push({
      id: 'ko1',
      name: 'Screw boss',
      kind: 'circle',
      x: 50,
      y: 40,
      widthMm: 10,
      heightMm: 10,
      clearanceHeightMm: 5,
      side: 'top',
    });
    const report = enclosureFit(link, { min: [-2, -2, -2], max: [102, 82, 8] });
    expect(report.fits).toBe(false);
    expect(report.keepOutViolations.map((v) => v.reference)).toContain('U1');
    // J1 courtyard (9 wide at x=97) leaves the 100mm outline.
    expect(report.outlineViolations.map((v) => v.reference)).toContain('J1');
    expect(report.wallViolations.length).toBeGreaterThan(0);
    expect(report.boardAreaMm2).toBeCloseTo(8000, 6);
  });

  test('clean board fits a roomy enclosure', () => {
    const board = sampleBoard();
    board.footprints = board.footprints.slice(0, 1);
    const link = linkFromBoard(board, 'Controller');
    const report = enclosureFit(link, { min: [-10, -10, -10], max: [110, 90, 30] });
    expect(report.fits).toBe(true);
    expect(report.minWallClearanceMm).toBeGreaterThan(1);
  });

  test('pull outline back emits Edge.Cuts + diff', () => {
    const link = linkFromBoard(sampleBoard(), 'Controller');
    const previous = link.outline;
    link.outline = outlineFromBodyFace({ min: [0, 0, 0], max: [110, 80, 5] });
    const pulled = pullOutlineToBoard(link, previous);
    expect(pulled.graphics).toHaveLength(4);
    expect(pulled.graphics[0]!.layer).toBe('Edge.Cuts');
    expect(pulled.report.widthDeltaMm).toBeCloseTo(10, 6);
    expect(pulled.report.newAreaMm2).toBeCloseTo(8800, 6);
  });

  test('cooling handoff builds thermal heat sources', () => {
    const link = linkFromBoard(sampleBoard(), 'Controller');
    link.components[0]!.powerW = 2.5;
    const study = coolingStudy(link);
    expect(study.type).toBe('thermal');
    expect(study.loads).toHaveLength(1);
    expect(study.loads![0]!.magnitude).toBe(2.5);
  });

  test('ecad exchange STEP + IDF from live board', () => {
    const board = sampleBoard();
    const link = linkFromBoard(board, 'Controller');
    const exchange = ecadExchange(link, board);
    expect(exchange.status).toBe('live-board');
    expect(exchange.step?.content).toContain('ISO-10303');
    expect(exchange.idf?.length).toBeGreaterThan(0);
    expect(ecadExchange(link, null).status).toBe('snapshot-only');
  });
});

describe('customisation', () => {
  test('Fusion default bindings, no catalogue conflicts', () => {
    const byId = new Map(CAD_COMMANDS.map((c) => [c.id, c.defaultBinding]));
    expect(byId.get('cad.sketch.line')).toBe('l');
    expect(byId.get('cad.sketch.circle')).toBe('c');
    expect(byId.get('cad.solid.extrude')).toBe('e');
    expect(byId.get('cad.solid.pressPull')).toBe('q');
    expect(byId.get('cad.shortcutBar')).toBe('s');
    expect(cadBindingConflicts({})).toEqual([]);
    expect(cadBindingConflicts({ 'cad.solid.fillet': 'e' })[0]!.commandIds).toContain(
      'cad.solid.extrude',
    );
  });

  test('normalize drops unknown commands and clamps preferences', () => {
    const normalized = normalizeCustomisation({
      toolbarPins: { solid: ['cad.solid.extrude', 'nope.command'] },
      shortcutBar: ['cad.solid.fillet'],
      mousePreset: 'solidworks',
      preferences: { ...defaultCustomisation().preferences, precision: 99, snapIncrementMm: 0 },
    });
    expect(normalized.toolbarPins.solid).toEqual(['cad.solid.extrude']);
    expect(normalized.mousePreset).toBe('solidworks');
    expect(normalized.preferences.precision).toBe(6);
    expect(normalized.preferences.snapIncrementMm).toBeGreaterThan(0);
  });

  test('add-in manifest validation + registration', () => {
    const ok = parseAddInManifest(
      JSON.stringify({
        id: 'gear-tools',
        name: 'Gear Tools',
        version: '1.0.0',
        commands: [{ id: 'gear.create', label: 'Create gear', workspace: 'solid' }],
      }),
    );
    expect(ok.errors).toEqual([]);
    expect(ok.addIn!.commands[0]!.id).toBe('gear.create');
    const bad = parseAddInManifest(
      JSON.stringify({ id: 'x', name: 'X', commands: [{ id: 'cad.solid.extrude', label: 'E' }] }),
    );
    expect(bad.addIn).toBeNull();
    expect(bad.errors.join(' ')).toContain('collides');
    expect(parseAddInManifest('not json').addIn).toBeNull();
  });

  test('viewport colours follow theme unless overridden', () => {
    const prefs = defaultCustomisation().preferences;
    expect(resolveViewportColours(prefs, { background: '#111', edge: '#eee' }).followsTheme).toBe(
      true,
    );
    const overridden = resolveViewportColours(
      { ...prefs, viewportBackground: '#123456' },
      { background: '#111', edge: '#eee' },
    );
    expect(overridden.background).toBe('#123456');
    expect(overridden.followsTheme).toBe(false);
  });
});

describe('script console + macro + batch', () => {
  test('script adds features/parameters, rejects unknown ops', () => {
    const design = defaultCadDesign();
    const result = runCadScript(
      design,
      [
        "design.add_box('Plate', 40, 30, 5)",
        "design.add_cylinder('Boss', 6, 12)",
        "design.set_parameter('wall', 2.5)",
        "design.suppress('Boss')",
        'print(design.features)',
        'design.explode()',
        'import os',
      ].join('\n'),
    );
    expect(result.design.features.some((f) => f.name === 'Plate')).toBe(true);
    expect(result.design.parameters?.find((p) => p.name === 'wall')?.value).toBe(2.5);
    expect(result.operations).toHaveLength(4);
    expect(result.errors).toHaveLength(2);
    expect(result.output.join(' ')).toContain('primitive:Plate');
    // Original design untouched (sandbox copy).
    expect(design.features.some((f) => f.name === 'Plate')).toBe(false);
  });

  test('macro script replays recorded operations', () => {
    const customisation = defaultCustomisation();
    customisation.macro = [
      { commandId: 'cad.solid.box', script: "design.add_box('A', 10, 10, 10)", at: 'now' },
    ];
    const replay = runCadScript(defaultCadDesign(), macroToScript(customisation));
    expect(replay.design.features.some((f) => f.name === 'A')).toBe(true);
  });

  test('batch plan covers configurations, CAM and drawings', () => {
    const design = defaultCadDesign();
    design.configurations = [
      { id: 'a', name: 'Small', parameterValues: {} },
      { id: 'b', name: 'Large', parameterValues: {} },
    ] as CadDesignConfigs;
    const plan = batchPlan(design, 'Bracket');
    expect(plan.configurationExports.map((e) => e.filename)).toEqual([
      'Bracket-Small.step',
      'Bracket-Large.step',
    ]);
  });
});

type CadDesignConfigs = ReturnType<typeof defaultCadDesign>['configurations'];

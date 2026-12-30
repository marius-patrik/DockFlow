import { describe, expect, test } from 'bun:test';
import { applyStackupPreset } from '../../../packages/client/src/lib/kicad/apply-stackup-preset';
import { emptyBoard, netIdFor } from '../../../packages/client/src/lib/kicad/board';
import { boardLayersForSetup } from '../../../packages/client/src/lib/kicad/board-layers-for-setup';
import { boardStatistics } from '../../../packages/client/src/lib/kicad/board-statistics';
import { connectivitySummary } from '../../../packages/client/src/lib/kicad/connectivity-summary';
import { copperLayerId } from '../../../packages/client/src/lib/kicad/copper-layer-id';
import { copperLayerNames } from '../../../packages/client/src/lib/kicad/copper-layer-names';
import { defaultBoardDesignSetup } from '../../../packages/client/src/lib/kicad/default-board-design-setup';
import { defaultNetClass } from '../../../packages/client/src/lib/kicad/default-net-class';
import { diffPairs } from '../../../packages/client/src/lib/kicad/diff-pairs';
import { drcReport } from '../../../packages/client/src/lib/kicad/drc-report';
import { effectiveClearanceMm } from '../../../packages/client/src/lib/kicad/effective-clearance-mm';
import { formatLength } from '../../../packages/client/src/lib/kicad/format-length';
import { netPatternMatches } from '../../../packages/client/src/lib/kicad/net-pattern-matches';
import { parseLengthMm } from '../../../packages/client/src/lib/kicad/parse-length-mm';
import { parseStackup } from '../../../packages/client/src/lib/kicad/parse-stackup';
import { resolveNetClass } from '../../../packages/client/src/lib/kicad/resolve-net-class';
import { runDrcFull } from '../../../packages/client/src/lib/kicad/run-drc-full';
import { serializeStackup } from '../../../packages/client/src/lib/kicad/serialize-stackup';
import { stackupThicknessMm } from '../../../packages/client/src/lib/kicad/stackup-thickness-mm';
import { validateBoardDesignSetup } from '../../../packages/client/src/lib/kicad/validate-board-design-setup';

describe('layers + stackup', () => {
  test('copper layer names/ids 1-32', () => {
    expect(copperLayerNames(1)).toEqual(['F.Cu']);
    expect(copperLayerNames(4)).toEqual(['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu']);
    expect(copperLayerNames(32)).toHaveLength(32);
    expect(copperLayerNames(99)).toHaveLength(32);
    expect(copperLayerId('In30.Cu')).toBe(62);
  });
  test('setup layers honour type + disabled technical', () => {
    const setup = defaultBoardDesignSetup();
    setup.copperLayers = 4;
    setup.layerTypes['In1.Cu'] = 'power';
    setup.disabledTechnicalLayers = ['Eco1.User'];
    const layers = boardLayersForSetup(setup);
    expect(layers.find((l) => l.name === 'In1.Cu')?.type).toBe('power');
    expect(layers.some((l) => l.name === 'Eco1.User')).toBe(false);
  });
  test('presets + thickness + validation', () => {
    const setup = applyStackupPreset(defaultBoardDesignSetup(), '4l-1.6');
    expect(setup.copperLayers).toBe(4);
    expect(stackupThicknessMm(setup.stackup)).toBeCloseTo(1.6, 2);
    expect(validateBoardDesignSetup(setup)).toEqual([]);
    setup.netClasses.push(defaultNetClass());
    expect(validateBoardDesignSetup(setup).join()).toContain('Duplicate');
  });
  test('stackup sexpr round-trip', () => {
    const setup = applyStackupPreset(defaultBoardDesignSetup(), '6l-1.6');
    const parsed = parseStackup(serializeStackup(setup.stackup));
    expect(parsed.entries).toHaveLength(setup.stackup.entries.length);
    expect(parsed.copperFinish).toBe('ENIG');
    expect(stackupThicknessMm(parsed)).toBeCloseTo(stackupThicknessMm(setup.stackup), 6);
  });
});

describe('units + net classes', () => {
  test('per-field unit parsing', () => {
    expect(parseLengthMm('0.2mm')).toBeCloseTo(0.2);
    expect(parseLengthMm('8mil')).toBeCloseTo(0.2032);
    expect(parseLengthMm('0.01in')).toBeCloseTo(0.254);
    expect(parseLengthMm('10', 'mil')).toBeCloseTo(0.254);
    expect(formatLength(0.254, 'mil')).toBe('10.0mil');
    expect(() => parseLengthMm('wide')).toThrow();
  });
  test('pattern + membership resolution', () => {
    const setup = defaultBoardDesignSetup();
    const hv = { ...defaultNetClass('HV'), clearance: 2.5, priority: 10, patterns: ['HV_*'] };
    const power = { ...defaultNetClass('Power'), clearance: 0.5, priority: 5, members: ['HV_BUS'] };
    setup.netClasses.push(hv, power);
    expect(netPatternMatches('USB?_P', 'USB1_P')).toBe(true);
    expect(resolveNetClass(setup, 'HV_MAINS').name).toBe('HV');
    expect(resolveNetClass(setup, 'HV_BUS').name).toBe('Power'); // membership beats pattern
    expect(resolveNetClass(setup, 'GND').name).toBe('Default');
    expect(effectiveClearanceMm(setup, 'HV_MAINS', 'GND')).toBe(2.5);
  });
});

function fixtureBoard() {
  const board = emptyBoard();
  const hv = netIdFor(board, 'HV_MAINS');
  const gnd = netIdFor(board, 'GND');
  const usbP = netIdFor(board, 'USB_P');
  const usbN = netIdFor(board, 'USB_N');
  board.graphics.push({
    uuid: 'outline',
    kind: 'rect',
    layer: 'Edge.Cuts',
    start: [0, 0],
    end: [50, 40],
    width: 0.1,
  });
  // HV track 0.5mm from GND track: fine for Default, violates HV class 2.5mm.
  board.tracks.push(
    { uuid: 't1', start: [5, 10], end: [20, 10], width: 0.25, layer: 'F.Cu', netId: hv },
    { uuid: 't2', start: [5, 10.75], end: [20, 10.75], width: 0.25, layer: 'F.Cu', netId: gnd },
    // Diff pair: P 20mm, N 10mm -> 10mm skew; width 0.25 != class 0.2.
    { uuid: 't3', start: [5, 20], end: [25, 20], width: 0.25, layer: 'F.Cu', netId: usbP },
    { uuid: 't4', start: [5, 21], end: [15, 21], width: 0.25, layer: 'F.Cu', netId: usbN },
    // Too thin + too close to edge.
    { uuid: 't5', start: [1, 0.2], end: [10, 0.2], width: 0.1, layer: 'B.Cu', netId: gnd },
  );
  board.vias.push(
    { uuid: 'v1', x: 30, y: 10, size: 0.4, drill: 0.35, layers: ['F.Cu', 'B.Cu'], netId: gnd },
    { uuid: 'v2', x: 30.5, y: 10, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: gnd },
  );
  board.graphics.push({
    uuid: 'silk',
    kind: 'line',
    layer: 'F.SilkS',
    start: [30, 10],
    end: [34, 10],
    width: 0.05,
  });
  return board;
}

describe('expanded DRC + statistics', () => {
  test('net-class clearance, constraints, diff pair', () => {
    const setup = defaultBoardDesignSetup();
    setup.netClasses.push({
      ...defaultNetClass('HV'),
      clearance: 2.5,
      priority: 10,
      patterns: ['HV_*'],
    });
    const markers = runDrcFull(fixtureBoard(), setup);
    const rules = markers.map((m) => m.rule);
    expect(rules).toContain('clearance');
    expect(markers.find((m) => m.rule === 'clearance')?.message).toContain('2.5mm');
    expect(rules).toContain('track_width');
    expect(rules).toContain('copper_to_edge');
    expect(rules).toContain('via_diameter');
    expect(rules).toContain('annular_ring');
    expect(rules).toContain('hole_to_hole');
    expect(rules).toContain('diff_pair_skew');
    expect(rules).toContain('diff_pair_width');
  });
  test('severity config + exclusions + report formats', () => {
    const board = fixtureBoard();
    const markers = runDrcFull(board, defaultBoardDesignSetup(), {
      severities: { track_width: 'ignore', copper_to_edge: 'warning' },
      exclusions: [{ rule: 'via_diameter' }],
    });
    expect(markers.some((m) => m.rule === 'track_width')).toBe(false);
    expect(markers.some((m) => m.rule === 'via_diameter')).toBe(false);
    expect(markers.find((m) => m.rule === 'copper_to_edge')?.severity).toBe('warning');
    expect(drcReport(markers, 'json')).toContain('"markers"');
    expect(drcReport(markers, 'html')).toContain('<table>');
    expect(drcReport([], 'text')).toContain('clean');
  });
  test('diff pairs, connectivity, statistics', () => {
    const board = fixtureBoard();
    const pairs = diffPairs(board);
    expect(pairs).toHaveLength(1);
    expect(pairs[0]?.skewMm).toBeCloseTo(10);
    expect(connectivitySummary(board).percent).toBe(100); // no pads
    const stats = boardStatistics(board);
    expect(stats.tracks).toBe(5);
    expect(stats.outlineAreaMm2).toBe(2000);
    expect(stats.drillSizesMm).toEqual([0.3, 0.35]);
  });
});

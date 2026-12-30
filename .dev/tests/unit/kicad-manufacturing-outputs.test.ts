import { describe, expect, test } from 'bun:test';
import {
  emptyBoard,
  instantiateFootprint,
  netIdFor,
} from '../../../packages/client/src/lib/kicad/board';
import { boardFingerprint } from '../../../packages/client/src/lib/kicad/board-fingerprint';
import { fabBundle } from '../../../packages/client/src/lib/kicad/fab-bundle';
import { interactiveBomHtml } from '../../../packages/client/src/lib/kicad/interactive-bom-html';
import { ipc2581File } from '../../../packages/client/src/lib/kicad/ipc2581-file';
import {
  assemblyDrawing,
  BUILTIN_JOBS,
  fabricationDrawing,
  plotLayer,
} from '../../../packages/client/src/lib/kicad/manufacturing-outputs';
import { odbPlusFiles } from '../../../packages/client/src/lib/kicad/odb-plus-files';
import { plotDrill } from '../../../packages/client/src/lib/kicad/plot-drill';
import { plotGerbers } from '../../../packages/client/src/lib/kicad/plot-gerbers';
import { positionFile } from '../../../packages/client/src/lib/kicad/position-file';
import { preflight } from '../../../packages/client/src/lib/kicad/preflight';
import { runOutputJob } from '../../../packages/client/src/lib/kicad/run-output-job';
import { emptySchematic } from '../../../packages/client/src/lib/kicad/schematic';
import { variantBundle } from '../../../packages/client/src/lib/kicad/variant-bundle';

function fixtureBoard() {
  const board = emptyBoard();
  const r1 = instantiateFootprint('Resistor_SMD:R_0603_1608Metric', 'R1', '10k', 20, 20);
  const c1 = instantiateFootprint('Capacitor_SMD:C_0603_1608Metric', 'C1', '100n', 30, 20);
  c1.layer = 'B.Cu';
  const net = netIdFor(board, 'NET1');
  const pad = r1.pads[0];
  if (pad) pad.netId = net;
  board.footprints = [r1, c1];
  board.tracks = [
    { uuid: 't1', start: [19.2, 20], end: [30, 20], width: 0.25, layer: 'F.Cu', netId: net },
  ];
  board.vias = [
    { uuid: 'v1', x: 25, y: 25, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: net },
  ];
  board.graphics = [
    { uuid: 'g1', kind: 'rect', layer: 'Edge.Cuts', start: [10, 10], end: [40, 35], width: 0.1 },
    {
      uuid: 'g2',
      kind: 'text',
      layer: 'F.SilkS',
      start: [15, 15],
      end: [15, 15],
      width: 0.15,
      text: 'REV A',
    },
  ];
  return board;
}

describe('gerber/drill/position options', () => {
  test('gerber units, decimal places, aperture macro, origin', () => {
    const board = fixtureBoard();
    const inch = plotGerbers(board, { units: 'inch', decimalPlaces: 5, apertureMacros: true });
    expect(inch[0]?.content).toContain('%MOIN*%');
    expect(inch[0]?.content).toContain('%FSLAX45Y45*%');
    expect(inch[0]?.content).toContain('%AMRoundRect*');
    const shifted = plotGerbers(board, { origin: [10, 10] });
    const plain = plotGerbers(board);
    expect(shifted[0]?.content).not.toBe(plain[0]?.content);
  });
  test('drill zeros, units, minimal header, origin', () => {
    const board = fixtureBoard();
    const drill = plotDrill(board, { separate: false, zeros: 'suppress-leading' })[0];
    expect(drill?.content).toContain('METRIC,LZ');
    const inch = plotDrill(board, { separate: false, units: 'inch', minimalHeader: true })[0];
    expect(inch?.content).toContain('INCH,DECIMAL');
    expect(inch?.content.split('\n')[0]).toBe('M48');
  });
  test('position gerber + DNP filtering', () => {
    const board = fixtureBoard();
    const gerber = positionFile(board, { format: 'gerber', variant: 'lite' });
    expect(gerber.filename).toBe('positions.gbr');
    expect(gerber.content).toContain('Component');
    expect(gerber.content).toContain('R1');
    const filtered = positionFile(board, { dnpReferences: ['C1'] });
    expect(filtered.content).toContain('R1');
    expect(filtered.content.match(/C1|R1/g)).toEqual(['R1']);
  });
});

describe('fab presets + stale detection', () => {
  test('jlcpcb naming', () => {
    const files = fabBundle(fixtureBoard(), 'jlcpcb', 'demo');
    const names = files.map((file) => file.filename);
    expect(names).toContain('demo.GTL');
    expect(names).toContain('demo.GBL');
    expect(names).toContain('demo.GKO');
    expect(names).toContain('demo.DRL');
    expect(names).toContain('demo-pos.csv');
  });
  test('eurocircuits naming', () => {
    const names = fabBundle(fixtureBoard(), 'eurocircuits', 'demo').map((f) => f.filename);
    expect(names).toContain('demo.top');
    expect(names).toContain('demo.outline');
  });
  test('fingerprint changes with board, preflight flags stale', () => {
    const board = fixtureBoard();
    const before = boardFingerprint(board);
    expect(preflight(board, before).stale).toBe(false);
    const moved = fixtureBoard();
    const fp = moved.footprints[0];
    if (fp) fp.x += 1;
    expect(boardFingerprint(moved)).not.toBe(before);
    expect(preflight(moved, before).stale).toBe(true);
  });
});

describe('ipc2581 + odb++', () => {
  test('ipc2581 contains components, nets, stackup', () => {
    const file = ipc2581File(fixtureBoard(), emptySchematic(), 'demo');
    expect(file.filename).toBe('demo.xml');
    expect(file.content).toContain('<IPC-2581');
    expect(file.content).toContain('refDes="R1"');
    expect(file.content).toContain('<Net name="NET1">');
    expect(file.content).toContain('overallThickness="1.6"');
  });
  test('odb++ structure', () => {
    const files = odbPlusFiles(fixtureBoard(), 'demo');
    const names = files.map((file) => file.filename);
    expect(names).toContain('matrix/matrix');
    expect(names).toContain('steps/pcb/layers/f_cu/features');
    expect(names).toContain('steps/pcb/components');
    expect(names).toContain('steps/pcb/netlist/cadnet');
    expect(files.find((f) => f.filename === 'steps/pcb/components')?.content).toContain('R1');
  });
});

describe('plots + drawings', () => {
  test('all plot formats', () => {
    const board = fixtureBoard();
    expect(plotLayer(board, 'F.Cu', 'svg').content).toContain('<svg');
    expect(plotLayer(board, 'F.Cu', 'dxf').content).toContain('ENTITIES');
    expect(plotLayer(board, 'F.Cu', 'hpgl').content).toContain('IN;');
    expect(plotLayer(board, 'F.Cu', 'ps').content).toContain('%!PS-Adobe');
    expect(plotLayer(board, 'F.Cu', 'pdf').content.startsWith('%PDF-1.4')).toBe(true);
    const mirrored = plotLayer(board, 'B.Cu', 'svg', { mirror: true, scale: 2, colour: false });
    expect(mirrored.content).toContain('#000000');
  });
  test('assembly + fabrication drawings', () => {
    const board = fixtureBoard();
    const top = assemblyDrawing(board, 'top', 'svg', ['R1']);
    expect(top.content).toContain('R1 DNP');
    expect(assemblyDrawing(board, 'bottom', 'pdf').content.startsWith('%PDF')).toBe(true);
    const fab = fabricationDrawing(board, 'svg');
    expect(fab.content).toContain('Stackup');
    expect(fab.content).toContain('Drill table');
    expect(fab.content).toContain('mm');
    expect(fabricationDrawing(board, 'pdf').content.startsWith('%PDF')).toBe(true);
  });
  test('interactive bom highlights on hover', () => {
    const html = interactiveBomHtml(fixtureBoard()).content;
    expect(html).toContain('data-ref="R1"');
    expect(html).toContain('fp-R1');
    expect(html).toContain('mouseenter');
  });
});

describe('job sets + variants', () => {
  test('full release job bundles everything with manifest', () => {
    const job = BUILTIN_JOBS.find((entry) => entry.name === 'Full release');
    if (!job) throw new Error('missing job');
    const result = runOutputJob(fixtureBoard(), emptySchematic(), job, {
      projectName: 'demo',
      variant: 'lite',
      dnpReferences: ['C1'],
    });
    const names = result.files.map((file) => file.filename);
    expect(names.some((name) => name.endsWith('demo.GTL'))).toBe(true);
    expect(names.some((name) => name.endsWith('demo.xml'))).toBe(true);
    expect(names.some((name) => name.includes('matrix/matrix'))).toBe(true);
    expect(names.some((name) => name.endsWith('MANIFEST.txt'))).toBe(true);
    expect(result.manifest).toContain('DNP: C1');
    expect(result.fingerprint).toBe(boardFingerprint(fixtureBoard()));
  });
  test('variant bundle DNP report', () => {
    const files = variantBundle(fixtureBoard(), emptySchematic(), 'lite', ['C1']);
    const report = files.find((file) => file.filename.includes('dnp-report'));
    expect(report?.content).toContain('Variant: lite');
    expect(report?.content).toContain('DNP (1): C1');
    const position = files.find((file) => file.filename === 'positions.csv');
    expect(position?.content.match(/C1|R1/g)).toEqual(['R1']);
  });
});

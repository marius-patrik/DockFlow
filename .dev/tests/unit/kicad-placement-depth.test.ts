import { describe, expect, test } from 'bun:test';
import {
  emptyBoard,
  FOOTPRINT_LIBRARY,
  instantiateFootprint,
  parseBoard,
  serializeBoard,
} from '../../../packages/client/src/lib/kicad/board';
import { copyGroup } from '../../../packages/client/src/lib/kicad/copy-group';
import { courtyardHalos } from '../../../packages/client/src/lib/kicad/courtyard-halos';
import { createGroup } from '../../../packages/client/src/lib/kicad/create-group';
import { editableFromBoardFootprint } from '../../../packages/client/src/lib/kicad/footprint-editor';
import { moveGroup } from '../../../packages/client/src/lib/kicad/move-group';
import { ratsnestView } from '../../../packages/client/src/lib/kicad/ratsnest-view';
import { rotateGroup } from '../../../packages/client/src/lib/kicad/rotate-group';
import { setFootprintProperties } from '../../../packages/client/src/lib/kicad/set-footprint-properties';
import { setItemsLocked } from '../../../packages/client/src/lib/kicad/set-items-locked';
import { swapFootprint } from '../../../packages/client/src/lib/kicad/swap-footprint';
import { updateFootprintsFromLibrary } from '../../../packages/client/src/lib/kicad/update-footprints-from-library';

function fixture() {
  const board = emptyBoard();
  board.nets = [
    { id: 0, name: '' },
    { id: 1, name: 'GND' },
    { id: 2, name: 'VCC' },
  ];
  const r1 = instantiateFootprint('Resistor_SMD:R_0603_1608Metric', 'R1', '10k', 10, 10);
  r1.pads[0]!.netId = 1;
  r1.pads[1]!.netId = 2;
  const r2 = instantiateFootprint('Resistor_SMD:R_0603_1608Metric', 'R2', '10k', 30, 10);
  r2.pads[0]!.netId = 1;
  board.footprints = [r1, r2];
  board.tracks = [
    { uuid: 'track-1', start: [10, 10], end: [20, 10], width: 0.25, layer: 'F.Cu', netId: 1 },
  ];
  board.graphics = [
    { uuid: 'gr-1', kind: 'line', layer: 'F.SilkS', start: [0, 0], end: [5, 0], width: 0.15 },
  ];
  return board;
}
const template = (libId: string) => {
  const entry = FOOTPRINT_LIBRARY[libId]!;
  return {
    libId,
    pads: entry.pads.map((pad) => ({ ...pad, layers: [...pad.layers], netId: 0 })),
    courtyardWidth: entry.courtyard[0],
    courtyardHeight: entry.courtyard[1],
  };
};

describe('kicad placement depth (slice 37)', () => {
  test('properties: reference uniqueness, fields, flags, locked refusal', () => {
    const board = fixture();
    const r1 = board.footprints[0]!;
    const result = setFootprintProperties(board, r1.uuid, {
      value: '4k7',
      fields: { MPN: 'RC0603', Supplier: 'LCSC' },
      dnp: true,
      excludeFromBom: true,
    });
    expect(result.footprint.value).toBe('4k7');
    expect(result.footprint.fields).toEqual({ MPN: 'RC0603', Supplier: 'LCSC' });
    expect(result.footprint.dnp).toBe(true);
    const cleared = setFootprintProperties(result.board, r1.uuid, {
      fields: { Supplier: null },
      dnp: false,
    });
    expect(cleared.footprint.fields).toEqual({ MPN: 'RC0603' });
    expect(cleared.footprint.dnp).toBeUndefined();
    expect(() => setFootprintProperties(board, r1.uuid, { reference: 'R2' })).toThrow(
      'already used',
    );
    expect(() => setFootprintProperties(board, r1.uuid, { reference: ' ' })).toThrow();
    const locked = setItemsLocked(board, [r1.uuid], true).board;
    expect(() => setFootprintProperties(locked, r1.uuid, { value: 'x' })).toThrow('locked');
  });

  test('fields/flags/locks/groups round-trip through .kicad_pcb', () => {
    const board = fixture();
    const r1 = board.footprints[0]!;
    let next = setFootprintProperties(board, r1.uuid, {
      fields: { MPN: 'RC0603' },
      dnp: true,
      excludeFromPos: true,
      boardOnly: true,
    }).board;
    next = setItemsLocked(next, ['track-1', 'gr-1'], true).board;
    next = createGroup(next, 'Power', [r1.uuid, 'track-1']).board;
    const text = serializeBoard(next);
    expect(text).toContain('exclude_from_pos_files');
    expect(text).toContain('(group "Power"');
    const parsed = parseBoard(text);
    const parsedR1 = parsed.footprints.find((fp) => fp.reference === 'R1')!;
    expect(parsedR1.fields).toEqual({ MPN: 'RC0603' });
    expect(parsedR1.dnp).toBe(true);
    expect(parsedR1.excludeFromPos).toBe(true);
    expect(parsedR1.boardOnly).toBe(true);
    expect(parsed.tracks[0]?.locked).toBe(true);
    expect(parsed.graphics[0]?.locked).toBe(true);
    expect(parsed.groups?.[0]?.name).toBe('Power');
    expect(parsed.groups?.[0]?.members).toHaveLength(2);
  });

  test('swap keeps position/nets, reports pad delta; update skips locked', () => {
    const board = fixture();
    const r1 = board.footprints[0]!;
    const swapped = swapFootprint(board, r1.uuid, template('Package_TO_SOT_SMD:SOT-23'));
    expect(swapped.report).toMatchObject({ padsKept: 2, padsAdded: ['3'], padsRemoved: [] });
    const fp = swapped.board.footprints[0]!;
    expect(fp.libId).toBe('Package_TO_SOT_SMD:SOT-23');
    expect([fp.x, fp.y, fp.reference]).toEqual([10, 10, 'R1']);
    expect(fp.pads.map((pad) => pad.netId)).toEqual([1, 2, 0]);

    const lockedBoard = setItemsLocked(board, [board.footprints[1]!.uuid], true).board;
    const updated = updateFootprintsFromLibrary(lockedBoard, [
      template('Resistor_SMD:R_0603_1608Metric'),
    ]);
    expect(updated.reports).toHaveLength(2);
    expect(updated.reports.filter((report) => report.skippedLocked)).toHaveLength(1);
    const perFootprint = updateFootprintsFromLibrary(
      board,
      [template('Resistor_SMD:R_0603_1608Metric')],
      [r1.uuid],
    );
    expect(perFootprint.reports).toHaveLength(1);
  });

  test('item locks count per kind and report unknown', () => {
    const board = fixture();
    const result = setItemsLocked(
      board,
      [board.footprints[0]!.uuid, 'track-1', 'gr-1', 'nope'],
      true,
    );
    expect([result.footprints, result.tracks, result.graphics]).toEqual([1, 1, 1]);
    expect(result.unknown).toEqual(['nope']);
    const unlocked = setItemsLocked(result.board, ['track-1'], false);
    expect(unlocked.board.tracks[0]?.locked).toBeUndefined();
  });

  test('groups move/rotate/copy as one, locked members stay', () => {
    const board = fixture();
    const [r1, r2] = board.footprints as [
      (typeof board.footprints)[0],
      (typeof board.footprints)[0],
    ];
    const grouped = createGroup(board, 'Pair', [r1.uuid, r2.uuid, 'track-1']).board;
    const group = grouped.groups![0]!;
    const moved = moveGroup(grouped, group.uuid, 5, -2);
    expect(moved.board.footprints.map((fp) => [fp.x, fp.y])).toEqual([
      [15, 8],
      [35, 8],
    ]);
    expect(moved.board.tracks[0]?.start).toEqual([15, 8]);

    const lockedBoard = setItemsLocked(grouped, [r2.uuid], true).board;
    const rotated = rotateGroup(lockedBoard, group.uuid, 90, [10, 10]);
    expect(rotated.skippedLocked).toEqual([r2.uuid]);
    expect(rotated.board.footprints[1]?.x).toBe(30);
    expect(rotated.board.footprints[0]?.angle).toBe(90);

    const copied = copyGroup(grouped, group.uuid, 0, 20);
    expect(copied.created).toHaveLength(3);
    expect(copied.board.footprints.map((fp) => fp.reference)).toEqual(['R1', 'R2', 'R3', 'R4']);
    expect(copied.group?.name).toBe('Pair copy');
    expect(copied.board.groups).toHaveLength(2);
  });

  test('ratsnest view: footprint-local, net-class colour/visibility', () => {
    const board = fixture();
    const all = ratsnestView(board, {
      mode: 'all',
      netClassOf: (net) =>
        net === 'GND' ? { name: 'Power', colour: '#FF0000', visible: false } : { name: 'Default' },
    });
    expect(all.length).toBeGreaterThan(0);
    const gnd = all.find((line) => line.net === 'GND');
    expect(gnd).toMatchObject({ netClass: 'Power', colour: '#ff0000', visible: false });
    const local = ratsnestView(board, {
      mode: 'footprint',
      footprintUuid: board.footprints[0]!.uuid,
    });
    expect(
      local.every((line) => line.fromRef.startsWith('R1.') || line.toRef.startsWith('R1.')),
    ).toBe(true);
    const byNet = ratsnestView(board, { mode: 'net', netId: 2 });
    expect(byNet.every((line) => line.netId === 2)).toBe(true);
  });

  test('courtyard halos expand by clearance and report overlaps', () => {
    const board = fixture();
    board.footprints[1]!.x = 11;
    const report = courtyardHalos(board, 0.25);
    expect(report.halos).toHaveLength(2);
    const halo = report.halos[0]!;
    expect(halo.halo.right - halo.courtyard.right).toBeCloseTo(0.25);
    expect(report.courtyardOverlaps).toEqual([['R1', 'R2']]);
    const far = courtyardHalos(fixture(), 0.25);
    expect(far.courtyardOverlaps).toEqual([]);
    expect(() => courtyardHalos(board, -1)).toThrow();
  });

  test('editable seed from board footprint carries pads and flags', () => {
    const board = fixture();
    const seeded = editableFromBoardFootprint({ ...board.footprints[0]!, dnp: true });
    expect(seeded.libId).toBe('Resistor_SMD:R_0603_1608Metric');
    expect(seeded.library).toBe('Resistor_SMD');
    expect(seeded.name).toBe('R_0603_1608Metric');
    expect(seeded.pads).toHaveLength(2);
    expect(seeded.dnp).toBe(true);
  });
});

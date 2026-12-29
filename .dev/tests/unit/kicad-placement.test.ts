import { describe, expect, test } from 'bun:test';
import { emptyBoard, instantiateFootprint } from '../../../packages/client/src/lib/kicad/board';
import {
  alignFootprints,
  arrangeCircle,
  arrangeGrid,
  arrayFootprint,
  distributeFootprints,
  duplicateFootprint,
  footprintBounds,
  nextReference,
  setFootprintPosition,
  setFootprintsLocked,
} from '../../../packages/client/src/lib/kicad/placement';

function boardWith(refs: Array<[string, number, number]>) {
  const board = emptyBoard();
  board.footprints = refs.map(([reference, x, y]) =>
    instantiateFootprint('Resistor_SMD:R_0603_1608Metric', reference, '10k', x, y),
  );
  return board;
}
const byRef = (board: ReturnType<typeof boardWith>, reference: string) =>
  board.footprints.find((fp) => fp.reference === reference) as (typeof board.footprints)[number];

describe('kicad placement', () => {
  test('align uses courtyard edges and skips locked', () => {
    const board = boardWith([
      ['R1', 10, 10],
      ['R2', 20, 14],
      ['R3', 30, 30],
    ]);
    (board.footprints[2] as (typeof board.footprints)[number]).locked = true;
    const result = alignFootprints(
      board,
      board.footprints.map((fp) => fp.uuid),
      'left',
    );
    expect(result.skippedLocked).toHaveLength(1);
    expect(footprintBounds(byRef(result.board, 'R1')).left).toBeCloseTo(
      footprintBounds(byRef(result.board, 'R2')).left,
    );
    expect(byRef(result.board, 'R3').x).toBe(30);
    const centred = alignFootprints(
      board,
      board.footprints.slice(0, 2).map((fp) => fp.uuid),
      'center-y',
    );
    expect(byRef(centred.board, 'R1').y).toBe(byRef(centred.board, 'R2').y);
  });

  test('distribute keeps endpoints, equal centre spacing', () => {
    const board = boardWith([
      ['R1', 0, 5],
      ['R2', 3, 5],
      ['R3', 10, 5],
    ]);
    const result = distributeFootprints(
      board,
      board.footprints.map((fp) => fp.uuid),
      'horizontal',
    );
    expect(result.board.footprints.map((fp) => fp.x)).toEqual([0, 5, 10]);
    expect(() =>
      distributeFootprints(
        board,
        board.footprints.slice(0, 2).map((fp) => fp.uuid),
        'vertical',
      ),
    ).toThrow();
  });

  test('arrange grid by reference and circle with radial orientation', () => {
    const board = boardWith([
      ['R10', 0, 0],
      ['R2', 9, 9],
      ['R1', 5, 5],
    ]);
    const grid = arrangeGrid(
      board,
      board.footprints.map((fp) => fp.uuid),
      { columns: 2, pitchX: 10, pitchY: 8, originX: 100, originY: 50, order: 'reference' },
    );
    expect([byRef(grid.board, 'R1').x, byRef(grid.board, 'R1').y]).toEqual([100, 50]);
    expect([byRef(grid.board, 'R2').x, byRef(grid.board, 'R2').y]).toEqual([110, 50]);
    expect([byRef(grid.board, 'R10').x, byRef(grid.board, 'R10').y]).toEqual([100, 58]);

    const circle = arrangeCircle(
      board,
      board.footprints.slice(0, 2).map((fp) => fp.uuid),
      { radius: 20, centerX: 0, centerY: 0, startAngle: 0, orient: 'radial' },
    );
    expect(byRef(circle.board, 'R10').x).toBeCloseTo(20);
    expect(byRef(circle.board, 'R10').angle).toBe(90);
    expect(byRef(circle.board, 'R2').x).toBeCloseTo(-20);
  });

  test('duplicate and arrays number references sequentially, keep nets', () => {
    const board = boardWith([
      ['R7', 0, 0],
      ['R9', 50, 50],
    ]);
    (board.footprints[0] as (typeof board.footprints)[number]).pads[0]!.netId = 3;
    expect(nextReference(board, 'R7')).toBe('R8');
    const dup = duplicateFootprint(board, board.footprints[0]!.uuid, 5, 5);
    expect(dup.created).toHaveLength(1);
    expect(byRef(dup.board, 'R8').pads[0]?.netId).toBe(3);

    const linear = arrayFootprint(board, board.footprints[0]!.uuid, {
      kind: 'linear',
      count: 4,
      pitchX: 10,
      pitchY: 0,
    });
    expect(linear.board.footprints.map((fp) => fp.reference).sort()).toEqual([
      'R10',
      'R11',
      'R7',
      'R8',
      'R9',
    ]);
    expect(linear.board.footprints.filter((fp) => fp.y === 0).map((fp) => fp.x)).toEqual([
      0, 10, 20, 30,
    ]);

    const grid = arrayFootprint(board, board.footprints[0]!.uuid, {
      kind: 'grid',
      rows: 2,
      columns: 3,
      pitchX: 10,
      pitchY: 10,
    });
    expect(grid.created).toHaveLength(5);
    const circular = arrayFootprint(board, board.footprints[0]!.uuid, {
      kind: 'circular',
      count: 4,
      radius: 20,
      startAngle: 0,
      orient: 'tangent',
    });
    expect(circular.created).toHaveLength(3);
    expect(
      circular.board.footprints.some((fp) => Math.abs(fp.x) < 1e-6 && Math.abs(fp.y - 20) < 1e-6),
    ).toBe(true);
  });

  test('exact position, any angle, lock guard', () => {
    const board = boardWith([['U1', 1, 2]]);
    const uuid = board.footprints[0]!.uuid;
    const moved = setFootprintPosition(board, uuid, { x: 12.5, y: -3, angle: 405, layer: 'B.Cu' });
    expect(byRef(moved.board, 'U1')).toMatchObject({ x: 12.5, y: -3, angle: 45, layer: 'B.Cu' });
    const locked = setFootprintsLocked(moved.board, [uuid], true);
    expect(byRef(locked.board, 'U1').locked).toBe(true);
    expect(() => setFootprintPosition(locked.board, uuid, { x: 0 })).toThrow(/locked/);
    const unlocked = setFootprintPosition(locked.board, uuid, { locked: false, x: 0 });
    expect(byRef(unlocked.board, 'U1').x).toBe(0);
  });
});

import { describe, expect, test } from 'bun:test';
import { type Board, emptyBoard } from '../../../packages/client/src/lib/kicad/board';
import { boardWithRefilledZones } from '../../../packages/client/src/lib/kicad/board-with-refilled-zones';
import { refillZonesForHook } from '../../../packages/client/src/lib/kicad/refill-zones-for-hook';
import { shouldRefillZones } from '../../../packages/client/src/lib/kicad/should-refill-zones';
import { createZone } from '../../../packages/client/src/lib/kicad/zones';

const filled = [
  {
    layer: 'F.Cu',
    polygon: [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ] as Array<[number, number]>,
  },
];

function boardWithZone(): Board {
  const board = emptyBoard();
  board.zones = [
    createZone({
      netId: 1,
      layers: ['F.Cu'],
      polygon: [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
    }),
  ];
  return board;
}

describe('zone refill save/export hooks', () => {
  test('policy gates each trigger and empty boards never refill', () => {
    expect(shouldRefillZones({ refillOnSave: true, refillOnExport: false }, 'save', 1)).toBe(true);
    expect(shouldRefillZones({ refillOnSave: true, refillOnExport: false }, 'export', 1)).toBe(
      false,
    );
    expect(shouldRefillZones({ refillOnSave: false, refillOnExport: true }, 'export', 2)).toBe(
      true,
    );
    expect(shouldRefillZones({ refillOnSave: true, refillOnExport: true }, 'export', 0)).toBe(
      false,
    );
  });

  test('export hook refills and merges fresh fill into the exported board', async () => {
    const board = boardWithZone();
    let calls = 0;
    const result = await refillZonesForHook(
      board,
      'export',
      { refillOnSave: false, refillOnExport: true },
      async (input) => {
        calls += 1;
        return {
          board: { zones: input.zones.map((zone) => ({ ...zone, filledPolygons: filled })) },
          reports: [{ filledAreaMm2: 100 }],
        };
      },
    );
    expect(calls).toBe(1);
    expect(result.refilled).toBe(true);
    expect(result.reports).toHaveLength(1);
    expect(result.board.zones[0]?.filledPolygons).toEqual(filled);
    expect(board.zones[0]?.filledPolygons).toBeUndefined();
  });

  test('save hook passes the board through untouched when the policy is off', async () => {
    const board = boardWithZone();
    const result = await refillZonesForHook(
      board,
      'save',
      { refillOnSave: false, refillOnExport: true },
      async () => {
        throw new Error('refill must not run');
      },
    );
    expect(result.refilled).toBe(false);
    expect(result.board).toBe(board);
  });

  test('refill failure propagates so callers abort the save/export', async () => {
    await expect(
      refillZonesForHook(
        boardWithZone(),
        'export',
        { refillOnSave: false, refillOnExport: true },
        async () => {
          throw new Error('fill engine down');
        },
      ),
    ).rejects.toThrow('fill engine down');
  });

  test('merge keeps edits made during refill and drops deleted zones', () => {
    const board = boardWithZone();
    const zone = board.zones[0] as NonNullable<(typeof board.zones)[number]>;
    const edited: Board = {
      ...board,
      zones: [{ ...zone, name: 'renamed while refilling' }],
    };
    const merged = boardWithRefilledZones(edited, [
      { ...zone, name: 'stale name', filledPolygons: filled },
      { ...zone, uuid: 'deleted-zone', filledPolygons: filled },
    ]);
    expect(merged.zones).toHaveLength(1);
    expect(merged.zones[0]?.name).toBe('renamed while refilling');
    expect(merged.zones[0]?.filledPolygons).toEqual(filled);
  });
});

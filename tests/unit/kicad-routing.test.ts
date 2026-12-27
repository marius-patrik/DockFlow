import { describe, expect, test } from 'bun:test';
import { type Board, emptyBoard, type Track } from '../../src/lib/kicad/board';
import { defaultBoardDesignSetup } from '../../src/lib/kicad/board-setup';
import {
  arcTrack,
  breakTrack,
  cleanupBoard,
  cleanupReport,
  delayPs,
  dragCorner,
  dragTrackSegment,
  dragVia,
  editTracks,
  fanoutFootprint,
  healTracks,
  meanderPath,
  netLengthReadout,
  nextViaType,
  normalizeRoutingOptions,
  pathLength,
  placeVia,
  routeDiffPair,
  routePath,
  routeWithLayerSwitch,
  routingCollisions,
  shoveTracks,
  swapDiffPairPolarity,
  teardropPolygon,
  trackChain,
  tuneNetLength,
  unroute,
  viaShielding,
  viaSpan,
  viaStitching,
  walkAroundPath,
  widthChoices,
} from '../../src/lib/kicad/routing';

const track = (uuid: string, start: [number, number], end: [number, number], netId = 1): Track => ({
  uuid,
  start,
  end,
  width: 0.25,
  layer: 'F.Cu',
  netId,
});

function boardWith(tracks: Track[]): Board {
  const board = emptyBoard();
  board.nets = [
    { id: 0, name: '' },
    { id: 1, name: 'SIG' },
    { id: 2, name: 'GND' },
    { id: 3, name: 'USB_P' },
    { id: 4, name: 'USB_N' },
  ];
  board.tracks = tracks;
  return board;
}

describe('corner modes', () => {
  test('45 diagonal-first, 90 elbow both ways, free straight', () => {
    expect(routePath([0, 0], [10, 4], '45', false)).toEqual([
      [0, 0],
      [4, 4],
      [10, 4],
    ]);
    expect(routePath([0, 0], [10, 4], '90', true)).toEqual([
      [0, 0],
      [10, 0],
      [10, 4],
    ]);
    expect(routePath([0, 0], [10, 4], '90', false)).toEqual([
      [0, 0],
      [0, 4],
      [10, 4],
    ]);
    expect(routePath([0, 0], [10, 4], 'free')).toEqual([
      [0, 0],
      [10, 4],
    ]);
  });
  test('options junk repair', () => {
    expect(normalizeRoutingOptions({ cornerMode: 'x', viaType: 'blind' })).toMatchObject({
      cornerMode: '45',
      viaType: 'blind',
      routerMode: 'highlight',
    });
  });
});

describe('collision / walk-around / shove', () => {
  const board = boardWith([track('other', [5, -2], [5, 2], 2)]);
  test('highlight reports clearance deficit', () => {
    const collisions = routingCollisions(
      board,
      [
        [0, 0],
        [10, 0],
      ],
      0.25,
      'F.Cu',
      1,
      0.2,
    );
    expect(collisions).toHaveLength(1);
    expect(collisions[0]?.kind).toBe('track');
    expect(collisions[0]?.clearanceMm).toBeLessThan(0.2);
  });
  test('walk-around detours clear of the obstacle', () => {
    const points = walkAroundPath(board, [0, 0], [10, 0], 0.25, 'F.Cu', 1, 0.2);
    expect(points.length).toBeGreaterThan(2);
    expect(routingCollisions(board, points, 0.25, 'F.Cu', 1, 0.2)).toHaveLength(0);
  });
  test('shove moves the conflicting track, never pads/vias', () => {
    const near = boardWith([track('victim', [0, 0.3], [10, 0.3], 2)]);
    const result = shoveTracks(
      near,
      [
        [0, 0],
        [10, 0],
      ],
      0.25,
      'F.Cu',
      1,
      0.2,
    );
    expect(result.moved).toEqual(['victim']);
    expect(result.board.tracks[0]?.start[1]).toBeGreaterThan(0.3);
    expect(
      routingCollisions(
        result.board,
        [
          [0, 0],
          [10, 0],
        ],
        0.25,
        'F.Cu',
        1,
        0.2,
      ),
    ).toHaveLength(0);
  });
});

describe('vias', () => {
  const copper = ['F.Cu', 'In1.Cu', 'In2.Cu', 'B.Cu'];
  test('span rules per type + cycle', () => {
    expect(viaSpan('through', 'F.Cu', 'B.Cu', copper).valid).toBe(true);
    expect(viaSpan('blind', 'F.Cu', 'In1.Cu', copper).valid).toBe(true);
    expect(viaSpan('blind', 'In1.Cu', 'In2.Cu', copper).valid).toBe(false);
    expect(viaSpan('buried', 'In1.Cu', 'In2.Cu', copper).valid).toBe(true);
    expect(viaSpan('buried', 'F.Cu', 'In1.Cu', copper).valid).toBe(false);
    expect(viaSpan('microvia', 'F.Cu', 'In1.Cu', copper).valid).toBe(true);
    expect(viaSpan('microvia', 'F.Cu', 'In2.Cu', copper).valid).toBe(false);
    expect(nextViaType('through')).toBe('blind');
    expect(nextViaType('microvia')).toBe('through');
  });
  test('placeVia refuses invalid span, microvia gets laser size', () => {
    const board = boardWith([]);
    const setup = { ...defaultBoardDesignSetup(), copperLayers: 4 };
    expect(placeVia(board, [1, 1], 1, 'buried', 'F.Cu', 'B.Cu', setup).valid).toBe(false);
    const micro = placeVia(board, [1, 1], 1, 'microvia', 'F.Cu', 'In1.Cu', setup);
    expect(micro.valid).toBe(true);
    expect(micro.via.drill).toBe(0.1);
    expect(micro.board.vias).toHaveLength(1);
  });
  test('layer switch inserts automatic via', () => {
    const result = routeWithLayerSwitch(boardWith([]), [0, 0], [5, 0], [10, 5], {
      width: 0.25,
      fromLayer: 'F.Cu',
      toLayer: 'B.Cu',
      netId: 1,
    });
    expect(result.valid).toBe(true);
    expect(result.board.vias).toHaveLength(1);
    expect(result.tracks.some((entry) => entry.layer === 'B.Cu')).toBe(true);
  });
});

describe('width choices + diff pair', () => {
  test('net class first, predefined, custom', () => {
    const choices = widthChoices(defaultBoardDesignSetup(), 'SIG', 0.4);
    expect(choices[0]?.source).toBe('net-class');
    expect(choices.at(-1)).toMatchObject({ source: 'custom', widthMm: 0.4 });
  });
  test('pair offset by width+gap, via pair, skew readout, polarity swap', () => {
    const board = boardWith([]);
    const pair = routeDiffPair(board, [0, 0], [20, 0], {
      positiveNetId: 3,
      negativeNetId: 4,
      layer: 'F.Cu',
      setup: defaultBoardDesignSetup(),
      viaAt: [10, 0],
      toLayer: 'B.Cu',
    });
    expect(pair.positive[0]?.width).toBe(pair.widthMm);
    const separation = Math.abs(
      (pair.positive[0]?.start[1] ?? 0) - (pair.negative[0]?.start[1] ?? 0),
    );
    expect(separation).toBeCloseTo(pair.widthMm + pair.gapMm, 6);
    expect(pair.vias).toHaveLength(2);
    expect(pair.skewMm).toBeCloseTo(0, 6);
    const withPair = { ...board, tracks: [...pair.positive, ...pair.negative], vias: pair.vias };
    const swapped = swapDiffPairPolarity(withPair, 3, 4);
    expect(swapped.tracks.filter((entry) => entry.netId === 3)).toHaveLength(pair.negative.length);
  });
});

describe('length, delay, tuning', () => {
  test('delay from dielectric constant', () => {
    expect(delayPs(100, 4)).toBeCloseTo((100 / 0.299792458) * 2, 6);
    const readout = netLengthReadout(boardWith([track('a', [0, 0], [30, 40])]), 1);
    expect(readout.lengthMm).toBe(50);
    expect(readout.net).toBe('SIG');
  });
  test('serpentine and sawtooth add length', () => {
    const serpentine = meanderPath([0, 0], [40, 0], 10, {
      amplitudeMm: 1,
      spacingMm: 0.5,
      style: 'serpentine',
    });
    expect(serpentine.addedMm).toBeGreaterThanOrEqual(10);
    expect(pathLength(serpentine.points)).toBeCloseTo(40 + serpentine.addedMm, 6);
    const sawtooth = meanderPath([0, 0], [40, 0], 5, {
      amplitudeMm: 1,
      spacingMm: 0.5,
      style: 'sawtooth',
    });
    expect(sawtooth.addedMm).toBeGreaterThan(0);
  });
  test('tune net toward target', () => {
    const board = boardWith([track('a', [0, 0], [40, 0])]);
    const result = tuneNetLength(board, 'a', {
      targetLengthMm: 50,
      amplitudeMm: 1,
      spacingMm: 0.5,
      style: 'serpentine',
    });
    expect(result.achievedMm).toBeGreaterThanOrEqual(50);
    expect(netLengthReadout(result.board, 1).lengthMm).toBeCloseTo(result.achievedMm, 6);
  });
});

describe('chain editing', () => {
  const board = boardWith([
    track('a', [0, 0], [10, 0]),
    track('b', [10, 0], [10, 10]),
    track('c', [10, 10], [20, 10], 2),
    track('d', [30, 30], [40, 30]),
  ]);
  test('chain follows shared endpoints same net/layer only', () => {
    expect(
      trackChain(board, 'a')
        .map((entry) => entry.uuid)
        .sort(),
    ).toEqual(['a', 'b']);
  });
  test('width/layer edit', () => {
    const edited = editTracks(board, ['a', 'b'], { widthMm: 0.5, layer: 'B.Cu' });
    expect(edited.tracks.filter((entry) => entry.width === 0.5)).toHaveLength(2);
    expect(edited.tracks.find((entry) => entry.uuid === 'c')?.layer).toBe('F.Cu');
  });
  test('drag segment keeps neighbours connected; drag corner/via follow', () => {
    const dragged = dragTrackSegment(board, 'a', [0, 2]);
    expect(dragged.tracks.find((entry) => entry.uuid === 'b')?.start).toEqual([10, 2]);
    const corner = dragCorner(board, [10, 0], [1, 1]);
    expect(corner.tracks.find((entry) => entry.uuid === 'a')?.end).toEqual([11, 1]);
    const withVia = {
      ...board,
      vias: [
        {
          uuid: 'v',
          x: 10,
          y: 0,
          size: 0.6,
          drill: 0.3,
          layers: ['F.Cu', 'B.Cu'] as [string, string],
          netId: 1,
        },
      ],
    };
    const viaDragged = dragVia(withVia, 'v', [12, 3]);
    expect(viaDragged.vias[0]).toMatchObject({ x: 12, y: 3 });
    expect(viaDragged.tracks.find((entry) => entry.uuid === 'b')?.start).toEqual([12, 3]);
  });
  test('break then heal merges collinear back', () => {
    const broken = breakTrack(boardWith([track('a', [0, 0], [10, 0])]), 'a', [4, 0]);
    expect(broken.tracks).toHaveLength(2);
    const healed = healTracks(broken);
    expect(healed.merged).toBe(1);
    expect(healed.board.tracks).toHaveLength(1);
    expect(healed.board.tracks[0]?.end).toEqual([10, 0]);
  });
  test('heal drops zero-length and duplicates', () => {
    const messy = boardWith([
      track('a', [0, 0], [10, 0]),
      track('dup', [10, 0], [0, 0]),
      track('zero', [5, 5], [5, 5]),
    ]);
    const healed = healTracks(messy);
    expect(healed.removed).toBe(2);
    expect(healed.board.tracks).toHaveLength(1);
  });
});

describe('unroute + cleanup', () => {
  const board = boardWith([
    track('a', [0, 0], [10, 0], 1),
    track('b', [0, 5], [10, 5], 2),
    track('dangling', [50, 50], [60, 50], 1),
  ]);
  test('scopes: selected, net, net-class, global', () => {
    expect(unroute(board, { kind: 'selected', uuids: ['a'] }).tracksRemoved).toBe(1);
    expect(unroute(board, { kind: 'net', netId: 1 }).tracksRemoved).toBe(2);
    const setup = defaultBoardDesignSetup();
    expect(unroute(board, { kind: 'net-class', className: 'Default' }, setup).tracksRemoved).toBe(
      3,
    );
    expect(unroute(board, { kind: 'global' }).board.tracks).toHaveLength(0);
  });
  test('cleanup report + apply removes dangling and redundant vias', () => {
    const withVia = {
      ...board,
      vias: [
        {
          uuid: 'v',
          x: 90,
          y: 90,
          size: 0.6,
          drill: 0.3,
          layers: ['F.Cu', 'B.Cu'] as [string, string],
          netId: 1,
        },
      ],
    };
    const report = cleanupReport(withVia);
    expect(report.danglingTracks).toBeGreaterThanOrEqual(1);
    expect(report.redundantVias).toBe(1);
    const cleaned = cleanupBoard(withVia);
    expect(cleaned.board.vias).toHaveLength(0);
    expect(cleaned.board.tracks.some((entry) => entry.uuid === 'dangling')).toBe(false);
  });
});

describe('fanout / arc / teardrop / stitching / shielding', () => {
  test('fanout stubs + vias per connected pad', () => {
    const board = boardWith([]);
    board.footprints = [
      {
        uuid: 'u1',
        libId: 'Package:BGA',
        reference: 'U1',
        value: '',
        x: 0,
        y: 0,
        angle: 0,
        layer: 'F.Cu',
        courtyardWidth: 5,
        courtyardHeight: 5,
        pads: [
          {
            number: 'A1',
            type: 'smd',
            shape: 'circle',
            x: -1,
            y: -1,
            width: 0.4,
            height: 0.4,
            layers: ['F.Cu'],
            netId: 1,
          },
          {
            number: 'A2',
            type: 'smd',
            shape: 'circle',
            x: 1,
            y: 1,
            width: 0.4,
            height: 0.4,
            layers: ['F.Cu'],
            netId: 2,
          },
          {
            number: 'A3',
            type: 'smd',
            shape: 'circle',
            x: 1,
            y: -1,
            width: 0.4,
            height: 0.4,
            layers: ['F.Cu'],
            netId: 0,
          },
        ],
      },
    ];
    const result = fanoutFootprint(board, 'u1');
    expect(result.tracks).toHaveLength(2);
    expect(result.vias).toHaveLength(2);
    expect(result.vias[0]?.layers).toEqual(['F.Cu', 'B.Cu']);
  });
  test('arc length, teardrop tip, stitching grid, shielding rows', () => {
    const arc = arcTrack([0, 0], 10, 0, 90, 0.25, 'F.Cu', 1);
    expect(arc.lengthMm).toBeCloseTo((Math.PI / 2) * 10, 6);
    expect(arc.tracks.length).toBeGreaterThan(4);
    const drop = teardropPolygon([0, 0], 0.5, [1, 0], 1);
    expect(drop[0]?.[0]).toBeCloseTo(1.5, 6);
    const stitched = viaStitching(
      boardWith([]),
      [
        [0, 0],
        [10, 0],
        [10, 10],
        [0, 10],
      ],
      2,
      2.5,
    );
    expect(stitched.vias.length).toBeGreaterThan(8);
    expect(stitched.vias.every((via) => via.netId === 2)).toBe(true);
    const shielded = viaShielding(boardWith([track('a', [0, 0], [20, 0])]), 'a', 2, 5, 1);
    expect(shielded.vias).toHaveLength(8);
    expect(new Set(shielded.vias.map((via) => Math.sign(via.y)))).toEqual(new Set([1, -1]));
  });
});

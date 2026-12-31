import { describe, expect, test } from 'bun:test';
import { type Board, emptyBoard, type Track } from '@dockflow/plugin-pcb/functions/board';
import { defaultBoardDesignSetup } from '@dockflow/plugin-pcb/functions/board-setup';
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
  midRouteVia,
  netHighlightView,
  netLengthReadout,
  nextViaType,
  normalizeRoutingOptions,
  optimizeRoutePoints,
  pathLength,
  placeVia,
  predefinedSizeChoices,
  routeDiffPair,
  routePath,
  routeWithLayerSwitch,
  routingCollisions,
  shoveTracks,
  snapRoutePoint,
  swapDiffPairPolarity,
  teardropPolygon,
  trackChain,
  tuneDiffPairSkew,
  tuneNetLength,
  unroute,
  viaShielding,
  viaSpan,
  viaStitching,
  walkAroundPath,
  widthChoices,
} from '@dockflow/plugin-pcb/functions/routing';
import {
  deleteRoutingItems,
  dragCornerDetailed,
  dragTrackSegmentDetailed,
  dragViaDetailed,
  trackAtPoint,
  viaAtPoint,
} from '@dockflow/plugin-pcb/functions/routing/part-02';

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
    expect(points.length).toBe(4);
    expect(routingCollisions(board, points, 0.25, 'F.Cu', 1, 0.2)).toHaveLength(0);
  });
  test('shove moves the conflicting track away by the deficit', () => {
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
  test('segment drag leaves other-net and other-layer coincident ends alone', () => {
    const mixed = boardWith([
      track('a', [0, 0], [10, 0]),
      track('other-net', [10, 0], [10, 10], 2),
      { ...track('other-layer', [10, 0], [20, 0]), layer: 'B.Cu' },
      track('neighbour', [10, 0], [10, -10]),
    ]);
    const result = dragTrackSegmentDetailed(mixed, 'a', [0, 3]);
    const byId = (id: string) => result.board.tracks.find((entry) => entry.uuid === id);
    expect(byId('other-net')?.start).toEqual([10, 0]);
    expect(byId('other-layer')?.start).toEqual([10, 0]);
    expect(byId('neighbour')?.start).toEqual([10, 3]);
    expect(result.movedTrackUuids.sort()).toEqual(['a', 'neighbour']);
  });
  test('45 degree drag jogs neighbours onto the angle grid; free stretches', () => {
    const jogged = dragTrackSegmentDetailed(board, 'a', [2, 3]);
    // b shared end follows to [12,3]; its far end [10,10] is rejoined by a
    // diagonal leg then a vertical leg, never an arbitrary angle.
    for (const entry of jogged.board.tracks) {
      const dx = Math.abs(entry.end[0] - entry.start[0]);
      const dy = Math.abs(entry.end[1] - entry.start[1]);
      expect(dx === 0 || dy === 0 || Math.abs(dx - dy) < 1e-9).toBe(true);
    }
    expect(jogged.insertedTrackUuids).toHaveLength(1);
    expect(trackChain(jogged.board, 'a').length).toBe(jogged.board.tracks.length - 2);
    const free = dragTrackSegmentDetailed(board, 'a', [2, 3], { angleMode: 'free' });
    expect(free.insertedTrackUuids).toHaveLength(0);
    expect(free.board.tracks.find((entry) => entry.uuid === 'b')).toMatchObject({
      start: [12, 3],
      end: [10, 10],
    });
  });
  test('locked target refuses; locked neighbour stays and is reported', () => {
    const lockedBoard = boardWith([
      track('a', [0, 0], [10, 0]),
      { ...track('b', [10, 0], [10, 10]), locked: true },
    ]);
    const result = dragTrackSegmentDetailed(lockedBoard, 'a', [0, 2]);
    expect(result.skippedLockedTrackUuids).toEqual(['b']);
    expect(result.board.tracks.find((entry) => entry.uuid === 'b')?.start).toEqual([10, 0]);
    expect(() =>
      dragTrackSegmentDetailed(
        boardWith([{ ...track('a', [0, 0], [10, 0]), locked: true }]),
        'a',
        [1, 0],
      ),
    ).toThrow('locked');
    expect(() => dragTrackSegmentDetailed(board, 'missing', [1, 0])).toThrow('not found');
    expect(dragTrackSegmentDetailed(board, 'a', [0, 0]).board).toBe(board);
  });
  test('via drag carries same-net ends across its span only', () => {
    const withVia = boardWith([
      track('f', [0, 0], [10, 0]),
      { ...track('b', [10, 0], [20, 0]), layer: 'B.Cu' },
      { ...track('inner', [10, 0], [10, 10]), layer: 'In1.Cu' },
      track('other-net', [10, 0], [10, -10], 2),
    ]);
    withVia.vias = [
      {
        uuid: 'v',
        x: 10,
        y: 0,
        size: 0.6,
        drill: 0.3,
        layers: ['F.Cu', 'B.Cu'],
        netId: 1,
      },
    ];
    const result = dragViaDetailed(withVia, 'v', [12, 2], { angleMode: 'free' });
    const byId = (id: string) => result.board.tracks.find((entry) => entry.uuid === id);
    expect(byId('f')?.end).toEqual([12, 2]);
    expect(byId('b')?.start).toEqual([12, 2]);
    expect(byId('inner')?.start).toEqual([10, 0]);
    expect(byId('other-net')?.start).toEqual([10, 0]);
    expect(result.movedViaUuids).toEqual(['v']);
    const lockedVia = {
      ...withVia,
      vias: withVia.vias.map((via) => ({ ...via, locked: true })),
    };
    expect(() => dragViaDetailed(lockedVia, 'v', [0, 0])).toThrow('locked');
    // Segment drag through the via carries the far-side track too.
    const viaSegment = dragTrackSegmentDetailed(withVia, 'f', [0, 4], { angleMode: 'free' });
    expect(viaSegment.movedViaUuids).toEqual(['v']);
    expect(viaSegment.board.tracks.find((entry) => entry.uuid === 'b')?.start).toEqual([10, 4]);
  });
  test('corner drag refuses ambiguity, scoped drag moves only that net/layer', () => {
    const ambiguous = boardWith([
      track('a', [0, 0], [10, 0]),
      track('gnd', [10, 0], [20, 0], 2),
      { ...track('back', [10, 0], [10, 10]), layer: 'B.Cu' },
    ]);
    expect(() => dragCornerDetailed(ambiguous, [10, 0], [1, 1])).toThrow('ambiguous across nets');
    expect(() => dragCornerDetailed(ambiguous, [10, 0], [1, 1], { netId: 1 })).toThrow(
      'ambiguous across layers',
    );
    const scoped = dragCornerDetailed(ambiguous, [10, 0], [1, 1], {
      netId: 1,
      layer: 'F.Cu',
      angleMode: 'free',
    });
    expect(scoped.board.tracks.find((entry) => entry.uuid === 'a')?.end).toEqual([11, 1]);
    expect(scoped.board.tracks.find((entry) => entry.uuid === 'gnd')?.start).toEqual([10, 0]);
    expect(scoped.board.tracks.find((entry) => entry.uuid === 'back')?.start).toEqual([10, 0]);
    expect(() => dragCornerDetailed(ambiguous, [99, 99], [1, 1])).toThrow('no track or via');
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
    expect(arc.tracks.length).toBe(18);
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
    expect(stitched.vias.length).toBe(14);
    expect(stitched.vias.every((via) => via.netId === 2)).toBe(true);
    const shielded = viaShielding(boardWith([track('a', [0, 0], [20, 0])]), 'a', 2, 5, 1);
    expect(shielded.vias).toHaveLength(8);
    expect(new Set(shielded.vias.map((via) => Math.sign(via.y)))).toEqual(new Set([1, -1]));
  });
});

describe('routing remainder (slice 42)', () => {
  test('predefined sizes: net class first, then predefined lists', () => {
    const setup = defaultBoardDesignSetup();
    const choices = predefinedSizeChoices(setup, 'SIG');
    expect(choices.trackWidths[0]?.source).toBe('net-class');
    expect(choices.viaSizes[0]?.source).toBe('net-class');
    expect(choices.viaSizes.slice(1).map((size) => size.diameter)).toEqual(
      setup.predefinedViaSizes.map((size) => size.diameter),
    );
    expect(choices.diffPairs.slice(1).map((pair) => pair.width)).toEqual(
      setup.predefinedDiffPairs.map((pair) => pair.width),
    );
    const placed = placeVia(boardWith([]), [5, 5], 1, 'through', 'F.Cu', 'B.Cu', setup, {
      diameter: 0.8,
      drill: 0.4,
    });
    expect(placed.via.size).toBe(0.8);
    expect(placed.via.drill).toBe(0.4);
  });

  test('shove pushes vias and carries connected track endpoints; pads block', () => {
    const board = boardWith([track('stub', [5, 0.3], [5, 4], 2)]);
    board.vias = [
      { uuid: 'via1', x: 5, y: 0.3, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: 2 },
    ];
    const result = shoveTracks(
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
    expect(result.moved).toContain('via1');
    expect(result.blocked).toHaveLength(0);
    const via = result.board.vias[0];
    expect(via?.y).toBeGreaterThan(0.3);
    const stub = result.board.tracks.find((entry) => entry.uuid === 'stub');
    expect(stub?.start).toEqual([via?.x as number, via?.y as number]);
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

  test('snap to pads, remove redundant, optimize dogleg', () => {
    const board = boardWith([]);
    board.footprints = [
      {
        uuid: 'u1',
        libId: 'Device:R',
        reference: 'R1',
        value: '10k',
        x: 10,
        y: 10,
        angle: 0,
        layer: 'F.Cu',
        courtyardWidth: 3,
        courtyardHeight: 2,
        pads: [
          {
            number: '1',
            type: 'smd',
            shape: 'rect',
            x: -1,
            y: 0,
            width: 0.8,
            height: 0.8,
            layers: ['F.Cu'],
            netId: 1,
          },
        ],
      },
    ];
    expect(snapRoutePoint(board, [9.4, 10.3], true)).toEqual({
      point: [9, 10],
      snappedTo: 'R1.1',
    });
    expect(snapRoutePoint(board, [9.4, 10.3], false).point).toEqual([9.4, 10.3]);
    expect(snapRoutePoint(board, [0, 0], true).snappedTo).toBeUndefined();
    const dogleg: Array<[number, number]> = [
      [0, 0],
      [5, 0],
      [5, 0],
      [10, 0],
    ];
    expect(optimizeRoutePoints(dogleg, { optimize: false, removeRedundant: true })).toEqual([
      [0, 0],
      [10, 0],
    ]);
    const elbow: Array<[number, number]> = [
      [0, 0],
      [10, 0],
      [10, 10],
    ];
    expect(optimizeRoutePoints(elbow, { optimize: true, removeRedundant: false })).toEqual([
      [0, 0],
      [10, 10],
    ]);
    expect(optimizeRoutePoints(elbow, { optimize: false, removeRedundant: false })).toEqual(elbow);
  });

  test('mid-route via switches layer and reports next type', () => {
    const setup = defaultBoardDesignSetup();
    const placed = midRouteVia(boardWith([]), [5, 5], 1, 'through', 'F.Cu', setup, {
      diameter: 0.8,
      drill: 0.4,
    });
    expect(placed.valid).toBe(true);
    expect(placed.continueLayer).toBe('B.Cu');
    expect(placed.nextType).toBe('blind');
    expect(placed.via.size).toBe(0.8);
    const back = midRouteVia(placed.board, [8, 5], 1, 'through', placed.continueLayer, setup);
    expect(back.continueLayer).toBe('F.Cu');
  });

  test('net highlight: colour override validated, dim + isolated', () => {
    const view = netHighlightView(boardWith([]), 1, { 1: '#12ab34', 2: 'purple' }, true);
    const sig = view.find((entry) => entry.netId === 1);
    const gnd = view.find((entry) => entry.netId === 2);
    expect(sig).toMatchObject({ colour: '#12ab34', alpha: 1, visible: true });
    expect(gnd).toMatchObject({ colour: null, alpha: 0.2, visible: false });
    const all = netHighlightView(boardWith([]), null);
    expect(all.every((entry) => entry.alpha === 1 && entry.visible)).toBe(true);
  });

  test('diff pair skew tuning meanders the shorter side; refuses unknown pair', () => {
    const board = boardWith([track('p1', [0, 0], [20, 0], 3), track('n1', [0, 2], [14, 2], 4)]);
    const result = tuneDiffPairSkew(board, 'USB');
    expect(result.ok).toBe(true);
    expect(result.tunedNet).toBe('USB_N');
    expect(result.skewBeforeMm).toBeCloseTo(6, 6);
    expect(result.skewAfterMm).toBeLessThan(result.skewBeforeMm);
    expect(result.addedMm).toBeGreaterThan(0);
    const missing = tuneDiffPairSkew(board, 'HDMI');
    expect(missing.ok).toBe(false);
    expect(missing.reason).toContain('HDMI');
  });
});

describe('canvas track/via picking (row 34)', () => {
  test('nearest segment wins; copper reach beats zero tolerance; far miss is null', () => {
    const board = boardWith([track('a', [0, 0], [10, 0]), track('b', [0, 2], [10, 2])]);
    expect(trackAtPoint(board, [5, 0.1])?.track.uuid).toBe('a');
    expect(trackAtPoint(board, [5, 0.1])?.onCopper).toBe(true);
    expect(trackAtPoint(board, [5, 0.6], { toleranceMm: 0.7 })?.track.uuid).toBe('a');
    expect(trackAtPoint(board, [5, 0.6], { toleranceMm: 0.7 })?.onCopper).toBe(false);
    expect(trackAtPoint(board, [5, 0.6])).toBeNull();
    expect(trackAtPoint(board, [5, 5])).toBeNull();
    // Beyond the segment end, distance is to the endpoint.
    expect(trackAtPoint(board, [11, 0], { toleranceMm: 1.2 })?.at).toEqual([10, 0]);
  });

  test('active layer preferred and hidden layers excluded', () => {
    const back = { ...track('back', [0, 0], [10, 0]), layer: 'B.Cu' };
    const board = boardWith([track('front', [0, 0.4], [10, 0.4]), back]);
    // Back track is nearer, but the active front layer wins the pick.
    expect(
      trackAtPoint(board, [5, 0.05], { toleranceMm: 0.5, preferredLayer: 'F.Cu' })?.track.uuid,
    ).toBe('front');
    expect(
      trackAtPoint(board, [5, 0.05], {
        toleranceMm: 0.5,
        visibleLayers: new Set(['B.Cu']),
      })?.track.uuid,
    ).toBe('back');
  });

  test('via pick by copper radius and tolerance; hidden span excluded', () => {
    const board = boardWith([]);
    board.vias = [
      { uuid: 'v1', x: 5, y: 5, size: 0.8, drill: 0.4, layers: ['F.Cu', 'B.Cu'], netId: 1 },
    ];
    expect(viaAtPoint(board, [5.3, 5])?.via.uuid).toBe('v1');
    expect(viaAtPoint(board, [5.3, 5])?.onCopper).toBe(true);
    expect(viaAtPoint(board, [6, 5])).toBeNull();
    expect(viaAtPoint(board, [6, 5], { toleranceMm: 1.2 })?.onCopper).toBe(false);
    expect(viaAtPoint(board, [5, 5], { visibleLayers: new Set(['F.SilkS']) })).toBeNull();
  });

  test('deleteRoutingItems removes a chain but keeps locked items', () => {
    const locked = { ...track('c', [10, 0], [10, 5]), locked: true };
    const board = boardWith([track('a', [0, 0], [10, 0]), locked]);
    board.vias = [
      { uuid: 'v1', x: 0, y: 0, size: 0.8, drill: 0.4, layers: ['F.Cu', 'B.Cu'], netId: 1 },
    ];
    const chain = trackChain(board, 'a').map((t) => t.uuid);
    const result = deleteRoutingItems(board, [...chain, 'v1']);
    expect(result.removedTracks).toBe(1);
    expect(result.removedVias).toBe(1);
    expect(result.lockedKept).toEqual(['c']);
    expect(result.board.tracks.map((t) => t.uuid)).toEqual(['c']);
    expect(result.board.vias).toEqual([]);
  });
});

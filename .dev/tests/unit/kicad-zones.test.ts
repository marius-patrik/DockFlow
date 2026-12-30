import { describe, expect, test } from 'bun:test';
import {
  type Board,
  emptyBoard,
  parseBoard,
  serializeBoard,
} from '../../../packages/client/src/lib/kicad/board';
import { copyZoneSettings } from '../../../packages/client/src/lib/kicad/copy-zone-settings';
import { createZone } from '../../../packages/client/src/lib/kicad/create-zone';
import { hatchLines } from '../../../packages/client/src/lib/kicad/hatch-lines';
import { keepoutViolations } from '../../../packages/client/src/lib/kicad/keepout-violations';
import { netTieNets } from '../../../packages/client/src/lib/kicad/net-tie-nets';
import { normalizeZoneSettings } from '../../../packages/client/src/lib/kicad/normalize-zone-settings';
import { pointInPolygon } from '../../../packages/client/src/lib/kicad/point-in-polygon';
import { polygonArea } from '../../../packages/client/src/lib/kicad/polygon-area';
import { refillZones } from '../../../packages/client/src/lib/kicad/refill-zones';
import { reorderZonePriorities } from '../../../packages/client/src/lib/kicad/reorder-zone-priorities';
import { smoothPolygon } from '../../../packages/client/src/lib/kicad/smooth-polygon';
import { thermalSpokes } from '../../../packages/client/src/lib/kicad/thermal-spokes';
import { zoneDrc } from '../../../packages/client/src/lib/kicad/zone-drc';
import { zoneManager } from '../../../packages/client/src/lib/kicad/zone-manager';
import type { ZoneClipper } from '../../../packages/client/src/lib/kicad/zones';

const clipperSpecifier: string = 'clipper2-wasm/dist/es/clipper2z.js';
const clipperModule = (await import(clipperSpecifier)) as {
  default: () => Promise<ZoneClipper>;
};
const c = await clipperModule.default();

function boardWithPads(): Board {
  const board = emptyBoard();
  board.nets = [
    { id: 0, name: '' },
    { id: 1, name: 'GND' },
    { id: 2, name: 'VCC' },
  ];
  board.footprints = [
    {
      uuid: 'f1',
      libId: 'x',
      reference: 'R1',
      value: '',
      x: 20,
      y: 20,
      angle: 0,
      layer: 'F.Cu',
      courtyardWidth: 4,
      courtyardHeight: 4,
      pads: [
        {
          number: '1',
          type: 'smd',
          shape: 'rect',
          x: 0,
          y: 0,
          width: 2,
          height: 2,
          layers: ['F.Cu'],
          netId: 1,
        },
        {
          number: '2',
          type: 'smd',
          shape: 'rect',
          x: 10,
          y: 0,
          width: 2,
          height: 2,
          layers: ['F.Cu'],
          netId: 2,
        },
      ],
    },
  ];
  return board;
}
const pour = (settings?: unknown) =>
  createZone({
    netId: 1,
    layers: ['F.Cu'],
    polygon: [
      [0, 0],
      [50, 0],
      [50, 40],
      [0, 40],
    ],
    name: 'GND pour',
    settings,
  });

describe('kicad zones', () => {
  test('settings normalisation clamps junk to KiCad defaults', () => {
    const settings = normalizeZoneSettings({ clearance: 99, fillMode: 'bogus', thermalSpokes: 99 });
    expect(settings.clearance).toBe(10);
    expect(settings.fillMode).toBe('solid');
    expect(settings.thermalSpokes).toBe(16);
    expect(settings.padConnection).toBe('thermal');
    expect(normalizeZoneSettings(null).islandRemoval).toBe('always');
  });

  test('thermal fill cuts foreign pads, bridges same-net pad with spokes', () => {
    const board = boardWithPads();
    board.zones = [pour()];
    const { board: filled, reports } = refillZones(c, board);
    expect(reports[0]?.thermalPads).toBe(1);
    expect(reports[0]?.spokes).toBe(4);
    expect(reports[0]?.filledAreaMm2).toBeGreaterThan(1900);
    expect(reports[0]?.filledAreaMm2).toBeLessThan(2000);
    const rings = filled.zones[0]?.filledPolygons ?? [];
    expect(rings.length).toBe(3);
    // Foreign VCC pad centre is inside a clearance hole, not copper:
    // it lies in the outer ring and in one of the hole rings.
    const containing = rings.filter((entry) => pointInPolygon([30, 20], entry.polygon));
    expect(containing.length).toBe(2);
  });

  test('solid connection fills over same-net pad; none cuts it', () => {
    const board = boardWithPads();
    board.zones = [pour({ padConnection: 'solid' })];
    const solid = refillZones(c, board).reports[0];
    board.zones = [pour({ padConnection: 'none' })];
    const none = refillZones(c, board).reports[0];
    expect(solid?.thermalPads).toBe(0);
    expect((solid?.filledAreaMm2 ?? 0) > (none?.filledAreaMm2 ?? 0)).toBe(true);
  });

  test('island removal always drops unconnected pour, never keeps it', () => {
    const board = boardWithPads();
    board.zones = [
      createZone({
        netId: 1,
        layers: ['B.Cu'],
        polygon: [
          [0, 0],
          [50, 0],
          [50, 40],
          [0, 40],
        ],
      }),
    ];
    expect(refillZones(c, board).reports[0]?.islandsRemoved).toBe(1);
    board.zones = [{ ...(board.zones[0] as object), islandRemoval: 'never' } as never];
    const kept = refillZones(c, board).reports[0];
    expect(kept?.islandsRemoved).toBe(0);
    expect(kept?.filledAreaMm2).toBeGreaterThan(1900);
  });

  test('hatched fill reports segments and hatch lines clip to rings', () => {
    const board = boardWithPads();
    board.zones = [pour({ fillMode: 'hatched', hatchThickness: 0.5, hatchGap: 0.5 })];
    const { reports } = refillZones(c, board);
    expect(reports[0]?.hatchSegments).toBeGreaterThan(20);
    const lines = hatchLines(
      [
        [
          [0, 0],
          [10, 0],
          [10, 10],
          [0, 10],
        ],
      ],
      2,
      0,
    );
    expect(lines.length).toBe(5);
    expect(lines[0]).toEqual([
      [0, 0],
      [10, 0],
    ]);
  });

  test('corner smoothing chamfers and fillets', () => {
    const square: Array<[number, number]> = [
      [0, 0],
      [10, 0],
      [10, 10],
      [0, 10],
    ];
    expect(smoothPolygon(square, 'chamfer', 2)).toHaveLength(8);
    expect(polygonArea(smoothPolygon(square, 'chamfer', 2))).toBeLessThan(100);
    expect(smoothPolygon(square, 'fillet', 2).length).toBe(28);
    expect(smoothPolygon(square, 'none', 2)).toEqual(square);
  });

  test('thermal spokes geometry', () => {
    const spokes = thermalSpokes([0, 0], 1, 0.5, 0.5, 4, 45);
    expect(spokes).toHaveLength(4);
    expect(spokes[0]).toHaveLength(4);
  });

  test('higher priority foreign zone and copper-pour keepout cut fill', () => {
    const board = boardWithPads();
    const blocker = createZone({
      netId: 2,
      layers: ['F.Cu'],
      polygon: [
        [0, 0],
        [25, 0],
        [25, 40],
        [0, 40],
      ],
      settings: { priority: 5 },
    });
    board.zones = [pour(), blocker];
    const report = refillZones(c, board, [board.zones[0]?.uuid as string]).reports[0];
    expect(report?.filledAreaMm2).toBeLessThan(1100);
    const keepout = createZone({
      netId: 0,
      layers: ['F.Cu'],
      polygon: blocker.polygon,
      settings: { keepout: { copperPour: true, tracks: true } },
    });
    board.zones = [pour(), keepout];
    const cut = refillZones(c, board, [board.zones[0]?.uuid as string]).reports[0];
    expect(cut?.filledAreaMm2).toBeLessThan(1100);
  });

  test('keepout violations name tracks, vias, pads and footprints', () => {
    const board = boardWithPads();
    board.tracks = [
      { uuid: 't1', start: [20, 20], end: [30, 20], width: 0.25, layer: 'F.Cu', netId: 2 },
    ];
    board.vias = [
      { uuid: 'v1', x: 22, y: 22, size: 0.6, drill: 0.3, layers: ['F.Cu', 'B.Cu'], netId: 2 },
    ];
    board.zones = [
      createZone({
        netId: 0,
        layers: ['F.Cu'],
        polygon: [
          [10, 10],
          [40, 10],
          [40, 30],
          [10, 30],
        ],
        name: 'antenna keepout',
        settings: {
          keepout: { tracks: true, vias: true, pads: true, footprints: true, copperPour: true },
        },
      }),
    ];
    const kinds = keepoutViolations(board).map((violation) => violation.kind);
    expect(kinds).toContain('track');
    expect(kinds).toContain('via');
    expect(kinds).toContain('pad');
    expect(kinds).toContain('footprint');
  });

  test('zone manager order, reorder and copy settings', () => {
    const board = boardWithPads();
    const a = pour({ priority: 1, fillMode: 'hatched' });
    const b = createZone({
      netId: 2,
      layers: ['B.Cu'],
      polygon: a.polygon,
      settings: { priority: 3 },
    });
    board.zones = [a, b];
    expect(zoneManager(board)[0]?.uuid).toBe(b.uuid);
    const reordered = reorderZonePriorities(board, [a.uuid, b.uuid]);
    expect(reordered.zones.find((zone) => zone.uuid === a.uuid)?.priority).toBe(2);
    const copied = copyZoneSettings(a, b);
    expect(copied.fillMode).toBe('hatched');
    expect(copied.netId).toBe(2);
  });

  test('zone DRC flags unfilled and starved thermals', () => {
    const board = boardWithPads();
    board.zones = [pour({ thermalSpokes: 1 })];
    const markers = zoneDrc(c, board);
    expect(markers.some((marker) => marker.rule === 'zone-unfilled')).toBe(true);
    expect(markers.some((marker) => marker.rule === 'zone-starved-thermal')).toBe(true);
  });

  test('net tie nets touched by a copper polygon', () => {
    const board = boardWithPads();
    expect(
      netTieNets(
        board,
        [
          [15, 15],
          [35, 15],
          [35, 25],
          [15, 25],
        ],
        'F.Cu',
      ),
    ).toEqual(['GND', 'VCC']);
  });

  test('full zone settings and filled polygons round-trip .kicad_pcb', () => {
    const board = boardWithPads();
    board.zones = [
      pour({
        fillMode: 'hatched',
        hatchThickness: 0.4,
        hatchGap: 0.6,
        hatchOrientation: 45,
        smoothing: 'fillet',
        smoothingRadius: 1.5,
        islandRemoval: 'below-area',
        islandAreaMin: 12,
        padConnection: 'thru-hole-thermal',
        keepout: { tracks: true },
      }),
    ];
    board.zones[0] = { ...(board.zones[0] as object), layers: ['F.Cu', 'B.Cu'] } as never;
    const { board: filled } = refillZones(c, board);
    const back = parseBoard(serializeBoard(filled));
    const zone = back.zones[0];
    expect(zone?.name).toBe('GND pour');
    expect(zone?.layers).toEqual(['F.Cu', 'B.Cu']);
    expect(zone?.fillMode).toBe('hatched');
    expect(zone?.hatchOrientation).toBe(45);
    expect(zone?.smoothing).toBe('fillet');
    expect(zone?.islandRemoval).toBe('below-area');
    expect(zone?.islandAreaMin).toBe(12);
    expect(zone?.padConnection).toBe('thru-hole-thermal');
    expect(zone?.keepout?.tracks).toBe(true);
    expect(zone?.filledPolygons?.length).toBeGreaterThan(0);
  });
});

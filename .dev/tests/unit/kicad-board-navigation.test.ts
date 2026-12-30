import { describe, expect, test } from 'bun:test';
import { type Board, emptyBoard } from '../../../packages/client/src/lib/kicad/board';
import { boardItems } from '../../../packages/client/src/lib/kicad/board-items';
import { boxSelect } from '../../../packages/client/src/lib/kicad/box-select';
import { cycleAtPoint } from '../../../packages/client/src/lib/kicad/cycle-at-point';
import { filterItems } from '../../../packages/client/src/lib/kicad/filter-items';
import { findOnBoard } from '../../../packages/client/src/lib/kicad/find-on-board';
import { inspectClearance } from '../../../packages/client/src/lib/kicad/inspect-clearance';
import { inspectLengths } from '../../../packages/client/src/lib/kicad/inspect-lengths';
import { inspectNet } from '../../../packages/client/src/lib/kicad/inspect-net';
import { itemCounts } from '../../../packages/client/src/lib/kicad/item-counts';
import { itemsAtPoint } from '../../../packages/client/src/lib/kicad/items-at-point';
import { measure } from '../../../packages/client/src/lib/kicad/measure';
import { normalizeBoardVisibility } from '../../../packages/client/src/lib/kicad/normalize-board-visibility';
import { normalizeSelectionFilter } from '../../../packages/client/src/lib/kicad/normalize-selection-filter';
import { snapPoint } from '../../../packages/client/src/lib/kicad/snap-point';
import { zoomFit } from '../../../packages/client/src/lib/kicad/zoom-fit';

const board = (): Board => ({
  ...emptyBoard(),
  nets: [
    { id: 0, name: '' },
    { id: 1, name: 'VBUS' },
    { id: 2, name: 'GND' },
  ],
  footprints: [
    {
      uuid: 'fp1',
      libId: 'Resistor_SMD:R_0603',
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
          x: -0.8,
          y: 0,
          width: 0.8,
          height: 0.8,
          layers: ['F.Cu'],
          netId: 1,
        },
        {
          number: '2',
          type: 'smd',
          shape: 'rect',
          x: 0.8,
          y: 0,
          width: 0.8,
          height: 0.8,
          layers: ['F.Cu'],
          netId: 2,
        },
      ],
    },
    {
      uuid: 'fp2',
      libId: 'Capacitor_SMD:C_0603',
      reference: 'Café1',
      value: '100n',
      x: 30,
      y: 10,
      angle: 90,
      layer: 'B.Cu',
      courtyardWidth: 3,
      courtyardHeight: 2,
      pads: [
        {
          number: '1',
          type: 'smd',
          shape: 'rect',
          x: -0.8,
          y: 0,
          width: 0.8,
          height: 0.8,
          layers: ['B.Cu'],
          netId: 1,
        },
      ],
    },
  ],
  tracks: [
    { uuid: 't1', start: [9.2, 10], end: [20, 10], width: 0.5, layer: 'F.Cu', netId: 1 },
    { uuid: 't2', start: [20, 10], end: [20, 20], width: 0.25, layer: 'B.Cu', netId: 1 },
  ],
  vias: [{ uuid: 'v1', x: 20, y: 10, size: 0.8, drill: 0.4, layers: ['F.Cu', 'B.Cu'], netId: 1 }],
  zones: [
    {
      uuid: 'z1',
      netId: 2,
      layer: 'B.Cu',
      priority: 0,
      clearance: 0.5,
      polygon: [
        [0, 0],
        [40, 0],
        [40, 30],
        [0, 30],
      ],
      name: 'Ground pour',
    },
  ],
  graphics: [
    {
      uuid: 'g1',
      kind: 'text',
      layer: 'F.SilkS',
      start: [5, 5],
      end: [15, 7],
      width: 0.15,
      text: 'Rev A',
    },
  ],
});

describe('board navigation catalogue + filter', () => {
  test('catalogue kinds, counts, rotated footprint bounds', () => {
    const items = boardItems(board());
    expect(itemCounts(items)).toEqual({
      footprint: 2,
      pad: 3,
      track: 2,
      via: 1,
      zone: 1,
      graphic: 0,
      text: 1,
    });
    const rotated = items.find((i) => i.uuid === 'fp2');
    // 90° rotation swaps courtyard extents: 2 wide, 3 tall.
    expect(rotated && rotated.bounds.maxX - rotated.bounds.minX).toBeCloseTo(2);
    expect(rotated && rotated.bounds.maxY - rotated.bounds.minY).toBeCloseTo(3);
  });

  test('filter normalisation drops junk, empty means all', () => {
    const filter = normalizeSelectionFilter({
      kinds: ['pad', 'bogus', 'pad'],
      layers: ['F.Cu', 3, ''],
    });
    expect(filter).toEqual({ kinds: ['pad'], layers: ['F.Cu'] });
    const items = boardItems(board());
    expect(filterItems(items, filter).map((i) => i.label)).toEqual(['R1.1', 'R1.2']);
    expect(filterItems(items, normalizeSelectionFilter(null)).length).toBe(items.length);
  });
});

describe('box select + click cycling', () => {
  test('intersect vs contain, reversed corners', () => {
    const b = board();
    const all = normalizeSelectionFilter(null);
    const rect = { minX: 12, minY: 12, maxX: 8, maxY: 8 };
    expect(boxSelect(b, rect, all, 'intersect')).toContain('fp1');
    expect(boxSelect(b, rect, all, 'contain').filter((id) => id === 'z1')).toEqual([]);
    expect(boxSelect(b, rect, normalizeSelectionFilter({ kinds: ['via'] }))).toEqual([]);
  });

  test('smallest first, cycle wraps', () => {
    const b = board();
    const all = normalizeSelectionFilter(null);
    const hits = itemsAtPoint(b, [9.2, 10], all);
    expect(hits[0]?.kind).toBe('pad');
    const first = cycleAtPoint(b, [9.2, 10], all, null);
    const second = cycleAtPoint(b, [9.2, 10], all, first?.uuid);
    expect(second?.uuid).not.toBe(first?.uuid);
    let current = first;
    for (let i = 0; i < hits.length; i += 1)
      current = cycleAtPoint(b, [9.2, 10], all, current?.uuid);
    expect(current?.uuid).toBe(first?.uuid);
    expect(cycleAtPoint(b, [500, 500], all)).toBeNull();
  });
});

describe('find', () => {
  test('ranked, diacritics-folded, net + text hits', () => {
    const b = board();
    expect(findOnBoard(b, 'R1')[0]).toMatchObject({ kind: 'footprint', label: 'R1', rank: 0 });
    expect(findOnBoard(b, 'cafe')[0]?.label).toBe('Café1');
    expect(findOnBoard(b, 'vbus')[0]).toMatchObject({ kind: 'net', netId: 1 });
    expect(findOnBoard(b, 'rev')[0]).toMatchObject({ kind: 'text', label: 'Rev A' });
    expect(findOnBoard(b, '  ')).toEqual([]);
    expect(findOnBoard(b, 'zzz')).toEqual([]);
  });
});

describe('measure + snap', () => {
  test('feature snap wins, grid fallback, angle', () => {
    const b = board();
    const snapped = snapPoint(b, [9.4, 10.2], { gridMm: 1.27, thresholdMm: 1 });
    expect(snapped.point).toEqual([9.2, 10]);
    expect(snapped.snappedTo).toBe('R1.1');
    const gridded = snapPoint(b, [100.4, 100.6], { gridMm: 1, thresholdMm: 0.1 });
    expect(gridded.point).toEqual([100, 101]);
    const m = measure(b, [0, 0], [3, 4], { snap: false });
    expect(m.distance).toBe(5);
    expect(m.dx).toBe(3);
    expect(m.angleDeg).toBeCloseTo(53.13, 1);
  });
});

describe('inspectors', () => {
  test('net, length, clearance', () => {
    const b = board();
    const net = inspectNet(b, 1);
    expect(net.name).toBe('VBUS');
    expect(net.pads).toEqual(['R1.1', 'Café1.1']);
    expect(net.trackLengthMm).toBeCloseTo(10.8 + 10);
    expect(net.lengthByLayer['B.Cu']).toBeCloseTo(10);
    expect(net.viaCount).toBe(1);
    const lengths = inspectLengths(b);
    expect(lengths.nets[0]?.name).toBe('VBUS');
    expect(lengths.totalMm).toBeCloseTo(20.8);
    expect(lengths.nets[0]?.byWidth['0.5']).toBeCloseTo(10.8);
    const clearance = inspectClearance(b, 'fp1:pad:1');
    expect(clearance.nearest?.label).toBe('R1.2');
    expect(clearance.nearest?.gapMm).toBeCloseTo(0.8);
    expect(inspectClearance(b, 'nope').nearest).toBeNull();
  });

  test('zoom fit centres bounds, visibility defaults', () => {
    const view = zoomFit({ minX: 0, minY: 0, maxX: 100, maxY: 50 }, { width: 524, height: 524 });
    expect(view.scale).toBeCloseTo(4.76);
    expect(view.x + 50 * view.scale).toBeCloseTo(262);
    expect(normalizeBoardVisibility({ ratsnest: false, junk: 1 })).toEqual({
      ratsnest: false,
      zoneFill: true,
      footprintText: true,
    });
  });
});

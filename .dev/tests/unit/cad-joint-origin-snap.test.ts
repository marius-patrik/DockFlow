import { describe, expect, test } from 'bun:test';
import {
  type CadJointSnapCandidate,
  snapJointOrigin,
} from '../../../packages/client/src/lib/cad/joint-origin-snap';

const candidates: CadJointSnapCandidate[] = [
  { id: 'face-top', kind: 'face-centre', position: [0, 0, 10], axis: [0, 0, 2] },
  { id: 'edge-front', kind: 'edge-midpoint', position: [20, 0, 10], axis: [1, 0, 0] },
  { id: 'corner', kind: 'vertex', position: [20, 20, 10] },
  { id: 'bore', kind: 'hole-axis', position: [5, 5, 0], axis: [0, 0, 1] },
];

describe('cad joint origin snap (§8)', () => {
  test('nearest candidate wins with its normalised axis', () => {
    expect(snapJointOrigin([1, 0, 11], candidates, 5)).toEqual({
      candidateId: 'face-top',
      kind: 'face-centre',
      origin: [0, 0, 10],
      axis: [0, 0, 1],
      distanceMm: Math.SQRT2,
    });
    expect(snapJointOrigin([19, 20, 10], candidates, 5)).toEqual({
      candidateId: 'corner',
      kind: 'vertex',
      origin: [20, 20, 10],
      axis: null,
      distanceMm: 1,
    });
  });

  test('hole axis snaps to the projection on its centreline at the picked depth', () => {
    const snap = snapJointOrigin([6, 5, 42], candidates, 5);
    expect(snap).toEqual({
      candidateId: 'bore',
      kind: 'hole-axis',
      origin: [5, 5, 42],
      axis: [0, 0, 1],
      distanceMm: 1,
    });
  });

  test('nothing within tolerance, and junk inputs, snap to null', () => {
    expect(snapJointOrigin([100, 100, 100], candidates, 5)).toBeNull();
    expect(snapJointOrigin([0, 0, 10], candidates, -1)).toBeNull();
    expect(snapJointOrigin([Number.NaN, 0, 0], candidates, 5)).toBeNull();
    expect(
      snapJointOrigin(
        [0, 0, 0],
        [
          { id: 'axisless-bore', kind: 'hole-axis', position: [0, 0, 0] },
          { id: 'nan-face', kind: 'face-centre', position: [Number.NaN, 0, 0] },
          { id: 'real', kind: 'vertex', position: [0, 0, 1] },
        ],
        5,
      )?.candidateId,
    ).toBe('real');
  });

  test('equal distances resolve by kind priority then id, order-independent', () => {
    const tied: CadJointSnapCandidate[] = [
      { id: 'a-vertex', kind: 'vertex', position: [0, 0, 0] },
      { id: 'z-face', kind: 'face-centre', position: [0, 0, 0], axis: [0, 1, 0] },
      { id: 'b-face', kind: 'face-centre', position: [0, 0, 0], axis: [1, 0, 0] },
    ];
    expect(snapJointOrigin([0, 0, 2], tied, 5)?.candidateId).toBe('b-face');
    expect(snapJointOrigin([0, 0, 2], [...tied].reverse(), 5)?.candidateId).toBe('b-face');
  });

  test('property: a snapped origin is within tolerance and hole origins lie on the axis', () => {
    let seed = 39;
    const next = () => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed / 2147483648;
    };
    for (let trial = 0; trial < 200; trial++) {
      const point: [number, number, number] = [next() * 40 - 10, next() * 40 - 10, next() * 40];
      const snap = snapJointOrigin(point, candidates, 8);
      if (snap === null) continue;
      expect(snap.distanceMm).toBeLessThanOrEqual(8);
      expect(
        Math.hypot(point[0] - snap.origin[0], point[1] - snap.origin[1], point[2] - snap.origin[2]),
      ).toBeCloseTo(snap.distanceMm, 9);
      if (snap.kind === 'hole-axis') {
        expect(snap.origin[0]).toBeCloseTo(5, 9);
        expect(snap.origin[1]).toBeCloseTo(5, 9);
        expect(snap.origin[2]).toBeCloseTo(point[2], 9);
      }
    }
  });
});

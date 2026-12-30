import { describe, expect, test } from 'bun:test';
import {
  type JointOriginSnapCandidate,
  jointOriginSnap,
} from '../../../packages/client/src/lib/cad/joint-origin-snap';

const squareFace: JointOriginSnapCandidate = {
  id: 'face-top',
  kind: 'face',
  corners: [
    [0, 0, 10],
    [20, 0, 10],
    [20, 20, 10],
    [0, 20, 10],
  ],
};

describe('cad joint origin snap (Fusion §8)', () => {
  test('face snaps to its area centroid with the face normal as axis', () => {
    const result = jointOriginSnap({ cursor: [11, 9, 12], candidates: [squareFace] });
    expect(result.ok).toBe(true);
    expect(result.best).toMatchObject({
      id: 'face-top',
      kind: 'face',
      point: [10, 10, 10],
      axis: [0, 0, 1],
    });
    expect(result.best?.distance).toBeCloseTo(Math.sqrt(6), 6);
  });

  test('concave face centroid is the area centroid, not the corner average', () => {
    // L-shape: 4x2 base plus 2x2 upright; area 12, centroid (5/3, 5/3).
    const result = jointOriginSnap({
      cursor: [1.7, 1.7, 0],
      candidates: [
        {
          id: 'face-l',
          kind: 'face',
          corners: [
            [0, 0, 0],
            [4, 0, 0],
            [4, 2, 0],
            [2, 2, 0],
            [2, 4, 0],
            [0, 4, 0],
          ],
        },
      ],
    });
    expect(result.best?.point[0]).toBeCloseTo(5 / 3, 6);
    expect(result.best?.point[1]).toBeCloseTo(5 / 3, 6);
    expect(result.best?.point[2]).toBe(0);
  });

  test('edge snaps to midpoint, vertex to itself with no axis', () => {
    const edge = jointOriginSnap({
      cursor: [5, 1, 0],
      candidates: [{ id: 'edge-1', kind: 'edge', from: [0, 0, 0], to: [10, 0, 0] }],
    });
    expect(edge.best).toMatchObject({ point: [5, 0, 0], axis: [1, 0, 0], distance: 1 });

    const vertex = jointOriginSnap({
      cursor: [3, 4, 1],
      candidates: [{ id: 'v-1', kind: 'vertex', point: [3, 4, 0] }],
    });
    expect(vertex.best).toMatchObject({ point: [3, 4, 0], axis: null, distance: 1 });
  });

  test('hole snaps to the closest point on its axis, clamped to depth', () => {
    const hole: JointOriginSnapCandidate = {
      id: 'hole-1',
      kind: 'hole',
      center: [0, 0, 0],
      axis: [0, 0, 2],
      depthRange: [0, 8],
    };
    const inside = jointOriginSnap({ cursor: [1, 0, 5], candidates: [hole] });
    expect(inside.best).toMatchObject({ point: [0, 0, 5], axis: [0, 0, 1], distance: 1 });

    const beyond = jointOriginSnap({ cursor: [0, 1, 30], candidates: [hole], snapTolerance: 30 });
    expect(beyond.best?.point).toEqual([0, 0, 8]);

    const before = jointOriginSnap({ cursor: [0, 1, -4], candidates: [hole] });
    expect(before.best?.point).toEqual([0, 0, 0]);
  });

  test('nearest candidate wins; ties break to the more specific kind', () => {
    const near = jointOriginSnap({
      cursor: [10, 10, 11],
      candidates: [squareFace, { id: 'v-centre', kind: 'vertex', point: [10, 10, 10] }],
    });
    // Both snap to [10,10,10] at distance 1: the vertex is more specific.
    expect(near.best?.id).toBe('v-centre');
    expect(near.candidates.map((c) => c.id)).toEqual(['v-centre', 'face-top']);

    const ranked = jointOriginSnap({
      cursor: [0, 0, 0],
      candidates: [
        { id: 'far', kind: 'vertex', point: [4, 0, 0] },
        { id: 'near', kind: 'vertex', point: [1, 0, 0] },
      ],
    });
    expect(ranked.candidates.map((c) => c.id)).toEqual(['near', 'far']);
  });

  test('nothing within tolerance yields no snap, enabledKinds filters', () => {
    const outside = jointOriginSnap({ cursor: [100, 100, 100], candidates: [squareFace] });
    expect(outside).toMatchObject({ ok: true, best: null, candidates: [] });

    const filtered = jointOriginSnap({
      cursor: [10, 10, 11],
      candidates: [squareFace],
      enabledKinds: ['vertex', 'hole'],
    });
    expect(filtered.best).toBeNull();
    expect(filtered.refused).toEqual([]);
  });

  test('degenerate candidates are refused by name, good ones still snap', () => {
    const result = jointOriginSnap({
      cursor: [0, 0, 1],
      candidates: [
        { id: 'edge-zero', kind: 'edge', from: [0, 0, 0], to: [0, 0, 0] },
        {
          id: 'face-line',
          kind: 'face',
          corners: [
            [0, 0, 0],
            [1, 0, 0],
            [2, 0, 0],
          ],
        },
        {
          id: 'face-warped',
          kind: 'face',
          corners: [
            [0, 0, 0],
            [10, 0, 0],
            [10, 10, 5],
            [0, 10, 0],
          ],
        },
        { id: 'hole-flat', kind: 'hole', center: [0, 0, 0], axis: [0, 0, 0] },
        { id: 'v-nan', kind: 'vertex', point: [Number.NaN, 0, 0] },
        { id: 'v-good', kind: 'vertex', point: [0, 0, 0] },
        { id: 'v-good', kind: 'vertex', point: [1, 0, 0] },
      ],
    });
    expect(result.best?.id).toBe('v-good');
    expect(result.refused).toEqual([
      { id: 'edge-zero', kind: 'edge', reason: 'edge-zero-length' },
      { id: 'face-line', kind: 'face', reason: 'face-zero-area' },
      { id: 'face-warped', kind: 'face', reason: 'face-not-planar' },
      { id: 'hole-flat', kind: 'hole', reason: 'hole-zero-axis' },
      { id: 'v-nan', kind: 'vertex', reason: 'non-finite-coordinates' },
      { id: 'v-good', kind: 'vertex', reason: 'duplicate-id' },
    ]);
  });

  test('invalid cursor or tolerance fails closed with a named reason', () => {
    expect(
      jointOriginSnap({ cursor: [Number.POSITIVE_INFINITY, 0, 0], candidates: [] }),
    ).toMatchObject({ ok: false, reason: 'cursor-non-finite', best: null });
    expect(jointOriginSnap({ cursor: [0, 0, 0], candidates: [], snapTolerance: 0 })).toMatchObject({
      ok: false,
      reason: 'snap-tolerance-invalid',
    });
  });

  test('every returned snap is within tolerance and ranked by distance', () => {
    const candidates: JointOriginSnapCandidate[] = Array.from({ length: 50 }, (_, i) => ({
      id: `v-${i}`,
      kind: 'vertex',
      point: [i * 0.37 - 9, (i % 7) - 3, (i % 5) - 2],
    }));
    const result = jointOriginSnap({ cursor: [0, 0, 0], candidates, snapTolerance: 4 });
    expect(result.candidates.length).toBeGreaterThan(0);
    for (const snap of result.candidates) expect(snap.distance).toBeLessThanOrEqual(4);
    const distances = result.candidates.map((c) => c.distance);
    expect(distances).toEqual([...distances].sort((a, b) => a - b));
    expect(result.best).toEqual(result.candidates[0]);
  });
});

import { describe, expect, test } from 'bun:test';
import { dashPolyline } from '../../../packages/client/src/components/illustrator/webgpu-renderer/dash-polyline';
import { earClip } from '../../../packages/client/src/components/illustrator/webgpu-renderer/ear-clip';
import { signedArea } from '../../../packages/client/src/components/illustrator/webgpu-renderer/signed-area';
import { triangulateRings } from '../../../packages/client/src/components/illustrator/webgpu-renderer/triangulate-rings';

const square = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 },
];

describe('webgpu renderer geometry', () => {
  test('signedArea and earClip triangulate a square', () => {
    expect(signedArea(square)).toBe(100);
    expect(earClip(square)).toHaveLength(6);
  });

  test('triangulateRings bridges a hole ring', () => {
    const hole = [
      { x: 3, y: 3 },
      { x: 3, y: 7 },
      { x: 7, y: 7 },
      { x: 7, y: 3 },
    ];
    const triangles = triangulateRings([square, hole], 'evenodd');
    expect(triangles.length).toBe(24);
    expect(triangles.length % 3).toBe(0);
  });

  test('dashPolyline splits a line into dash runs', () => {
    const runs = dashPolyline(
      [
        { x: 0, y: 0 },
        { x: 20, y: 0 },
      ],
      false,
      [5, 5],
      0,
    );
    expect(runs).toHaveLength(2);
    expect(runs[0]).toEqual([
      { x: 0, y: 0 },
      { x: 5, y: 0 },
    ]);
  });
});

import { describe, expect, test } from 'bun:test';
import { clampEdgeAreaSize } from '../../../packages/client/src/lib/clamp-edge-area-size';

describe('clampEdgeAreaSize', () => {
  test('inside bounds passes through, rounded', () => {
    expect(clampEdgeAreaSize(240.4, 96, 0)).toBe(240);
  });
  test('below minimum rises to it', () => {
    expect(clampEdgeAreaSize(40, 96, 0)).toBe(96);
  });
  test('above positive maximum falls to it', () => {
    expect(clampEdgeAreaSize(900, 96, 600)).toBe(600);
  });
  test('maximum 0 is unbounded', () => {
    expect(clampEdgeAreaSize(5000, 96, 0)).toBe(5000);
  });
  test('maximum below minimum behaves as the minimum', () => {
    expect(clampEdgeAreaSize(200, 96, 50)).toBe(96);
  });
});

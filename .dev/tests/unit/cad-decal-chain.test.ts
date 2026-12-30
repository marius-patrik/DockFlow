import { describe, expect, test } from 'bun:test';
import {
  type DecalChainFace,
  decalChainFaceFromNormal,
  splitDecalAcrossChain,
} from '../../../packages/client/src/lib/cad/decal-chain';

/** Flat XY face: s along +x from x0, v along +y, normal +z. */
const flat = (id: string, x0: number, widthMm: number): DecalChainFace => ({
  id,
  widthMm,
  origin: [x0, 0, 0],
  tangent: [1, 0, 0],
  bitangent: [0, 1, 0],
  normal: [0, 0, 1],
});

describe('cad decal chain faces', () => {
  test('decal centred on the seam splits into two half segments', () => {
    const result = splitDecalAcrossChain({
      faces: [flat('left', 0, 40), flat('right', 40, 40)],
      widthMm: 40,
      heightMm: 20,
      centreSMm: 40,
      opacity: 0.8,
    });
    expect(result.chainLengthMm).toBe(80);
    expect(result.fullyCovered).toBe(true);
    expect(result.coveredFraction).toBe(1);
    expect(result.opacity).toBe(0.8);
    expect(result.segments.map((segment) => segment.faceId)).toEqual(['left', 'right']);
    expect(result.segments.map((segment) => segment.areaMm2)).toEqual([400, 400]);
    expect(result.segments[0]?.sRangeMm).toEqual([20, 40]);
    expect(result.segments[1]?.sRangeMm).toEqual([40, 60]);
    // UVs continue across the seam: left piece ends at u=0.5.
    const leftUs = result.segments[0]?.polygon.map((vertex) => vertex.u) ?? [];
    expect(Math.max(...leftUs)).toBe(0.5);
    const rightUs = result.segments[1]?.polygon.map((vertex) => vertex.u) ?? [];
    expect(Math.min(...rightUs)).toBe(0.5);
    expect(Math.max(...rightUs)).toBe(1);
  });

  test('continuation wraps a 90-degree edge onto the next face plane', () => {
    // Second face is the YZ plane at x=40: s runs along -z, v along +y.
    const side: DecalChainFace = {
      id: 'side',
      widthMm: 40,
      origin: [40, 0, 0],
      tangent: [0, 0, -1],
      bitangent: [0, 1, 0],
      normal: [1, 0, 0],
    };
    const result = splitDecalAcrossChain({
      faces: [flat('front', 0, 40), side],
      widthMm: 40,
      heightMm: 20,
      centreSMm: 40,
    });
    expect(result.fullyCovered).toBe(true);
    const sidePoints = result.segments[1]?.polygon.map((vertex) => vertex.point) ?? [];
    // Lifted 0.05 along +x normal; s=60 lands 20 mm down the side face.
    expect(sidePoints).toContainEqual([40.05, -10, -20]);
    expect(sidePoints).toContainEqual([40.05, 10, 0]);
    const frontPoints = result.segments[0]?.polygon.map((vertex) => vertex.point) ?? [];
    expect(frontPoints).toContainEqual([20, -10, 0.05]);
  });

  test('overhang past the chain end is reported uncovered, not dropped', () => {
    const result = splitDecalAcrossChain({
      faces: [flat('only', 0, 50)],
      widthMm: 40,
      heightMm: 10,
      centreSMm: 50,
    });
    expect(result.segments).toHaveLength(1);
    expect(result.coveredAreaMm2).toBe(200);
    expect(result.coveredFraction).toBe(0.5);
    expect(result.uncoveredFraction).toBe(0.5);
    expect(result.fullyCovered).toBe(false);
  });

  test('face v interval clips the decal across the chain', () => {
    const narrow = { ...flat('narrow', 0, 100), vMinMm: -5, vMaxMm: 5 };
    const result = splitDecalAcrossChain({
      faces: [narrow],
      widthMm: 20,
      heightMm: 40,
      centreSMm: 50,
    });
    expect(result.coveredAreaMm2).toBe(200);
    expect(result.segments[0]?.vRangeMm).toEqual([-5, 5]);
    const vs = result.segments[0]?.polygon.map((vertex) => vertex.v) ?? [];
    expect(Math.min(...vs)).toBe(0.375);
    expect(Math.max(...vs)).toBe(0.625);
  });

  test('rotated decal conserves area across three faces', () => {
    const result = splitDecalAcrossChain({
      faces: [flat('a', 0, 30), flat('b', 30, 30), flat('c', 60, 30)],
      widthMm: 50,
      heightMm: 30,
      centreSMm: 45,
      rotationDeg: 30,
    });
    expect(result.fullyCovered).toBe(true);
    expect(result.coveredAreaMm2).toBeCloseTo(1500, 6);
    expect(result.segments.map((segment) => segment.faceId)).toEqual(['a', 'b', 'c']);
    const fractionSum = result.segments.reduce((sum, segment) => sum + segment.fractionOfDecal, 0);
    expect(fractionSum).toBeCloseTo(1, 6);
    for (const segment of result.segments) {
      for (const vertex of segment.polygon) {
        expect(vertex.u).toBeGreaterThanOrEqual(0);
        expect(vertex.u).toBeLessThanOrEqual(1);
        expect(vertex.v).toBeGreaterThanOrEqual(0);
        expect(vertex.v).toBeLessThanOrEqual(1);
      }
    }
  });

  test('decal entirely off the chain yields no segments and full uncover', () => {
    const result = splitDecalAcrossChain({
      faces: [flat('only', 0, 50)],
      widthMm: 20,
      heightMm: 10,
      centreSMm: 200,
    });
    expect(result.segments).toEqual([]);
    expect(result.coveredFraction).toBe(0);
    expect(result.uncoveredFraction).toBe(1);
  });

  test('face frame helper orthonormalises the chain direction', () => {
    const face = decalChainFaceFromNormal({
      id: 'top',
      widthMm: 60,
      heightMm: 30,
      origin: [0, 0, 10],
      normal: [0, 0, 1],
      chainDirection: [1, 0, 5],
    });
    expect(face.tangent).toEqual([1, 0, 0]);
    expect(face.bitangent).toEqual([0, 1, 0]);
    expect(face.vMinMm).toBe(-15);
    expect(face.vMaxMm).toBe(15);
    expect(() =>
      decalChainFaceFromNormal({
        id: 'bad',
        widthMm: 10,
        origin: [0, 0, 0],
        normal: [0, 0, 1],
        chainDirection: [0, 0, 2],
      }),
    ).toThrow('parallel to its normal');
  });

  test('invalid input fails closed with a named reason', () => {
    const base = { faces: [flat('a', 0, 40)], widthMm: 20, heightMm: 10, centreSMm: 20 };
    expect(() => splitDecalAcrossChain({ ...base, faces: [] })).toThrow('at least one face');
    expect(() => splitDecalAcrossChain({ ...base, widthMm: 0 })).toThrow('must be positive');
    expect(() => splitDecalAcrossChain({ ...base, opacity: 2 })).toThrow('opacity');
    expect(() =>
      splitDecalAcrossChain({ ...base, faces: [flat('a', 0, 40), flat('a', 40, 40)] }),
    ).toThrow('duplicate face id a');
    expect(() =>
      splitDecalAcrossChain({
        ...base,
        faces: [{ ...flat('a', 0, 40), tangent: [2, 0, 0] }],
      }),
    ).toThrow('unit vector');
    expect(() =>
      splitDecalAcrossChain({
        ...base,
        faces: [{ ...flat('a', 0, 40), normal: [0, 0, -1] }],
      }),
    ).toThrow('tangent × bitangent');
    expect(() =>
      splitDecalAcrossChain({
        ...base,
        faces: [{ ...flat('a', 0, 40), vMinMm: 5, vMaxMm: 5 }],
      }),
    ).toThrow('v interval is empty');
  });
});

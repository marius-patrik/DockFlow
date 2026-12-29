import { describe, expect, test } from 'bun:test';
import { primitiveMesh } from '../../../packages/client/src/lib/blender/primitive-mesh';
import type { BlenderMesh } from '../../../packages/client/src/lib/blender/scene-types';
import {
  applyUvEditOperator,
  applyUvMapOperator,
  applyUvSeamOperator,
  generatedCoordinates,
  normalizeUvData,
  seamIslands,
  unwrapMesh,
  uvIslands,
  uvLayoutSvg,
  uvStatistics,
  uvTestGridSvg,
} from '../../../packages/client/src/lib/blender/uv-unwrap';

const activeUvs = (mesh: BlenderMesh) =>
  mesh.uv?.maps[mesh.uv.activeIndex]?.uvs as Array<Array<[number, number]>>;

describe('uv data normalisation', () => {
  test('creates a default map and repairs junk alignment', () => {
    const cube = primitiveMesh('cube');
    const data = normalizeUvData({
      ...cube,
      uv: {
        maps: [{ name: '', uvs: [[[0.5, Number.NaN]]] }],
        activeIndex: 9,
        renderIndex: -2,
        seams: [
          [1, 0],
          [0, 1],
          [0, 0],
          [0, 99],
        ],
      },
    });
    expect(data.maps).toHaveLength(1);
    expect(data.maps[0]?.name).toBe('UVMap');
    expect(data.maps[0]?.uvs).toHaveLength(6);
    expect(data.maps[0]?.uvs[0]).toHaveLength(4);
    expect(data.maps[0]?.uvs[0]?.[0]).toEqual([0.5, 0]);
    expect(data.activeIndex).toBe(0);
    expect(data.seams).toEqual([[0, 1]]);
  });
});

describe('seam unwrap', () => {
  test('cube without seams unfolds as one rigid island, zero distortion', () => {
    const mesh = unwrapMesh(primitiveMesh('cube'), 'unwrap');
    const stats = uvStatistics(mesh);
    expect(stats.islandCount).toBe(1);
    expect(stats.distortion.meanAngleDeg).toBeLessThan(0.001);
    expect(stats.distortion.maxAreaRatio).toBeLessThan(0.001);
    expect(stats.coverage).toBeGreaterThan(0.2);
    for (const face of activeUvs(mesh))
      for (const [u, v] of face) {
        expect(u).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
  });

  test('seams from sharp edges split the cube into six islands', () => {
    let mesh = applyUvSeamOperator(primitiveMesh('cube'), 'fromSharp', { angleLimitDeg: 30 });
    expect(mesh.uv?.seams).toHaveLength(12);
    expect(seamIslands(mesh, mesh.uv?.seams ?? [])).toHaveLength(6);
    mesh = unwrapMesh(mesh, 'unwrap');
    expect(uvStatistics(mesh).islandCount).toBe(6);
    mesh = applyUvSeamOperator(mesh, 'clearAll');
    expect(mesh.uv?.seams).toHaveLength(0);
  });

  test('mark/clear specific seam edges, invalid edges refused', () => {
    let mesh = applyUvSeamOperator(primitiveMesh('cube'), 'mark', {
      edges: [
        [0, 1],
        [0, 6],
      ],
    });
    expect(mesh.uv?.seams).toEqual([[0, 1]]);
    mesh = applyUvSeamOperator(mesh, 'clear', { edges: [[1, 0]] });
    expect(mesh.uv?.seams).toHaveLength(0);
  });

  test('seams from UV islands recover island boundaries', () => {
    let mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    mesh = applyUvSeamOperator(mesh, 'fromUvIslands');
    expect(mesh.uv?.seams).toHaveLength(12);
  });
});

describe('projection methods', () => {
  test('smart project clusters cube faces by normal angle', () => {
    const mesh = unwrapMesh(primitiveMesh('cube'), 'smart', { angleLimitDeg: 66 });
    expect(uvStatistics(mesh).islandCount).toBe(6);
  });

  test('cube, cylinder, sphere, project view, lightmap, reset', () => {
    const cube = unwrapMesh(primitiveMesh('cube'), 'cube');
    expect(uvStatistics(cube).islandCount).toBe(6);
    const cylinder = unwrapMesh(primitiveMesh('cylinder'), 'cylinder');
    expect(uvStatistics(cylinder).coverage).toBeGreaterThan(0.5);
    for (const face of activeUvs(cylinder)) {
      const us = face.map(([u]) => u);
      expect(Math.max(...us) - Math.min(...us)).toBeLessThan(0.5);
    }
    const sphere = unwrapMesh(primitiveMesh('sphere'), 'sphere');
    expect(uvStatistics(sphere).coverage).toBeGreaterThan(0.9);
    const view = unwrapMesh(primitiveMesh('cube'), 'projectView', { viewAxis: 2 });
    for (const face of activeUvs(view))
      for (const [u, v] of face) {
        expect(u).toBeGreaterThanOrEqual(0);
        expect(u).toBeLessThanOrEqual(1);
        expect(v).toBeGreaterThanOrEqual(0);
        expect(v).toBeLessThanOrEqual(1);
      }
    const lightmap = unwrapMesh(primitiveMesh('cube'), 'lightmap');
    expect(uvStatistics(lightmap).islandCount).toBe(6);
    const reset = unwrapMesh(primitiveMesh('cube'), 'reset');
    expect(activeUvs(reset)[0]?.[0]).toEqual([1, 0.5]);
  });

  test('follow active quads walks the cube into one grid island', () => {
    const mesh = unwrapMesh(primitiveMesh('cube'), 'followActiveQuads', { activeFace: 0 });
    expect(uvStatistics(mesh).islandCount).toBe(1);
    expect(uvStatistics(mesh).distortion.meanAngleDeg).toBeLessThan(0.001);
  });
});

describe('uv maps', () => {
  test('add/rename/duplicate/set active+render/remove/copy', () => {
    let mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    mesh = applyUvMapOperator(mesh, 'add', { name: 'Lightmap' });
    expect(mesh.uv?.maps.map((m) => m.name)).toEqual(['UVMap', 'Lightmap']);
    expect(mesh.uv?.activeIndex).toBe(1);
    mesh = applyUvMapOperator(mesh, 'copyToActive', { index: 0 });
    expect(activeUvs(mesh)).toEqual(mesh.uv?.maps[0]?.uvs ?? []);
    mesh = applyUvMapOperator(mesh, 'rename', { index: 1, name: 'UVMap' });
    expect(mesh.uv?.maps[1]?.name).toBe('Lightmap');
    mesh = applyUvMapOperator(mesh, 'setRender', { index: 1 });
    expect(mesh.uv?.renderIndex).toBe(1);
    mesh = applyUvMapOperator(mesh, 'duplicate', { index: 0 });
    expect(mesh.uv?.maps).toHaveLength(3);
    expect(mesh.uv?.maps[2]?.name).toBe('UVMap.1');
    mesh = applyUvMapOperator(mesh, 'remove', { index: 2 });
    expect(mesh.uv?.maps).toHaveLength(2);
    mesh = applyUvMapOperator(mesh, 'setActive', { index: 0 });
    expect(mesh.uv?.activeIndex).toBe(0);
  });
});

describe('uv edit operators', () => {
  test('pack honours margin and UDIM tile offset', () => {
    let mesh = unwrapMesh(primitiveMesh('cube'), 'smart', { pack: false });
    mesh = applyUvEditOperator(mesh, 'pack', { margin: 0.05, udimTile: 1012 });
    for (const face of activeUvs(mesh))
      for (const [u, v] of face) {
        expect(u).toBeGreaterThanOrEqual(1.05);
        expect(u).toBeLessThanOrEqual(1.95);
        expect(v).toBeGreaterThanOrEqual(1.05);
        expect(v).toBeLessThanOrEqual(1.95);
      }
  });

  test('average island scale equalises texel density', () => {
    let mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    // Shrink one island to break density, then average.
    mesh = applyUvEditOperator(mesh, 'transform', { island: 0, scale: [0.25, 0.25] });
    mesh = applyUvEditOperator(mesh, 'averageIslandScale');
    const density = uvStatistics(mesh).texelDensity;
    expect(density.max / density.min).toBeLessThan(1.01);
  });

  test('minimize stretch respects pinned corners', () => {
    let mesh = unwrapMesh(primitiveMesh('sphere'), 'smart', { angleLimitDeg: 30 });
    mesh = applyUvEditOperator(mesh, 'pinAll', { island: 0 });
    const before = structuredClone(activeUvs(mesh));
    mesh = applyUvEditOperator(mesh, 'minimizeStretch', { iterations: 5 });
    const island = uvIslands(mesh, mesh.uv?.maps[0] as never)[0] as number[];
    for (const face of island) expect(activeUvs(mesh)[face]).toEqual(before[face]);
    expect(uvStatistics(mesh).pinnedCorners).toBeGreaterThan(0);
  });

  test('weld, stitch, mirror, rotate, snap, sort, align', () => {
    let mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    const islandCount = uvStatistics(mesh).islandCount;
    mesh = applyUvEditOperator(mesh, 'stitch');
    expect(uvStatistics(mesh).islandCount).toBeLessThan(islandCount);
    mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    mesh = applyUvEditOperator(mesh, 'snapPixels', { resolution: 256 });
    for (const face of activeUvs(mesh))
      for (const [u, v] of face) {
        expect(Math.abs(u * 256 - Math.round(u * 256))).toBeLessThan(1e-9);
        expect(Math.abs(v * 256 - Math.round(v * 256))).toBeLessThan(1e-9);
      }
    const beforeMirror = structuredClone(activeUvs(mesh));
    mesh = applyUvEditOperator(mesh, 'mirrorX', { island: 0 });
    mesh = applyUvEditOperator(mesh, 'mirrorX', { island: 0 });
    expect(activeUvs(mesh)).toEqual(beforeMirror);
    mesh = applyUvEditOperator(mesh, 'rotate90', { island: 0 });
    mesh = applyUvEditOperator(mesh, 'sortIslands');
    mesh = applyUvEditOperator(mesh, 'alignAuto', { island: 0 });
    mesh = applyUvEditOperator(mesh, 'weld', { distance: 0.01 });
    expect(uvStatistics(mesh).islandCount).toBeGreaterThan(0);
  });
});

describe('exports and fallback', () => {
  test('layout + test grid SVG, generated coordinates', () => {
    const mesh = unwrapMesh(primitiveMesh('cube'), 'smart');
    const layout = uvLayoutSvg(mesh, 512);
    expect(layout).toContain('<svg');
    expect(layout.match(/<polygon/g)).toHaveLength(6);
    const grid = uvTestGridSvg(256, 4, true);
    expect(grid.match(/<rect/g)).toHaveLength(16);
    expect(grid).toContain('0,3');
    const generated = generatedCoordinates(primitiveMesh('cube'));
    expect(generated[0]).toEqual([0, 0, 0]);
    expect(generated[6]).toEqual([1, 1, 1]);
  });
});

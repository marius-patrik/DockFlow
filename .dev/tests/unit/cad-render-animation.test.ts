import { describe, expect, test } from 'bun:test';
import { actionProgress } from '../../../packages/client/src/lib/cad/action-progress';
import { captureJointAction } from '../../../packages/client/src/lib/cad/capture-joint-action';
import { defaultRenderScene } from '../../../packages/client/src/lib/cad/default-render-scene';
import { defaultStoryboard } from '../../../packages/client/src/lib/cad/default-storyboard';
import { easingValue } from '../../../packages/client/src/lib/cad/easing-value';
import { explodeOffsets } from '../../../packages/client/src/lib/cad/explode-offsets';
import { focalLengthToFovDeg } from '../../../packages/client/src/lib/cad/focal-length-to-fov-deg';
import { normalizeRenderScene } from '../../../packages/client/src/lib/cad/normalize-render-scene';
import { renderCadScene } from '../../../packages/client/src/lib/cad/render-cad-scene';
import { sampleStoryboard } from '../../../packages/client/src/lib/cad/sample-storyboard';
import { storyboardFrameTimes } from '../../../packages/client/src/lib/cad/storyboard-frame-times';
import { trailSegments } from '../../../packages/client/src/lib/cad/trail-segments';
import { turntableAzimuths } from '../../../packages/client/src/lib/cad/turntable-azimuths';
import type { CadDesign } from '../../../packages/client/src/lib/cad-types';
import { defaultCadDesign } from '../../../packages/client/src/lib/cad-types';

/** Unit cube mesh centred at origin, 20 mm. */
function cubeMesh(size = 20) {
  const h = size / 2;
  const corners: Array<[number, number, number]> = [
    [-h, -h, 0],
    [h, -h, 0],
    [h, h, 0],
    [-h, h, 0],
    [-h, -h, size],
    [h, -h, size],
    [h, h, size],
    [-h, h, size],
  ];
  const faces: [number, number, number, number][] = [
    [0, 1, 2, 3],
    [4, 7, 6, 5],
    [0, 4, 5, 1],
    [1, 5, 6, 2],
    [2, 6, 7, 3],
    [3, 7, 4, 0],
  ];
  const indices: number[] = [];
  for (const [a, b, c, d] of faces) indices.push(a, b, c, a, c, d);
  return { positions: corners.flat(), indices };
}

const design: CadDesign = { ...defaultCadDesign(), bodyAppearanceId: undefined };

describe('render engine', () => {
  test('focal length maps to fov; scene normalisation clamps', () => {
    expect(focalLengthToFovDeg(50)).toBeGreaterThan(26);
    expect(focalLengthToFovDeg(50)).toBeLessThan(28);
    expect(focalLengthToFovDeg(24)).toBeGreaterThan(focalLengthToFovDeg(85));
    const scene = normalizeRenderScene({
      ...defaultRenderScene(),
      exposure: 99,
      camera: { ...defaultRenderScene().camera, aperture: 0.1, elevationDeg: 200 },
      resolution: { preset: 'custom', width: 99999, height: 4 },
      samples: 9,
    });
    expect(scene.exposure).toBe(8);
    expect(scene.camera.aperture).toBe(0.7);
    expect(scene.camera.elevationDeg).toBe(89);
    expect(scene.resolution.width).toBe(4096);
    expect(scene.resolution.height).toBe(16);
    expect(scene.samples).toBe(3);
  });

  test('renders a lit cube over the environment gradient', async () => {
    const scene = {
      ...defaultRenderScene(),
      resolution: { preset: 'custom', width: 160, height: 100 },
    };
    const rendered = await renderCadScene({ mesh: cubeMesh(), design, scene });
    expect(rendered.width).toBe(160);
    expect(rendered.triangles).toBe(12);
    expect(rendered.environmentName).toBe('Studio softbox');
    const centre = (50 * 160 + 80) * 4;
    expect(rendered.rgba[centre + 3]).toBe(255);
    // Corner is background, centre differs from corner.
    expect(rendered.rgba[centre]).not.toBe(rendered.rgba[0]);
    // Deterministic: identical inputs, identical pixels.
    const again = await renderCadScene({ mesh: cubeMesh(), design, scene });
    expect(Buffer.from(again.rgba).equals(Buffer.from(rendered.rgba))).toBe(true);
  });

  test('transparent background leaves corners alpha 0, model opaque', async () => {
    const scene = {
      ...defaultRenderScene(),
      transparentBackground: true,
      ground: { enabled: false, shadowCatcher: false, reflections: false, offsetMm: 0 },
      resolution: { preset: 'custom', width: 120, height: 80 },
    };
    const rendered = await renderCadScene({ mesh: cubeMesh(), design, scene });
    expect(rendered.rgba[3]).toBe(0);
    const centre = (40 * 120 + 60) * 4;
    expect(rendered.rgba[centre + 3]).toBe(255);
  });

  test('exposure and environment change the image; DOF runs', async () => {
    const base = {
      ...defaultRenderScene(),
      resolution: { preset: 'custom', width: 96, height: 64 },
    };
    const normal = await renderCadScene({ mesh: cubeMesh(), design, scene: base });
    const bright = await renderCadScene({
      mesh: cubeMesh(),
      design,
      scene: { ...base, exposure: 2.5 },
    });
    const mean = (rgba: Uint8Array) =>
      rgba.reduce((sum, value, index) => (index % 4 === 3 ? sum : sum + value), 0) / rgba.length;
    expect(mean(bright.rgba)).toBeGreaterThan(mean(normal.rgba));
    const sunset = await renderCadScene({
      mesh: cubeMesh(),
      design,
      scene: { ...base, environmentId: 'sunset' as const },
    });
    expect(sunset.environmentName).toBe('Sunset');
    expect(Buffer.from(sunset.rgba).equals(Buffer.from(normal.rgba))).toBe(false);
    const dof = await renderCadScene({
      mesh: cubeMesh(),
      design,
      scene: { ...base, camera: { ...base.camera, aperture: 1.4, focusScale: 0.6 } },
    });
    expect(dof.rgba.length).toBe(normal.rgba.length);
  });

  test('decal texture quad appears; turntable azimuths loop', async () => {
    const withDecal: CadDesign = {
      ...design,
      decals: [
        {
          id: 'decal-1',
          name: 'Logo',
          image: 'data:image/png;base64,',
          position: [0, -10, 10],
          normal: [0, -1, 0],
          scale: 14,
          rotation: 0,
          opacity: 1,
        },
      ],
    };
    const scene = {
      ...defaultRenderScene(),
      camera: { ...defaultRenderScene().camera, azimuthDeg: 0, elevationDeg: 0 },
      resolution: { preset: 'custom', width: 120, height: 80 },
    };
    const plain = await renderCadScene({ mesh: cubeMesh(), design, scene });
    const textured = await renderCadScene({
      mesh: cubeMesh(),
      design: withDecal,
      scene,
      textures: {
        'decal-1': {
          width: 2,
          height: 2,
          rgba: new Uint8Array([255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255, 255, 0, 0, 255]),
        },
      },
    });
    expect(Buffer.from(textured.rgba).equals(Buffer.from(plain.rgba))).toBe(false);
    const azimuths = turntableAzimuths(4, 0);
    expect(azimuths).toEqual([0, 90, 180, 270]);
  });

  test('progress callback can cancel', async () => {
    const scene = {
      ...defaultRenderScene(),
      resolution: { preset: 'custom', width: 64, height: 48 },
    };
    await expect(renderCadScene({ mesh: cubeMesh(), design, scene }, () => false)).rejects.toThrow(
      'render cancelled',
    );
  });
});

describe('animation engine', () => {
  test('easing and action progress boundaries', () => {
    expect(easingValue('linear', 0.5)).toBe(0.5);
    expect(easingValue('ease-in-out', 0)).toBe(0);
    expect(easingValue('ease-in-out', 1)).toBe(1);
    expect(easingValue('smooth', 0.5)).toBeCloseTo(0.5);
    const action = {
      id: 'a',
      name: 'a',
      kind: 'explode' as const,
      startSec: 2,
      durationSec: 4,
      easing: 'linear' as const,
    };
    expect(actionProgress(action, 1)).toBe(0);
    expect(actionProgress(action, 4)).toBe(0.5);
    expect(actionProgress(action, 9)).toBe(1);
  });

  test('storyboard sampling composes explode/camera/visibility/joint', () => {
    const storyboard = {
      ...defaultStoryboard(),
      durationSec: 6,
      actions: [
        {
          id: 'e',
          name: 'explode',
          kind: 'explode' as const,
          startSec: 0,
          durationSec: 4,
          easing: 'linear' as const,
          fromFactor: 0,
          toFactor: 1,
        },
        {
          id: 'c',
          name: 'camera',
          kind: 'camera' as const,
          startSec: 0,
          durationSec: 6,
          easing: 'linear' as const,
          fromCamera: { azimuthDeg: 0, elevationDeg: 30, distanceScale: 4 },
          toCamera: { azimuthDeg: 90, elevationDeg: 10, distanceScale: 2 },
        },
        {
          id: 'v',
          name: 'fade',
          kind: 'visibility' as const,
          startSec: 4,
          durationSec: 2,
          easing: 'linear' as const,
          targetId: 'part-1',
          fromOpacity: 1,
          toOpacity: 0,
        },
        {
          id: 'j',
          name: 'joint',
          kind: 'joint' as const,
          startSec: 0,
          durationSec: 2,
          easing: 'linear' as const,
          jointId: 'joint-1',
          fromJointValues: [0, 0, 0] as [number, number, number],
          toJointValues: [90, 0, 0] as [number, number, number],
        },
      ],
    };
    const mid = sampleStoryboard(storyboard, 2);
    expect(mid.explodeFactor).toBeCloseTo(0.5);
    expect(mid.camera?.azimuthDeg).toBeCloseTo(30);
    expect(mid.jointValues['joint-1']![0]).toBeCloseTo(90);
    expect(mid.activeActionIds).toContain('e');
    const end = sampleStoryboard(storyboard, 6);
    expect(end.explodeFactor).toBe(1);
    expect(end.opacities['part-1']).toBe(0);
    expect(storyboardFrameTimes({ ...storyboard, fps: 10 }).length).toBe(61);
  });

  test('explode offsets point away from centroid; trails connect', () => {
    const instances = [
      { instanceId: 'a', centre: [-20, 0, 0] as [number, number, number] },
      { instanceId: 'b', centre: [20, 0, 0] as [number, number, number] },
    ];
    const offsets = explodeOffsets(instances, 1, 40);
    expect(offsets.a![0]).toBeLessThan(0);
    expect(offsets.b![0]).toBeGreaterThan(0);
    expect(explodeOffsets(instances, 0).a!.map((v) => v + 0)).toEqual([0, 0, 0]);
    const trails = trailSegments(instances, offsets);
    expect(trails.length).toBe(2);
    expect(trails[0]![0]).toEqual([-20, 0, 0]);
    expect(trails[0]![1]![0]).toBeLessThan(-20);
  });

  test('joint capture snapshots current values', () => {
    const withJoint: CadDesign = {
      ...design,
      joints: [
        {
          id: 'joint-1',
          name: 'Hinge',
          type: 'revolute',
          parentInstanceId: 'a',
          childInstanceId: 'b',
          origin: [0, 0, 0],
          axis: [0, 0, 1],
          offset: { translation: [0, 0, 0], rotation: [0, 0, 0] },
          values: [45, 0, 0],
        },
      ],
    };
    const action = captureJointAction(withJoint, 'joint-1', 'act-1', 1, 2);
    expect(action?.toJointValues).toEqual([45, 0, 0]);
    expect(captureJointAction(withJoint, 'missing', 'x', 0, 1)).toBeNull();
  });
});

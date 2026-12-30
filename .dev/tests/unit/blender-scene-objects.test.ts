import { describe, expect, test } from 'bun:test';
import { cameraFieldOfView } from '../../../packages/client/src/lib/blender/camera-field-of-view';
import { cameraFrustumCorners } from '../../../packages/client/src/lib/blender/camera-frustum-corners';
import { defaultCamera } from '../../../packages/client/src/lib/blender/default-camera';
import { defaultEmpty } from '../../../packages/client/src/lib/blender/default-empty';
import { defaultLight } from '../../../packages/client/src/lib/blender/default-light';
import { defaultSpeaker } from '../../../packages/client/src/lib/blender/default-speaker';
import { emptyHelperSegments } from '../../../packages/client/src/lib/blender/empty-helper-segments';
import { lightHelperSegments } from '../../../packages/client/src/lib/blender/light-helper-segments';
import { lightIlluminanceAt } from '../../../packages/client/src/lib/blender/light-illuminance-at';
import { normalizeCamera } from '../../../packages/client/src/lib/blender/normalize-camera';
import { normalizeEmpty } from '../../../packages/client/src/lib/blender/normalize-empty';
import { normalizeLight } from '../../../packages/client/src/lib/blender/normalize-light';
import { normalizeSpeaker } from '../../../packages/client/src/lib/blender/normalize-speaker';
import { speakerGainAt } from '../../../packages/client/src/lib/blender/speaker-gain-at';
import { spotConeFactor } from '../../../packages/client/src/lib/blender/spot-cone-factor';

const degrees = (radians: number) => (radians * 180) / Math.PI;

describe('camera', () => {
  test('50mm on a 36mm sensor gives the classic ~39.6 degree horizontal FOV', () => {
    const fov = cameraFieldOfView(defaultCamera(), 1.5);
    expect(degrees(fov.horizontal)).toBeCloseTo(39.6, 1);
    // 36x24 sensor at 3:2 aspect: vertical from 24mm height.
    expect(degrees(fov.vertical)).toBeCloseTo(27.0, 1);
  });

  test('vertical sensor fit derives horizontal from height and aspect', () => {
    const camera = { ...defaultCamera(), sensorFit: 'vertical' as const };
    const fov = cameraFieldOfView(camera, 1.5);
    expect(degrees(fov.vertical)).toBeCloseTo(27.0, 1);
    expect(degrees(fov.horizontal)).toBeCloseTo(39.6, 1);
  });

  test('frustum corners sit on clip planes, shift moves the rect', () => {
    const camera = { ...defaultCamera(), clipStart: 0.5, clipEnd: 50, shiftX: 0.25 };
    const { near, far } = cameraFrustumCorners(camera, 1.5, 4);
    expect(near.every((corner) => corner[2] === -0.5)).toBe(true);
    expect(far.every((corner) => corner[2] === -4)).toBe(true);
    const nearCentreX = near.reduce((sum, corner) => sum + corner[0], 0) / 4;
    expect(nearCentreX).toBeGreaterThan(0);
    const ortho = cameraFrustumCorners(
      { ...camera, type: 'orthographic', orthoScale: 6, shiftX: 0 },
      1.5,
    );
    expect(Math.max(...ortho.near.map((corner) => corner[0]))).toBeCloseTo(3, 9);
    expect(Math.max(...ortho.far.map((corner) => corner[0]))).toBeCloseTo(3, 9);
  });

  test('normalize repairs clip order and clamps', () => {
    const camera = normalizeCamera({
      ...defaultCamera(),
      clipStart: 10,
      clipEnd: 1,
      focalLength: -5,
      passepartoutAlpha: 4,
    });
    expect(camera.clipEnd).toBeGreaterThan(camera.clipStart);
    expect(camera.focalLength).toBe(1);
    expect(camera.passepartoutAlpha).toBe(1);
  });
});

describe('light', () => {
  test('point light follows inverse-square from power', () => {
    const light = defaultLight('point');
    expect(lightIlluminanceAt(light, 1)).toBeCloseTo(1000 / (4 * Math.PI), 6);
    expect(lightIlluminanceAt(light, 2)).toBeCloseTo(lightIlluminanceAt(light, 1) / 4, 6);
  });

  test('sun is distance-independent, custom distance cuts off', () => {
    const sun = defaultLight('sun');
    expect(lightIlluminanceAt(sun, 100)).toBe(sun.energy);
    const point = { ...defaultLight('point'), useCustomDistance: true, cutoffDistance: 3 };
    expect(lightIlluminanceAt(point, 2)).toBeGreaterThan(0);
    expect(lightIlluminanceAt(point, 4)).toBe(0);
  });

  test('narrower spot is brighter on axis; cone factor falls through blend', () => {
    const wide = { ...defaultLight('spot'), spotSize: Math.PI / 2 };
    const narrow = { ...defaultLight('spot'), spotSize: Math.PI / 6 };
    expect(lightIlluminanceAt(narrow, 2)).toBeGreaterThan(lightIlluminanceAt(wide, 2));
    const spot = { ...defaultLight('spot'), spotSize: Math.PI / 2, spotBlend: 0.5 };
    expect(spotConeFactor(spot, 0)).toBe(1);
    expect(spotConeFactor(spot, Math.PI / 4)).toBe(0);
    const mid = spotConeFactor(spot, (Math.PI / 8 + Math.PI / 4) / 2);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  test('area illuminance spreads over the emitting surface', () => {
    const small = { ...defaultLight('area'), radius: 0.5 };
    const large = { ...defaultLight('area'), radius: 2 };
    expect(lightIlluminanceAt(small, 2)).toBeGreaterThan(lightIlluminanceAt(large, 2));
  });

  test('normalize clamps spot size and repairs colour', () => {
    const light = normalizeLight({ ...defaultLight(), spotSize: 99, color: 'red' });
    expect(light.spotSize).toBe(Math.PI);
    expect(light.color).toBe('#ffffff');
  });
});

describe('speaker', () => {
  test('inverse model halves gain when distance doubles past reference', () => {
    const speaker = defaultSpeaker();
    expect(speakerGainAt(speaker, 1)).toBeCloseTo(1, 9);
    expect(speakerGainAt(speaker, 2)).toBeCloseTo(0.5, 9);
    expect(speakerGainAt(speaker, 0.5)).toBeCloseTo(1, 9);
  });

  test('linear model reaches zero at maximum distance', () => {
    const speaker = {
      ...defaultSpeaker(),
      distanceModel: 'linear' as const,
      distanceMaximum: 11,
    };
    expect(speakerGainAt(speaker, 6)).toBeCloseTo(0.5, 9);
    expect(speakerGainAt(speaker, 11)).toBeCloseTo(0, 9);
    expect(speakerGainAt(speaker, 20)).toBeCloseTo(0, 9);
  });

  test('cone attenuates off-axis, muted is silent', () => {
    const speaker = {
      ...defaultSpeaker(),
      coneInnerAngle: Math.PI / 2,
      coneOuterAngle: Math.PI,
      coneOuterVolume: 0.2,
    };
    expect(speakerGainAt(speaker, 1, 0)).toBeCloseTo(1, 9);
    expect(speakerGainAt(speaker, 1, Math.PI / 2)).toBeCloseTo(0.2, 9);
    expect(speakerGainAt({ ...speaker, muted: true }, 1)).toBe(0);
  });

  test('normalize keeps outer cone at least inner', () => {
    const speaker = normalizeSpeaker({
      ...defaultSpeaker(),
      coneInnerAngle: 2,
      coneOuterAngle: 1,
    });
    expect(speaker.coneOuterAngle).toBe(2);
  });
});

describe('empty helpers', () => {
  test('every display type produces segment pairs at display size', () => {
    for (const displayType of [
      'plainAxes',
      'arrows',
      'singleArrow',
      'circle',
      'cube',
      'sphere',
      'cone',
      'image',
    ] as const) {
      const segments = emptyHelperSegments({ ...defaultEmpty(displayType), displaySize: 2 });
      expect(segments.length % 2).toBe(0);
      expect(segments.length).toBeGreaterThan(0);
      const extent = Math.max(...segments.flatMap((point) => point.map(Math.abs)));
      expect(extent).toBeGreaterThan(0.9);
      expect(extent).toBeLessThanOrEqual(2.01);
    }
  });

  test('image offset moves the frame', () => {
    const segments = emptyHelperSegments({
      ...defaultEmpty('image'),
      imageOffset: [0.5, 0],
    });
    expect(Math.min(...segments.map((point) => point[0]))).toBeCloseTo(0, 9);
    expect(Math.max(...segments.map((point) => point[0]))).toBeCloseTo(1, 9);
  });

  test('normalize clamps size and opacity', () => {
    const empty = normalizeEmpty({ ...defaultEmpty(), displaySize: 0, imageOpacity: 2 });
    expect(empty.displaySize).toBe(0.001);
    expect(empty.imageOpacity).toBe(1);
  });
});

describe('light helpers', () => {
  test('spot cone radius matches tan(half angle) at length', () => {
    const light = { ...defaultLight('spot'), spotSize: Math.PI / 2 };
    const segments = lightHelperSegments(light);
    const radius = Math.max(
      ...segments.filter((point) => point[2] === -2).map((point) => Math.abs(point[0])),
    );
    expect(radius).toBeCloseTo(2, 6);
  });

  test('all light types produce helpers', () => {
    for (const type of ['point', 'sun', 'spot', 'area'] as const) {
      expect(lightHelperSegments(defaultLight(type)).length).toBeGreaterThan(0);
    }
  });
});

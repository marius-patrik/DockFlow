import type {
  BlenderCamera,
  BlenderEmpty,
  BlenderLight,
  BlenderSpeaker,
  EmptyDisplayType,
  LightType,
  Vec3,
} from './scene-types';

/** Empty / light / camera / speaker data (slice 12): defaults,
 * normalisation (clamp + repair), derived readouts (camera FOV,
 * light illuminance, speaker gain) and viewport helper geometry.
 * Pure functions, executed server-side for statistics and reused by
 * the panel for live readouts. */

const clamp = (value: number, min: number, max: number, fallback: number) =>
  Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

const HEX = /^#[0-9a-fA-F]{6}$/;

export function defaultEmpty(displayType: EmptyDisplayType = 'plainAxes'): BlenderEmpty {
  return {
    displayType,
    displaySize: 1,
    imageAssetId: null,
    imageOpacity: 1,
    imageOffset: [0, 0],
    imageDepth: 'default',
    showInOrthographic: true,
    showInPerspective: true,
    showInSideViews: true,
  };
}

export function normalizeEmpty(empty: BlenderEmpty): BlenderEmpty {
  return {
    ...empty,
    displaySize: clamp(empty.displaySize, 0.001, 1000, 1),
    imageOpacity: clamp(empty.imageOpacity, 0, 1, 1),
    imageOffset: [clamp(empty.imageOffset[0], -1, 1, 0), clamp(empty.imageOffset[1], -1, 1, 0)],
  };
}

export function defaultLight(type: LightType = 'point'): BlenderLight {
  return {
    type,
    energy: type === 'sun' ? 1 : 1000,
    color: '#ffffff',
    radius: type === 'area' ? 1 : 0.1,
    shape: 'square',
    sizeY: 1,
    spotSize: Math.PI / 3,
    spotBlend: 0.15,
    shadow: true,
    shadowRadius: 1,
    useCustomDistance: false,
    cutoffDistance: 0,
    specularFactor: 1,
  };
}

export function normalizeLight(light: BlenderLight): BlenderLight {
  return {
    ...light,
    energy: clamp(light.energy, 0, 1_000_000, 1000),
    color: HEX.test(light.color) ? light.color : '#ffffff',
    radius: clamp(light.radius, 0, 1000, 0.1),
    sizeY: clamp(light.sizeY, 0.001, 1000, 1),
    spotSize: clamp(light.spotSize, 0.01, Math.PI, Math.PI / 3),
    spotBlend: clamp(light.spotBlend, 0, 1, 0.15),
    shadowRadius: clamp(light.shadowRadius, 0, 100, 1),
    cutoffDistance: clamp(light.cutoffDistance, 0, 100_000, 0),
    specularFactor: clamp(light.specularFactor, 0, 10, 1),
  };
}

export function defaultCamera(): BlenderCamera {
  return {
    type: 'perspective',
    focalLength: 50,
    sensorWidth: 36,
    sensorHeight: 24,
    sensorFit: 'horizontal',
    shiftX: 0,
    shiftY: 0,
    clipStart: 0.1,
    clipEnd: 100,
    orthoScale: 6,
    useDepthOfField: false,
    focusDistance: 10,
    fStop: 2.8,
    apertureBlades: 0,
    apertureRotation: 0,
    apertureRatio: 1,
    passepartoutAlpha: 0.5,
    showSafeAreas: false,
    backgroundImages: [],
  };
}

export function normalizeCamera(camera: BlenderCamera): BlenderCamera {
  const clipStart = clamp(camera.clipStart, 0.001, 10_000, 0.1);
  return {
    ...camera,
    focalLength: clamp(camera.focalLength, 1, 5000, 50),
    sensorWidth: clamp(camera.sensorWidth, 0.1, 1000, 36),
    sensorHeight: clamp(camera.sensorHeight, 0.1, 1000, 24),
    shiftX: clamp(camera.shiftX, -10, 10, 0),
    shiftY: clamp(camera.shiftY, -10, 10, 0),
    clipStart,
    clipEnd: Math.max(clipStart + 0.001, clamp(camera.clipEnd, 0.002, 1_000_000, 100)),
    orthoScale: clamp(camera.orthoScale, 0.001, 100_000, 6),
    focusDistance: clamp(camera.focusDistance, 0, 100_000, 10),
    fStop: clamp(camera.fStop, 0.1, 256, 2.8),
    apertureBlades: Math.round(clamp(camera.apertureBlades, 0, 32, 0)),
    apertureRotation: clamp(camera.apertureRotation, -Math.PI * 4, Math.PI * 4, 0),
    apertureRatio: clamp(camera.apertureRatio, 0.01, 100, 1),
    passepartoutAlpha: clamp(camera.passepartoutAlpha, 0, 1, 0.5),
    backgroundImages: camera.backgroundImages.slice(0, 32).map((image) => ({
      ...image,
      opacity: clamp(image.opacity, 0, 1, 1),
    })),
  };
}

export function defaultSpeaker(): BlenderSpeaker {
  return {
    soundAssetId: null,
    volume: 1,
    pitch: 1,
    muted: false,
    distanceModel: 'inverse',
    attenuation: 1,
    distanceReference: 1,
    distanceMaximum: 0,
    coneInnerAngle: Math.PI,
    coneOuterAngle: Math.PI,
    coneOuterVolume: 0,
  };
}

export function normalizeSpeaker(speaker: BlenderSpeaker): BlenderSpeaker {
  const coneInnerAngle = clamp(speaker.coneInnerAngle, 0, Math.PI * 2, Math.PI);
  return {
    ...speaker,
    volume: clamp(speaker.volume, 0, 10, 1),
    pitch: clamp(speaker.pitch, 0.01, 10, 1),
    attenuation: clamp(speaker.attenuation, 0, 100, 1),
    distanceReference: clamp(speaker.distanceReference, 0.001, 100_000, 1),
    distanceMaximum: clamp(speaker.distanceMaximum, 0, 1_000_000, 0),
    coneInnerAngle,
    coneOuterAngle: Math.max(
      coneInnerAngle,
      clamp(speaker.coneOuterAngle, 0, Math.PI * 2, Math.PI),
    ),
    coneOuterVolume: clamp(speaker.coneOuterVolume, 0, 1, 0),
  };
}

/** Horizontal/vertical field of view (radians) from focal length and
 * sensor size, honouring sensor fit at the given frame aspect. */
export function cameraFieldOfView(
  camera: BlenderCamera,
  aspect = 16 / 9,
): { horizontal: number; vertical: number } {
  const fit =
    camera.sensorFit === 'auto' ? (aspect >= 1 ? 'horizontal' : 'vertical') : camera.sensorFit;
  const horizontal =
    fit === 'horizontal'
      ? 2 * Math.atan(camera.sensorWidth / (2 * camera.focalLength))
      : 2 * Math.atan((camera.sensorHeight * aspect) / (2 * camera.focalLength));
  const vertical = 2 * Math.atan(Math.tan(horizontal / 2) / aspect);
  return { horizontal, vertical };
}

/** Frustum corner points in camera local space (looking down -Z, as
 * in Blender/glTF), near plane first, for the viewport helper. The
 * far plane is capped for display so a 100 m clip stays readable. */
export function cameraFrustumCorners(
  camera: BlenderCamera,
  aspect = 16 / 9,
  farCap = 4,
): { near: Vec3[]; far: Vec3[] } {
  const far = Math.min(camera.clipEnd, farCap);
  const rectAt = (distance: number): Vec3[] => {
    let halfWidth: number;
    let halfHeight: number;
    if (camera.type === 'orthographic') {
      halfWidth = camera.orthoScale / 2;
      halfHeight = halfWidth / aspect;
    } else {
      const fov = cameraFieldOfView(camera, aspect);
      halfWidth = Math.tan(fov.horizontal / 2) * distance;
      halfHeight = Math.tan(fov.vertical / 2) * distance;
    }
    const cx = camera.shiftX * halfWidth * 2;
    const cy = camera.shiftY * halfHeight * 2;
    return [
      [cx - halfWidth, cy - halfHeight, -distance],
      [cx + halfWidth, cy - halfHeight, -distance],
      [cx + halfWidth, cy + halfHeight, -distance],
      [cx - halfWidth, cy + halfHeight, -distance],
    ];
  };
  return { near: rectAt(camera.clipStart), far: rectAt(far) };
}

/** Illuminance at a distance on the light's axis (lux-like readout):
 * sun is distance-independent, point/spot follow the inverse-square
 * law from radiant power, area spreads over its emitting surface.
 * Custom distance cuts off to zero past the cutoff. */
export function lightIlluminanceAt(light: BlenderLight, distance: number): number {
  if (light.useCustomDistance && light.cutoffDistance > 0 && distance > light.cutoffDistance) {
    return 0;
  }
  const d = Math.max(distance, 0.001);
  switch (light.type) {
    case 'sun':
      return light.energy;
    case 'point':
      return light.energy / (4 * Math.PI * d * d);
    case 'spot': {
      const solidAngle = 2 * Math.PI * (1 - Math.cos(light.spotSize / 2));
      return light.energy / Math.max(solidAngle, 1e-6) / (d * d);
    }
    case 'area': {
      const area =
        light.shape === 'disk'
          ? Math.PI * (light.radius / 2) ** 2
          : light.shape === 'ellipse'
            ? Math.PI * (light.radius / 2) * (light.sizeY / 2)
            : light.shape === 'rectangle'
              ? light.radius * light.sizeY
              : light.radius * light.radius;
      return light.energy / Math.max(area, 1e-6) / (Math.PI * d * d);
    }
  }
}

/** Spot cone factor at an angle from the light axis: 1 inside the
 * inner cone, smoothstep through the blend band, 0 outside. */
export function spotConeFactor(light: BlenderLight, angle: number): number {
  const outer = light.spotSize / 2;
  const inner = outer * (1 - light.spotBlend);
  if (angle <= inner) return 1;
  if (angle >= outer) return 0;
  const t = (angle - inner) / Math.max(outer - inner, 1e-9);
  return 1 - t * t * (3 - 2 * t);
}

/** Speaker gain at a listener distance and angle from the speaker's
 * forward axis, following the Web Audio distance models Blender's
 * attenuation settings map onto, times the cone factor. */
export function speakerGainAt(speaker: BlenderSpeaker, distance: number, angle = 0): number {
  if (speaker.muted) return 0;
  const ref = speaker.distanceReference;
  const d = Math.max(distance, 0);
  let distanceGain: number;
  switch (speaker.distanceModel) {
    case 'linear': {
      const max = speaker.distanceMaximum > ref ? speaker.distanceMaximum : ref * 100;
      distanceGain = 1 - speaker.attenuation * ((Math.min(d, max) - ref) / (max - ref));
      break;
    }
    case 'exponential':
      distanceGain = (Math.max(d, ref) / ref) ** -speaker.attenuation;
      break;
    default:
      distanceGain = ref / (ref + speaker.attenuation * (Math.max(d, ref) - ref));
  }
  const inner = speaker.coneInnerAngle / 2;
  const outer = speaker.coneOuterAngle / 2;
  let coneGain = 1;
  if (angle > inner) {
    coneGain =
      angle >= outer
        ? speaker.coneOuterVolume
        : 1 + (speaker.coneOuterVolume - 1) * ((angle - inner) / Math.max(outer - inner, 1e-9));
  }
  return Math.max(0, speaker.volume * distanceGain * coneGain);
}

function circleSegments(
  radius: number,
  plane: 'xy' | 'xz' | 'yz',
  segments = 32,
  centre: Vec3 = [0, 0, 0],
): Vec3[] {
  const points: Vec3[] = [];
  for (let i = 0; i < segments; i++) {
    const a = (i / segments) * Math.PI * 2;
    const b = ((i + 1) / segments) * Math.PI * 2;
    const at = (t: number): Vec3 => {
      const c = Math.cos(t) * radius;
      const s = Math.sin(t) * radius;
      if (plane === 'xy') return [centre[0] + c, centre[1] + s, centre[2]];
      if (plane === 'xz') return [centre[0] + c, centre[1], centre[2] + s];
      return [centre[0], centre[1] + c, centre[2] + s];
    };
    points.push(at(a), at(b));
  }
  return points;
}

function arrowSegments(direction: Vec3, size: number): Vec3[] {
  const tip: Vec3 = [direction[0] * size, direction[1] * size, direction[2] * size];
  const head = size * 0.18;
  const spread = size * 0.07;
  const axes: Vec3[] = [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ];
  const segments: Vec3[] = [[0, 0, 0], tip];
  for (const axis of axes) {
    if (Math.abs(axis[0] * direction[0] + axis[1] * direction[1] + axis[2] * direction[2]) > 0.9) {
      continue;
    }
    for (const sign of [1, -1]) {
      segments.push(tip, [
        tip[0] - direction[0] * head + axis[0] * spread * sign,
        tip[1] - direction[1] * head + axis[1] * spread * sign,
        tip[2] - direction[2] * head + axis[2] * spread * sign,
      ]);
    }
  }
  return segments;
}

/** Viewport helper line segments (pairs of points) for an empty's
 * display type, in object local space. Image empties draw a frame
 * rectangle here; the textured plane is the viewport's job. */
export function emptyHelperSegments(empty: BlenderEmpty): Vec3[] {
  const s = empty.displaySize;
  switch (empty.displayType) {
    case 'plainAxes':
      return [
        [-s, 0, 0],
        [s, 0, 0],
        [0, -s, 0],
        [0, s, 0],
        [0, 0, -s],
        [0, 0, s],
      ];
    case 'arrows':
      return [
        ...arrowSegments([1, 0, 0], s),
        ...arrowSegments([0, 1, 0], s),
        ...arrowSegments([0, 0, 1], s),
      ];
    case 'singleArrow':
      return arrowSegments([0, 0, 1], s);
    case 'circle':
      return circleSegments(s, 'xy');
    case 'cube': {
      const corners: Vec3[] = [];
      for (const x of [-s, s])
        for (const y of [-s, s]) for (const z of [-s, s]) corners.push([x, y, z]);
      const edges: Array<[number, number]> = [
        [0, 1],
        [0, 2],
        [0, 4],
        [1, 3],
        [1, 5],
        [2, 3],
        [2, 6],
        [3, 7],
        [4, 5],
        [4, 6],
        [5, 7],
        [6, 7],
      ];
      return edges.flatMap(([a, b]) => [corners[a] as Vec3, corners[b] as Vec3]);
    }
    case 'sphere':
      return [...circleSegments(s, 'xy'), ...circleSegments(s, 'xz'), ...circleSegments(s, 'yz')];
    case 'cone': {
      const apex: Vec3 = [0, 0, s];
      const segments = circleSegments(s * 0.5, 'xy', 24, [0, 0, -s * 0.5]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        segments.push(apex, [Math.cos(a) * s * 0.5, Math.sin(a) * s * 0.5, -s * 0.5]);
      }
      return segments;
    }
    case 'image': {
      const cx = empty.imageOffset[0] * s;
      const cy = empty.imageOffset[1] * s;
      const corners: Vec3[] = [
        [cx - s / 2, cy - s / 2, 0],
        [cx + s / 2, cy - s / 2, 0],
        [cx + s / 2, cy + s / 2, 0],
        [cx - s / 2, cy + s / 2, 0],
      ];
      return [
        corners[0] as Vec3,
        corners[1] as Vec3,
        corners[1] as Vec3,
        corners[2] as Vec3,
        corners[2] as Vec3,
        corners[3] as Vec3,
        corners[3] as Vec3,
        corners[0] as Vec3,
      ];
    }
  }
}

/** Viewport helper segments for a light: sun rays along -Z, spot cone
 * outline, area emitting shape outline; point lights get a small
 * sphere (three orthogonal circles at the shadow radius). */
export function lightHelperSegments(light: BlenderLight): Vec3[] {
  switch (light.type) {
    case 'sun': {
      const segments: Vec3[] = [];
      for (const [x, y] of [
        [0, 0],
        [0.3, 0],
        [-0.3, 0],
        [0, 0.3],
        [0, -0.3],
      ] as Array<[number, number]>) {
        segments.push([x, y, 0.3], [x, y, -0.7]);
      }
      return segments;
    }
    case 'spot': {
      const length = 2;
      const radius = Math.tan(light.spotSize / 2) * length;
      const segments = circleSegments(radius, 'xy', 32, [0, 0, -length]);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        segments.push([0, 0, 0], [Math.cos(a) * radius, Math.sin(a) * radius, -length]);
      }
      return segments;
    }
    case 'area': {
      const halfX = light.radius / 2;
      const halfY =
        (light.shape === 'rectangle' || light.shape === 'ellipse' ? light.sizeY : light.radius) / 2;
      if (light.shape === 'disk' || light.shape === 'ellipse') {
        const segments: Vec3[] = [];
        for (let i = 0; i < 32; i++) {
          const a = (i / 32) * Math.PI * 2;
          const b = ((i + 1) / 32) * Math.PI * 2;
          segments.push(
            [Math.cos(a) * halfX, Math.sin(a) * halfY, 0],
            [Math.cos(b) * halfX, Math.sin(b) * halfY, 0],
          );
        }
        return segments;
      }
      const corners: Vec3[] = [
        [-halfX, -halfY, 0],
        [halfX, -halfY, 0],
        [halfX, halfY, 0],
        [-halfX, halfY, 0],
      ];
      return [
        corners[0] as Vec3,
        corners[1] as Vec3,
        corners[1] as Vec3,
        corners[2] as Vec3,
        corners[2] as Vec3,
        corners[3] as Vec3,
        corners[3] as Vec3,
        corners[0] as Vec3,
        [0, 0, 0],
        [0, 0, -0.5],
      ];
    }
    case 'point': {
      const r = Math.max(light.radius, 0.05);
      return [...circleSegments(r, 'xy', 24), ...circleSegments(r, 'xz', 24)];
    }
  }
}

export interface SceneObjectStatistics {
  kind: 'empty' | 'light' | 'camera' | 'speaker';
  /** Camera horizontal/vertical FOV in degrees (perspective). */
  fieldOfViewDegrees?: { horizontal: number; vertical: number };
  /** Light illuminance at 1 m / 5 m on axis. */
  illuminanceAt1m?: number;
  illuminanceAt5m?: number;
  /** Speaker gain at 1 m / 5 m on axis. */
  gainAt1m?: number;
  gainAt5m?: number;
  /** Empty helper segment count. */
  helperSegments?: number;
}

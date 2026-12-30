import { add } from './physics-add';
import { length } from './physics-length';
import { scale } from './physics-scale';
import { sub } from './physics-sub';
import type { BlenderForceField, Vec3 } from './scene-types';

const cross = (a: Vec3, b: Vec3): Vec3 => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];

const normalize = (a: Vec3): Vec3 => {
  const len = length(a);
  return len > 1e-9 ? scale(a, 1 / len) : [0, 0, 0];
};

/** Deterministic seeded noise in [-1, 1] per component. */
function seededNoise(seed: number, point: Vec3, frame: number): Vec3 {
  const hash = (n: number) => {
    const x = Math.sin(n * 127.1 + seed * 311.7) * 43758.5453;
    return (x - Math.floor(x)) * 2 - 1;
  };
  const base = point[0] * 3.1 + point[1] * 5.7 + point[2] * 7.3 + frame * 0.37;
  return [hash(base), hash(base + 19.19), hash(base + 47.47)];
}

/** Acceleration a field applies at a point (before mass division
 * is the caller's choice; strength is force-like). */
export function forceFieldAcceleration(
  field: BlenderForceField,
  centre: Vec3,
  point: Vec3,
  velocity: Vec3,
  frame: number,
): Vec3 {
  const offset = sub(point, centre);
  const distance = length(offset);
  if (field.maxDistance > 0 && distance > field.maxDistance) return [0, 0, 0];
  const falloff =
    distance <= field.minDistance
      ? 1
      : 1 / (1 + Math.max(0, distance - field.minDistance)) ** Math.max(0, field.falloffPower);
  const radial = normalize(offset);
  const direction = normalize(field.direction);
  const strength = field.strength * falloff;
  let accel: Vec3;
  switch (field.type) {
    case 'force':
    case 'charge':
      accel = scale(radial, strength);
      break;
    case 'vortex':
      accel = scale(normalize(cross(direction, radial)), strength);
      break;
    case 'magnetic':
      accel = scale(cross(velocity, radial), strength);
      break;
    case 'harmonic':
      accel = scale(offset, -strength);
      break;
    case 'lennardJones': {
      const d = Math.max(distance, 0.1);
      accel = scale(radial, strength * (1 / d ** 7 - 1 / d ** 13));
      break;
    }
    case 'wind':
    case 'curveGuide':
    case 'smokeFlow':
      accel = scale(direction, strength);
      break;
    case 'turbulence':
    case 'texture':
    case 'boid':
      accel = scale(seededNoise(field.seed, point, frame), strength);
      break;
    case 'drag':
      accel = scale(velocity, -strength);
      break;
    default:
      accel = [0, 0, 0];
  }
  if (field.noise > 0 && field.type !== 'turbulence') {
    accel = add(accel, scale(seededNoise(field.seed, point, frame), field.noise * falloff));
  }
  if (field.flow > 0) accel = add(accel, scale(direction, field.flow * falloff));
  return accel;
}

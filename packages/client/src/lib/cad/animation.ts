import type { CadDesign } from '../cad-types';
import type { CadAnimationAction, CadAnimationEasing, CadStoryboard } from './render-types';

/**
 * Animation engine (Fusion parity §15): storyboards sample timed
 * actions (component transform, explode/collapse, camera, visibility
 * fade, joint motion) with easing; explode offsets derive from
 * assembly instance centres; trail lines connect start/current
 * component positions. Pure sampling shared by panel preview, server
 * publish (MP4/WebM frames) and agents via `cad.animation*`.
 */

export function easingValue(easing: CadAnimationEasing, t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  switch (easing) {
    case 'ease-in':
      return clamped * clamped;
    case 'ease-out':
      return 1 - (1 - clamped) ** 2;
    case 'ease-in-out':
      return clamped < 0.5 ? 2 * clamped * clamped : 1 - (-2 * clamped + 2) ** 2 / 2;
    case 'smooth':
      return clamped * clamped * (3 - 2 * clamped);
    default:
      return clamped;
  }
}

/** 0 before the action, eased 0..1 during, 1 after. */
export function actionProgress(action: CadAnimationAction, timeSec: number): number {
  if (action.durationSec <= 0) return timeSec >= action.startSec ? 1 : 0;
  return easingValue(action.easing, (timeSec - action.startSec) / action.durationSec);
}

const lerp = (from: number, to: number, t: number) => from + (to - from) * t;
const lerp3 = (
  from: [number, number, number] | undefined,
  to: [number, number, number] | undefined,
  t: number,
): [number, number, number] => [
  lerp(from?.[0] ?? 0, to?.[0] ?? 0, t),
  lerp(from?.[1] ?? 0, to?.[1] ?? 0, t),
  lerp(from?.[2] ?? 0, to?.[2] ?? 0, t),
];

export interface CadAnimationSample {
  timeSec: number;
  /** Per-component translation/rotation offsets ('' = whole model). */
  transforms: Record<
    string,
    { translation: [number, number, number]; rotation: [number, number, number] }
  >;
  opacities: Record<string, number>;
  explodeFactor: number;
  camera: { azimuthDeg: number; elevationDeg: number; distanceScale: number } | null;
  jointValues: Record<string, [number, number, number]>;
  activeActionIds: string[];
}

export function sampleStoryboard(storyboard: CadStoryboard, timeSec: number): CadAnimationSample {
  const sample: CadAnimationSample = {
    timeSec,
    transforms: {},
    opacities: {},
    explodeFactor: 0,
    camera: null,
    jointValues: {},
    activeActionIds: [],
  };
  const ordered = [...storyboard.actions].sort((a, b) => a.startSec - b.startSec);
  for (const action of ordered) {
    const progress = actionProgress(action, timeSec);
    if (timeSec >= action.startSec && timeSec <= action.startSec + action.durationSec)
      sample.activeActionIds.push(action.id);
    if (progress <= 0 && timeSec < action.startSec) continue;
    switch (action.kind) {
      case 'transform': {
        const key = action.targetId ?? '';
        sample.transforms[key] = {
          translation: lerp3(action.fromTranslation, action.toTranslation, progress),
          rotation: lerp3(action.fromRotation, action.toRotation, progress),
        };
        break;
      }
      case 'explode':
        sample.explodeFactor = lerp(action.fromFactor ?? 0, action.toFactor ?? 1, progress);
        break;
      case 'visibility':
        sample.opacities[action.targetId ?? ''] = lerp(
          action.fromOpacity ?? 1,
          action.toOpacity ?? 0,
          progress,
        );
        break;
      case 'joint':
        if (action.jointId)
          sample.jointValues[action.jointId] = lerp3(
            action.fromJointValues,
            action.toJointValues,
            progress,
          );
        break;
      case 'camera':
        if (action.fromCamera && action.toCamera)
          sample.camera = {
            azimuthDeg: lerp(action.fromCamera.azimuthDeg, action.toCamera.azimuthDeg, progress),
            elevationDeg: lerp(
              action.fromCamera.elevationDeg,
              action.toCamera.elevationDeg,
              progress,
            ),
            distanceScale: lerp(
              action.fromCamera.distanceScale,
              action.toCamera.distanceScale,
              progress,
            ),
          };
        break;
    }
  }
  return sample;
}

/**
 * Explode offsets per assembly instance: direction from the assembly
 * centroid through the instance centre, scaled by factor × spread.
 * This is the same offset model drawing exploded views consume, so a
 * storyboard drives §14 exploded views.
 */
export function explodeOffsets(
  instances: Array<{ instanceId: string; centre: [number, number, number] }>,
  factor: number,
  spreadMm = 40,
): Record<string, [number, number, number]> {
  if (instances.length === 0) return {};
  const centroid: [number, number, number] = [0, 0, 0];
  for (const instance of instances)
    for (let axis = 0; axis < 3; axis++)
      centroid[axis] = (centroid[axis] ?? 0) + (instance.centre[axis] ?? 0) / instances.length;
  const offsets: Record<string, [number, number, number]> = {};
  for (const instance of instances) {
    const delta: [number, number, number] = [
      instance.centre[0] - centroid[0],
      instance.centre[1] - centroid[1],
      instance.centre[2] - centroid[2],
    ];
    const length = Math.hypot(delta[0], delta[1], delta[2]);
    const direction: [number, number, number] =
      length > 1e-6 ? [delta[0] / length, delta[1] / length, delta[2] / length] : [0, 0, 1];
    const distance = factor * (spreadMm + length * 0.6);
    offsets[instance.instanceId] = [
      direction[0] * distance,
      direction[1] * distance,
      direction[2] * distance,
    ];
  }
  return offsets;
}

/** Trail segments from each instance's assembled centre to its
 * current (exploded/transformed) centre. */
export function trailSegments(
  instances: Array<{ instanceId: string; centre: [number, number, number] }>,
  offsets: Record<string, [number, number, number]>,
): Array<[[number, number, number], [number, number, number]]> {
  return instances
    .filter((instance) => {
      const offset = offsets[instance.instanceId];
      return offset && Math.hypot(offset[0], offset[1], offset[2]) > 0.01;
    })
    .map((instance) => {
      const offset = offsets[instance.instanceId] ?? [0, 0, 0];
      return [
        instance.centre,
        [
          instance.centre[0] + offset[0],
          instance.centre[1] + offset[1],
          instance.centre[2] + offset[2],
        ],
      ] as [[number, number, number], [number, number, number]];
    });
}

export function defaultStoryboard(
  id = 'storyboard-1',
  name = 'Storyboard',
  kind: CadStoryboard['kind'] = 'presentation',
): CadStoryboard {
  return { id, name, kind, durationSec: 6, fps: 24, trailLines: true, actions: [] };
}

export function normalizeStoryboard(storyboard: CadStoryboard): CadStoryboard {
  const clamp = (v: number, lo: number, hi: number, fallback: number) =>
    Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : fallback;
  return {
    ...storyboard,
    durationSec: clamp(storyboard.durationSec, 0.1, 600, 6),
    fps: Math.round(clamp(storyboard.fps, 1, 60, 24)),
    actions: (storyboard.actions ?? []).slice(0, 500).map((action) => ({
      ...action,
      startSec: clamp(action.startSec, 0, 600, 0),
      durationSec: clamp(action.durationSec, 0, 600, 1),
    })),
  };
}

/** Frame timestamps for publishing (inclusive end frame). */
export function storyboardFrameTimes(storyboard: CadStoryboard): number[] {
  const normalized = normalizeStoryboard(storyboard);
  const frames = Math.max(2, Math.round(normalized.durationSec * normalized.fps) + 1);
  return Array.from({ length: frames }, (_, index) =>
    Math.min(normalized.durationSec, index / normalized.fps),
  );
}

/** Joint-motion capture: snapshot current joint values as an action. */
export function captureJointAction(
  design: CadDesign,
  jointId: string,
  id: string,
  startSec: number,
  durationSec: number,
): CadAnimationAction | null {
  const joint = (design.joints ?? []).find((entry) => entry.id === jointId);
  if (!joint) return null;
  return {
    id,
    name: `Joint ${joint.name}`,
    kind: 'joint',
    startSec,
    durationSec,
    easing: 'ease-in-out',
    jointId,
    fromJointValues: [0, 0, 0],
    toJointValues: [...joint.values] as [number, number, number],
  };
}

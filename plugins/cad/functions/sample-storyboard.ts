import { actionProgress } from './action-progress';
import type { CadAnimationSample } from './animation';
import { lerp } from './animation-lerp';
import type { CadStoryboard } from './render-types';

const lerp3 = (
  from: [number, number, number] | undefined,
  to: [number, number, number] | undefined,
  t: number,
): [number, number, number] => [
  lerp(from?.[0] ?? 0, to?.[0] ?? 0, t),
  lerp(from?.[1] ?? 0, to?.[1] ?? 0, t),
  lerp(from?.[2] ?? 0, to?.[2] ?? 0, t),
];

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

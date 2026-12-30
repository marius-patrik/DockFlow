import type { CadDesign } from '../cad-types';
import type { CadAnimationAction } from './render-types';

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

import type { CadJoint } from '../cad-types';

/** Clamp joint channels to limits; rest fills an unset (NaN) channel. */
export function clampJointValues(joint: CadJoint): {
  values: [number, number, number];
  clamped: boolean;
} {
  let clamped = false;
  const values = joint.values.map((value, channel) => {
    const limit = joint.limits?.[channel];
    let next = Number.isFinite(value) ? value : (limit?.rest ?? 0);
    if (limit?.min !== undefined && next < limit.min) next = limit.min;
    if (limit?.max !== undefined && next > limit.max) next = limit.max;
    if (next !== value) clamped = true;
    return next;
  }) as [number, number, number];
  return { values, clamped };
}

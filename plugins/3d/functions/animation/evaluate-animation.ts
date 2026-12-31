import type { BlenderFCurve, BlenderSceneDocument } from '../scene-types';
import type { AnimationEvaluation } from './animation-catalogue';
import { driverValue } from './driver-value';
import { evaluateCurve } from './evaluate-curve';
import { normalizeAnimation } from './normalize-animation';
import { objectValue } from './object-value';

export function evaluateAnimation(
  document: BlenderSceneDocument,
  frame: number,
): AnimationEvaluation {
  const data = normalizeAnimation(document);
  const remapped = frame * (data.timeRemapNew / data.timeRemapOld);
  const values: Record<string, number> = {};
  const warnings: string[] = [];
  const keyOf = (curve: BlenderFCurve) => `${curve.dataPath}[${curve.arrayIndex}]`;
  const action = data.actions.find((entry) => entry.id === data.activeActionId);
  for (const curve of action?.curves ?? []) {
    if (!curve.mute) values[keyOf(curve)] = evaluateCurve(curve, remapped);
  }
  // NLA over the active action, bottom track first; solo wins.
  const tracks = data.nlaTracks.some((track) => track.solo)
    ? data.nlaTracks.filter((track) => track.solo)
    : data.nlaTracks.filter((track) => !track.mute);
  for (const track of tracks) {
    for (const strip of track.strips) {
      if (strip.mute) continue;
      const stripAction = data.actions.find((entry) => entry.id === strip.actionId);
      if (!stripAction) {
        warnings.push(`NLA strip ${strip.name}: missing action`);
        continue;
      }
      let local: number | null = null;
      if (remapped >= strip.start && remapped <= strip.end) {
        const span = Math.max(1e-9, strip.end - strip.start);
        let t = ((remapped - strip.start) / span) * strip.repeat;
        t = t - Math.floor(t);
        if (strip.reverse) t = 1 - t;
        local = strip.actionStart + t * (strip.actionEnd - strip.actionStart) * strip.scale;
      } else if (
        strip.extrapolation === 'hold' ||
        (strip.extrapolation === 'holdForward' && remapped > strip.end)
      ) {
        local = remapped < strip.start ? strip.actionStart : strip.actionEnd;
      }
      if (local === null) continue;
      for (const curve of stripAction.curves) {
        if (curve.mute) continue;
        const stripValue = evaluateCurve(curve, local);
        const base =
          values[keyOf(curve)] ?? objectValue(document, curve.dataPath, curve.arrayIndex);
        const blended =
          strip.blend === 'add'
            ? base + stripValue
            : strip.blend === 'subtract'
              ? base - stripValue
              : strip.blend === 'multiply'
                ? base * stripValue
                : strip.blend === 'combine'
                  ? (base + stripValue) / 2
                  : stripValue;
        values[keyOf(curve)] = base + (blended - base) * strip.influence;
      }
    }
  }
  for (const driver of data.drivers) {
    if (driver.mute) continue;
    try {
      values[`${driver.dataPath}[${driver.arrayIndex}]`] = driverValue(document, driver, remapped);
    } catch (error) {
      warnings.push(
        `Driver ${driver.dataPath}: ${error instanceof Error ? error.message : 'failed'}`,
      );
    }
  }
  const keyFrames = [
    ...new Set((action?.curves ?? []).flatMap((curve) => curve.keyframes.map((key) => key.frame))),
  ].sort((a, b) => a - b);
  return {
    frame,
    remappedFrame: remapped,
    values,
    markers: data.markers
      .filter((marker) => marker.frame === Math.round(frame))
      .map((marker) => marker.name),
    previousKeyframe: [...keyFrames].reverse().find((f) => f < frame) ?? null,
    nextKeyframe: keyFrames.find((f) => f > frame) ?? null,
    warnings,
  };
}

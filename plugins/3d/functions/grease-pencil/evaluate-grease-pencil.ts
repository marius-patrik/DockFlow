import type { BlenderSceneDocument } from '../scene-types';
import { activeGp } from './active-gp';
import { applyModifier } from './apply-modifier';
import { clone } from './clone';
import { finite } from './finite';
import type { GreasePencilEvaluation } from './grease-pencil-operator-types';
import { interpolateStrokes } from './interpolate-strokes';
import { keyframeAt } from './keyframe-at';
import { mapPoints } from './map-points';
import { applyGreasePencilTexture } from './texture-sample';

export function evaluateGreasePencil(
  document: BlenderSceneDocument,
  frame: number,
  greasePencilId?: string,
): GreasePencilEvaluation {
  const gp = activeGp(document, greasePencilId);
  const timeOffset = gp.modifiers
    .filter((modifier) => modifier.type === 'timeOffset' && !modifier.mute)
    .reduce((sum, modifier) => sum + finite(modifier.params[0], 0), 0);
  const effectiveFrame = Math.round(frame + timeOffset);
  const warnings: string[] = [];
  const layers = gp.layers
    .filter((layer) => !layer.hide && layer.useInViewLayer)
    .map((layer) => {
      const held = keyframeAt(layer, effectiveFrame);
      let strokes = held ? clone(held.strokes) : [];
      if (gp.drawSettings.interpolate && held) {
        const next = layer.keyframes.find((keyframe) => keyframe.frame > effectiveFrame);
        if (next && next.frame > held.frame) {
          strokes = interpolateStrokes(
            held.strokes,
            next.strokes,
            (effectiveFrame - held.frame) / (next.frame - held.frame),
          );
        }
      }
      for (const modifier of gp.modifiers) {
        if (modifier.mute || (modifier.layerId && modifier.layerId !== layer.id)) continue;
        strokes = applyModifier(strokes, modifier, effectiveFrame, document, gp);
      }
      strokes = applyGreasePencilTexture(strokes);
      return {
        layerId: layer.id,
        name: layer.name,
        opacity: layer.opacity,
        blendMode: layer.blendMode,
        strokes,
      };
    });
  const ghosts: GreasePencilEvaluation['ghosts'] = [];
  if (gp.onionSkinning.enabled) {
    for (const layer of gp.layers) {
      if (!layer.onionSkinning || layer.hide) continue;
      const before = layer.keyframes
        .filter((key) => key.frame < effectiveFrame)
        .slice(-gp.onionSkinning.before);
      const after = layer.keyframes
        .filter((key) => key.frame > effectiveFrame)
        .slice(0, gp.onionSkinning.after);
      for (const key of before) {
        if (!gp.onionSkinning.ghostTypes.includes(key.type)) continue;
        ghosts.push({
          frame: key.frame,
          side: 'before',
          opacity: gp.onionSkinning.opacity,
          color: gp.onionSkinning.beforeColor,
          strokes: clone(key.strokes),
        });
      }
      for (const key of after) {
        if (!gp.onionSkinning.ghostTypes.includes(key.type)) continue;
        ghosts.push({
          frame: key.frame,
          side: 'after',
          opacity: gp.onionSkinning.opacity,
          color: gp.onionSkinning.afterColor,
          strokes: clone(key.strokes),
        });
      }
    }
  }
  let evaluatedLayers = layers;
  const effects = gp.effects
    .filter((effect) => !effect.mute)
    .map((effect) => ({ id: effect.id, type: effect.type, params: effect.params }));
  if (effects.some((effect) => effect.type === 'flip')) {
    evaluatedLayers = layers.map((layer) => ({
      ...layer,
      strokes: mapPoints(layer.strokes, (entry) => {
        entry.position = [-entry.position[0], entry.position[1], entry.position[2]];
      }),
    }));
  }
  const strokeCount = evaluatedLayers.reduce((sum, layer) => sum + layer.strokes.length, 0);
  const pointCount = evaluatedLayers.reduce(
    (sum, layer) => sum + layer.strokes.reduce((inner, stroke) => inner + stroke.points.length, 0),
    0,
  );
  if (strokeCount === 0) warnings.push('No strokes evaluate at this frame');
  return {
    frame: effectiveFrame,
    layers: evaluatedLayers,
    ghosts,
    effects,
    strokeCount,
    pointCount,
    warnings,
  };
}

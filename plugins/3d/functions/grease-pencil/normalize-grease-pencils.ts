import type {
  BlenderGreasePencil,
  BlenderGreasePencilKeyframe,
  BlenderSceneDocument,
} from '../scene-types';
import { clamp } from './clamp';
import { createGreasePencil } from './create-grease-pencil';
import { defaultGreasePencilMaterial } from './default-grease-pencil-material';
import { finite } from './finite';
import { normalizePoint } from './normalize-point';
import { normalizeGreasePencilTexture } from './texture-sample';
import { uid } from './uid';

export function normalizeGreasePencils(document: BlenderSceneDocument): BlenderGreasePencil[] {
  const list = Array.isArray(document.greasePencils) ? document.greasePencils : [];
  const seen = new Set<string>();
  for (const gp of list) {
    gp.id = gp.id && !seen.has(gp.id) ? gp.id : uid('grease-pencil');
    seen.add(gp.id);
    gp.name = String(gp.name || 'Grease Pencil').slice(0, 200);
    const base = createGreasePencil('blank');
    gp.drawSettings = { ...base.drawSettings, ...(gp.drawSettings ?? {}) };
    gp.onionSkinning = { ...base.onionSkinning, ...(gp.onionSkinning ?? {}) };
    gp.onionSkinning.before = clamp(Math.round(finite(gp.onionSkinning.before, 1)), 0, 10);
    gp.onionSkinning.after = clamp(Math.round(finite(gp.onionSkinning.after, 1)), 0, 10);
    gp.onionSkinning.opacity = clamp(finite(gp.onionSkinning.opacity, 0.5), 0, 1);
    gp.materials =
      Array.isArray(gp.materials) && gp.materials.length > 0
        ? gp.materials
        : [defaultGreasePencilMaterial()];
    for (const material of gp.materials) {
      material.id = material.id || uid('gp-material');
      material.name = String(material.name || 'Material').slice(0, 200);
    }
    if (!gp.materials.some((material) => material.id === gp.activeMaterialId)) {
      gp.activeMaterialId = gp.materials[0]?.id;
    }
    gp.layers = Array.isArray(gp.layers) ? gp.layers : [];
    for (const layer of gp.layers) {
      layer.id = layer.id || uid('gp-layer');
      layer.name = String(layer.name || 'Layer').slice(0, 200);
      layer.opacity = clamp(finite(layer.opacity, 1), 0, 1);
      layer.maskLayerIds = Array.isArray(layer.maskLayerIds) ? layer.maskLayerIds : [];
      layer.parentBone = String(layer.parentBone ?? '');
      const byFrame = new Map<number, BlenderGreasePencilKeyframe>();
      for (const keyframe of Array.isArray(layer.keyframes) ? layer.keyframes : []) {
        keyframe.frame = Math.round(finite(keyframe.frame, 1));
        keyframe.strokes = (Array.isArray(keyframe.strokes) ? keyframe.strokes : []).map(
          (stroke) => ({
            ...stroke,
            id: stroke.id || uid('gp-stroke'),
            materialId: gp.materials.some((m) => m.id === stroke.materialId)
              ? stroke.materialId
              : (gp.activeMaterialId ?? ''),
            ...(stroke.texture
              ? { texture: normalizeGreasePencilTexture(stroke.texture) }
              : { texture: undefined }),
            points: (Array.isArray(stroke.points) ? stroke.points : []).map(normalizePoint),
          }),
        );
        keyframe.blank = keyframe.blank || keyframe.strokes.length === 0;
        byFrame.set(keyframe.frame, keyframe);
      }
      layer.keyframes = [...byFrame.values()].sort((a, b) => a.frame - b.frame);
    }
    if (!gp.layers.some((layer) => layer.id === gp.activeLayerId)) {
      gp.activeLayerId = gp.layers[0]?.id;
    }
    gp.modifiers = (Array.isArray(gp.modifiers) ? gp.modifiers : []).map((modifier) => ({
      ...modifier,
      id: modifier.id || uid('gp-modifier'),
      name: String(modifier.name || modifier.type || 'Modifier').slice(0, 200),
      layerId: String(modifier.layerId ?? ''),
      params: (Array.isArray(modifier.params) ? modifier.params : []).map((value) =>
        finite(value, 0),
      ),
    }));
    gp.effects = (Array.isArray(gp.effects) ? gp.effects : []).map((effect) => ({
      ...effect,
      id: effect.id || uid('gp-effect'),
      name: String(effect.name || effect.type || 'Effect').slice(0, 200),
      params: (Array.isArray(effect.params) ? effect.params : []).map((value) => finite(value, 0)),
    }));
  }
  document.greasePencils = list;
  return list;
}

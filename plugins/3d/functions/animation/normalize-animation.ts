import type { BlenderAnimationData, BlenderSceneDocument } from '../scene-types';
import { clamp } from './clamp';
import { defaultAnimation } from './default-animation';
import { finite } from './finite';
import { normalizeCurve } from './normalize-curve';
import { uid } from './uid';

export function normalizeAnimation(document: BlenderSceneDocument): BlenderAnimationData {
  const raw = (document.animation ?? {}) as Partial<BlenderAnimationData>;
  const data: BlenderAnimationData = { ...defaultAnimation(), ...raw };
  data.frameStart = Math.round(finite(data.frameStart, 1));
  data.frameEnd = Math.max(data.frameStart, Math.round(finite(data.frameEnd, 250)));
  data.frameStep = Math.max(1, Math.round(finite(data.frameStep, 1)));
  data.fps = clamp(finite(data.fps, 24), 1, 240);
  data.previewStart = Math.round(finite(data.previewStart, data.frameStart));
  data.previewEnd = Math.max(data.previewStart, Math.round(finite(data.previewEnd, data.frameEnd)));
  data.timeRemapOld = Math.max(1, finite(data.timeRemapOld, 100));
  data.timeRemapNew = Math.max(1, finite(data.timeRemapNew, 100));
  data.actions = Array.isArray(data.actions) ? data.actions : [];
  const seen = new Set<string>();
  for (const action of data.actions) {
    action.id = action.id && !seen.has(action.id) ? action.id : uid('action');
    seen.add(action.id);
    action.name = String(action.name || 'Action').slice(0, 200);
    action.curves = Array.isArray(action.curves) ? action.curves : [];
    for (const curve of action.curves) normalizeCurve(curve);
  }
  if (!data.actions.some((action) => action.id === data.activeActionId)) {
    data.activeActionId = data.actions[0]?.id;
  }
  data.drivers = Array.isArray(data.drivers) ? data.drivers : [];
  data.nlaTracks = Array.isArray(data.nlaTracks) ? data.nlaTracks : [];
  for (const track of data.nlaTracks) {
    track.strips = (Array.isArray(track.strips) ? track.strips : []).map((strip) => ({
      ...strip,
      start: finite(strip.start, 1),
      end: Math.max(finite(strip.start, 1), finite(strip.end, 1)),
      actionStart: finite(strip.actionStart, 1),
      actionEnd: finite(strip.actionEnd, 1),
      influence: clamp(finite(strip.influence, 1), 0, 1),
      repeat: Math.max(0.01, finite(strip.repeat, 1)),
      scale: Math.max(0.01, finite(strip.scale, 1)),
    }));
  }
  data.markers = (Array.isArray(data.markers) ? data.markers : [])
    .map((marker) => ({ ...marker, frame: Math.round(finite(marker.frame, 1)) }))
    .sort((a, b) => a.frame - b.frame);
  data.shapeKeys = (Array.isArray(data.shapeKeys) ? data.shapeKeys : []).map((key) => ({
    ...key,
    value: clamp(finite(key.value, 0), 0, 1),
    offsets: Array.isArray(key.offsets) ? key.offsets : [],
  }));
  data.keyingSets = Array.isArray(data.keyingSets) ? data.keyingSets : [];
  document.animation = data;
  return data;
}

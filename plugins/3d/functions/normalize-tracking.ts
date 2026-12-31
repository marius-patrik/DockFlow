import { defaultTracking } from './default-tracking';
import type {
  BlenderMaskLayer,
  BlenderMotionModel,
  BlenderSceneDocument,
  BlenderTrack,
  BlenderTracking,
} from './scene-types';
import { TRACKING_CATALOGUE } from './tracking';
import { clamp } from './tracking-clamp';
import { num } from './tracking-num';
import { str } from './tracking-str';

function normalizeTrack(raw: Partial<BlenderTrack>, index: number): BlenderTrack {
  const markers = (Array.isArray(raw.markers) ? raw.markers : [])
    .slice(0, 4096)
    .map((m) => ({
      frame: Math.round(num(m?.frame, 1)),
      x: clamp(num(m?.x, 0.5), -1, 2),
      y: clamp(num(m?.y, 0.5), -1, 2),
      keyframed: m?.keyframed === true,
      error: clamp(num(m?.error, 0), 0, 1000),
    }))
    .sort((a, b) => a.frame - b.frame);
  return {
    id: str(raw.id) || `track-${index + 1}`,
    name: str(raw.name) || `Track.${String(index + 1).padStart(3, '0')}`,
    markers,
    patternSize: clamp(num(raw.patternSize, 21), 3, 512),
    searchSize: clamp(num(raw.searchSize, 51), 5, 1024),
    motionModel: TRACKING_CATALOGUE.motionModels.includes(raw.motionModel as BlenderMotionModel)
      ? (raw.motionModel as BlenderMotionModel)
      : 'translation',
    matching: raw.matching === 'ncc' ? 'ncc' : 'sad',
    channels: raw.channels === 'rgb' ? 'rgb' : 'grayscale',
    normalize: raw.normalize !== false,
    useMask: raw.useMask === true,
    weight: clamp(num(raw.weight, 1), 0, 10),
    parentObject: str(raw.parentObject),
    selected: raw.selected === true,
  };
}

/** Junk-tolerant, identity-stable normalisation. */
export function normalizeTracking(document: BlenderSceneDocument): BlenderTracking {
  const raw = (document.tracking ?? {}) as Partial<BlenderTracking>;
  const base = defaultTracking();
  const clip = { ...base.clip, ...(raw.clip ?? {}) };
  clip.frameStart = Math.round(num(clip.frameStart, 1));
  clip.frameEnd = Math.max(clip.frameStart, Math.round(num(clip.frameEnd, 250)));
  clip.proxySizePercent = clamp(num(clip.proxySizePercent, 50), 5, 100);
  clip.displayAspect = clamp(num(clip.displayAspect, 1), 0.1, 10);
  clip.annotations = (Array.isArray(clip.annotations) ? clip.annotations : [])
    .slice(0, 256)
    .map((a) => str(a));
  const tracks = (Array.isArray(raw.tracks) ? raw.tracks : [])
    .slice(0, 2048)
    .map((t, i) => normalizeTrack(t as Partial<BlenderTrack>, i));
  const solve = { ...base.solve, ...(raw.solve ?? {}) };
  solve.focalLength = clamp(num(solve.focalLength, 35), 1, 1000);
  solve.principalPoint = [
    clamp(num(solve.principalPoint?.[0], 0.5), 0, 1),
    clamp(num(solve.principalPoint?.[1], 0.5), 0, 1),
  ];
  const d = { ...base.solve.distortion, ...(solve.distortion ?? {}) };
  for (const k of ['k1', 'k2', 'k3', 'p1', 'p2'] as const) d[k] = clamp(num(d[k], 0), -2, 2);
  solve.distortion = d;
  const masks = (Array.isArray(raw.masks) ? raw.masks : []).slice(0, 256).map((m, mi) => ({
    id: str(m?.id) || `mask-${mi + 1}`,
    name: str(m?.name) || `Mask.${String(mi + 1).padStart(3, '0')}`,
    layers: (Array.isArray(m?.layers) ? m.layers : []).slice(0, 64).map((l, li) => ({
      id: str(l?.id) || `mask-layer-${mi + 1}-${li + 1}`,
      name: str(l?.name) || `Layer ${li + 1}`,
      blend: (TRACKING_CATALOGUE.maskBlends as readonly string[]).includes(l?.blend)
        ? l.blend
        : 'merge',
      opacity: clamp(num(l?.opacity, 1), 0, 1),
      invert: l?.invert === true,
      points: (Array.isArray(l?.points) ? l.points : []).slice(0, 1024).map((pt) => ({
        x: clamp(num(pt?.x, 0.5), -1, 2),
        y: clamp(num(pt?.y, 0.5), -1, 2),
        featherX: clamp(num(pt?.featherX, 0.5), -1, 2),
        featherY: clamp(num(pt?.featherY, 0.5), -1, 2),
        parentTrackId: str(pt?.parentTrackId),
      })),
      keyframes: (Array.isArray(l?.keyframes) ? l.keyframes : []).slice(0, 1024).map((k) => ({
        frame: Math.round(num(k?.frame, 1)),
        points: (Array.isArray(k?.points) ? k.points : []).slice(0, 1024).map((pt) => ({
          x: clamp(num(pt?.x, 0.5), -1, 2),
          y: clamp(num(pt?.y, 0.5), -1, 2),
          featherX: clamp(num(pt?.featherX, 0.5), -1, 2),
          featherY: clamp(num(pt?.featherY, 0.5), -1, 2),
          parentTrackId: str(pt?.parentTrackId),
        })),
      })),
    })) as BlenderMaskLayer[],
  }));
  const tracking: BlenderTracking = {
    clip,
    tracks,
    activeTrackId: tracks.some((t) => t.id === raw.activeTrackId)
      ? (raw.activeTrackId as string)
      : (tracks[0]?.id ?? ''),
    solve,
    sceneSetup: { ...base.sceneSetup, ...(raw.sceneSetup ?? {}) },
    stabilization: {
      ...base.stabilization,
      ...(raw.stabilization ?? {}),
      influence: clamp(num(raw.stabilization?.influence, 1), 0, 1),
    },
    masks,
  };
  document.tracking = tracking;
  return tracking;
}

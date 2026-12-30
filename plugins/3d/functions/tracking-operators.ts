import { exportTracking } from './export-tracking';
import { fitMotion } from './fit-motion';
import { markerAt } from './marker-at';
import { normalizeTracking } from './normalize-tracking';
import type { BlenderSceneDocument, BlenderTrack } from './scene-types';
import { solveReadout } from './solve-readout';
import { trackingId } from './tracking-id';

/** Tracking operators (slice 35, §17): mutate document.tracking. */

export interface TrackingOperatorInput {
  operator: string;
  trackId?: string | undefined;
  otherTrackId?: string | undefined;
  maskId?: string | undefined;
  layerId?: string | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  x?: number | undefined;
  y?: number | undefined;
  maxError?: number | undefined;
}

export function applyTrackingOperator(
  document: BlenderSceneDocument,
  input: TrackingOperatorInput,
): { message: string; exportText?: string } {
  const tracking = normalizeTracking(document);
  const frame = Math.round(input.frame ?? tracking.clip.startFrame);
  const active =
    tracking.tracks.find((t) => t.id === (input.trackId ?? tracking.activeTrackId)) ??
    tracking.tracks[0];
  const newTrack = (name?: string): BlenderTrack => ({
    id: trackingId('track'),
    name: name || `Track.${String(tracking.tracks.length + 1).padStart(3, '0')}`,
    markers: [],
    patternSize: 21,
    searchSize: 51,
    motionModel: 'translation',
    matching: 'sad',
    channels: 'grayscale',
    normalize: true,
    useMask: false,
    weight: 1,
    parentObject: '',
    selected: true,
  });

  switch (input.operator) {
    case 'addTrack': {
      const track = newTrack(input.name);
      track.markers.push({
        frame,
        x: input.x ?? 0.5,
        y: input.y ?? 0.5,
        keyframed: true,
        error: 0,
      });
      tracking.tracks.push(track);
      tracking.activeTrackId = track.id;
      return { message: `Added ${track.name}` };
    }
    case 'deleteTrack': {
      if (!active) return { message: 'No track to delete' };
      tracking.tracks = tracking.tracks.filter((t) => t.id !== active.id);
      tracking.activeTrackId = tracking.tracks[0]?.id ?? '';
      return { message: `Deleted ${active.name}` };
    }
    case 'addMarker': {
      if (!active) return { message: 'No active track' };
      active.markers = active.markers.filter((m) => m.frame !== frame);
      active.markers.push({
        frame,
        x: input.x ?? 0.5,
        y: input.y ?? 0.5,
        keyframed: true,
        error: 0,
      });
      active.markers.sort((a, b) => a.frame - b.frame);
      return { message: `Marker at frame ${frame} on ${active.name}` };
    }
    case 'clearTrackPath': {
      if (!active) return { message: 'No active track' };
      const kept = active.markers.filter((m) => m.keyframed && m.frame <= frame);
      active.markers = kept.length ? kept : active.markers.slice(0, 1);
      return { message: `Cleared ${active.name} path after frame ${frame}` };
    }
    case 'copyTrack': {
      if (!active) return { message: 'No active track' };
      const copy: BlenderTrack = {
        ...structuredClone(active),
        id: trackingId('track'),
        name: `${active.name}.copy`,
      };
      tracking.tracks.push(copy);
      tracking.activeTrackId = copy.id;
      return { message: `Copied ${active.name}` };
    }
    case 'joinTracks': {
      const other = tracking.tracks.find((t) => t.id === input.otherTrackId);
      if (!active || !other || other === active) return { message: 'Join needs two tracks' };
      const byFrame = new Map(active.markers.map((m) => [m.frame, m]));
      for (const m of other.markers) if (!byFrame.has(m.frame)) byFrame.set(m.frame, m);
      active.markers = [...byFrame.values()].sort((a, b) => a.frame - b.frame);
      tracking.tracks = tracking.tracks.filter((t) => t.id !== other.id);
      return { message: `Joined ${other.name} into ${active.name}` };
    }
    case 'averageTracks': {
      const other = tracking.tracks.find((t) => t.id === input.otherTrackId);
      if (!active || !other) return { message: 'Average needs two tracks' };
      const averaged = newTrack(`${active.name}.avg`);
      const frames = new Set([
        ...active.markers.map((m) => m.frame),
        ...other.markers.map((m) => m.frame),
      ]);
      for (const f of [...frames].sort((a, b) => a - b)) {
        const a = markerAt(active, f);
        const b = markerAt(other, f);
        if (a && b)
          averaged.markers.push({
            frame: f,
            x: (a.x + b.x) / 2,
            y: (a.y + b.y) / 2,
            keyframed: false,
            error: 0,
          });
      }
      tracking.tracks.push(averaged);
      tracking.activeTrackId = averaged.id;
      return { message: `Averaged into ${averaged.name}` };
    }
    case 'filterTracks': {
      const maxError = input.maxError ?? 1;
      const before = tracking.tracks.length;
      tracking.tracks = tracking.tracks.filter((t) => {
        if (!t.markers.length) return false;
        const mean = t.markers.reduce((s, m) => s + m.error, 0) / t.markers.length;
        return mean <= maxError;
      });
      tracking.activeTrackId = tracking.tracks[0]?.id ?? '';
      return {
        message: `Filtered ${before - tracking.tracks.length} tracks over error ${maxError}`,
      };
    }
    case 'refineTrack': {
      if (!active || active.markers.length < 2) return { message: 'Refine needs 2+ markers' };
      const first = active.markers[0] as BlenderTrack['markers'][number];
      const src = active.markers.map(() => ({ x: first.x, y: first.y }));
      const dst = active.markers.map((m) => ({ x: m.x, y: m.y }));
      const fit = fitMotion(active.motionModel, src, dst);
      for (const m of active.markers) if (!m.keyframed) m.error = fit.meanError;
      return { message: `Refined ${active.name}: mean error ${fit.meanError.toFixed(4)}` };
    }
    case 'solveCamera': {
      const readout = solveReadout(tracking);
      tracking.solve.error = readout.meanError;
      return {
        message: `Solve error ${readout.meanError.toFixed(4)} over ${readout.trackCount} tracks`,
      };
    }
    case 'setupScene': {
      tracking.sceneSetup.originTrackId = active?.id ?? '';
      tracking.sceneSetup.floorTrackIds = tracking.tracks.slice(0, 3).map((t) => t.id);
      return { message: `Scene setup from ${tracking.tracks.length} tracks` };
    }
    case 'addMask': {
      const mask = {
        id: trackingId('mask'),
        name: input.name || `Mask.${String(tracking.masks.length + 1).padStart(3, '0')}`,
        layers: [],
      };
      tracking.masks.push(mask);
      return { message: `Added ${mask.name}` };
    }
    case 'addMaskLayer': {
      const mask = tracking.masks.find((m) => m.id === input.maskId) ?? tracking.masks[0];
      if (!mask) return { message: 'No mask' };
      mask.layers.push({
        id: trackingId('mask-layer'),
        name: input.name || `Layer ${mask.layers.length + 1}`,
        blend: 'merge',
        opacity: 1,
        invert: false,
        points: [],
        keyframes: [],
      });
      return { message: `Added layer to ${mask.name}` };
    }
    case 'addMaskPoint': {
      const mask = tracking.masks.find((m) => m.id === input.maskId) ?? tracking.masks[0];
      const layer = mask?.layers.find((l) => l.id === input.layerId) ?? mask?.layers[0];
      if (!layer) return { message: 'No mask layer' };
      const x = input.x ?? 0.5;
      const y = input.y ?? 0.5;
      layer.points.push({ x, y, featherX: x, featherY: y, parentTrackId: active?.id ?? '' });
      return { message: `Mask point ${layer.points.length} on ${layer.name}` };
    }
    case 'exportTracking': {
      const exported = exportTracking(tracking);
      return { message: 'Exported tracking JSON + USD', exportText: exported.usd };
    }
    default:
      return { message: `Unknown operator ${input.operator}` };
  }
}

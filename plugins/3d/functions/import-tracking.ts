import { normalizeTracking } from './normalize-tracking';
import type { BlenderSceneDocument, BlenderTracking } from './scene-types';

export function importTracking(document: BlenderSceneDocument, json: string): number {
  const parsed = JSON.parse(json) as Partial<BlenderTracking>;
  document.tracking = parsed as BlenderTracking;
  const tracking = normalizeTracking(document);
  return tracking.tracks.length;
}

import { objectGeometry } from './object-geometry';
import { subdivLevels } from './performance-subdiv-levels';
import type { BlenderPerformance, BlenderSceneDocument } from './scene-types';

/** Triangles after simplify subdivision caps (each level ≈ ×4). */
export function simplifiedTriangles(document: BlenderSceneDocument, state: BlenderPerformance) {
  let raw = 0;
  let simplified = 0;
  for (const object of document.objects ?? []) {
    const geo = objectGeometry(object);
    const levels = subdivLevels(object);
    raw += geo.triangles * 4 ** levels;
    const capped = state.simplify.enabled
      ? Math.min(levels, state.simplify.subdivLevelsViewport)
      : levels;
    simplified += geo.triangles * 4 ** capped;
  }
  return { rawTriangles: raw, simplifiedTriangles: simplified };
}

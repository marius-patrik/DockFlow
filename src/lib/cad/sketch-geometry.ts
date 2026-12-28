/**
 * Sketch geometry builders, editing transforms, health analysis and
 * snap candidates (Fusion parity §3, slice 25; contract
 * docs/plans/cad-sketch-geometry.md). Pure: entities in, entities
 * out, inputs never mutated. Ellipse/spline/conic builders sample
 * to line/arc segments at an explicit resolution.
 */

export type { SketchHealth, SketchPoint, SketchProfile } from './sketch-geometry/part-01';
/** Split into declaration parts under ./sketch-geometry/ so no single file is a god-file. */
export {
  arcSweep,
  breakEntity,
  buildArc,
  buildCircle,
  buildConic,
  buildEllipse,
  buildLineChain,
  buildPolygon,
  buildRectangle,
  buildSlot,
  buildSpline,
  chamferCorner,
  circleThrough,
  circularPattern,
  entityEndpoints,
  entityLength,
  entityMidpoint,
  filletCorner,
  mirrorEntities,
  moveCopyEntities,
  offsetEntities,
  rectangularPattern,
  rotateEntities,
  scaleEntities,
  trimExtendLine,
} from './sketch-geometry/part-01';
export type { SnapCandidate } from './sketch-geometry/part-02';
export {
  CAD_SKETCH_BUILDERS,
  CAD_SKETCH_TRANSFORMS,
  sketchHealth,
  snapCandidates,
} from './sketch-geometry/part-02';

/**
 * Sketch geometry builders, editing transforms, health analysis and
 * snap candidates (Fusion parity §3, slice 25; contract
 * docs/plans/cad-sketch-geometry.md). Pure: entities in, entities
 * out, inputs never mutated. Ellipse/spline/conic builders sample
 * to line/arc segments at an explicit resolution.
 */

/** Split into declaration parts under ./sketch-geometry/ so no single file is a god-file. */
export {
  entityEndpoints,
  entityMidpoint,
  entityLength,
  circleThrough,
  arcSweep,
  buildLineChain,
  buildRectangle,
  buildCircle,
  buildArc,
  buildEllipse,
  buildPolygon,
  buildSlot,
  buildSpline,
  buildConic,
  moveCopyEntities,
  rotateEntities,
  mirrorEntities,
  circularPattern,
  rectangularPattern,
  offsetEntities,
  scaleEntities,
  trimExtendLine,
  breakEntity,
  filletCorner,
  chamferCorner,
} from './sketch-geometry/part-01';
export type { SketchPoint, SketchProfile, SketchHealth } from './sketch-geometry/part-01';
export {
  sketchHealth,
  snapCandidates,
  CAD_SKETCH_BUILDERS,
  CAD_SKETCH_TRANSFORMS,
} from './sketch-geometry/part-02';
export type { SnapCandidate } from './sketch-geometry/part-02';

/**
 * Sketch geometry builders, editing transforms, health analysis and
 * snap candidates (Fusion parity §3, slice 25; contract
 * .agents/requirements/cad-sketch-geometry.md). Pure: entities in, entities
 * out, inputs never mutated. Ellipse/spline/conic builders sample
 * to line/arc segments at an explicit resolution.
 */

export type { SketchPoint } from '@dockflow/plugin-cad/functions/sketch-geometry/part-01';
/** Split into declaration parts under ./sketch-geometry/ so no single file is a god-file. */
export {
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
  entityLength,
  filletCorner,
  mirrorEntities,
  moveCopyEntities,
  offsetEntities,
  rectangularPattern,
  rotateEntities,
  scaleEntities,
  trimExtendLine,
} from '@dockflow/plugin-cad/functions/sketch-geometry/part-01';

export {
  CAD_SKETCH_BUILDERS,
  CAD_SKETCH_TRANSFORMS,
  snapCandidates,
} from '@dockflow/plugin-cad/functions/sketch-geometry/part-02';
export { sketchHealth } from '@dockflow/plugin-cad/functions/sketch-geometry/sketch-health';

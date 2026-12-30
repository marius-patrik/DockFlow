/**
 * Sketch geometry builders, editing transforms, health analysis and
 * snap candidates (Fusion parity §3, slice 25; contract
 * .agents/notes/requirements/cad-sketch-geometry.md). Pure: entities in, entities
 * out, inputs never mutated. Ellipse/spline/conic builders sample
 * to line/arc segments at an explicit resolution.
 */

/** Split into declaration parts under ./sketch-geometry/ so no single file is a god-file. */
export { breakEntity } from './sketch-geometry/break-entity';
export { buildArc } from './sketch-geometry/build-arc';
export { buildCircle } from './sketch-geometry/build-circle';
export { buildConic } from './sketch-geometry/build-conic';
export { buildEllipse } from './sketch-geometry/build-ellipse';
export { buildLineChain } from './sketch-geometry/build-line-chain';
export { buildPolygon } from './sketch-geometry/build-polygon';
export { buildRectangle } from './sketch-geometry/build-rectangle';
export { buildSlot } from './sketch-geometry/build-slot';
export { buildSpline } from './sketch-geometry/build-spline';
export { chamferCorner } from './sketch-geometry/chamfer-corner';
export { circleThrough } from './sketch-geometry/circle-through';
export { circularPattern } from './sketch-geometry/circular-pattern';
export { entityLength } from './sketch-geometry/entity-length';
export { filletCorner } from './sketch-geometry/fillet-corner';
export { mirrorEntities } from './sketch-geometry/mirror-entities';
export { moveCopyEntities } from './sketch-geometry/move-copy-entities';
export { offsetEntities } from './sketch-geometry/offset-entities';
export type { SketchPoint } from './sketch-geometry/part-01';
export { CAD_SKETCH_BUILDERS, CAD_SKETCH_TRANSFORMS } from './sketch-geometry/part-02';
export { rectangularPattern } from './sketch-geometry/rectangular-pattern';
export { rotateEntities } from './sketch-geometry/rotate-entities';
export { scaleEntities } from './sketch-geometry/scale-entities';
export { sketchHealth } from './sketch-geometry/sketch-health';
export { snapCandidates } from './sketch-geometry/snap-candidates';
export { trimExtendLine } from './sketch-geometry/trim-extend-line';

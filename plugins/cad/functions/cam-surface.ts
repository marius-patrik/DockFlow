/**
 * CAM 3D milling strategies (Fusion parity §13, slice 13): adaptive
 * rest clearing, horizontal clearing, parallel / contour / scallop /
 * pencil / radial / spiral / morphed-spiral / flow / steep-and-shallow
 * / flat finishing, 3+2 indexed work planes, swarf and simultaneous
 * multi-axis contour. Strategies run over a target surface (analytic
 * shape or sampled heightfield) inside the operation geometry
 * boundary; moves are model coordinates (the caller applies the WCS
 * transform). Pure and deterministic. Units: mm.
 */

export type {
  AdvancedCamContext,
  AdvancedCamOutput,
} from './cam-surface/cam-surface-model';
/** One function per file under ./cam-surface/; this entry re-exports the public surface. */
export { CamSurfaceModel, SURFACE_OPERATION_KINDS } from './cam-surface/cam-surface-model';
export { generateSurfaceOperation } from './cam-surface/generate-surface-operation';
export { geometryBounds } from './cam-surface/geometry-bounds';

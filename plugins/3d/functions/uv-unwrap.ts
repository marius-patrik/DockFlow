/** UV unwrapping & editing engine (slice 20, parity §7). Pure and
 * deterministic; runs server-side through blender.uv* procedures
 * (auto-MCP), the panel UV editor is a view over the same data.
 *
 * Data: mesh.uv.maps[i].uvs[face][corner]; seams are mesh-level
 * sorted vertex pairs shared by every map (Blender semantics).
 * Unwrap rigidly unfolds each seam island face by face (exact for
 * developable surfaces, angle-preserving per face); smart project
 * clusters by normal angle. Islands for packing/editing derive
 * from UV connectivity (shared edge + matching corner UVs). */

export { applyUvEditOperator } from './uv-unwrap/apply-uv-edit-operator';
export { applyUvMapOperator } from './uv-unwrap/apply-uv-map-operator';
export { applyUvSeamOperator } from './uv-unwrap/apply-uv-seam-operator';
export { generatedCoordinates } from './uv-unwrap/generated-coordinates';
export { normalizeUvData } from './uv-unwrap/normalize-uv-data';
export { seamIslands } from './uv-unwrap/seam-islands';
export { unwrapMesh } from './uv-unwrap/unwrap-mesh';
export { uvIslands } from './uv-unwrap/uv-islands';
export { uvLayoutSvg } from './uv-unwrap/uv-layout-svg';
export { uvStatistics } from './uv-unwrap/uv-statistics';
export { uvTestGridSvg } from './uv-unwrap/uv-test-grid-svg';
export type {
  UvEditOperator,
  UvEditOptions,
  UvMapOperator,
  UvSeamOperator,
  UvUnwrapMethod,
  UvUnwrapOptions,
} from './uv-unwrap/uv-unwrap-types';

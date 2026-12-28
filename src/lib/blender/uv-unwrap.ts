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

/** Split into declaration parts under ./uv-unwrap/ so no single file is a god-file. */
export {
  normalizeUvData,
  seamIslands,
  uvIslands,
  packUvIslands,
  generatedCoordinates,
} from './uv-unwrap/part-01';
export type {
  UvUnwrapMethod,
  UvUnwrapOptions,
  UvMapOperator,
  UvSeamOperator,
  UvEditOperator,
  UvEditOptions,
} from './uv-unwrap/part-01';
export { unwrapMesh, applyUvMapOperator, applyUvSeamOperator } from './uv-unwrap/part-02';
export { applyUvEditOperator, uvStatistics, uvLayoutSvg, uvTestGridSvg } from './uv-unwrap/part-03';
export type { UvStatistics } from './uv-unwrap/part-03';

/** Geometry Nodes engine (slice 27, parity §9). Pure + deterministic:
 * server evaluation is authoritative, the client runs the same code
 * as viewport echo. Contract: docs/plans/blender-geometry-nodes.md. */

/** Split into declaration parts under ./geometry-nodes/ so no single file is a god-file. */
export {
  GEOMETRY_NODE_CATALOGUE,
  geometryNodeDefinition,
  emptyGeometry,
  geometryFromMesh,
  hash01,
} from './geometry-nodes/part-01';
export type {
  GeometryDomain,
  AttributeType,
  GeometryAttribute,
  GeometryInstance,
  GeometryValue,
  FieldContext,
  FieldValue,
  Field,
  GeometryNodeSocket,
  GeometryNodeDefinition,
} from './geometry-nodes/part-01';
export { realizeGeometry } from './geometry-nodes/part-02';
export {
  evaluateGeometryGroup,
  defaultGeometryNodeGroup,
  normalizeGeometryNodeGroups,
  applyGeometryNodeOperator,
  geometryNodeGroupUsers,
} from './geometry-nodes/part-04';
export type {
  GeometryEvaluation,
  GeometryNodeOperator,
  GeometryNodeOperatorOptions,
} from './geometry-nodes/part-04';

/** Geometry Nodes engine (slice 27, parity §9). Pure + deterministic:
 * server evaluation is authoritative, the client runs the same code
 * as viewport echo. Contract: docs/plans/blender-geometry-nodes.md. */

export type {
  AttributeType,
  Field,
  FieldContext,
  FieldValue,
  GeometryAttribute,
  GeometryDomain,
  GeometryInstance,
  GeometryNodeDefinition,
  GeometryNodeSocket,
  GeometryValue,
} from './geometry-nodes/part-01';
/** Split into declaration parts under ./geometry-nodes/ so no single file is a god-file. */
export {
  emptyGeometry,
  GEOMETRY_NODE_CATALOGUE,
  geometryFromMesh,
  geometryNodeDefinition,
  hash01,
} from './geometry-nodes/part-01';
export { realizeGeometry } from './geometry-nodes/part-02';
export type {
  GeometryEvaluation,
  GeometryNodeOperator,
  GeometryNodeOperatorOptions,
} from './geometry-nodes/part-04';
export {
  applyGeometryNodeOperator,
  defaultGeometryNodeGroup,
  evaluateGeometryGroup,
  geometryNodeGroupUsers,
  normalizeGeometryNodeGroups,
} from './geometry-nodes/part-04';

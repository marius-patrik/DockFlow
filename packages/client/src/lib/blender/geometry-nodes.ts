/** Geometry Nodes engine (slice 27, parity §9). Pure + deterministic:
 * server evaluation is authoritative, the client runs the same code
 * as viewport echo. Contract: .agents/requirements/blender-geometry-nodes.md. */

/** Split into declaration parts under ./geometry-nodes/ so no single file is a god-file. */
export {
  GEOMETRY_NODE_CATALOGUE,
  geometryNodeDefinition,
  hash01,
} from '@dockflow/plugin-3d/functions/geometry-nodes/part-01';

export type {
  GeometryNodeOperator,
  GeometryNodeOperatorOptions,
} from '@dockflow/plugin-3d/functions/geometry-nodes/part-04';
export {
  applyGeometryNodeOperator,
  defaultGeometryNodeGroup,
  evaluateGeometryGroup,
  geometryNodeGroupUsers,
  normalizeGeometryNodeGroups,
} from '@dockflow/plugin-3d/functions/geometry-nodes/part-04';

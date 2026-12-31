/** Geometry Nodes engine (slice 27, parity §9). Pure + deterministic:
 * server evaluation is authoritative, the client runs the same code
 * as viewport echo. Contract: .agents/notes/requirements/blender-geometry-nodes.md. */

export { applyGeometryNodeOperator } from './geometry-nodes/apply-geometry-node-operator';
export { defaultGeometryNodeGroup } from './geometry-nodes/default-geometry-node-group';
export { evaluateGeometryGroup } from './geometry-nodes/evaluate-geometry-group';

export type {
  GeometryNodeOperator,
  GeometryNodeOperatorOptions,
} from './geometry-nodes/geometry-evaluation';
export { GEOMETRY_NODE_CATALOGUE } from './geometry-nodes/geometry-node-catalogue';
export { geometryNodeDefinition } from './geometry-nodes/geometry-node-definition';
export { geometryNodeGroupUsers } from './geometry-nodes/geometry-node-group-users';
export { hash01 } from './geometry-nodes/hash01';
export { normalizeGeometryNodeGroups } from './geometry-nodes/normalize-geometry-node-groups';

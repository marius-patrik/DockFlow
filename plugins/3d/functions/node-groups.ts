/** Shader node groups (slice 25, §8): reusable group data-blocks
 * with a typed interface, instantiated by `group` nodes in material
 * or group trees. Evaluation flattens instances recursively
 * (expandShaderTree) so the slice-22 evaluator, viewport, glTF and
 * baking consume group results unchanged. */

export { applyNodeGroupOperator } from './node-groups/apply-node-group-operator';
export { expandShaderTree } from './node-groups/expand-shader-tree';
export { exportNodeGroup } from './node-groups/export-node-group';
export type {
  NodeGroupOperator,
  NodeGroupOperatorOptions,
} from './node-groups/node-group-operator-types';
export { nodeGroupUsers } from './node-groups/node-group-users';
export { normalizeNodeGroups } from './node-groups/normalize-node-groups';

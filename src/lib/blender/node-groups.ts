/** Shader node groups (slice 25, §8): reusable group data-blocks
 * with a typed interface, instantiated by `group` nodes in material
 * or group trees. Evaluation flattens instances recursively
 * (expandShaderTree) so the slice-22 evaluator, viewport, glTF and
 * baking consume group results unchanged. */

/** Split into declaration parts under ./node-groups/ so no single file is a god-file. */
export {
  createEmptyNodeGroup,
  createGroupFromSelection,
  createGroupInstance,
  expandShaderTree,
  MAX_GROUP_DEPTH,
  nodeGroupUsers,
  normalizeGroupSocket,
  normalizeNodeGroup,
  normalizeNodeGroups,
  uniqueGroupName,
} from './node-groups/part-01';
export type {
  NodeGroupAsset,
  NodeGroupOperator,
  NodeGroupOperatorOptions,
} from './node-groups/part-02';
export { applyNodeGroupOperator, exportNodeGroup, ungroupInstance } from './node-groups/part-02';

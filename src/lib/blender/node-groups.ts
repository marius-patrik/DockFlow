/** Shader node groups (slice 25, §8): reusable group data-blocks
 * with a typed interface, instantiated by `group` nodes in material
 * or group trees. Evaluation flattens instances recursively
 * (expandShaderTree) so the slice-22 evaluator, viewport, glTF and
 * baking consume group results unchanged. */

/** Split into declaration parts under ./node-groups/ so no single file is a god-file. */
export {
  MAX_GROUP_DEPTH,
  normalizeGroupSocket,
  normalizeNodeGroup,
  normalizeNodeGroups,
  uniqueGroupName,
  nodeGroupUsers,
  createEmptyNodeGroup,
  createGroupInstance,
  expandShaderTree,
  createGroupFromSelection,
} from './node-groups/part-01';
export { ungroupInstance, exportNodeGroup, applyNodeGroupOperator } from './node-groups/part-02';
export type {
  NodeGroupOperator,
  NodeGroupOperatorOptions,
  NodeGroupAsset,
} from './node-groups/part-02';

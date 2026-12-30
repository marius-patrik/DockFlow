import type { BlenderNodeGroup, BlenderSocketType, BlenderSocketValue } from '../scene-types';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from '../shader-nodes';

export type NodeGroupOperator =
  | 'createFromSelection'
  | 'createEmpty'
  | 'addInstance'
  | 'ungroup'
  | 'duplicate'
  | 'makeSingleUser'
  | 'rename'
  | 'delete'
  | 'purgeUnused'
  | 'toggleFakeUser'
  | 'makeLocal'
  | 'interface'
  | 'treeOperator'
  | 'import';

export interface NodeGroupOperatorOptions {
  groupId?: string | undefined;
  materialId?: string | undefined;
  nodeId?: string | undefined;
  nodeIds?: string[] | undefined;
  name?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  // interface edits
  side?: 'inputs' | 'outputs' | undefined;
  action?: 'add' | 'remove' | 'rename' | 'move' | 'update' | undefined;
  socket?: string | undefined;
  socketType?: BlenderSocketType | undefined;
  newName?: string | undefined;
  direction?: -1 | 1 | undefined;
  defaultValue?: BlenderSocketValue | undefined;
  tooltip?: string | undefined;
  panel?: string | undefined;
  min?: number | undefined;
  max?: number | undefined;
  // tree edits
  treeOperator?: ShaderNodeOperator | undefined;
  treeOptions?: ShaderNodeOperatorOptions | undefined;
  // import
  asset?: unknown | undefined;
  importMode?: 'append' | 'link' | undefined;
  source?: string | undefined;
}

export interface NodeGroupAsset {
  format: 'dockflow-node-group';
  version: 1;
  group: BlenderNodeGroup;
  dependencies: BlenderNodeGroup[];
}

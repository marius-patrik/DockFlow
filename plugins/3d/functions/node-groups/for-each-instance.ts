import type {
  BlenderSceneDocument,
  BlenderShaderNode,
  BlenderShaderNodeTree,
} from '../scene-types';

export function forEachInstance(
  document: BlenderSceneDocument,
  groupId: string,
  visit: (node: BlenderShaderNode, tree: BlenderShaderNodeTree) => void,
): void {
  const trees: Array<BlenderShaderNodeTree | undefined> = [
    ...(document.materials ?? []).map((m) => m.nodeTree),
    ...(document.nodeGroups ?? []).map((g) => g.tree),
  ];
  for (const tree of trees) {
    if (!tree) continue;
    for (const node of tree.nodes)
      if (node.type === 'group' && node.props.groupId === groupId) visit(node, tree);
  }
}

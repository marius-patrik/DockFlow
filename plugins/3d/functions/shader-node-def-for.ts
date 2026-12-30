import type { BlenderNodeGroup, BlenderShaderNode } from './scene-types';
import type { ShaderNodeDef } from './shader-node-catalogue-shader';
import { shaderNodeDef } from './shader-node-def';

/** Dynamic definition for group nodes (slice 25): a `group`
 * instance takes its sockets from the referenced data-block's
 * interface; `groupInput`/`groupOutput` inside a group tree take
 * theirs from the owning group (passed as a one-element context or
 * via `owner`). Returns undefined for a group instance whose
 * data-block is missing, so callers can preserve its stored data. */
export function shaderNodeDefFor(
  node: Pick<BlenderShaderNode, 'type' | 'props'>,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): ShaderNodeDef | undefined {
  if (node.type === 'group') {
    const group = groups.find((g) => g.id === node.props.groupId);
    if (!group) return undefined;
    return {
      type: 'group',
      label: group.name,
      category: 'Group',
      inputs: group.interface.inputs.map((socket) => ({ ...socket })),
      outputs: group.interface.outputs.map((socket) => ({ ...socket })),
      props: { groupId: group.id },
    };
  }
  if (node.type === 'groupInput' || node.type === 'groupOutput') {
    if (!owner) return shaderNodeDef(node.type);
    return node.type === 'groupInput'
      ? {
          type: 'groupInput',
          label: 'Group Input',
          category: 'Group',
          inputs: [],
          outputs: owner.interface.inputs.map((socket) => ({ ...socket })),
        }
      : {
          type: 'groupOutput',
          label: 'Group Output',
          category: 'Group',
          inputs: owner.interface.outputs.map((socket) => ({ ...socket })),
          outputs: [],
        };
  }
  return shaderNodeDef(node.type);
}

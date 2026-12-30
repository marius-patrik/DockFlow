import { describe, expect, test } from 'bun:test';
import { applyShaderNodeOperator } from '../../../packages/client/src/lib/blender/apply-shader-node-operator';
import { defaultMaterial } from '../../../packages/client/src/lib/blender/default-material';
import { defaultShaderTree } from '../../../packages/client/src/lib/blender/default-shader-tree';
import { evaluateShaderTree } from '../../../packages/client/src/lib/blender/evaluate-shader-tree';
import {
  applyNodeGroupOperator,
  expandShaderTree,
  exportNodeGroup,
  nodeGroupUsers,
  normalizeNodeGroups,
} from '../../../packages/client/src/lib/blender/node-groups';
import { normalizeShaderTree } from '../../../packages/client/src/lib/blender/normalize-shader-tree';
import {
  type BlenderSceneDocument,
  defaultSceneDocument,
} from '../../../packages/client/src/lib/blender/scene-types';
import { shaderNodeDefFor } from '../../../packages/client/src/lib/blender/shader-node-def-for';

function sceneWithMaterial(): { document: BlenderSceneDocument; materialId: string } {
  const document = defaultSceneDocument();
  const material = defaultMaterial('m', 'M');
  material.nodeTree = defaultShaderTree(material);
  document.materials = [material];
  return { document, materialId: 'm' };
}

const materialOf = (document: BlenderSceneDocument) =>
  (document.materials ?? [])[0] as NonNullable<BlenderSceneDocument['materials']>[number];

/** Material whose base colour comes from a red RGB node. */
function redMaterial() {
  const { document, materialId } = sceneWithMaterial();
  const material = materialOf(document);
  applyShaderNodeOperator(material, 'add', { nodeType: 'rgb' });
  const rgb = material.nodeTree?.nodes.find((n) => n.type === 'rgb');
  const principled = material.nodeTree?.nodes.find((n) => n.type === 'principled');
  applyShaderNodeOperator(material, 'setInput', {
    nodeId: rgb?.id,
    socket: 'Color',
    value: [1, 0, 0],
  });
  applyShaderNodeOperator(material, 'link', {
    link: {
      fromNode: rgb?.id as string,
      fromSocket: 'Color',
      toNode: principled?.id as string,
      toSocket: 'Base Color',
    },
  });
  return { document, materialId, rgbId: rgb?.id as string };
}

describe('node groups', () => {
  test('create from selection rewires instance and evaluation is unchanged', () => {
    const { document, materialId, rgbId } = redMaterial();
    const before = evaluateShaderTree(materialOf(document));
    expect(before.principled.baseColor).toEqual([1, 0, 0]);
    const { group } = applyNodeGroupOperator(document, 'createFromSelection', {
      materialId,
      nodeIds: [rgbId],
      name: 'Red',
    });
    expect(group?.name).toBe('Red');
    expect(group?.interface.outputs.map((s) => s.name)).toContain('Color');
    const material = materialOf(document);
    const instance = material.nodeTree?.nodes.find((n) => n.type === 'group');
    expect(instance?.props.groupId).toBe(group?.id);
    expect(material.nodeTree?.nodes.some((n) => n.id === rgbId)).toBe(false);
    const after = evaluateShaderTree(material, {}, [], document.nodeGroups ?? []);
    expect(after.principled.baseColor).toEqual([1, 0, 0]);
    expect(nodeGroupUsers(document).get(group?.id as string)).toBe(1);
  });

  test('instance input values and defaults drive the group', () => {
    const { document, materialId } = sceneWithMaterial();
    const { group } = applyNodeGroupOperator(document, 'createEmpty', { name: 'Tint' });
    applyNodeGroupOperator(document, 'addInstance', { groupId: group?.id, materialId });
    const material = materialOf(document);
    const instance = material.nodeTree?.nodes.find((n) => n.type === 'group');
    const principled = material.nodeTree?.nodes.find((n) => n.type === 'principled');
    applyShaderNodeOperator(
      material,
      'link',
      {
        link: {
          fromNode: instance?.id as string,
          fromSocket: 'Color',
          toNode: principled?.id as string,
          toSocket: 'Base Color',
        },
      },
      document.nodeGroups ?? [],
    );
    // Interface default (0.8 grey) flows through the passthrough.
    expect(
      evaluateShaderTree(material, {}, [], document.nodeGroups ?? []).principled.baseColor,
    ).toEqual([0.8, 0.8, 0.8]);
    applyShaderNodeOperator(
      material,
      'setInput',
      { nodeId: instance?.id, socket: 'Color', value: [0, 1, 0] },
      document.nodeGroups ?? [],
    );
    expect(
      evaluateShaderTree(material, {}, [], document.nodeGroups ?? []).principled.baseColor,
    ).toEqual([0, 1, 0]);
    // Dynamic definition exposes the interface sockets.
    const def = shaderNodeDefFor(instance as never, document.nodeGroups ?? []);
    expect(def?.inputs.map((s) => s.name)).toEqual(['Color']);
    expect(def?.outputs.map((s) => s.name)).toEqual(['Color']);
  });

  test('nested groups evaluate; cyclic and missing groups expand to nothing', () => {
    const { document, materialId } = sceneWithMaterial();
    const { group: inner } = applyNodeGroupOperator(document, 'createEmpty', { name: 'Inner' });
    const { group: outer } = applyNodeGroupOperator(document, 'createEmpty', { name: 'Outer' });
    // Outer tree: groupInput -> inner instance -> groupOutput.
    applyNodeGroupOperator(document, 'treeOperator', {
      groupId: outer?.id,
      treeOperator: 'add',
      treeOptions: { nodeType: 'group', groupId: inner?.id },
    });
    const outerGroup = (document.nodeGroups ?? []).find((g) => g.id === outer?.id);
    const nested = outerGroup?.tree.nodes.find((n) => n.type === 'group');
    const input = outerGroup?.tree.nodes.find((n) => n.type === 'groupInput');
    const output = outerGroup?.tree.nodes.find((n) => n.type === 'groupOutput');
    applyNodeGroupOperator(document, 'treeOperator', {
      groupId: outer?.id,
      treeOperator: 'link',
      treeOptions: {
        link: {
          fromNode: input?.id as string,
          fromSocket: 'Color',
          toNode: nested?.id as string,
          toSocket: 'Color',
        },
      },
    });
    applyNodeGroupOperator(document, 'treeOperator', {
      groupId: outer?.id,
      treeOperator: 'link',
      treeOptions: {
        link: {
          fromNode: nested?.id as string,
          fromSocket: 'Color',
          toNode: output?.id as string,
          toSocket: 'Color',
        },
      },
    });
    applyNodeGroupOperator(document, 'addInstance', { groupId: outer?.id, materialId });
    const material = materialOf(document);
    const instance = material.nodeTree?.nodes.find((n) => n.type === 'group');
    const principled = material.nodeTree?.nodes.find((n) => n.type === 'principled');
    applyShaderNodeOperator(
      material,
      'setInput',
      { nodeId: instance?.id, socket: 'Color', value: [0, 0, 1] },
      document.nodeGroups ?? [],
    );
    applyShaderNodeOperator(
      material,
      'link',
      {
        link: {
          fromNode: instance?.id as string,
          fromSocket: 'Color',
          toNode: principled?.id as string,
          toSocket: 'Base Color',
        },
      },
      document.nodeGroups ?? [],
    );
    expect(
      evaluateShaderTree(material, {}, [], document.nodeGroups ?? []).principled.baseColor,
    ).toEqual([0, 0, 1]);
    // Self-reference: inner instances itself; expansion terminates.
    applyNodeGroupOperator(document, 'treeOperator', {
      groupId: inner?.id,
      treeOperator: 'add',
      treeOptions: { nodeType: 'group', groupId: inner?.id },
    });
    const expanded = expandShaderTree(material.nodeTree as never, document.nodeGroups ?? []);
    expect(expanded.nodes.length).toBeGreaterThan(0);
    // Missing group: instance kept, links dropped on expansion.
    const orphan = expandShaderTree(
      {
        nodes: [
          {
            id: 'g',
            type: 'group',
            name: 'Gone',
            x: 0,
            y: 0,
            inputs: { Color: [1, 0, 0] },
            props: { groupId: 'missing' },
          },
        ],
        links: [],
      },
      [],
    );
    expect(orphan.nodes).toEqual([]);
    // Normalisation preserves the orphan instance + stored inputs.
    const kept = normalizeShaderTree(
      {
        nodes: [
          {
            id: 'g',
            type: 'group',
            name: 'Gone',
            x: 0,
            y: 0,
            inputs: { Color: [1, 0, 0] },
            props: { groupId: 'missing' },
          },
        ],
        links: [],
      },
      [],
    );
    expect(kept.nodes[0]?.inputs.Color).toEqual([1, 0, 0]);
  });

  test('interface rename rewrites instances; add/remove/update work', () => {
    const { document, materialId } = sceneWithMaterial();
    const { group } = applyNodeGroupOperator(document, 'createEmpty', { name: 'Tint' });
    applyNodeGroupOperator(document, 'addInstance', { groupId: group?.id, materialId });
    const material = materialOf(document);
    applyShaderNodeOperator(
      material,
      'setInput',
      {
        nodeId: material.nodeTree?.nodes.find((n) => n.type === 'group')?.id,
        socket: 'Color',
        value: [0.1, 0.2, 0.3],
      },
      document.nodeGroups ?? [],
    );
    applyNodeGroupOperator(document, 'interface', {
      groupId: group?.id,
      side: 'inputs',
      action: 'rename',
      socket: 'Color',
      newName: 'Tint',
    });
    const instance = materialOf(document).nodeTree?.nodes.find((n) => n.type === 'group');
    expect(instance?.inputs.Tint).toEqual([0.1, 0.2, 0.3]);
    expect(instance?.inputs.Color).toBeUndefined();
    applyNodeGroupOperator(document, 'interface', {
      groupId: group?.id,
      side: 'inputs',
      action: 'add',
      name: 'Strength',
      socketType: 'float',
      defaultValue: 2,
      tooltip: 'How strong',
      panel: 'Main',
      min: 0,
      max: 4,
    });
    const updated = (document.nodeGroups ?? []).find((g) => g.id === group?.id);
    const strength = updated?.interface.inputs.find((s) => s.name === 'Strength');
    expect(strength).toMatchObject({
      type: 'float',
      default: 2,
      tooltip: 'How strong',
      panel: 'Main',
      min: 0,
      max: 4,
    });
    applyNodeGroupOperator(document, 'interface', {
      groupId: group?.id,
      side: 'inputs',
      action: 'remove',
      socket: 'Strength',
    });
    expect(
      (document.nodeGroups ?? [])
        .find((g) => g.id === group?.id)
        ?.interface.inputs.some((s) => s.name === 'Strength'),
    ).toBe(false);
  });

  test('ungroup, make single user, duplicate, delete guard, purge', () => {
    const { document, materialId, rgbId } = redMaterial();
    const { group } = applyNodeGroupOperator(document, 'createFromSelection', {
      materialId,
      nodeIds: [rgbId],
      name: 'Red',
    });
    expect(() => applyNodeGroupOperator(document, 'delete', { groupId: group?.id })).toThrow(
      /user/,
    );
    const instanceId = materialOf(document).nodeTree?.nodes.find((n) => n.type === 'group')
      ?.id as string;
    const { group: single } = applyNodeGroupOperator(document, 'makeSingleUser', {
      materialId,
      nodeId: instanceId,
    });
    expect(single?.id).not.toBe(group?.id);
    expect(
      materialOf(document).nodeTree?.nodes.find((n) => n.type === 'group')?.props.groupId,
    ).toBe(single?.id);
    applyNodeGroupOperator(document, 'ungroup', { materialId, nodeId: instanceId });
    const material = materialOf(document);
    expect(material.nodeTree?.nodes.some((n) => n.type === 'group')).toBe(false);
    expect(material.nodeTree?.nodes.some((n) => n.type === 'rgb')).toBe(true);
    expect(
      evaluateShaderTree(material, {}, [], document.nodeGroups ?? []).principled.baseColor,
    ).toEqual([1, 0, 0]);
    // Both groups now unused: purge removes them unless fake user.
    applyNodeGroupOperator(document, 'toggleFakeUser', { groupId: group?.id });
    applyNodeGroupOperator(document, 'purgeUnused', {});
    expect((document.nodeGroups ?? []).map((g) => g.id)).toEqual(group ? [group.id] : []);
    const { group: copy } = applyNodeGroupOperator(document, 'duplicate', { groupId: group?.id });
    expect(copy?.name).toBe('Red.001');
  });

  test('export/import round-trip with dependencies and linked mode', () => {
    const { document, materialId, rgbId } = redMaterial();
    const { group } = applyNodeGroupOperator(document, 'createFromSelection', {
      materialId,
      nodeIds: [rgbId],
      name: 'Red',
    });
    const asset = exportNodeGroup(document, group?.id as string);
    expect(asset.format).toBe('dockflow-node-group');
    const other = sceneWithMaterial().document;
    const { group: imported } = applyNodeGroupOperator(other, 'import', {
      asset,
      importMode: 'link',
      source: 'library.blend',
    });
    expect(imported?.name).toBe('Red');
    expect(imported?.linked?.source).toBe('library.blend');
    expect(() =>
      applyNodeGroupOperator(other, 'rename', { groupId: imported?.id, name: 'Blue' }),
    ).toThrow(/linked/);
    applyNodeGroupOperator(other, 'makeLocal', { groupId: imported?.id });
    applyNodeGroupOperator(other, 'rename', { groupId: imported?.id, name: 'Blue' });
    expect((other.nodeGroups ?? [])[0]?.name).toBe('Blue');
    expect(() => applyNodeGroupOperator(other, 'import', { asset: { nope: true } })).toThrow(
      /dockflow-node-group/,
    );
  });

  test('junk normalisation: duplicate ids/sockets dropped, boundary ensured', () => {
    const document = defaultSceneDocument();
    document.nodeGroups = [
      {
        id: 'g1',
        name: 'A',
        fakeUser: false,
        interface: {
          inputs: [
            { name: 'X', type: 'float', default: 1 },
            { name: 'X', type: 'float', default: 2 },
            { name: '', type: 'float' },
          ],
          outputs: [{ name: 'Y', type: 'shader' }],
        },
        tree: { nodes: [], links: [] },
      },
      {
        id: 'g1',
        name: 'Duplicate',
        fakeUser: false,
        interface: { inputs: [], outputs: [] },
        tree: { nodes: [], links: [] },
      },
    ] as never;
    const groups = normalizeNodeGroups(document);
    expect(groups.length).toBe(1);
    expect(groups[0]?.interface.inputs.map((s) => s.name)).toEqual(['X']);
    expect(groups[0]?.tree.nodes.map((n) => n.type)).toEqual(['groupInput', 'groupOutput']);
  });

  test('muted instance bypasses input to output', () => {
    const { document, materialId } = sceneWithMaterial();
    const { group } = applyNodeGroupOperator(document, 'createEmpty', { name: 'Tint' });
    applyNodeGroupOperator(document, 'addInstance', { groupId: group?.id, materialId });
    const material = materialOf(document);
    const instance = material.nodeTree?.nodes.find((n) => n.type === 'group');
    const principled = material.nodeTree?.nodes.find((n) => n.type === 'principled');
    applyShaderNodeOperator(
      material,
      'setInput',
      { nodeId: instance?.id, socket: 'Color', value: [0, 1, 1] },
      document.nodeGroups ?? [],
    );
    applyShaderNodeOperator(
      material,
      'link',
      {
        link: {
          fromNode: instance?.id as string,
          fromSocket: 'Color',
          toNode: principled?.id as string,
          toSocket: 'Base Color',
        },
      },
      document.nodeGroups ?? [],
    );
    applyShaderNodeOperator(
      material,
      'toggleMute',
      { nodeId: instance?.id },
      document.nodeGroups ?? [],
    );
    expect(
      evaluateShaderTree(material, {}, [], document.nodeGroups ?? []).principled.baseColor,
    ).toEqual([0, 1, 1]);
  });
});

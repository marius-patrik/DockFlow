import { c } from './c';
import { createShaderNode } from './create-shader-node';
import { defaultShaderTree } from './default-shader-tree';
import { nextNodeCounter } from './next-node-counter';
import { normalizeShaderTree } from './normalize-shader-tree';
import type { BlenderMaterial, BlenderNodeGroup, BlenderShaderNodeTree, Vec3 } from './scene-types';
import { shaderNodeDef } from './shader-node-def';
import { shaderNodeDefFor } from './shader-node-def-for';
import type { ShaderNodeOperator, ShaderNodeOperatorOptions } from './shader-nodes';
import { clampNum } from './shader-nodes-clamp-num';
import { socketValue } from './shader-nodes-socket-value';
import { validateShaderLink } from './validate-shader-link';

/** Applies one graph edit in place; throws plain errors. */
export function applyShaderNodeOperator(
  material: BlenderMaterial | { nodeTree?: BlenderShaderNodeTree | undefined },
  operator: ShaderNodeOperator,
  options: ShaderNodeOperatorOptions = {},
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNodeTree {
  if (operator === 'reset' || !material.nodeTree) {
    material.nodeTree =
      options.defaultTree ??
      ('principled' in material ? defaultShaderTree(material) : { nodes: [], links: [] });
    if (operator === 'reset') return material.nodeTree;
  }
  const tree = normalizeShaderTree(material.nodeTree, groups, owner);
  material.nodeTree = tree;
  const node = options.nodeId ? tree.nodes.find((n) => n.id === options.nodeId) : undefined;
  const requireNode = () => {
    if (!node) throw new Error('Shader node not found');
    return node;
  };
  switch (operator) {
    case 'add': {
      const created = createShaderNode(
        options.nodeType ?? 'principled',
        options.x ?? tree.nodes.length * 40,
        options.y ?? tree.nodes.length * 30,
      );
      if (created.type === 'group') {
        const group = groups.find((g) => g.id === options.groupId);
        if (!group) throw new Error('Node group not found');
        created.name = group.name;
        created.props = { groupId: group.id };
        created.inputs = {};
        for (const socket of group.interface.inputs) {
          if (socket.type !== 'shader')
            created.inputs[socket.name] = socketValue(socket.default, socket);
        }
      }
      tree.nodes.push(created);
      break;
    }
    case 'remove': {
      const target = requireNode();
      tree.nodes = tree.nodes.filter((n) => n.id !== target.id);
      tree.links = tree.links.filter((l) => l.fromNode !== target.id && l.toNode !== target.id);
      break;
    }
    case 'duplicate': {
      const target = requireNode();
      const copy = createShaderNode(target.type, target.x + 40, target.y + 40);
      copy.name = `${target.name} copy`;
      copy.inputs = structuredClone(target.inputs);
      copy.props = { ...target.props };
      if (target.stops) copy.stops = structuredClone(target.stops);
      tree.nodes.push(copy);
      break;
    }
    case 'toggleMute': {
      const target = requireNode();
      target.muted = target.muted ? undefined : true;
      break;
    }
    case 'link': {
      if (!options.link) throw new Error('Link endpoints required');
      const error = validateShaderLink(tree, options.link, false, groups, owner);
      if (error) throw new Error(error);
      tree.links = tree.links.filter(
        (l) => !(l.toNode === options.link?.toNode && l.toSocket === options.link?.toSocket),
      );
      tree.links.push({
        id: `link:${Date.now().toString(36)}:${nextNodeCounter()}`,
        ...options.link,
      });
      break;
    }
    case 'unlink': {
      const before = tree.links.length;
      tree.links = tree.links.filter(
        (l) =>
          l.id !== options.linkId &&
          !(
            options.nodeId &&
            options.socket &&
            l.toNode === options.nodeId &&
            l.toSocket === options.socket
          ),
      );
      if (tree.links.length === before) throw new Error('Link not found');
      break;
    }
    case 'setInput': {
      const target = requireNode();
      const def = shaderNodeDefFor(target, groups, owner);
      const socket = def?.inputs.find((s) => s.name === options.socket);
      if (!socket || socket.type === 'shader') throw new Error('Input socket not editable');
      target.inputs[socket.name] = socketValue(options.value, socket);
      break;
    }
    case 'setProp': {
      const target = requireNode();
      if (!options.prop || options.propValue === undefined) throw new Error('Property required');
      const allowed = shaderNodeDef(target.type)?.propOptions?.[options.prop];
      if (allowed && !allowed.includes(String(options.propValue)))
        throw new Error(`Invalid ${options.prop} value`);
      target.props[options.prop] =
        typeof options.propValue === 'string' ? options.propValue.slice(0, 500) : options.propValue;
      break;
    }
    case 'setStops': {
      const target = requireNode();
      if (!options.stops || options.stops.length < 2) throw new Error('Ramp needs two stops');
      target.stops = options.stops
        .slice(0, 32)
        .map((stop) => ({
          position: clampNum(stop.position, 0, 1, 0),
          color: socketValue(stop.color, c('stop', [0, 0, 0])) as Vec3,
        }))
        .sort((a, b) => a.position - b.position);
      break;
    }
    case 'move': {
      const target = requireNode();
      target.x = clampNum(options.x, -10000, 10000, target.x);
      target.y = clampNum(options.y, -10000, 10000, target.y);
      break;
    }
    case 'rename': {
      const target = requireNode();
      if (!options.name?.trim()) throw new Error('Name required');
      target.name = options.name.trim().slice(0, 100);
      break;
    }
    case 'autoLayout': {
      const depth = new Map<string, number>();
      const visit = (id: string, seen: Set<string>): number => {
        if (depth.has(id)) return depth.get(id) as number;
        if (seen.has(id)) return 0;
        seen.add(id);
        const incoming = tree.links.filter((l) => l.toNode === id);
        const value = incoming.length
          ? Math.max(...incoming.map((l) => visit(l.fromNode, seen) + 1))
          : 0;
        depth.set(id, value);
        return value;
      };
      const rows = new Map<number, number>();
      for (const item of tree.nodes) {
        const d = visit(item.id, new Set());
        const row = rows.get(d) ?? 0;
        rows.set(d, row + 1);
        item.x = d * 260;
        item.y = row * 180;
      }
      break;
    }
    default:
      break;
  }
  material.nodeTree = normalizeShaderTree(tree, groups, owner);
  return material.nodeTree;
}

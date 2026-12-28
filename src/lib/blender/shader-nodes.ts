import type {
  BlenderMaterial,
  BlenderNodeGroup,
  BlenderShaderLink,
  BlenderShaderNode,
  BlenderShaderNodeTree,
  BlenderSocketType,
  BlenderSocketValue,
  Vec3,
} from './scene-types';
import {
  c,
  SHADER_NODE_CATALOGUE_SHADER,
  type ShaderNodeDef,
  type ShaderSocketDef,
} from './shader-node-catalogue-shader';

import { SHADER_NODE_CATALOGUE_UTILITY } from './shader-node-catalogue-utility';

export type { ShaderNodeDef } from './shader-node-catalogue-shader';

/** Shader node catalogue + graph operators (slice 22, §8).
 * The catalogue is data: every node type declares typed sockets
 * with Blender defaults; evaluation lives in shader-evaluate.ts.
 * Graph edits validate socket existence, type compatibility and
 * acyclicity, and report plain errors. */

export const SHADER_NODE_CATALOGUE: ShaderNodeDef[] = [
  ...SHADER_NODE_CATALOGUE_SHADER,
  ...SHADER_NODE_CATALOGUE_UTILITY,
];

export function shaderNodeDef(type: string): ShaderNodeDef | undefined {
  return SHADER_NODE_CATALOGUE.find((d) => d.type === type);
}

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

export function searchShaderNodes(query: string): ShaderNodeDef[] {
  const q = query.trim().toLowerCase();
  const addable = SHADER_NODE_CATALOGUE.filter(
    (d) => d.type !== 'group' && d.type !== 'groupInput' && d.type !== 'groupOutput',
  );
  if (!q) return addable;
  return addable.filter(
    (d) =>
      d.label.toLowerCase().includes(q) ||
      d.category.toLowerCase().includes(q) ||
      d.type.toLowerCase().includes(q),
  );
}

const clampNum = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

function socketValue(value: unknown, def: ShaderSocketDef): BlenderSocketValue {
  if (def.type === 'float') {
    const ranged = def as ShaderSocketDef & { min?: number; max?: number };
    return clampNum(value, ranged.min ?? -1e6, ranged.max ?? 1e6, (def.default as number) ?? 0);
  }
  const d = (def.default as Vec3) ?? [0, 0, 0];
  if (!Array.isArray(value)) return [...d] as Vec3;
  return [0, 1, 2].map((i) => clampNum(value[i], -1e6, 1e6, d[i] as number)) as Vec3;
}

export function normalizeShaderNode(
  value: unknown,
  index = 0,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNode | null {
  const raw = (value ?? {}) as Partial<BlenderShaderNode>;
  const baseDef = typeof raw.type === 'string' ? shaderNodeDef(raw.type) : undefined;
  if (!baseDef) return null;
  const def =
    shaderNodeDefFor(
      { type: baseDef.type, props: (raw.props ?? {}) as BlenderShaderNode['props'] },
      groups,
      owner,
    ) ?? baseDef;
  const inputs: Record<string, BlenderSocketValue> = {};
  for (const socket of def.inputs) {
    if (socket.type !== 'shader')
      inputs[socket.name] = socketValue(raw.inputs?.[socket.name], socket);
  }
  // A group instance whose data-block is missing keeps its stored
  // input values verbatim, so re-adding the group restores them.
  if (baseDef.type === 'group' && def.inputs.length === 0) {
    for (const [name, stored] of Object.entries(raw.inputs ?? {}).slice(0, 64)) {
      inputs[name.slice(0, 100)] =
        typeof stored === 'number'
          ? clampNum(stored, -1e6, 1e6, 0)
          : socketValue(stored, c(name, [0, 0, 0]));
    }
  }
  const props: Record<string, string | number | boolean> = { ...(def.props ?? {}) };
  for (const [key, val] of Object.entries(raw.props ?? {})) {
    if (typeof val === 'string') props[key] = val.slice(0, 500);
    else if (typeof val === 'number' && Number.isFinite(val)) props[key] = val;
    else if (typeof val === 'boolean') props[key] = val;
  }
  const stops = Array.isArray(raw.stops)
    ? raw.stops
        .slice(0, 32)
        .map((stop) => ({
          position: clampNum(stop?.position, 0, 1, 0),
          color: socketValue(stop?.color, c('stop', [0, 0, 0])) as Vec3,
        }))
        .sort((a, b) => a.position - b.position)
    : undefined;
  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id.slice(0, 100) : `node:${index}`,
    type: baseDef.type,
    name:
      typeof raw.name === 'string' && raw.name.trim() ? raw.name.trim().slice(0, 100) : def.label,
    x: clampNum(raw.x, -10000, 10000, index * 220),
    y: clampNum(raw.y, -10000, 10000, 0),
    ...(raw.muted === true ? { muted: true } : {}),
    inputs,
    props,
    ...(stops && stops.length >= 2 ? { stops } : {}),
  };
}

/** Junk-tolerant tree normalisation: unknown nodes dropped,
 * duplicate ids dropped, links to missing nodes/sockets or with
 * incompatible types dropped, one link per input socket. */
export function normalizeShaderTree(
  value: unknown,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): BlenderShaderNodeTree {
  const raw = (value ?? {}) as Partial<BlenderShaderNodeTree>;
  const nodes: BlenderShaderNode[] = [];
  const seen = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.nodes) ? raw.nodes : []).slice(0, 512).entries()) {
    const node = normalizeShaderNode(item, index, groups, owner);
    if (!node || seen.has(node.id)) continue;
    seen.add(node.id);
    nodes.push(node);
  }
  const links: BlenderShaderLink[] = [];
  const usedInputs = new Set<string>();
  for (const [index, item] of (Array.isArray(raw.links) ? raw.links : [])
    .slice(0, 2048)
    .entries()) {
    const link = item as Partial<BlenderShaderLink>;
    if (
      typeof link.fromNode !== 'string' ||
      typeof link.toNode !== 'string' ||
      typeof link.fromSocket !== 'string' ||
      typeof link.toSocket !== 'string'
    )
      continue;
    const key = `${link.toNode}:${link.toSocket}`;
    if (usedInputs.has(key)) continue;
    const check = validateShaderLink(
      { nodes, links },
      link as BlenderShaderLink,
      true,
      groups,
      owner,
    );
    if (check) continue;
    usedInputs.add(key);
    links.push({
      id: typeof link.id === 'string' && link.id ? link.id.slice(0, 100) : `link:${index}`,
      fromNode: link.fromNode,
      fromSocket: link.fromSocket,
      toNode: link.toNode,
      toSocket: link.toSocket,
    });
  }
  return { nodes, links };
}

export function socketsCompatible(from: BlenderSocketType, to: BlenderSocketType): boolean {
  if (from === 'shader' || to === 'shader') return from === to;
  return true; // float/color/vector convert implicitly, as in Blender
}

/** Returns a plain error message, or null when the link is valid. */
export function validateShaderLink(
  tree: BlenderShaderNodeTree,
  link: Omit<BlenderShaderLink, 'id'>,
  skipCycle = false,
  groups: BlenderNodeGroup[] = [],
  owner?: BlenderNodeGroup,
): string | null {
  const from = tree.nodes.find((n) => n.id === link.fromNode);
  const to = tree.nodes.find((n) => n.id === link.toNode);
  if (!from || !to) return 'Link endpoint node not found';
  if (from.id === to.id) return 'A node cannot link to itself';
  const fromDef = shaderNodeDefFor(from, groups, owner);
  const toDef = shaderNodeDefFor(to, groups, owner);
  // Unresolvable group sockets (missing data-block, or group in/out
  // without owner context) keep the link; expansion drops it.
  if (!fromDef || !toDef) return null;
  if ((from.type === 'groupInput' || from.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  if ((to.type === 'groupInput' || to.type === 'groupOutput') && !owner && groups.length === 0)
    return null;
  const fromSocket = fromDef.outputs.find((s) => s.name === link.fromSocket);
  const toSocket = toDef.inputs.find((s) => s.name === link.toSocket);
  if (!fromSocket) return `Node ${from.name} has no output ${link.fromSocket}`;
  if (!toSocket) return `Node ${to.name} has no input ${link.toSocket}`;
  if (!socketsCompatible(fromSocket.type, toSocket.type))
    return `Cannot link ${fromSocket.type} output to ${toSocket.type} input`;
  if (!skipCycle && reaches(tree, to.id, from.id)) return 'Link would create a cycle';
  return null;
}

function reaches(tree: BlenderShaderNodeTree, start: string, target: string): boolean {
  const queue = [start];
  const seen = new Set<string>();
  while (queue.length) {
    const id = queue.pop() as string;
    if (id === target) return true;
    if (seen.has(id)) continue;
    seen.add(id);
    for (const link of tree.links) if (link.fromNode === id) queue.push(link.toNode);
  }
  return false;
}

let nodeCounter = 0;
export function createShaderNode(type: string, x = 0, y = 0, id?: string): BlenderShaderNode {
  const def = shaderNodeDef(type);
  if (!def) throw new Error(`Unknown shader node type ${type}`);
  nodeCounter += 1;
  const node = normalizeShaderNode(
    { id: id ?? `node:${type}:${Date.now().toString(36)}:${nodeCounter}`, type, x, y },
    nodeCounter,
  ) as BlenderShaderNode;
  if (type === 'colorRamp')
    node.stops = [
      { position: 0, color: [0, 0, 0] },
      { position: 1, color: [1, 1, 1] },
    ];
  return node;
}

/** Default tree for a material: Principled (seeded from the
 * material's Principled values) into Material Output. */
export function defaultShaderTree(material: BlenderMaterial): BlenderShaderNodeTree {
  const p = material.principled;
  const principled = createShaderNode('principled', 0, 0, 'node:principled');
  principled.inputs = {
    ...principled.inputs,
    'Base Color': p.baseColor,
    Metallic: p.metallic,
    Roughness: p.roughness,
    IOR: p.ior,
    Alpha: p.alpha,
    Normal: p.normal,
    Weight: p.weight,
    'Diffuse Roughness': p.diffuseRoughness,
    'Subsurface Weight': p.subsurfaceWeight,
    'Subsurface Radius': p.subsurfaceRadius,
    'Subsurface Scale': p.subsurfaceScale,
    'Specular IOR Level': p.specularIorLevel,
    'Specular Tint': p.specularTint,
    Anisotropic: p.anisotropic,
    'Anisotropic Rotation': p.anisotropicRotation,
    'Transmission Weight': p.transmissionWeight,
    'Coat Weight': p.coatWeight,
    'Coat Roughness': p.coatRoughness,
    'Coat IOR': p.coatIor,
    'Coat Tint': p.coatTint,
    'Sheen Weight': p.sheenWeight,
    'Sheen Roughness': p.sheenRoughness,
    'Sheen Tint': p.sheenTint,
    'Emission Color': p.emissionColor,
    'Emission Strength': p.emissionStrength,
    'Thin Film Thickness': p.thinFilmThickness,
    'Thin Film IOR': p.thinFilmIor,
  };
  const output = createShaderNode('output', 320, 0, 'node:output');
  return {
    nodes: [principled, output],
    links: [
      {
        id: 'link:surface',
        fromNode: principled.id,
        fromSocket: 'BSDF',
        toNode: output.id,
        toSocket: 'Surface',
      },
    ],
  };
}

export type ShaderNodeOperator =
  | 'add'
  | 'remove'
  | 'duplicate'
  | 'toggleMute'
  | 'link'
  | 'unlink'
  | 'setInput'
  | 'setProp'
  | 'setStops'
  | 'move'
  | 'rename'
  | 'autoLayout'
  | 'reset';

export interface ShaderNodeOperatorOptions {
  /** Internal: tree seeded on reset / first edit for world + light
   * holders (materials seed from Principled instead). */
  defaultTree?: BlenderShaderNodeTree | undefined;
  nodeId?: string | undefined;
  nodeType?: string | undefined;
  groupId?: string | undefined;
  x?: number | undefined;
  y?: number | undefined;
  name?: string | undefined;
  socket?: string | undefined;
  value?: BlenderSocketValue | undefined;
  prop?: string | undefined;
  propValue?: string | number | boolean | undefined;
  stops?: Array<{ position: number; color: Vec3 }> | undefined;
  link?: Omit<BlenderShaderLink, 'id'> | undefined;
  linkId?: string | undefined;
}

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
      nodeCounter += 1;
      tree.links.push({ id: `link:${Date.now().toString(36)}:${nodeCounter}`, ...options.link });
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

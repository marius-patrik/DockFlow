import type {
  BlenderGeometryNode,
  BlenderGeometryNodeGroup,
  BlenderGeometrySocketType,
  BlenderGeometrySocketValue,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
} from '../scene-types';
import type {
  FieldContext,
  FieldValue,
  GeometryDomain,
  GeometryValue,
  SocketValue,
} from './part-01';
import {
  cloneGeometry,
  faceContexts,
  geometryFromMesh,
  geometryNodeDefinition,
  instanceContexts,
  isGeometry,
  pointContexts,
} from './part-01';
import type { EvalEnv } from './part-02';
import { realizeGeometry } from './part-02';
import { evaluateNode } from './part-03';

export interface GeometryEvaluation {
  geometry: GeometryValue;
  mesh: BlenderMesh;
  warnings: string[];
  viewer: GeometryValue | null;
  nodeCounts: Array<{
    nodeId: string;
    type: string;
    vertices: number;
    faces: number;
    instances: number;
  }>;
  spreadsheet: {
    point: Array<Record<string, FieldValue>>;
    face: Array<Record<string, FieldValue>>;
    instance: Array<Record<string, FieldValue>>;
    attributeNames: string[];
  };
}

export function spreadsheetOf(g: GeometryValue, cap = 200): GeometryEvaluation['spreadsheet'] {
  const rows = (domain: GeometryDomain, contexts: FieldContext[]) =>
    contexts.slice(0, cap).map((ctx) => {
      const row: Record<string, FieldValue> = {
        index: ctx.index,
        position: ctx.position,
      };
      for (const [name, attr] of Object.entries(g.attributes)) {
        if (attr.domain === domain && !name.startsWith('__')) {
          row[name] = (attr.values[ctx.index] ?? 0) as FieldValue;
        }
      }
      return row;
    });
  return {
    point: rows('point', pointContexts(g)),
    face: rows('face', faceContexts(g)),
    instance: rows('instance', instanceContexts(g)),
    attributeNames: Object.keys(g.attributes).filter((n) => !n.startsWith('__')),
  };
}

export function evaluateGeometryGroup(
  document: BlenderSceneDocument,
  group: BlenderGeometryNodeGroup,
  inputMesh: BlenderMesh,
  options: {
    object?: BlenderObject | null;
    inputs?: Record<string, BlenderGeometrySocketValue>;
    isViewport?: boolean;
    frame?: number;
  } = {},
): GeometryEvaluation {
  const env: EvalEnv = {
    document,
    object: options.object ?? null,
    inputGeometry: geometryFromMesh(inputMesh),
    interfaceInputs: options.inputs ?? {},
    group,
    warnings: [],
    viewer: null,
    isViewport: options.isViewport ?? true,
    frame: options.frame ?? 1,
  };
  const outputs = new Map<string, Record<string, SocketValue>>();
  const nodeCounts: GeometryEvaluation['nodeCounts'] = [];
  const visiting = new Set<string>();

  const evaluate = (node: BlenderGeometryNode): Record<string, SocketValue> => {
    const cached = outputs.get(node.id);
    if (cached) return cached;
    if (visiting.has(node.id)) {
      env.warnings.push(`Cycle detected at node "${node.name}"`);
      return {};
    }
    visiting.add(node.id);
    const definition = geometryNodeDefinition(node.type);
    const inputs: Record<string, SocketValue> = {};
    for (const socket of definition?.inputs ?? []) {
      const link = group.links.find((l) => l.toNode === node.id && l.toSocket === socket.name);
      if (link) {
        const source = group.nodes.find((n) => n.id === link.fromNode);
        if (source) {
          const sourceOutputs = evaluate(source);
          if (link.fromSocket in sourceOutputs)
            inputs[socket.name] = sourceOutputs[link.fromSocket] as SocketValue;
        }
      }
      if (!(socket.name in inputs)) {
        const stored = node.inputs[socket.name] ?? socket.default;
        if (stored !== undefined) inputs[socket.name] = stored as FieldValue;
      }
    }
    // Group Input exposes interface sockets dynamically.
    let result: Record<string, SocketValue>;
    if (node.muted) {
      const geometrySocket = definition?.inputs.find((s) => s.type === 'geometry');
      const passthrough = geometrySocket ? inputs[geometrySocket.name] : undefined;
      result = {};
      for (const socket of definition?.outputs ?? []) {
        result[socket.name] =
          socket.type === 'geometry' && isGeometry(passthrough)
            ? passthrough
            : ((socket.default ?? 0) as FieldValue);
      }
    } else {
      result = evaluateNode(node, inputs, env);
    }
    visiting.delete(node.id);
    outputs.set(node.id, result);
    const firstGeometry = Object.values(result).find(isGeometry);
    nodeCounts.push({
      nodeId: node.id,
      type: node.type,
      vertices: firstGeometry?.mesh.vertices.length ?? 0,
      faces: firstGeometry?.mesh.faces.length ?? 0,
      instances: firstGeometry?.instances.length ?? 0,
    });
    return result;
  };

  const outputNode = group.nodes.find((n) => n.type === 'groupOutput');
  let geometry: GeometryValue;
  if (outputNode) {
    const result = evaluate(outputNode);
    geometry = isGeometry(result.Geometry) ? result.Geometry : cloneGeometry(env.inputGeometry);
  } else {
    env.warnings.push('Geometry node group has no Group Output node');
    geometry = cloneGeometry(env.inputGeometry);
  }
  // Evaluate viewer branches not feeding the output.
  for (const node of group.nodes) if (node.type === 'viewer') evaluate(node);

  const realized = realizeGeometry(geometry, env.warnings);
  return {
    geometry,
    mesh: realized.mesh,
    warnings: [...new Set(env.warnings)],
    viewer: env.viewer,
    nodeCounts,
    spreadsheet: spreadsheetOf(env.viewer ?? geometry),
  };
}

export let idCounter = 0;
export const nextId = (prefix: string) =>
  `${prefix}-${Date.now().toString(36)}-${(idCounter++).toString(36)}`;

export function defaultGeometryNodeGroup(name = 'Geometry Nodes'): BlenderGeometryNodeGroup {
  const input: BlenderGeometryNode = {
    id: 'group-input',
    type: 'groupInput',
    name: 'Group Input',
    x: 0,
    y: 0,
    inputs: {},
    props: {},
  };
  const output: BlenderGeometryNode = {
    id: 'group-output',
    type: 'groupOutput',
    name: 'Group Output',
    x: 320,
    y: 0,
    inputs: {},
    props: {},
  };
  return {
    id: nextId('geo-group'),
    name,
    fakeUser: false,
    interface: {
      inputs: [{ name: 'Geometry', type: 'geometry' }],
      outputs: [{ name: 'Geometry', type: 'geometry' }],
    },
    nodes: [input, output],
    links: [
      {
        id: nextId('link'),
        fromNode: input.id,
        fromSocket: 'Geometry',
        toNode: output.id,
        toSocket: 'Geometry',
      },
    ],
  };
}

export function normalizeGeometryNodeGroups(document: BlenderSceneDocument): void {
  const groups = Array.isArray(document.geometryNodeGroups) ? document.geometryNodeGroups : [];
  const seen = new Set<string>();
  document.geometryNodeGroups = groups
    .filter((g) => g && typeof g.id === 'string' && typeof g.name === 'string')
    .map((g) => {
      let id = g.id;
      while (seen.has(id)) id = nextId('geo-group');
      seen.add(id);
      const nodes = (Array.isArray(g.nodes) ? g.nodes : []).filter(
        (n) => n && typeof n.id === 'string' && geometryNodeDefinition(n.type),
      );
      const nodeIds = new Set(nodes.map((n) => n.id));
      return {
        id,
        name: g.name.slice(0, 200) || 'Geometry Nodes',
        fakeUser: g.fakeUser === true,
        interface: {
          inputs:
            Array.isArray(g.interface?.inputs) && g.interface.inputs.length > 0
              ? g.interface.inputs
              : [{ name: 'Geometry', type: 'geometry' as const }],
          outputs:
            Array.isArray(g.interface?.outputs) && g.interface.outputs.length > 0
              ? g.interface.outputs
              : [{ name: 'Geometry', type: 'geometry' as const }],
        },
        nodes: nodes.map((n) => ({
          ...n,
          name: typeof n.name === 'string' ? n.name.slice(0, 200) : n.type,
          x: Number.isFinite(n.x) ? n.x : 0,
          y: Number.isFinite(n.y) ? n.y : 0,
          inputs: n.inputs && typeof n.inputs === 'object' ? n.inputs : {},
          props: n.props && typeof n.props === 'object' ? n.props : {},
        })),
        links: (Array.isArray(g.links) ? g.links : []).filter(
          (l) => l && nodeIds.has(l.fromNode) && nodeIds.has(l.toNode),
        ),
      };
    });
}

export type GeometryNodeOperator =
  | 'create'
  | 'duplicate'
  | 'rename'
  | 'delete'
  | 'toggleFakeUser'
  | 'purgeUnused'
  | 'addNode'
  | 'removeNode'
  | 'duplicateNode'
  | 'toggleMute'
  | 'link'
  | 'unlink'
  | 'setInput'
  | 'setProp'
  | 'moveNode'
  | 'autoLayout'
  | 'addInterfaceSocket'
  | 'removeInterfaceSocket'
  | 'renameInterfaceSocket';

export interface GeometryNodeOperatorOptions {
  groupId?: string;
  name?: string;
  nodeId?: string;
  nodeType?: string;
  x?: number;
  y?: number;
  socket?: string;
  value?: BlenderGeometrySocketValue;
  prop?: string;
  propValue?: string | number | boolean;
  link?: { fromNode: string; fromSocket: string; toNode: string; toSocket: string };
  linkId?: string;
  socketType?: BlenderGeometrySocketType;
  direction?: 'inputs' | 'outputs';
}

export function applyGeometryNodeOperator(
  document: BlenderSceneDocument,
  operator: GeometryNodeOperator,
  options: GeometryNodeOperatorOptions = {},
): { group: BlenderGeometryNodeGroup | null } {
  normalizeGeometryNodeGroups(document);
  const groups = document.geometryNodeGroups as BlenderGeometryNodeGroup[];
  const uniqueName = (base: string) => {
    let name = base;
    let i = 1;
    while (groups.some((g) => g.name === name)) name = `${base}.${String(i++).padStart(3, '0')}`;
    return name;
  };
  const requireGroup = (): BlenderGeometryNodeGroup => {
    const group = groups.find((g) => g.id === options.groupId) ?? groups[0];
    if (!group) throw new Error('Geometry node group not found');
    return group;
  };

  switch (operator) {
    case 'create': {
      const group = defaultGeometryNodeGroup(uniqueName(options.name?.trim() || 'Geometry Nodes'));
      groups.push(group);
      return { group };
    }
    case 'duplicate': {
      const source = requireGroup();
      const copy: BlenderGeometryNodeGroup = JSON.parse(
        JSON.stringify(source),
      ) as BlenderGeometryNodeGroup;
      copy.id = nextId('geo-group');
      copy.name = uniqueName(`${source.name} Copy`);
      groups.push(copy);
      return { group: copy };
    }
    case 'rename': {
      const group = requireGroup();
      if (options.name?.trim()) group.name = uniqueName(options.name.trim());
      return { group };
    }
    case 'delete': {
      const group = requireGroup();
      const inUse = document.objects.some((o) =>
        o.modifiers?.some((m) => m.type === 'geometryNodes' && m.groupId === group.id),
      );
      if (inUse) throw new Error('Geometry node group is used by a modifier');
      document.geometryNodeGroups = groups.filter((g) => g.id !== group.id);
      return { group: null };
    }
    case 'toggleFakeUser': {
      const group = requireGroup();
      group.fakeUser = !group.fakeUser;
      return { group };
    }
    case 'purgeUnused': {
      const used = new Set(
        document.objects.flatMap((o) =>
          (o.modifiers ?? []).flatMap((m) =>
            m.type === 'geometryNodes' && m.groupId ? [m.groupId] : [],
          ),
        ),
      );
      document.geometryNodeGroups = groups.filter((g) => g.fakeUser || used.has(g.id));
      return { group: document.geometryNodeGroups[0] ?? null };
    }
    case 'addInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const name = options.name?.trim() || 'Value';
      if (group.interface[direction].some((s) => s.name === name))
        throw new Error(`Socket "${name}" already exists`);
      group.interface[direction].push({
        name,
        type: options.socketType ?? 'float',
        ...(options.value !== undefined ? { default: options.value } : {}),
      });
      return { group };
    }
    case 'removeInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      group.interface[direction] = group.interface[direction].filter(
        (s) => s.name !== options.name,
      );
      return { group };
    }
    case 'renameInterfaceSocket': {
      const group = requireGroup();
      const direction = options.direction ?? 'inputs';
      const socket = group.interface[direction].find((s) => s.name === options.socket);
      if (!socket || !options.name?.trim()) throw new Error('Interface socket not found');
      socket.name = options.name.trim();
      return { group };
    }
    default: {
      const group = requireGroup();
      applyTreeOperator(group, operator, options);
      return { group };
    }
  }
}

export function applyTreeOperator(
  group: BlenderGeometryNodeGroup,
  operator: GeometryNodeOperator,
  options: GeometryNodeOperatorOptions,
): void {
  switch (operator) {
    case 'addNode': {
      const definition = geometryNodeDefinition(options.nodeType ?? '');
      if (!definition) throw new Error(`Unknown geometry node type "${options.nodeType}"`);
      const node: BlenderGeometryNode = {
        id: nextId('node'),
        type: definition.type,
        name: definition.label,
        x: options.x ?? group.nodes.length * 40,
        y: options.y ?? 0,
        inputs: Object.fromEntries(
          definition.inputs.flatMap((s) => (s.default !== undefined ? [[s.name, s.default]] : [])),
        ),
        props: { ...(definition.props ?? {}) },
      };
      group.nodes.push(node);
      return;
    }
    case 'removeNode': {
      group.nodes = group.nodes.filter((n) => n.id !== options.nodeId);
      group.links = group.links.filter(
        (l) => l.fromNode !== options.nodeId && l.toNode !== options.nodeId,
      );
      return;
    }
    case 'duplicateNode': {
      const source = group.nodes.find((n) => n.id === options.nodeId);
      if (!source) throw new Error('Node not found');
      const copy: BlenderGeometryNode = JSON.parse(JSON.stringify(source)) as BlenderGeometryNode;
      copy.id = nextId('node');
      copy.x += 40;
      copy.y += 40;
      group.nodes.push(copy);
      return;
    }
    case 'toggleMute': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (node) node.muted = !node.muted;
      return;
    }
    case 'link': {
      if (!options.link) throw new Error('Link required');
      const { fromNode, fromSocket, toNode, toSocket } = options.link;
      const source = group.nodes.find((n) => n.id === fromNode);
      const target = group.nodes.find((n) => n.id === toNode);
      if (!source || !target) throw new Error('Link node not found');
      const outType =
        geometryNodeDefinition(source.type)?.outputs.find((s) => s.name === fromSocket)?.type ??
        group.interface.inputs.find((s) => s.name === fromSocket)?.type;
      const inType =
        geometryNodeDefinition(target.type)?.inputs.find((s) => s.name === toSocket)?.type ??
        group.interface.outputs.find((s) => s.name === toSocket)?.type;
      if (!outType || !inType) throw new Error('Link socket not found');
      const compatible =
        outType === inType ||
        (outType !== 'geometry' &&
          inType !== 'geometry' &&
          outType !== 'string' &&
          inType !== 'string' &&
          outType !== 'object' &&
          inType !== 'object' &&
          outType !== 'material' &&
          inType !== 'material');
      if (!compatible) throw new Error(`Cannot link ${outType} to ${inType}`);
      group.links = group.links.filter((l) => !(l.toNode === toNode && l.toSocket === toSocket));
      group.links.push({ id: nextId('link'), fromNode, fromSocket, toNode, toSocket });
      return;
    }
    case 'unlink': {
      group.links = group.links.filter((l) => l.id !== options.linkId);
      return;
    }
    case 'setInput': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (!node || !options.socket || options.value === undefined)
        throw new Error('Node input required');
      node.inputs[options.socket] = options.value;
      return;
    }
    case 'setProp': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (!node || !options.prop || options.propValue === undefined)
        throw new Error('Node property required');
      node.props[options.prop] = options.propValue;
      return;
    }
    case 'moveNode': {
      const node = group.nodes.find((n) => n.id === options.nodeId);
      if (node) {
        if (options.x !== undefined) node.x = options.x;
        if (options.y !== undefined) node.y = options.y;
      }
      return;
    }
    case 'autoLayout': {
      const depth = new Map<string, number>();
      const compute = (id: string, seen: Set<string>): number => {
        if (depth.has(id)) return depth.get(id) as number;
        if (seen.has(id)) return 0;
        seen.add(id);
        const incoming = group.links.filter((l) => l.toNode === id);
        const d =
          incoming.length === 0
            ? 0
            : Math.max(...incoming.map((l) => compute(l.fromNode, seen))) + 1;
        depth.set(id, d);
        return d;
      };
      const rows = new Map<number, number>();
      for (const node of group.nodes) {
        const d = compute(node.id, new Set());
        const row = rows.get(d) ?? 0;
        rows.set(d, row + 1);
        node.x = d * 240;
        node.y = row * 160;
      }
      return;
    }
    default:
      throw new Error(`Unsupported operator ${operator}`);
  }
}

export function geometryNodeGroupUsers(document: BlenderSceneDocument, groupId: string): number {
  return document.objects.reduce(
    (count, o) =>
      count +
      (o.modifiers?.filter((m) => m.type === 'geometryNodes' && m.groupId === groupId).length ?? 0),
    0,
  );
}

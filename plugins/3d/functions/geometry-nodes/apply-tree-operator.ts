import type { BlenderGeometryNode, BlenderGeometryNodeGroup } from '../scene-types';
import type { GeometryNodeOperator, GeometryNodeOperatorOptions } from './geometry-evaluation';
import { geometryNodeDefinition } from './geometry-node-definition';
import { nextId } from './next-id';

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

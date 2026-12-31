import type {
  BlenderGeometryNode,
  BlenderGeometryNodeGroup,
  BlenderGeometrySocketValue,
  BlenderMesh,
  BlenderObject,
  BlenderSceneDocument,
} from '../scene-types';
import { cloneGeometry } from './clone-geometry';
import type { EvalEnv } from './eval-env';
import { evaluateNode } from './evaluate-node';
import type { GeometryEvaluation } from './geometry-evaluation';
import { geometryFromMesh } from './geometry-from-mesh';
import type { FieldValue, GeometryValue, SocketValue } from './geometry-node-catalogue';
import { geometryNodeDefinition } from './geometry-node-definition';
import { isGeometry } from './is-geometry';
import { realizeGeometry } from './realize-geometry';
import { spreadsheetOf } from './spreadsheet-of';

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

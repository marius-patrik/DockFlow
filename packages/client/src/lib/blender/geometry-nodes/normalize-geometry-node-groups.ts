import type { BlenderSceneDocument } from '../scene-types';
import { geometryNodeDefinition } from './geometry-node-definition';
import { nextId } from './next-id';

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

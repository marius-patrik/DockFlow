import { primitiveMesh } from '../primitive-mesh';
import type { Vec3 } from '../scene-types';
import { circleMesh } from './circle-mesh';
import { geometryFromMesh } from './geometry-from-mesh';
import type { SocketValue } from './geometry-node-catalogue';
import { MAX_INSTANCES } from './geometry-node-catalogue';
import { gridMesh } from './grid-mesh';
import { transformMesh } from './transform-mesh';

/** Socket accessors `evaluateNode` binds to the node's inputs. */
export interface PrimitiveNodeInputs {
  scalar: (name: string, fallback?: number) => number;
  vector: (name: string, fallback?: Vec3) => Vec3;
}

/**
 * Primitive-generating geometry nodes (cube/grid/sphere/cylinder/cone/
 * circle/points), extracted from `evaluateNode` (part-03) so that file
 * stays under the 800-line ratchet. Returns null for non-primitive
 * node types; the caller falls through to its main switch.
 */
export function evaluatePrimitiveNode(
  type: string,
  { scalar, vector }: PrimitiveNodeInputs,
): Record<string, SocketValue> | null {
  switch (type) {
    case 'cube': {
      const size = vector('Size', [1, 1, 1]);
      return {
        Mesh: geometryFromMesh(transformMesh(primitiveMesh('cube'), [0, 0, 0], [0, 0, 0], size)),
      };
    }
    case 'grid':
      return {
        Mesh: geometryFromMesh(
          gridMesh(vector('Size', [1, 1, 1]), scalar('Vertices X', 3), scalar('Vertices Y', 3)),
        ),
      };
    case 'uvSphere': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('sphere'), [0, 0, 0], [0, 0, 0], [r, r, r]),
        ),
      };
    }
    case 'cylinder': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(
            primitiveMesh('cylinder'),
            [0, 0, 0],
            [0, 0, 0],
            [r, scalar('Depth', 1), r],
          ),
        ),
      };
    }
    case 'cone': {
      const r = scalar('Radius', 0.5) * 2;
      return {
        Mesh: geometryFromMesh(
          transformMesh(primitiveMesh('cone'), [0, 0, 0], [0, 0, 0], [r, scalar('Depth', 1), r]),
        ),
      };
    }
    case 'circle':
      return { Mesh: geometryFromMesh(circleMesh(scalar('Vertices', 32), scalar('Radius', 0.5))) };
    case 'points': {
      const count = Math.max(0, Math.min(MAX_INSTANCES, Math.floor(scalar('Count', 10))));
      const spacing = vector('Spacing', [0.5, 0, 0]);
      const vertices: Vec3[] = Array.from({ length: count }, (_, i) => [
        spacing[0] * i,
        spacing[1] * i,
        spacing[2] * i,
      ]);
      const g = geometryFromMesh({ vertices, faces: [] });
      g.attributes.id = { domain: 'point', type: 'int', values: vertices.map((_, i) => i) };
      return { Points: g };
    }
    default:
      return null;
  }
}

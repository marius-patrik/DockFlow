import type { CadAxis, CadFormOperation } from '../../cad-types';
import { add } from './add';
import { applyEdit } from './apply-edit';
import { boundaryLoop } from './boundary-loop';
import { centroid } from './centroid';
import { clampInt } from './clamp-int';
import { edgeKey } from './edge-key';
import { finite } from './finite';
import {
  FORM_SYMMETRY_PLANES,
  type FormNet,
  type FormState,
  type FormSymmetryPlane,
  type Vec3,
} from './form-types';
import { length } from './length';
import { mirrorPoint } from './mirror-point';
import { rotate } from './rotate';
import { scale } from './scale';
import { splitFaceAtEdge } from './split-face-at-edge';
import { sub } from './sub';
import { subdivideFormNet } from './subdivide-form-net';
import { subdivideSelected } from './subdivide-selected';
import { vec } from './vec';
import { weldVertices } from './weld-vertices';

/** Replay form operations in order (edit-form session). */
export function applyFormOperations(
  input: FormNet,
  operations: CadFormOperation[],
): { net: FormNet; state: FormState; warnings: string[] } {
  let net: FormNet = {
    vertices: input.vertices.map((p) => [...p] as Vec3),
    faces: input.faces.map((f) => [...f]),
    creases: [...input.creases],
  };
  const state: FormState = { symmetry: null, thicken: null, convert: null };
  const warnings: string[] = [];
  for (const op of operations ?? []) {
    switch (op?.op) {
      case 'edit':
        applyEdit(net, op, state, warnings);
        break;
      case 'insertEdge': {
        const [a, b] = op.edge ?? [];
        if (a === undefined || b === undefined || !net.vertices[a] || !net.vertices[b]) {
          warnings.push('insertEdge needs two valid vertices');
          break;
        }
        const mid = net.vertices.length;
        net.vertices.push(scale(add(net.vertices[a] as Vec3, net.vertices[b] as Vec3), 0.5));
        splitFaceAtEdge(net, a, b, mid);
        break;
      }
      case 'insertPoint': {
        const face = net.faces[op.face];
        if (!face) {
          warnings.push('insertPoint needs a valid face');
          break;
        }
        const u = Math.max(0, Math.min(1, finite(op.u, 0.5)));
        const v = Math.max(0, Math.min(1, finite(op.v, 0.5)));
        const corners = face.map((i) => net.vertices[i] as Vec3);
        const point =
          corners.length === 4
            ? add(
                add(
                  scale(corners[0] as Vec3, (1 - u) * (1 - v)),
                  scale(corners[1] as Vec3, u * (1 - v)),
                ),
                add(scale(corners[2] as Vec3, u * v), scale(corners[3] as Vec3, (1 - u) * v)),
              )
            : centroid(corners);
        const id = net.vertices.length;
        net.vertices.push(point);
        net.faces.splice(
          op.face,
          1,
          ...face.map((vertex, i) => [vertex, face[(i + 1) % face.length] as number, id]),
        );
        break;
      }
      case 'subdivide':
        net =
          op.faces && op.faces.length > 0
            ? subdivideSelected(net, op.faces)
            : subdivideFormNet(net);
        break;
      case 'bridge': {
        const a = (op.a ?? []).filter((i) => net.vertices[i]);
        const b = (op.b ?? []).filter((i) => net.vertices[i]);
        if (a.length < 2 || a.length !== b.length) {
          warnings.push('bridge needs two equal-length vertex loops');
          break;
        }
        for (let i = 0; i < a.length; i++) {
          const next = (i + 1) % a.length;
          net.faces.push([a[i] as number, a[next] as number, b[next] as number, b[i] as number]);
        }
        break;
      }
      case 'fillHole': {
        const loop = op.loop && op.loop.length >= 3 ? op.loop : boundaryLoop(net);
        if (loop.length < 3) {
          warnings.push('fillHole found no boundary loop');
          break;
        }
        const centre = net.vertices.length;
        net.vertices.push(centroid(loop.map((i) => net.vertices[i] as Vec3)));
        for (let i = 0; i < loop.length; i++) {
          net.faces.push([loop[(i + 1) % loop.length] as number, loop[i] as number, centre]);
        }
        break;
      }
      case 'crease': {
        const creases = new Set(net.creases);
        for (const [a, b] of op.edges ?? []) {
          if (op.creased === false) creases.delete(edgeKey(a, b));
          else creases.add(edgeKey(a, b));
        }
        net.creases = [...creases];
        break;
      }
      case 'weld':
        weldVertices(net, [op.vertices ?? []]);
        break;
      case 'mergeEdges': {
        const [a0, a1] = op.a ?? [];
        const [b0, b1] = op.b ?? [];
        if ([a0, a1, b0, b1].some((i) => i === undefined || !net.vertices[i])) {
          warnings.push('mergeEdges needs two valid edges');
          break;
        }
        const direct =
          length(sub(net.vertices[a0 as number] as Vec3, net.vertices[b0 as number] as Vec3)) +
          length(sub(net.vertices[a1 as number] as Vec3, net.vertices[b1 as number] as Vec3));
        const crossed =
          length(sub(net.vertices[a0 as number] as Vec3, net.vertices[b1 as number] as Vec3)) +
          length(sub(net.vertices[a1 as number] as Vec3, net.vertices[b0 as number] as Vec3));
        weldVertices(
          net,
          direct <= crossed
            ? [
                [a0 as number, b0 as number],
                [a1 as number, b1 as number],
              ]
            : [
                [a0 as number, b1 as number],
                [a1 as number, b0 as number],
              ],
        );
        break;
      }
      case 'symmetry': {
        if (op.clear) {
          state.symmetry = null;
          break;
        }
        const plane = FORM_SYMMETRY_PLANES.includes(op.plane as FormSymmetryPlane)
          ? (op.plane as FormSymmetryPlane)
          : 'YZ';
        state.symmetry = { plane, offset: finite(op.offset, 0) };
        // Snap counterpart pairs onto exact mirror positions.
        const snapshot = net.vertices.map((p) => [...p] as Vec3);
        net.vertices = snapshot.map((p) => {
          const mirrored = mirrorPoint(p, state.symmetry as NonNullable<FormState['symmetry']>);
          let best = Number.POSITIVE_INFINITY;
          for (const q of snapshot) best = Math.min(best, length(sub(q, mirrored)));
          return best < 1e-6 ? p : scale(add(p, mirrored), 0.5);
        });
        break;
      }
      case 'circularSymmetry': {
        const count = clampInt(op.count, 2, 2, 64);
        const axis: CadAxis = op.axis === 'x' || op.axis === 'y' ? op.axis : 'z';
        const pivot = centroid(net.vertices);
        const baseVertices = net.vertices.length;
        const baseFaces = net.faces.map((f) => [...f]);
        for (let copy = 1; copy < count; copy++) {
          const angle = (360 / count) * copy;
          for (const p of net.vertices.slice(0, baseVertices)) {
            net.vertices.push(rotate(p, axis, angle, pivot));
          }
          for (const face of baseFaces) {
            net.faces.push(face.map((i) => i + copy * baseVertices));
          }
        }
        break;
      }
      case 'thicken': {
        const thickness = finite(op.thickness, 0);
        if (thickness <= 0) warnings.push('thicken needs a positive wall thickness');
        state.thicken = {
          thickness: Math.max(0, thickness),
          direction:
            op.direction === 'inside' || op.direction === 'both' ? op.direction : 'outside',
        };
        break;
      }
      case 'pull': {
        const reference = (op.referencePoints ?? []).map((p) => vec(p, [0, 0, 0]));
        if (reference.length === 0) {
          warnings.push('pull needs reference points');
          break;
        }
        const strength = Math.max(0, Math.min(1, finite(op.strength, 1)));
        net.vertices = net.vertices.map((p) => {
          let nearest = reference[0] as Vec3;
          let best = Number.POSITIVE_INFINITY;
          for (const q of reference) {
            const d = length(sub(q, p));
            if (d < best) {
              best = d;
              nearest = q;
            }
          }
          return add(p, scale(sub(nearest, p), strength));
        });
        break;
      }
      case 'convert':
        state.convert = op.target === 'surface' ? 'surface' : 'solid';
        break;
      default:
        warnings.push(`unknown form operation: ${String((op as { op?: unknown })?.op)}`);
    }
  }
  return { net, state, warnings };
}

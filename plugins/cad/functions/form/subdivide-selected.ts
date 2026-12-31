import { add } from './add';
import { centroid } from './centroid';
import { edgeKey } from './edge-key';
import type { FormNet, Vec3 } from './form-types';
import { scale } from './scale';
import { subdivideFormNet } from './subdivide-form-net';

export function subdivideSelected(net: FormNet, faces: number[]): FormNet {
  const selected = new Set(faces.filter((f) => net.faces[f]));
  if (selected.size === 0) return subdivideFormNet(net);
  const vertices = [...net.vertices];
  const midpoint = new Map<string, number>();
  const midId = (a: number, b: number): number => {
    const key = edgeKey(a, b);
    const existing = midpoint.get(key);
    if (existing !== undefined) return existing;
    const id = vertices.length;
    vertices.push(scale(add(net.vertices[a] as Vec3, net.vertices[b] as Vec3), 0.5));
    midpoint.set(key, id);
    return id;
  };
  const out: number[][] = [];
  net.faces.forEach((face, faceIndex) => {
    if (!selected.has(faceIndex)) {
      out.push(face);
      return;
    }
    const centre = vertices.length;
    vertices.push(centroid(face.map((i) => net.vertices[i] as Vec3)));
    for (let i = 0; i < face.length; i++) {
      const current = face[i] as number;
      const next = face[(i + 1) % face.length] as number;
      const prev = face[(i - 1 + face.length) % face.length] as number;
      out.push([current, midId(current, next), centre, midId(prev, current)]);
    }
  });
  return { vertices, faces: out, creases: net.creases };
}

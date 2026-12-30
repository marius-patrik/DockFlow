import { faceNormal } from '../face-normal';
import type { BlenderMesh, Vec2, Vec3 } from '../scene-types';
import { cross3 } from './cross3';
import { dot3 } from './dot3';
import { normalize3 } from './normalize3';
import { sub3 } from './sub3';

/** Place one face rigidly in 2D (shape preserved exactly). */
export function flattenFace(mesh: BlenderMesh, face: number[]): Map<number, Vec2> {
  const points = face.map((v) => mesh.vertices[v] as Vec3);
  const origin = points[0] as Vec3;
  const xAxis = normalize3(sub3(points[1] as Vec3, origin));
  const normal = faceNormal(mesh, face);
  const yAxis = cross3(normal, xAxis);
  const placed = new Map<number, Vec2>();
  face.forEach((vertex, corner) => {
    const rel = sub3(points[corner] as Vec3, origin);
    placed.set(vertex, [dot3(rel, xAxis), dot3(rel, yAxis)]);
  });
  return placed;
}

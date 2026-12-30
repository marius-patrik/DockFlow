import * as Three from 'three';
import { faceNormal } from '../../functions/mesh-operators';
import { weightToColor } from '../../functions/paint';
import type { BlenderMesh, Vec3 } from '../../functions/scene-types/part-01';

import { FACE_SET_TINTS } from './BlenderViewportMesh';

function sculptVertexColor(
  mesh: BlenderMesh,
  vertex: number,
  faceIndex: number,
  weightGroup?: string | null,
): Vec3 {
  if (weightGroup) {
    const group = mesh.paint?.vertexGroups.find((g) => g.name === weightGroup);
    return weightToColor(group?.weights[vertex] ?? 0);
  }
  const data = mesh.sculpt;
  if (!data) return [1, 1, 1];
  const paint = data.colors[vertex] ?? [1, 1, 1];
  const mask = data.mask[vertex] ?? 0;
  const tint = FACE_SET_TINTS[(data.faceSets[faceIndex] ?? 0) % FACE_SET_TINTS.length] as Vec3;
  const shade = 1 - mask * 0.75;
  return [paint[0] * tint[0] * shade, paint[1] * tint[1] * shade, paint[2] * tint[2] * shade];
}

export function meshGeometry(
  mesh: BlenderMesh,
  smooth: boolean,
  weightGroup?: string | null,
): Three.BufferGeometry {
  const positions: number[] = [];
  const normals: number[] = [];
  const colors: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const uvMap = mesh.uv?.maps[mesh.uv.renderIndex] ?? mesh.uv?.maps[mesh.uv.activeIndex];
  const triFace: number[] = [];
  if (smooth) {
    const accumulated = mesh.vertices.map(() => new Three.Vector3());
    mesh.faces.forEach((face) => {
      const n = faceNormal(mesh, face);
      for (const v of face) accumulated[v]?.add(new Three.Vector3(...n));
    });
    mesh.vertices.forEach((v, i) => {
      positions.push(...v);
      const n = (accumulated[i] as Three.Vector3).normalize();
      normals.push(n.x, n.y, n.z);
      colors.push(...sculptVertexColor(mesh, i, 0, weightGroup));
      uvs.push(0, 0);
    });
    // Smooth shading shares vertices: first face corner wins.
    mesh.faces.forEach((face, faceIndex) => {
      face.forEach((v, corner) => {
        const uv = uvMap?.uvs[faceIndex]?.[corner];
        if (uv) {
          uvs[v * 2] = uv[0];
          uvs[v * 2 + 1] = uv[1];
        }
      });
    });
    mesh.faces.forEach((face, faceIndex) => {
      if (mesh.sculpt?.hiddenFaces?.[faceIndex]) return;
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(face[0] as number, face[i] as number, face[i + 1] as number);
        triFace.push(faceIndex);
      }
    });
  } else {
    mesh.faces.forEach((face, faceIndex) => {
      if (mesh.sculpt?.hiddenFaces?.[faceIndex]) return;
      const n = faceNormal(mesh, face);
      const base = positions.length / 3;
      face.forEach((v, corner) => {
        positions.push(...(mesh.vertices[v] as [number, number, number]));
        normals.push(...n);
        colors.push(...sculptVertexColor(mesh, v, faceIndex, weightGroup));
        const uv = uvMap?.uvs[faceIndex]?.[corner] ?? [0, 0];
        uvs.push(uv[0], uv[1]);
      });
      for (let i = 1; i < face.length - 1; i++) {
        indices.push(base, base + i, base + i + 1);
        triFace.push(faceIndex);
      }
    });
  }
  const geometry = new Three.BufferGeometry();
  geometry.setAttribute('position', new Three.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new Three.Float32BufferAttribute(normals, 3));
  if (mesh.sculpt || weightGroup) {
    geometry.setAttribute('color', new Three.Float32BufferAttribute(colors, 3));
  }
  if (uvMap) {
    geometry.setAttribute('uv', new Three.Float32BufferAttribute(uvs, 2));
  }
  // Material groups (slice 21): reorder triangles by slot so each
  // slot is one contiguous draw group; triFace follows the reorder
  // so picking still maps to the original face.
  const slotOfFace = mesh.faceMaterialIndices;
  if (slotOfFace?.length) {
    const order = triFace
      .map((face, tri) => ({ face, tri, slot: slotOfFace[face] ?? 0 }))
      .sort((a, b) => a.slot - b.slot || a.tri - b.tri);
    const sortedIndices: number[] = [];
    const sortedFaces: number[] = [];
    let groupStart = 0;
    let groupSlot = order[0]?.slot ?? 0;
    order.forEach((entry, position) => {
      if (entry.slot !== groupSlot) {
        geometry.addGroup(groupStart * 3, (position - groupStart) * 3, groupSlot);
        groupStart = position;
        groupSlot = entry.slot;
      }
      sortedIndices.push(
        indices[entry.tri * 3] as number,
        indices[entry.tri * 3 + 1] as number,
        indices[entry.tri * 3 + 2] as number,
      );
      sortedFaces.push(entry.face);
    });
    if (order.length) {
      geometry.addGroup(groupStart * 3, (order.length - groupStart) * 3, groupSlot);
    }
    geometry.setIndex(sortedIndices);
    geometry.userData.triFace = sortedFaces;
    return geometry;
  }
  geometry.setIndex(indices);
  geometry.userData.triFace = triFace;
  return geometry;
}

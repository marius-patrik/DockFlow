/** Part 2 of 2 — split from ../view3d.ts; entry re-exports all parts. */
import type { Board } from '../board';
import { meshBounds, type Vec3 } from '../model-mesh';
import type { View3dOptions } from './part-01';
import { buildBoardScene, hexToRgb } from './part-01';

/** glTF 2.0 JSON with embedded buffer (unit cube scaled per node, metres). */
export function exportGltf(board: Board, options: View3dOptions = {}): string {
  const scene = buildBoardScene(board, options);
  // Unit cube centred at origin: 24 verts, 36 indices.
  const faces: Array<[Vec3, Vec3, Vec3, Vec3]> = [];
  const c = 0.5;
  const quads: Vec3[][] = [
    [
      [-c, -c, c],
      [c, -c, c],
      [c, c, c],
      [-c, c, c],
    ],
    [
      [c, -c, -c],
      [-c, -c, -c],
      [-c, c, -c],
      [c, c, -c],
    ],
    [
      [c, -c, c],
      [c, -c, -c],
      [c, c, -c],
      [c, c, c],
    ],
    [
      [-c, -c, -c],
      [-c, -c, c],
      [-c, c, c],
      [-c, c, -c],
    ],
    [
      [-c, c, c],
      [c, c, c],
      [c, c, -c],
      [-c, c, -c],
    ],
    [
      [-c, -c, -c],
      [c, -c, -c],
      [c, -c, c],
      [-c, -c, c],
    ],
  ];
  for (const q of quads) faces.push(q as [Vec3, Vec3, Vec3, Vec3]);
  const positions: number[] = [];
  const indices: number[] = [];
  faces.forEach((quad, f) => {
    for (const v of quad) positions.push(...v);
    const base = f * 4;
    indices.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const posBytes = new Float32Array(positions);
  const idxBytes = new Uint16Array(indices);
  // Model/enclosure meshes get their own geometry appended to the buffer.
  const meshBoxes = scene.boxes.filter((box) => box.mesh);
  const chunks: Uint8Array[] = [new Uint8Array(posBytes.buffer), new Uint8Array(idxBytes.buffer)];
  const accessors: unknown[] = [
    {
      bufferView: 0,
      componentType: 5126,
      count: 24,
      type: 'VEC3',
      min: [-0.5, -0.5, -0.5],
      max: [0.5, 0.5, 0.5],
    },
    { bufferView: 1, componentType: 5123, count: 36, type: 'SCALAR' },
  ];
  const bufferViews: unknown[] = [
    { buffer: 0, byteOffset: 0, byteLength: posBytes.byteLength },
    { buffer: 0, byteOffset: posBytes.byteLength, byteLength: idxBytes.byteLength },
  ];
  let byteOffset = posBytes.byteLength + idxBytes.byteLength;
  const meshGeometry = new Map<string, { position: number; indices: number }>();
  for (const box of meshBoxes) {
    const mesh = box.mesh!;
    const meshPositions = new Float32Array(mesh.vertices.length * 3);
    mesh.vertices.forEach((v, i) => {
      meshPositions[i * 3] = v[0] / 1000;
      meshPositions[i * 3 + 1] = v[2] / 1000;
      meshPositions[i * 3 + 2] = -v[1] / 1000;
    });
    const flat = mesh.faces.flatMap((face) => [face[0], face[2], face[1]]);
    const wide = mesh.vertices.length > 65535;
    const meshIndices = wide ? new Uint32Array(flat) : new Uint16Array(flat);
    const bounds = meshBounds([mesh])!;
    const positionAccessor = accessors.length;
    bufferViews.push({
      buffer: 0,
      byteOffset,
      byteLength: meshPositions.byteLength,
    });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: 5126,
      count: mesh.vertices.length,
      type: 'VEC3',
      min: [bounds.min[0] / 1000, bounds.min[2] / 1000, -bounds.max[1] / 1000],
      max: [bounds.max[0] / 1000, bounds.max[2] / 1000, -bounds.min[1] / 1000],
    });
    byteOffset += meshPositions.byteLength;
    chunks.push(new Uint8Array(meshPositions.buffer));
    const indexAccessor = accessors.length;
    bufferViews.push({ buffer: 0, byteOffset, byteLength: meshIndices.byteLength });
    accessors.push({
      bufferView: bufferViews.length - 1,
      componentType: wide ? 5125 : 5123,
      count: flat.length,
      type: 'SCALAR',
    });
    byteOffset += meshIndices.byteLength;
    chunks.push(new Uint8Array(meshIndices.buffer));
    meshGeometry.set(box.id, { position: positionAccessor, indices: indexAccessor });
  }
  const buffer = new Uint8Array(byteOffset);
  let writeAt = 0;
  for (const chunk of chunks) {
    buffer.set(chunk, writeAt);
    writeAt += chunk.byteLength;
  }
  let binary = '';
  for (const byte of buffer) binary += String.fromCharCode(byte);
  const materials = new Map<string, number>();
  const materialList: unknown[] = [];
  const materialFor = (colour: string) => {
    if (!materials.has(colour)) {
      materials.set(colour, materialList.length);
      materialList.push({
        name: colour,
        pbrMetallicRoughness: { baseColorFactor: [...hexToRgb(colour), 1], roughnessFactor: 0.6 },
      });
    }
    return materials.get(colour)!;
  };
  const materialMeshCount = () => materialList.length;
  const boxNodes = scene.boxes.filter((box) => !box.mesh);
  const nodes: unknown[] = boxNodes.map((box) => {
    const a = (box.angle * Math.PI) / 180;
    return {
      name: box.reference ?? box.id,
      mesh: materialFor(box.colour),
      // glTF: metres, y-up. Board x→x, board y→-z, board z→y.
      translation: [box.center[0] / 1000, box.center[2] / 1000, -box.center[1] / 1000],
      rotation: [0, Math.sin(a / 2), 0, Math.cos(a / 2)],
      scale: [box.size[0] / 1000, box.size[2] / 1000, box.size[1] / 1000],
    };
  });
  const meshes: unknown[] = [];
  // Cube meshes are material-indexed; built after materialFor settles.
  const meshNodeStart = nodes.length;
  for (const box of meshBoxes) {
    const geometry = meshGeometry.get(box.id)!;
    nodes.push({
      name: box.reference ?? box.id,
      mesh: -1, // patched below once cube mesh count is known
      _geometry: geometry,
      _material: materialFor(box.colour),
    });
  }
  for (let i = 0; i < materialMeshCount(); i += 1)
    meshes.push({ primitives: [{ attributes: { POSITION: 0 }, indices: 1, material: i }] });
  for (let i = meshNodeStart; i < nodes.length; i += 1) {
    const node = nodes[i] as {
      mesh: number;
      _geometry: { position: number; indices: number };
      _material: number;
    };
    node.mesh = meshes.length;
    meshes.push({
      primitives: [
        {
          attributes: { POSITION: node._geometry.position },
          indices: node._geometry.indices,
          material: node._material,
        },
      ],
    });
    delete (node as Record<string, unknown>)._geometry;
    delete (node as Record<string, unknown>)._material;
  }
  return JSON.stringify({
    asset: { version: '2.0', generator: 'Dockflow PCB 3D' },
    scene: 0,
    scenes: [{ nodes: nodes.map((_, i) => i) }],
    nodes,
    meshes,
    materials: materialList,
    accessors,
    bufferViews,
    buffers: [
      {
        byteLength: buffer.byteLength,
        uri: `data:application/octet-stream;base64,${btoa(binary)}`,
      },
    ],
  });
}

/**
 * VRML97 export in KiCad's convention: millimetres, y-up
 * (board x -> x, board z -> y, board y -> -z). Model/enclosure meshes
 * export as IndexedFaceSet; boxes as Box geometry.
 */
export function exportVrml(board: Board, options: View3dOptions = {}): string {
  const scene = buildBoardScene(board, options);
  const lines = ['#VRML V2.0 utf8', '# Dockflow PCB 3D export (mm, KiCad convention)'];
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  for (const box of scene.boxes) {
    const [r, g, b] = hexToRgb(box.colour);
    const transparency = box.opacity !== undefined ? ` transparency ${f(1 - box.opacity)}` : '';
    const appearance = `appearance Appearance { material Material { diffuseColor ${r.toFixed(3)} ${g.toFixed(3)} ${b.toFixed(3)}${transparency} } }`;
    if (box.mesh) {
      const points = box.mesh.vertices.map((v) => `${f(v[0])} ${f(v[2])} ${f(-v[1])}`).join(' ');
      const index = box.mesh.faces.map((face) => `${face[0]} ${face[2]} ${face[1]} -1`).join(' ');
      lines.push(
        `Shape { ${appearance} geometry IndexedFaceSet { coord Coordinate { point [ ${points} ] } coordIndex [ ${index} ] } } # ${box.reference ?? box.id}`,
      );
      continue;
    }
    const a = (box.angle * Math.PI) / 180;
    lines.push(
      `Transform { translation ${f(box.center[0])} ${f(box.center[2])} ${f(-box.center[1])}` +
        ` rotation 0 1 0 ${a} children [ Shape { ${appearance}` +
        ` geometry Box { size ${f(box.size[0])} ${f(box.size[2])} ${f(box.size[1])} } } ] } # ${box.reference ?? box.id}`,
    );
  }
  return lines.join('\n');
}

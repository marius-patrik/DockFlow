import { exportGltf } from '../src/lib/blender/export-gltf';
import { importGltfObjects, parseGltfJson } from '../src/lib/blender/import-gltf';
import { applyMeshOperator, meshStatistics } from '../src/lib/blender/mesh-operators';
import { primitiveMesh } from '../src/lib/blender/primitive-mesh';
import { defaultSceneDocument } from '../src/lib/blender/scene-types';
import { buildToolRegistry } from '../src/server/mcp/build-tool-registry';
import { appRouter } from '../src/server/trpc';

let failures = 0;
const check = (label: string, ok: boolean) => {
  console.log(`${ok ? 'ok' : 'FAIL'} ${label}`);
  if (!ok) failures++;
};

const document = defaultSceneDocument();
const gltf = exportGltf(document, 'Scene');
const parsed = parseGltfJson(Buffer.from(gltf, 'utf8')) as {
  nodes: Array<{ name: string; mesh?: number }>;
  meshes: unknown[];
};
check('export produces glTF 2.0 nodes', parsed.nodes.length === 3);
check('export cube has mesh', parsed.nodes[0]?.mesh === 0 && parsed.meshes.length === 1);

let counter = 0;
const objects = importGltfObjects(Buffer.from(gltf, 'utf8'), 'asset-1', () => `id-${counter++}`);
check('import lifts nodes', objects.length === 3 && objects[0]?.kind === 'mesh');
check('import keeps asset link', objects[0]?.assetId === 'asset-1');
check('import camera kind', objects[1]?.kind === 'camera');

// GLB container round-trip.
const json = Buffer.from(gltf, 'utf8');
const padded = Buffer.concat([json, Buffer.alloc((4 - (json.length % 4)) % 4, 0x20)]);
const glb = Buffer.alloc(20 + padded.length);
glb.writeUInt32LE(0x46546c67, 0);
glb.writeUInt32LE(2, 4);
glb.writeUInt32LE(glb.length, 8);
glb.writeUInt32LE(padded.length, 12);
glb.writeUInt32LE(0x4e4f534a, 16);
padded.copy(glb, 20);
check('GLB JSON chunk parses', (parseGltfJson(glb).nodes?.length ?? 0) === 3);

// Slice 2 mesh operators, analytic expectations on the unit cube.
const cube = primitiveMesh('cube');
const cubeStats = meshStatistics(cube);
check(
  'cube mesh 8v/6f volume 1',
  cubeStats.vertices === 8 && cubeStats.faces === 6 && Math.abs(cubeStats.volume - 1) < 1e-9,
);
check('cube manifold', cubeStats.nonManifoldEdges === 0 && cubeStats.looseVertices === 0);
const topFace = cube.faces.findIndex((face) =>
  face.every((v) => (cube.vertices[v] as number[])[2] === 0.5),
);
const extruded = applyMeshOperator(cube, {
  type: 'extrudeFaces',
  faceIndices: [topFace],
  distance: 0.5,
});
const extrudedStats = meshStatistics(extruded);
check(
  'extrude region adds cap+walls, volume 1.5',
  extrudedStats.vertices === 12 &&
    extrudedStats.faces === 10 &&
    Math.abs(extrudedStats.volume - 1.5) < 1e-9 &&
    extrudedStats.nonManifoldEdges === 0,
);
const inset = applyMeshOperator(cube, {
  type: 'insetFaces',
  faceIndices: [topFace],
  thickness: 0.1,
});
check(
  'inset adds ring faces',
  meshStatistics(inset).vertices === 12 && meshStatistics(inset).faces === 10,
);
const subdivided = applyMeshOperator(cube, { type: 'subdivide' });
check(
  'subdivide cube 26v/24f',
  meshStatistics(subdivided).vertices === 26 && meshStatistics(subdivided).faces === 24,
);
const poked = applyMeshOperator(cube, { type: 'pokeFaces', faceIndices: [topFace] });
check('poke fans to triangles', meshStatistics(poked).faces === 9);
const triangulated = applyMeshOperator(cube, { type: 'triangulate' });
check('triangulate cube 12 tris', meshStatistics(triangulated).faces === 12);
const flipped = applyMeshOperator(cube, { type: 'flipNormals' });
const recalculated = applyMeshOperator(flipped, { type: 'recalculateNormals' });
check(
  'recalculate normals restores outward volume',
  Math.abs(meshStatistics(recalculated).volume - 1) < 1e-9,
);
const merged = applyMeshOperator(
  { vertices: [...cube.vertices, ...cube.vertices], faces: cube.faces },
  { type: 'mergeByDistance', threshold: 0.001 },
);
check('merge by distance dedupes', meshStatistics(merged).vertices === 8);
const moved = applyMeshOperator(cube, {
  type: 'transformVertices',
  vertexIndices: [6],
  translation: [0, 0, 1],
  proportionalRadius: 2,
  falloff: 'linear',
});
check(
  'proportional transform moves neighbours partially',
  (moved.vertices[6] as number[])[2] === 1.5 &&
    (moved.vertices[7] as number[])[2] > 0.5 &&
    (moved.vertices[7] as number[])[2] < 1.5,
);
const plane = primitiveMesh('plane');
const mirrored = applyMeshOperator(
  {
    vertices: plane.vertices.map((v) => [v[0] + 0.5, v[1], v[2]] as [number, number, number]),
    faces: plane.faces,
  },
  { type: 'mirror', axis: 0 },
);
check(
  'mirror plane doubles faces, seam merged',
  meshStatistics(mirrored).faces === 2 && meshStatistics(mirrored).vertices === 6,
);
const bridged = applyMeshOperator(cube, { type: 'bridgeFaces', faceA: 0, faceB: 1 });
check('bridge opposite faces', meshStatistics(bridged).faces === 8);
const deleted = applyMeshOperator(cube, { type: 'deleteFaces', faceIndices: [topFace] });
check('delete face opens mesh', meshStatistics(deleted).faces === 5);
const smoothed = applyMeshOperator(cube, {
  type: 'smoothVertices',
  factor: 0.5,
  repeat: 1,
});
check('smooth shrinks cube', meshStatistics(smoothed).volume < 1);
// Edited mesh exports through glTF.
const editedDocument = defaultSceneDocument();
const editedCube = editedDocument.objects[0] as (typeof editedDocument.objects)[number];
editedCube.mesh = extruded;
const editedGltf = parseGltfJson(Buffer.from(exportGltf(editedDocument, 'Edited'), 'utf8')) as {
  meshes: unknown[];
};
check('edited mesh exports to glTF', editedGltf.meshes.length === 1);

const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
for (const expected of [
  'dockflow_blender_list',
  'dockflow_blender_create',
  'dockflow_blender_addObject',
  'dockflow_blender_updateObject',
  'dockflow_blender_importGltf',
  'dockflow_blender_exportGltf',
  'dockflow_blender_meshOperator',
  'dockflow_blender_meshStatistics',
]) {
  check(`MCP tool ${expected}`, tools.includes(expected));
}

if (failures > 0) process.exit(1);
console.log('blender smoke: all ok');

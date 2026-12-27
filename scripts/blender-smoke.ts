import { exportGltf } from '../src/lib/blender/export-gltf';
import { importGltfObjects, parseGltfJson } from '../src/lib/blender/import-gltf';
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

const tools = buildToolRegistry(appRouter).map((tool) => tool.name);
for (const expected of [
  'dockflow_blender_list',
  'dockflow_blender_create',
  'dockflow_blender_addObject',
  'dockflow_blender_updateObject',
  'dockflow_blender_importGltf',
  'dockflow_blender_exportGltf',
]) {
  check(`MCP tool ${expected}`, tools.includes(expected));
}

if (failures > 0) process.exit(1);
console.log('blender smoke: all ok');

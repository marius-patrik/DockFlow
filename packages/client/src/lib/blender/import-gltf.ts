import { type BlenderObject, identityTransform, type Vec3 } from './scene-types';

/** Server-side glTF/GLB import: parses the JSON chunk, validates the
 * asset version, and lifts scene nodes into Blender objects. The
 * original file is kept as a scene asset so the viewport renders the
 * real geometry through three's GLTFLoader. */

interface GltfNode {
  name?: string | undefined;
  mesh?: number;
  camera?: number;
  translation?: number[];
  rotation?: number[] | undefined;
  scale?: number[] | undefined;
  children?: number[];
}

function quaternionToEuler([x, y, z, w]: [number, number, number, number]): Vec3 {
  const sinr = 2 * (w * x + y * z);
  const cosr = 1 - 2 * (x * x + y * y);
  const sinp = 2 * (w * y - z * x);
  const siny = 2 * (w * z + x * y);
  const cosy = 1 - 2 * (y * y + z * z);
  return [
    Math.atan2(sinr, cosr),
    Math.abs(sinp) >= 1 ? (Math.sign(sinp) * Math.PI) / 2 : Math.asin(sinp),
    Math.atan2(siny, cosy),
  ];
}

export function parseGltfJson(bytes: Buffer): { nodes?: GltfNode[]; scenes?: unknown[] } {
  let jsonText: string;
  if (bytes.length >= 20 && bytes.readUInt32LE(0) === 0x46546c67) {
    // GLB: header 12 bytes, then JSON chunk (length, type 'JSON').
    const chunkLength = bytes.readUInt32LE(12);
    const chunkType = bytes.readUInt32LE(16);
    if (chunkType !== 0x4e4f534a) throw new Error('GLB first chunk is not JSON');
    jsonText = bytes.subarray(20, 20 + chunkLength).toString('utf8');
  } else {
    jsonText = bytes.toString('utf8');
  }
  const parsed = JSON.parse(jsonText) as {
    asset?: { version?: string | undefined };
    nodes?: GltfNode[];
    scenes?: unknown[];
  };
  if (!parsed.asset?.version?.startsWith('2')) {
    throw new Error(`Unsupported glTF version: ${parsed.asset?.version ?? 'missing'}`);
  }
  return parsed;
}

export function importGltfObjects(
  bytes: Buffer,
  assetId: string,
  makeId: () => string,
): BlenderObject[] {
  const gltf = parseGltfJson(bytes);
  const nodes = gltf.nodes ?? [];
  const ids = nodes.map(() => makeId());
  const parentOf = new Map<number, number>();
  nodes.forEach((node, index) => {
    for (const child of node.children ?? []) parentOf.set(child, index);
  });
  if (nodes.length === 0) {
    return [
      {
        id: makeId(),
        name: 'Imported Mesh',
        kind: 'mesh',
        assetId,
        transform: identityTransform(),
        color: '#8a8f98',
        visible: true,
      },
    ];
  }
  return nodes.map((node, index) => ({
    id: ids[index] as string,
    name: node.name?.trim() || `Node ${index + 1}`,
    kind: node.camera !== undefined ? 'camera' : node.mesh !== undefined ? 'mesh' : 'empty',
    ...(node.mesh !== undefined ? { assetId } : {}),
    parentId: parentOf.has(index) ? ids[parentOf.get(index) as number] : null,
    transform: {
      position: (node.translation ?? [0, 0, 0]) as Vec3,
      rotation: node.rotation
        ? quaternionToEuler(node.rotation as [number, number, number, number])
        : ([0, 0, 0] as Vec3),
      scale: (node.scale ?? [1, 1, 1]) as Vec3,
    },
    color: '#8a8f98',
    visible: true,
  }));
}

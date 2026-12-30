import { parseGltfJson } from './parse-gltf-json';
import { type BlenderObject, identityTransform, type Vec3 } from './scene-types';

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

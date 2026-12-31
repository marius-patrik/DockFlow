import type { GltfNode } from './import-gltf';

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

import { MAX_STORED_TRIANGLES } from './standard-parts';

export function encodeMeshForFeature(positions: number[], indices: number[]) {
  const triangles = Math.min(Math.floor(indices.length / 3), MAX_STORED_TRIANGLES);
  const positionBytes = new Uint8Array(new Float32Array(positions).buffer);
  const indexBytes = new Uint8Array(new Uint32Array(indices.slice(0, triangles * 3)).buffer);
  const encode = (bytes: Uint8Array) => {
    let binary = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(binary);
  };
  return {
    positionsBase64: encode(positionBytes),
    indicesBase64: encode(indexBytes),
    triangles,
    truncated: triangles < Math.floor(indices.length / 3),
  };
}

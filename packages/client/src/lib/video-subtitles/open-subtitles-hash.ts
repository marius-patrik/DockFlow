/**
 * OpenSubtitles movie hash: file size + sum of little-endian uint64
 * words of the first and last 64 KiB, modulo 2^64, hex padded.
 */
export function openSubtitlesHash(sizeBytes: number, head: Uint8Array, tail: Uint8Array): string {
  const mask = (1n << 64n) - 1n;
  let hash = BigInt(Math.trunc(sizeBytes)) & mask;
  const add = (chunk: Uint8Array) => {
    const view = new DataView(chunk.buffer, chunk.byteOffset, chunk.byteLength);
    for (let offset = 0; offset + 8 <= chunk.byteLength; offset += 8)
      hash = (hash + view.getBigUint64(offset, true)) & mask;
  };
  add(head.subarray(0, 65536));
  add(tail.subarray(0, 65536));
  return hash.toString(16).padStart(16, '0');
}

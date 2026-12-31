export function bytesOf(wordsIn: Uint32Array): Uint8Array {
  const out = new Uint8Array(wordsIn.length * 4);
  const view = new DataView(out.buffer);
  for (let i = 0; i < wordsIn.length; i++) view.setUint32(i * 4, wordsIn[i] ?? 0, true);
  return out;
}

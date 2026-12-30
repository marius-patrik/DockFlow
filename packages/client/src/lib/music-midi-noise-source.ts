/** Deterministic per-voice noise (seeded LCG), so renders repeat exactly. */
export function noiseSource(seed: number): () => number {
  let state = (seed * 2654435761) >>> 0 || 1;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x8000_0000 - 1;
  };
}

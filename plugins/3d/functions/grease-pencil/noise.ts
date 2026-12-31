/** Deterministic hash noise in [-1, 1]. */
export const noise = (seed: number, index: number) => {
  const x = Math.sin(seed * 127.1 + index * 311.7) * 43758.5453;
  return (x - Math.floor(x)) * 2 - 1;
};

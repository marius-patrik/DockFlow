export function bassEnergy(bars: ArrayLike<number>): number {
  const count = Math.max(1, Math.floor(bars.length / 6));
  let sum = 0;
  for (let i = 0; i < count; i++) sum += bars[i] ?? 0;
  return sum / count;
}

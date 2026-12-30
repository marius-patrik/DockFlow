const clampByte = (n: unknown) => Math.max(0, Math.min(255, Math.round(Number(n) || 0)));

export function visualDiff(a: number[], b: number[], tolerance = 0) {
  const len = Math.min(a.length, b.length);
  let differing = 0;
  let maxDelta = 0;
  let sum = 0;
  for (let i = 0; i < len; i++) {
    const d = Math.abs(clampByte(a[i]) - clampByte(b[i]));
    if (d > tolerance) differing++;
    maxDelta = Math.max(maxDelta, d);
    sum += d;
  }
  const pixels = Math.floor(len / 4);
  return {
    pixels,
    differingChannels: differing,
    maxDelta,
    meanDelta: len ? sum / len : 0,
    identical: differing === 0 && a.length === b.length,
    sizeMismatch: a.length !== b.length,
  };
}

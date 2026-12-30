/** Normalised cross-correlation in [-1, 1]; 1 is identical. */
export function patchNcc(a: number[], b: number[]): number {
  const n = Math.min(a.length, b.length);
  if (!n) return -1;
  const mean = (v: number[]) => v.slice(0, n).reduce((s, x) => s + x, 0) / n;
  const ma = mean(a);
  const mb = mean(b);
  let numSum = 0;
  let da = 0;
  let db = 0;
  for (let i = 0; i < n; i++) {
    const xa = (a[i] ?? 0) - ma;
    const xb = (b[i] ?? 0) - mb;
    numSum += xa * xb;
    da += xa * xa;
    db += xb * xb;
  }
  if (!da || !db) return ma === mb ? 1 : -1;
  return numSum / Math.sqrt(da * db);
}

export function solveLinear(a: number[][], b: number[]): number[] | null {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i] ?? 0]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++)
      if (Math.abs(m[r]?.[col] ?? 0) > Math.abs(m[pivot]?.[col] ?? 0)) pivot = r;
    if (Math.abs(m[pivot]?.[col] ?? 0) < 1e-12) return null;
    [m[col], m[pivot]] = [m[pivot] as number[], m[col] as number[]];
    const div = m[col]?.[col] ?? 1;
    for (let j = col; j <= n; j++) (m[col] as number[])[j] = (m[col]?.[j] ?? 0) / div;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const factor = m[r]?.[col] ?? 0;
      for (let j = col; j <= n; j++)
        (m[r] as number[])[j] = (m[r]?.[j] ?? 0) - factor * (m[col]?.[j] ?? 0);
    }
  }
  return m.map((row) => row[n] ?? 0);
}

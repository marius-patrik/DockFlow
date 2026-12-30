export function editDistance(a: string, b: string): number {
  if (Math.abs(a.length - b.length) > 2) return 3;
  const rows = Array.from({ length: a.length + 1 }, (_, i) => i);
  for (let j = 1; j <= b.length; j++) {
    let prev = rows[0]!;
    rows[0] = j;
    for (let i = 1; i <= a.length; i++) {
      const next = rows[i] ?? 0;
      rows[i] = Math.min(
        (rows[i] ?? 0) + 1,
        (rows[i - 1] ?? 0) + 1,
        prev + (a[i - 1] === b[j - 1] ? 0 : 1),
      );
      prev = next;
    }
  }
  return rows[a.length] ?? 0;
}

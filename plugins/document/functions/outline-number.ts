/** Chapter/outline numbers for headings: [{level}] -> ["1","1.1",...] */
export function outlineNumber(headings: Array<{ level: number }>, legal = false): string[] {
  const counters = Array(9).fill(0);
  return headings.map(({ level }) => {
    const l = Math.min(8, Math.max(0, Math.round(level) || 0));
    counters[l] += 1;
    for (let i = l + 1; i < 9; i++) counters[i] = 0;
    for (let i = 0; i < l; i++) if (!counters[i]) counters[i] = 1;
    return counters
      .slice(0, l + 1)
      .map((v) => (legal ? String(v).padStart(2, '0') : v))
      .join('.');
  });
}

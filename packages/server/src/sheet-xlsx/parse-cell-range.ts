export function parseCellRange(ref: string) {
  const [start, end] = ref.split(':');
  const parse = (r: string) => {
    const m = /^\$?([A-Z]+)\$?(\d+)$/i.exec(r.trim());
    let col = 0;
    for (const ch of (m?.[1] ?? 'A').toUpperCase()) col = col * 26 + (ch.charCodeAt(0) - 64);
    return { row: Number(m?.[2] ?? 1) - 1, col: col - 1 };
  };
  const a = parse(start ?? '');
  const b = parse(end ?? start ?? '');
  return { startRow: a.row, startColumn: a.col, endRow: b.row, endColumn: b.col };
}

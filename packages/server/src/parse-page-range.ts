/** Extract a page range ("1-3,5") into a new PDF (split). */
export function parsePageRange(range: string, total: number): number[] {
  const pages: number[] = [];
  for (const part of range.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const m = /^(\d+)(?:\s*-\s*(\d+))?$/.exec(trimmed);
    if (!m) throw new Error(`Invalid page range: ${trimmed}`);
    const from = Number(m[1]);
    const to = m[2] ? Number(m[2]) : from;
    if (from < 1 || to > total || to < from) {
      throw new Error(`Page range ${trimmed} out of bounds (1-${total})`);
    }
    for (let page = from; page <= to; page += 1) pages.push(page);
  }
  if (pages.length === 0) throw new Error('Empty page range');
  return pages;
}

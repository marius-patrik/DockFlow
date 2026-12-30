import type { TodoRow } from './capacity-watchdog';

export function parseTodoRows(markdown: string): TodoRow[] {
  const rows: TodoRow[] = [];
  for (const line of markdown.split('\n')) {
    if (!line.startsWith('|')) continue;
    const cells = line
      .split('|')
      .slice(1, -1)
      .map((c) => c.trim());
    const item = /^(\d+)\.\s+(.+)$/.exec(cells[0] ?? '');
    if (!item || cells.length < 6) continue;
    rows.push({
      number: Number(item[1]),
      title: item[2] ?? '',
      priority: cells[1] ?? '',
      active: (cells[2] ?? '').toLowerCase() === 'yes',
      branch: (cells[3] ?? '').replaceAll('`', ''),
      files: (cells[4] ?? '')
        .split(',')
        .map((f) => f.replaceAll('`', '').trim())
        .filter(Boolean),
      status: cells[5] ?? '',
    });
  }
  return rows;
}

import type { PlanRow } from './efficiency';

export function parseTodo(plan: string): PlanRow[] {
  const todo = plan.split(/^## TODO$/m)[1]?.split(/^## BACKLOG$/m)[0] ?? '';
  const rows: PlanRow[] = [];
  for (const line of todo.split('\n')) {
    const cells = line.split('|').map((c) => c.trim());
    if (cells.length < 7) continue;
    const match = cells[1]?.match(/^(\d+)\.\s+(.+)$/);
    if (!match) continue;
    rows.push({
      number: Number(match[1]),
      name: match[2] ?? '',
      priority: cells[2] ?? '',
      active: cells[3] === 'yes',
      branch: cells[4] ?? '—',
      files: cells[5] ?? '',
      status: cells[6] ?? '',
    });
  }
  return rows;
}

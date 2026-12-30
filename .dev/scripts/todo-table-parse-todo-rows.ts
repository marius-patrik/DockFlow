import type { PlanSection, TodoRow } from './todo-table';

export function parseTodoRows(text: string): TodoRow[] {
  const rows: TodoRow[] = [];
  let section: PlanSection = 'TODO';
  text.split('\n').forEach((line, i) => {
    const heading = line.match(/^## (TODO|BACKLOG|DECISIONS)\s*$/);
    if (heading) section = heading[1] as PlanSection;
    const cells = line
      .trim()
      .replace(/^\||\|$/g, '')
      .split('|')
      .map((c) => c.trim());
    if (cells.length === 6 && /^\d+\.\s+/.test(cells[0]!))
      rows.push({ cells, line: i + 1, section });
    else if (cells.length === 8 && /^\d+$/.test(cells[0]!))
      // Legacy: drop Section, merge number into Item, artefacts -> Files.
      rows.push({
        cells: [`${cells[0]}. ${cells[1]}`, cells[3]!, cells[4]!, cells[5]!, cells[6]!, cells[7]!],
        line: i + 1,
        section,
      });
  });
  return rows;
}

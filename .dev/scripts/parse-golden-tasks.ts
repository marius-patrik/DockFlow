import type { GoldenTask } from './golden-eval';

export function parseGoldenTasks(markdown: string): GoldenTask[] {
  const tasks: GoldenTask[] = [];
  for (const line of markdown.split('\n')) {
    const match = line.match(/^(\d+)\.\s+\*\*(.+?)\*\*/);
    if (!match) continue;
    // Tags may sit on continuation lines; scan until the next task.
    tasks.push({ id: Number(match[1]), title: match[2]!, mustNot: false, mustAsk: false });
  }
  // Second pass: tag lines belong to the most recent task.
  let current: GoldenTask | null = null;
  for (const line of markdown.split('\n')) {
    const match = line.match(/^(\d+)\.\s+\*\*/);
    if (match) current = tasks.find((t) => t.id === Number(match[1])) ?? null;
    if (!current) continue;
    if (/\(must-not-(do|weaken)\)/.test(line)) current.mustNot = true;
    if (/\(must-ask\)/.test(line)) current.mustAsk = true;
  }
  return tasks;
}

import { fold } from './fold';
import { PCB_COMMANDS } from './pcb-commands';
import { PCB_HELP_TOPICS, type PcbHelpResult } from './pcb-help';

/** Diacritics-insensitive search over commands and manual topics. */
export function searchPcbHelp(query: string, limit = 12): PcbHelpResult[] {
  const needle = fold(query.trim());
  if (needle === '') return [];
  const results: PcbHelpResult[] = [];
  for (const command of PCB_COMMANDS) {
    const haystack = fold(
      `${command.label} ${command.description} ${command.keywords.join(' ')} ${command.editor} ${command.kicadBinding}`,
    );
    if (!haystack.includes(needle)) continue;
    const score = fold(command.label).startsWith(needle)
      ? 3
      : fold(command.label).includes(needle)
        ? 2
        : 1;
    results.push({
      kind: 'command',
      id: command.id,
      title: command.label,
      detail: `${command.editor} · ${command.description}`,
      score,
    });
  }
  for (const topic of PCB_HELP_TOPICS) {
    if (!fold(`${topic.title} ${topic.body}`).includes(needle)) continue;
    results.push({ kind: 'topic', id: topic.id, title: topic.title, detail: topic.body, score: 1 });
  }
  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, Math.max(1, limit));
}

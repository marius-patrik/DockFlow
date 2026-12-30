import { fold } from './fold';
import { PCB_COMMANDS } from './pcb-commands';
import type { PcbOmnibarEntry, PcbOmnibarIndex } from './pcb-help';

/** Ranked omnibar entries across symbols, footprints, nets, sheets, commands. */
export function searchPcbOmnibar(
  index: PcbOmnibarIndex,
  query: string,
  limit = 18,
): PcbOmnibarEntry[] {
  const needle = fold(query.trim());
  const entries: Array<PcbOmnibarEntry & { score: number }> = [];
  const add = (entry: PcbOmnibarEntry) => {
    if (needle === '') {
      entries.push({ ...entry, score: 0 });
      return;
    }
    const label = fold(entry.label);
    if (!label.includes(needle) && !fold(entry.description).includes(needle)) return;
    entries.push({
      ...entry,
      score: label.startsWith(needle) ? 2 : label.includes(needle) ? 1 : 0,
    });
  };
  for (const symbol of index.symbols) {
    add({
      kind: 'symbol',
      id: `symbol:${symbol.libId}`,
      label: symbol.libId,
      description: symbol.description,
      group: 'Symbols',
    });
  }
  for (const footprint of index.footprints) {
    add({
      kind: 'footprint',
      id: `footprint:${footprint.libId}`,
      label: footprint.libId,
      description: footprint.description,
      group: 'Footprints',
    });
  }
  for (const net of index.nets) {
    add({ kind: 'net', id: `net:${net}`, label: net, description: 'Net', group: 'Nets' });
  }
  for (const sheet of index.sheets) {
    add({
      kind: 'sheet',
      id: `sheet:${sheet}`,
      label: sheet,
      description: 'Sheet',
      group: 'Sheets',
    });
  }
  for (const command of PCB_COMMANDS) {
    add({
      kind: 'command',
      id: `command:${command.id}`,
      label: command.label,
      description: `${command.editor} · ${command.description}`,
      group: 'Commands',
    });
  }
  return entries
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, Math.max(1, limit))
    .map(({ score: _score, ...entry }) => entry);
}

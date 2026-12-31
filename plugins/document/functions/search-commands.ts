import type { TellMeCommand } from './backstage';

/** Tell Me / Search box: substring match over label + keywords, label hits first. */
export function searchCommands(commands: TellMeCommand[], query: string): TellMeCommand[] {
  const needle = query.trim().toLowerCase();
  if (!needle) return commands;
  const labelHits = commands.filter((cmd) => cmd.label.toLowerCase().includes(needle));
  const keywordHits = commands.filter(
    (cmd) => !labelHits.includes(cmd) && cmd.keywords.toLowerCase().includes(needle),
  );
  return [...labelHits, ...keywordHits];
}

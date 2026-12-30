import { CAD_COMMANDS } from './customisation';

export function searchCadCommands(
  query: string,
  limit = 20,
): Array<{ commandId: string; label: string; workspace: string; score: number }> {
  const needle = query.trim().toLowerCase();
  if (!needle) return [];
  const scored = CAD_COMMANDS.map((command) => {
    const label = command.label.toLowerCase();
    const id = command.id.toLowerCase();
    let score = 0;
    if (label === needle || id === needle) score = 100;
    else if (label.startsWith(needle)) score = 80;
    else if (label.includes(needle)) score = 60;
    else if (id.includes(needle)) score = 40;
    else {
      // Subsequence match (omnibar-style).
      let at = 0;
      for (const char of label) if (char === needle[at]) at++;
      if (at === needle.length) score = 20;
    }
    return { commandId: command.id, label: command.label, workspace: command.workspace, score };
  }).filter((entry) => entry.score > 0);
  return scored.sort((a, b) => b.score - a.score || a.label.localeCompare(b.label)).slice(0, limit);
}

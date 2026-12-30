import { contrastRatio } from './contrast-ratio';
import type { PcbTheme, ThemeContrastEntry } from './pcb-themes';

/** Contrast of every foreground role against its canvas background. */
export function themeContrastReport(theme: PcbTheme): ThemeContrastEntry[] {
  const entries: ThemeContrastEntry[] = [];
  for (const [role, colour] of Object.entries(theme.schematic)) {
    if (role === 'background' || role === 'grid') continue;
    const ratio = contrastRatio(colour, theme.schematic.background);
    entries.push({
      surface: 'schematic',
      role,
      colour,
      background: theme.schematic.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  for (const role of ['ratsnest', 'selection', 'text'] as const) {
    const colour = theme.board[role];
    const ratio = contrastRatio(colour, theme.board.background);
    entries.push({
      surface: 'board',
      role,
      colour,
      background: theme.board.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  return entries;
}

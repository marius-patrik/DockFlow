import { contrastRatio } from '@dockflow/plugin-pcb/functions/customisation/contrast-ratio';
import type { ViewportContrastEntry } from './accessibility';

export function viewportContrastCheck(colours: {
  background: string;
  edge: string;
  face: string;
  highlight: string;
  text?: string | undefined;
}): { background: string; entries: ViewportContrastEntry[]; allPass: boolean } {
  const entries = (['edge', 'face', 'highlight', 'text'] as const)
    .filter((role) => role !== 'text' || colours.text)
    .map((role) => {
      const colour = colours[role] as string;
      const ratio = contrastRatio(colour, colours.background);
      return { role, colour, ratio, passes: ratio >= (role === 'text' ? 4.5 : 3) };
    });
  return { background: colours.background, entries, allPass: entries.every((e) => e.passes) };
}

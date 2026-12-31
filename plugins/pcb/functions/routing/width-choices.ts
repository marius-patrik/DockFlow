import type { BoardDesignSetup } from '../board-setup';
import { resolveNetClass } from '../resolve-net-class';

/** Width choices mid-route: net class, predefined sizes, custom value. */
export function widthChoices(
  setup: BoardDesignSetup,
  net: string,
  customMm?: number,
): Array<{ label: string; widthMm: number; source: 'net-class' | 'predefined' | 'custom' }> {
  const netClass = resolveNetClass(setup, net);
  const choices: Array<{
    label: string;
    widthMm: number;
    source: 'net-class' | 'predefined' | 'custom';
  }> = [
    { label: `${netClass.name} class`, widthMm: netClass.trackWidth, source: 'net-class' },
    ...setup.predefinedTrackWidths.map((widthMm) => ({
      label: `${widthMm} mm`,
      widthMm,
      source: 'predefined' as const,
    })),
  ];
  if (customMm && customMm > 0)
    choices.push({ label: `Custom ${customMm} mm`, widthMm: customMm, source: 'custom' });
  return choices;
}

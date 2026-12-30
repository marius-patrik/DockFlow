import type { BoardDesignSetup } from '../board-setup';
import { resolveNetClass } from '../resolve-net-class';
import { widthChoices } from './width-choices';

/**
 * Predefined-size choices for the routing pickers (slice 42): track
 * widths, via sizes and diff-pair dimensions, net-class entry first then
 * the setup's predefined lists, each labelled with its source.
 */
export function predefinedSizeChoices(setup: BoardDesignSetup, net: string) {
  const netClass = resolveNetClass(setup, net);
  return {
    trackWidths: widthChoices(setup, net),
    viaSizes: [
      {
        label: `${netClass.name} class`,
        diameter: netClass.viaDiameter,
        drill: netClass.viaDrill,
        source: 'net-class' as const,
      },
      ...setup.predefinedViaSizes.map((size) => ({
        label: `${size.diameter} / ${size.drill} mm`,
        diameter: size.diameter,
        drill: size.drill,
        source: 'predefined' as const,
      })),
    ],
    diffPairs: [
      {
        label: `${netClass.name} class`,
        width: netClass.diffPairWidth,
        gap: netClass.diffPairGap,
        source: 'net-class' as const,
      },
      ...setup.predefinedDiffPairs.map((pair) => ({
        label: `${pair.width} / ${pair.gap} mm`,
        width: pair.width,
        gap: pair.gap,
        source: 'predefined' as const,
      })),
    ],
  };
}

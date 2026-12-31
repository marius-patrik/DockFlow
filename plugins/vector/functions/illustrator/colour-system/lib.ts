import type { SwatchLibrary } from './colour-system-types';

export const lib = (
  id: string,
  name: string,
  entries: [string, string][],
  kind: 'process' | 'spot' = 'process',
): SwatchLibrary => ({
  id,
  name,
  swatches: entries.map(([swatchName, color]) => ({ name: swatchName, color, kind })),
});

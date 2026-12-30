import type { VectorDocument } from './model';
import { ARTBOARD_PRESETS } from './structure';

export const allArtboardPresets = (doc: VectorDocument) => [
  ...ARTBOARD_PRESETS,
  ...doc.artboardPresets.map(({ name, width, height }) => ({ name, width, height })),
];

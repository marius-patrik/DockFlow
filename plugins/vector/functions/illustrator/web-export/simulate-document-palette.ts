import type { VectorDocument } from '../model';
import { usedColors } from '../used-colors';
import { simulateColourVision } from './simulate-colour-vision';
import type { ColourVisionType } from './web-export-types';

export function simulateDocumentPalette(
  doc: VectorDocument,
  type: ColourVisionType,
): { from: string; to: string }[] {
  return usedColors(doc).map((from) => ({ from, to: simulateColourVision(from, type) }));
}

import type { CadCamTool } from '../../cad-types';
import { clamp } from './clamp';

export function normalizeCamTool(input: CadCamTool): CadCamTool {
  return {
    ...input,
    diameterMm: clamp(input.diameterMm, 0.1, 200),
    flutes: Math.round(clamp(input.flutes, 1, 12)),
    fluteLengthMm: clamp(input.fluteLengthMm, 0.1, 500),
    overallLengthMm: clamp(input.overallLengthMm, 1, 1000),
    holderDiameterMm: clamp(input.holderDiameterMm, 1, 300),
    holderLengthMm: clamp(input.holderLengthMm, 1, 500),
    stickOutMm: clamp(input.stickOutMm, 0.1, 500),
    toolNumber: Math.round(clamp(input.toolNumber, 0, 999)),
  };
}

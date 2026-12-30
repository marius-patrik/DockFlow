import type { CadCamTool } from '../../cad-types';

export function tool(
  id: string,
  name: string,
  kind: CadCamTool['kind'],
  diameterMm: number,
  flutes: number,
  toolNumber: number,
  extra: Partial<CadCamTool> = {},
): CadCamTool {
  return {
    id,
    name,
    kind,
    diameterMm,
    flutes,
    fluteLengthMm: diameterMm * 3,
    overallLengthMm: diameterMm * 8,
    material: 'carbide',
    holderDiameterMm: Math.max(16, diameterMm * 2),
    holderLengthMm: 50,
    stickOutMm: diameterMm * 4,
    toolNumber,
    ...extra,
  };
}

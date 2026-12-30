import type { CadPhysicalMaterial } from '../cad-types';

export const material = (
  id: string,
  name: string,
  category: string,
  density: number,
  yieldStrength: number,
  ultimateStrength: number,
  youngsModulus: number,
  poissonRatio: number,
  thermalConductivity: number,
  thermalExpansion: number,
  appearanceId: string,
  specificHeat?: number | undefined,
): CadPhysicalMaterial => ({
  id,
  name,
  category,
  density,
  yieldStrength,
  ultimateStrength,
  youngsModulus,
  poissonRatio,
  thermalConductivity,
  thermalExpansion,
  appearanceId,
  specificHeat,
});

import type { CadPhysicalMaterial } from '../cad-types';

export function normalizeMaterial(input: CadPhysicalMaterial): CadPhysicalMaterial {
  const positive = (value: number, fallback: number) =>
    Number.isFinite(value) && value > 0 ? value : fallback;
  return {
    ...input,
    density: positive(input.density, 1),
    yieldStrength: Math.max(0, input.yieldStrength || 0),
    ultimateStrength: Math.max(0, input.ultimateStrength || 0),
    youngsModulus: positive(input.youngsModulus, 1),
    poissonRatio: Math.min(0.5, Math.max(0, input.poissonRatio || 0)),
    thermalConductivity: Math.max(0, input.thermalConductivity || 0),
    thermalExpansion: input.thermalExpansion || 0,
  };
}

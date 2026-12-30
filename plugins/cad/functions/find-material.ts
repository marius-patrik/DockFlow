import { allMaterials } from './all-materials';
import type { CadDesign, CadPhysicalMaterial } from './cad-types';

export function findMaterial(
  design: CadDesign,
  materialId: string | undefined,
): CadPhysicalMaterial | null {
  if (!materialId) return null;
  return allMaterials(design).find((entry) => entry.id === materialId) ?? null;
}

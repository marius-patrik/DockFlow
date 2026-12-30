import type { CadDesign, CadPhysicalMaterial } from '../cad-types';
import { PHYSICAL_MATERIAL_LIBRARY } from './materials';

export function allMaterials(design: CadDesign): CadPhysicalMaterial[] {
  return [...PHYSICAL_MATERIAL_LIBRARY, ...(design.customMaterials ?? [])];
}

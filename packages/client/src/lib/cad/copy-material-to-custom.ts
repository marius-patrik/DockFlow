import type { CadDesign, CadPhysicalMaterial } from '../cad-types';
import { findMaterial } from './find-material';

/** Copy a library material into the design as an editable custom. */
export function copyMaterialToCustom(
  design: CadDesign,
  materialId: string,
  newId: string,
  name?: string | undefined,
): CadDesign {
  const source = findMaterial(design, materialId);
  if (!source) throw new Error(`unknown CAD material ${materialId}`);
  const copy: CadPhysicalMaterial = {
    ...source,
    id: newId,
    name: name?.trim() || `${source.name} (custom)`,
    custom: true,
  };
  return {
    ...design,
    customMaterials: [...(design.customMaterials ?? []), copy],
    bodyMaterialId: newId,
  };
}

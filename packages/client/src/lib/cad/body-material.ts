import type { CadDesign, CadPhysicalMaterial } from '../cad-types';
import { findMaterial } from './find-material';

/** Body material: configuration override already applied upstream. */
export function bodyMaterial(design: CadDesign): CadPhysicalMaterial | null {
  return findMaterial(design, design.bodyMaterialId);
}

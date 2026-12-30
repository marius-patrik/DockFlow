import type { CadDesign, CadPhysicalMaterial } from '../cad-types';
import { bodyMaterial } from './body-material';
import { findMaterial } from './find-material';

/** Per-component material override, falling back to the body material. */
export function componentMaterial(
  design: CadDesign,
  instanceId: string | undefined,
): CadPhysicalMaterial | null {
  const overrideId = instanceId ? design.componentMaterialIds?.[instanceId] : undefined;
  return findMaterial(design, overrideId) ?? bodyMaterial(design);
}

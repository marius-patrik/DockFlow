import type { CadDesign } from '../../cad-types';
import { componentMaterial } from '../component-material';
import { findAppearance } from '../find-appearance';
import { resolveAppearance } from '../resolve-appearance';

/**
 * Effective export colour for a body: a component instance uses its
 * material's synced appearance when it has one, else the design body
 * appearance (face overrides / follow-material included).
 */
export function exportBodyAppearance(
  design: CadDesign,
  instanceId: string,
): { color: string; roughness: number; metalness: number; opacity: number } {
  if (instanceId !== '__root__') {
    const synced = findAppearance(design, componentMaterial(design, instanceId)?.appearanceId);
    if (synced) {
      return {
        color: synced.color,
        roughness: synced.roughness,
        metalness: synced.metalness,
        opacity: synced.opacity ?? 1,
      };
    }
  }
  const appearance = resolveAppearance(design);
  return {
    color: appearance.color,
    roughness: appearance.roughness,
    metalness: appearance.metalness,
    opacity: appearance.opacity ?? 1,
  };
}

import type { CadDesign } from '../cad-types';
import { activeComponentId } from './active-component-id';
import { ROOT_COMPONENT_ID } from './bodies';

/**
 * Stamp features that appeared between two document states (panel
 * sections append features without knowing the active component).
 */
export function stampNewFeatures(previous: CadDesign, next: CadDesign): CadDesign {
  const active = activeComponentId(next);
  if (active === ROOT_COMPONENT_ID) return next;
  const known = new Set(previous.features.map((feature) => feature.id));
  let changed = false;
  const features = next.features.map((feature) => {
    if (known.has(feature.id) || feature.componentId) return feature;
    changed = true;
    return { ...feature, componentId: active };
  });
  return changed ? { ...next, features } : next;
}
